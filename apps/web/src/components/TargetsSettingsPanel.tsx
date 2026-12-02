import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatRupees, rupeesStringToPaise } from '@shared/domain';
import { listTargets, upsertTarget } from '../services/targetsService';
import type { Target } from '@shared/types';
import { Target as TargetIcon, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';

function currentMonthValue(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

type RowDraft = {
  key: string;
  scope: 'firm' | 'consultant';
  userId: string | null;
  label: string;
  targetNewLeads: string;
  targetWonCount: string;
  targetWonValueRupees: string;
};

function paiseToRupeesInput(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const rem = Math.abs(paise % 100);
  if (rem === 0) return String(rupees);
  return `${rupees}.${rem.toString().padStart(2, '0')}`;
}

export const TargetsSettingsPanel: React.FC = () => {
  const { users } = useApp();
  const [month, setMonth] = useState(currentMonthValue);
  const [rows, setRows] = useState<RowDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const consultants = useMemo(
    () => users.filter((u) => u.active && u.role === 'consultant'),
    [users]
  );

  const buildRows = useCallback(
    (targets: Target[]): RowDraft[] => {
      const byKey = new Map<string, Target>();
      for (const t of targets) {
        const key = t.scope === 'firm' ? 'firm' : `consultant:${t.userId}`;
        byKey.set(key, t);
      }
      const firm = byKey.get('firm');
      const draft: RowDraft[] = [
        {
          key: 'firm',
          scope: 'firm',
          userId: null,
          label: 'Firm (all consultants)',
          targetNewLeads: String(firm?.targetNewLeads ?? 0),
          targetWonCount: String(firm?.targetWonCount ?? 0),
          targetWonValueRupees: paiseToRupeesInput(firm?.targetWonValuePaise ?? 0),
        },
      ];
      for (const u of consultants) {
        const t = byKey.get(`consultant:${u.id}`);
        draft.push({
          key: `consultant:${u.id}`,
          scope: 'consultant',
          userId: u.id,
          label: `${u.name} (${u.shortName})`,
          targetNewLeads: String(t?.targetNewLeads ?? 0),
          targetWonCount: String(t?.targetWonCount ?? 0),
          targetWonValueRupees: paiseToRupeesInput(t?.targetWonValuePaise ?? 0),
        });
      }
      return draft;
    },
    [consultants]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const targets = await listTargets(month);
      setRows(buildRows(targets));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load targets');
      setRows(buildRows([]));
    } finally {
      setLoading(false);
    }
  }, [month, buildRows]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateRow = (key: string, patch: Partial<RowDraft>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const saveRow = async (row: RowDraft) => {
    setError('');
    setSuccess('');
    const newLeads = Number(row.targetNewLeads);
    const wonCount = Number(row.targetWonCount);
    if (!Number.isInteger(newLeads) || newLeads < 0) {
      setError('New leads target must be a whole number of 0 or more.');
      return;
    }
    if (!Number.isInteger(wonCount) || wonCount < 0) {
      setError('Won count target must be a whole number of 0 or more.');
      return;
    }
    const rawWon = row.targetWonValueRupees.trim();
    // Zero is allowed for targets; the shared money parser rejects 0 (price amounts).
    const paise = !rawWon || rawWon === '0' || rawWon === '0.00' ? 0 : rupeesStringToPaise(rawWon);
    if (paise === null || paise < 0) {
      setError('Won value must be a valid rupee amount (e.g. 500000 or 1234.56).');
      return;
    }
    setSavingKey(row.key);
    try {
      await upsertTarget({
        scope: row.scope,
        userId: row.userId,
        month,
        targetNewLeads: newLeads,
        targetWonCount: wonCount,
        targetWonValuePaise: paise,
      });
      setSuccess(`Saved ${row.label} for ${monthLabel(month)}.`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save target');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <TargetIcon className="w-4 h-4 text-emerald-700" />
          <h2 className="text-sm font-bold text-slate-900">Monthly targets</h2>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Month</label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="text-xs px-2 py-1.5 border border-slate-300 rounded bg-white"
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Set firm-wide and per-consultant targets for {monthLabel(month)}. Won value is entered in
        rupees and stored as paise.
      </p>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs p-2.5 rounded flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs p-2.5 rounded flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold">{success}</span>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">Loading targets…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-2 font-semibold">Scope</th>
                <th className="py-2 px-2 font-semibold">New leads</th>
                <th className="py-2 px-2 font-semibold">Won count</th>
                <th className="py-2 px-2 font-semibold">Won value (₹)</th>
                <th className="py-2 pl-2 font-semibold w-20" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-slate-100 align-middle">
                  <td className="py-2 pr-2 font-semibold text-slate-800">{row.label}</td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={row.targetNewLeads}
                      onChange={(e) => updateRow(row.key, { targetNewLeads: e.target.value })}
                      className="w-20 text-xs px-2 py-1.5 border border-slate-300 rounded"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={row.targetWonCount}
                      onChange={(e) => updateRow(row.key, { targetWonCount: e.target.value })}
                      className="w-20 text-xs px-2 py-1.5 border border-slate-300 rounded"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={row.targetWonValueRupees}
                      onChange={(e) =>
                        updateRow(row.key, { targetWonValueRupees: e.target.value })
                      }
                      className="w-28 text-xs px-2 py-1.5 border border-slate-300 rounded"
                    />
                      <div className="text-[10px] text-slate-400 mt-0.5">
                      {(() => {
                        const raw = row.targetWonValueRupees.trim();
                        const p =
                          !raw || raw === '0' || raw === '0.00' ? 0 : rupeesStringToPaise(raw);
                        return p != null ? formatRupees(p) : '—';
                      })()}
                    </div>
                  </td>
                  <td className="py-2 pl-2">
                    <button
                      type="button"
                      disabled={savingKey === row.key}
                      onClick={() => void saveRow(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-900 text-white font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3 h-3" />
                      {savingKey === row.key ? '…' : 'Save'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
