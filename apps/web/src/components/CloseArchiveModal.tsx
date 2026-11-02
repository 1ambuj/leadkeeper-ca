import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Lead, ClosedReason } from '@shared/types';
import { X, UserX, Archive, RefreshCw, AlertTriangle } from 'lucide-react';
import { canCloseLead, canArchiveLead, canReopenLead } from '@shared/domain';

interface CloseArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
  mode: 'close' | 'archive' | 'reopen';
}

export const CloseArchiveModal: React.FC<CloseArchiveModalProps> = ({
  isOpen,
  onClose,
  lead,
  mode,
}) => {
  const { simulatedDate, settings, closeLead, archiveLead, reopenLead } = useApp();

  // Close fields
  const [closedReason, setClosedReason] = useState<ClosedReason>('Price');
  const [closedNote, setClosedNote] = useState('');

  // Archive fields
  const [archiveRevisitDate, setArchiveRevisitDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  });
  const [archiveReason, setArchiveReason] = useState('');

  // Reopen fields
  const [reopenReason, setReopenReason] = useState('');
  const [reopenFollowUpDate, setReopenFollowUpDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [reopenPurpose, setReopenPurpose] = useState('Re-engage client after enquiry reopening');

  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !lead) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'close') {
      const check = canCloseLead(closedReason);
      if (!check.isValid) {
        setErrorMsg(check.error || 'Mandatory reason required to close lead.');
        return;
      }
      closeLead(lead.id, closedReason, closedNote.trim() || undefined);
    } else if (mode === 'archive') {
      const check = canArchiveLead(archiveRevisitDate, archiveReason);
      if (!check.isValid) {
        setErrorMsg(check.error || 'Mandatory revisit date and reason required.');
        return;
      }
      archiveLead(lead.id, archiveRevisitDate, archiveReason.trim());
    } else if (mode === 'reopen') {
      const check = canReopenLead(reopenReason, reopenFollowUpDate, reopenPurpose);
      if (!check.isValid) {
        setErrorMsg(check.error || 'Mandatory reason and next follow-up required.');
        return;
      }
      reopenLead(lead.id, reopenReason.trim(), reopenFollowUpDate, reopenPurpose.trim());
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {mode === 'close' ? (
              <UserX className="w-5 h-5 text-rose-400" />
            ) : mode === 'archive' ? (
              <Archive className="w-5 h-5 text-purple-400" />
            ) : (
              <RefreshCw className="w-5 h-5 text-emerald-400" />
            )}
            <div>
              <h2 className="font-bold text-base leading-tight">
                {mode === 'close'
                  ? 'Close Lead (Rule GR-07)'
                  : mode === 'archive'
                  ? 'Archive Lead (Rule BR-10)'
                  : 'Reopen Lead (Rule GR-07)'}
              </h2>
              <p className="text-[11px] text-slate-400">{lead.companyName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-300 text-rose-800 p-2.5 rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* CLOSE MODE */}
          {mode === 'close' && (
            <>
              <p className="text-slate-600">
                Marking this lead closed will stop all reminders and record the outcome in the audit log.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reason for Closing * (Mandatory)
                </label>
                <select
                  value={closedReason}
                  onChange={(e) => setClosedReason(e.target.value as ClosedReason)}
                  className="w-full p-2 border border-slate-300 rounded bg-white font-medium"
                >
                  {settings.closedReasons
                    .filter((r) => r.active)
                    .map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Additional Note / Context
                </label>
                <textarea
                  rows={2}
                  placeholder="Provide any details for partner audit review..."
                  value={closedNote}
                  onChange={(e) => setClosedNote(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded bg-white"
                />
              </div>
            </>
          )}

          {/* ARCHIVE MODE */}
          {mode === 'archive' && (
            <>
              <p className="text-slate-600">
                Archived leads are kept on hold. On the revisit date, the system automatically restores them to the open list!
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Revisit Date * (Mandatory)
                </label>
                <input
                  type="date"
                  required
                  value={archiveRevisitDate}
                  onChange={(e) => setArchiveRevisitDate(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded bg-white font-medium"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Archive Reason * (Mandatory)
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="e.g. Client requested reconnect after next quarterly results or board approval..."
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded bg-white"
                />
              </div>
            </>
          )}

          {/* REOPEN MODE */}
          {mode === 'reopen' && (
            <>
              <p className="text-slate-600">
                Reopening restores the lead to active status. Under Rule GR-01, you must schedule a new pending follow-up.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reason for Reopening *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Client re-contacted via WhatsApp inquiring about audit services"
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded bg-white font-medium"
                />
              </div>
              <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 space-y-2">
                <span className="font-bold text-slate-900 block">
                  Mandatory New Follow-up (Rule GR-01)
                </span>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Follow-up Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={reopenFollowUpDate}
                    onChange={(e) => setReopenFollowUpDate(e.target.value)}
                    className="w-full p-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Purpose *
                  </label>
                  <input
                    type="text"
                    required
                    value={reopenPurpose}
                    onChange={(e) => setReopenPurpose(e.target.value)}
                    className="w-full p-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
              </div>
            </>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-5 py-2 font-bold rounded-lg text-white transition cursor-pointer shadow-md ${
                mode === 'close'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : mode === 'archive'
                  ? 'bg-purple-600 hover:bg-purple-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {mode === 'close' ? 'Confirm Close' : mode === 'archive' ? 'Confirm Archive' : 'Reopen Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
