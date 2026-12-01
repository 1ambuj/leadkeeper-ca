import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatRupees } from '@shared/domain';
import type { ServiceBillingType, ServiceFamily, ServicePrice } from '@shared/types';
import { IndianRupee, Loader2, Plus, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  addServicePrice,
  createService,
  listServicePrices,
  listServices,
  patchService,
  type ServiceListItem,
} from '../services/servicesService';

const FAMILIES: Array<ServiceFamily | 'All'> = [
  'All',
  'Recurring',
  'Annual',
  'One-time',
  'Notice',
  'Advisory',
];

const BILLING_TYPES: ServiceBillingType[] = ['One-time', 'Monthly', 'Yearly'];

function rupeesToPaise(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

function paiseToRupeeInput(paise: number | null | undefined): string {
  if (paise == null) return '';
  return (paise / 100).toFixed(2);
}

const emptyServiceForm = {
  name: '',
  family: 'Recurring' as ServiceFamily,
  billingType: 'Monthly' as ServiceBillingType,
  unit: '',
  gstRatePercent: '18',
};

export const ServicesPricesScreen: React.FC = () => {
  const [services, setServices] = useState<ServiceListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState<(typeof FAMILIES)[number]>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<ServicePrice[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [showServiceForm, setShowServiceForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [serviceForm, setServiceForm] = useState(emptyServiceForm);
  const [serviceFormError, setServiceFormError] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);

  const [priceForm, setPriceForm] = useState({
    effectiveFrom: '',
    standardRupees: '',
    minimumRupees: '',
  });
  const [priceError, setPriceError] = useState<string | null>(null);
  const [savingPrice, setSavingPrice] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await listServices();
      setServices(rows);
      setSelectedId((prev) => prev ?? rows[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selected = useMemo(
    () => services.find((s) => s.id === selectedId) ?? null,
    [services, selectedId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (familyFilter !== 'All' && s.family !== familyFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.family.toLowerCase().includes(q) ||
        s.billingType.toLowerCase().includes(q) ||
        s.unit.toLowerCase().includes(q)
      );
    });
  }, [services, search, familyFilter]);

  const loadHistory = useCallback(async (serviceId: string) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const prices = await listServicePrices(serviceId);
      setHistory(prices);
    } catch (err) {
      setHistory([]);
      setHistoryError(err instanceof Error ? err.message : 'Could not load price history.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setHistory([]);
      return;
    }
    void loadHistory(selectedId);
  }, [selectedId, loadHistory]);

  const openCreate = () => {
    setEditingId(null);
    setServiceForm(emptyServiceForm);
    setServiceFormError(null);
    setShowServiceForm(true);
  };

  const openEdit = (row: ServiceListItem) => {
    setEditingId(row.id);
    setServiceForm({
      name: row.name,
      family: row.family,
      billingType: row.billingType,
      unit: row.unit,
      gstRatePercent: String(row.gstRatePercent),
    });
    setServiceFormError(null);
    setShowServiceForm(true);
  };

  const saveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setServiceFormError(null);
    const gst = Number(serviceForm.gstRatePercent);
    if (!serviceForm.name.trim() || !serviceForm.unit.trim()) {
      setServiceFormError('Name and unit are required.');
      return;
    }
    if (!Number.isFinite(gst) || gst < 0) {
      setServiceFormError('GST rate must be zero or greater.');
      return;
    }
    setSavingService(true);
    try {
      const payload = {
        name: serviceForm.name.trim(),
        family: serviceForm.family,
        billingType: serviceForm.billingType,
        unit: serviceForm.unit.trim(),
        gstRatePercent: gst,
      };
      if (editingId) {
        await patchService(editingId, payload);
      } else {
        const created = await createService(payload);
        setSelectedId(created.id);
      }
      setShowServiceForm(false);
      await refresh();
    } catch (err) {
      setServiceFormError(err instanceof Error ? err.message : 'Could not save service.');
    } finally {
      setSavingService(false);
    }
  };

  const toggleActive = async (row: ServiceListItem) => {
    try {
      await patchService(row.id, { active: !row.active });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const savePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setPriceError(null);
    const standardPaise = rupeesToPaise(priceForm.standardRupees);
    const minimumPaise = rupeesToPaise(priceForm.minimumRupees);
    if (!priceForm.effectiveFrom) {
      setPriceError('Effective from is required.');
      return;
    }
    if (standardPaise == null || minimumPaise == null) {
      setPriceError('Enter valid standard and minimum prices in rupees.');
      return;
    }
    if (minimumPaise > standardPaise) {
      setPriceError('Minimum cannot be above the standard price.');
      return;
    }
    setSavingPrice(true);
    try {
      await addServicePrice(selectedId, {
        standardPaise,
        minimumPaise,
        effectiveFrom: priceForm.effectiveFrom,
      });
      setPriceForm({ effectiveFrom: '', standardRupees: '', minimumRupees: '' });
      await Promise.all([refresh(), loadHistory(selectedId)]);
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : 'Could not save price.');
    } finally {
      setSavingPrice(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Services &amp; Prices
          </h1>
          <p className="text-sm text-muted-foreground">
            Standard and minimum price for every service the firm sells.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus />
          Add service
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search services"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FAMILIES.map((family) => (
            <Button
              key={family}
              size="sm"
              variant={familyFilter === family ? 'default' : 'outline'}
              onClick={() => setFamilyFilter(family)}
            >
              {family}
            </Button>
          ))}
        </div>
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading services…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          No services match this view. Add a service or clear filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div className="overflow-hidden rounded-xl border bg-card xl:col-span-2">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Service</th>
                    <th className="px-3 py-2.5 font-medium">Family</th>
                    <th className="px-3 py-2.5 font-medium">Billing</th>
                    <th className="px-3 py-2.5 font-medium">Unit</th>
                    <th className="px-3 py-2.5 font-medium">GST %</th>
                    <th className="px-3 py-2.5 font-medium">Standard</th>
                    <th className="px-3 py-2.5 font-medium">Minimum</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((row) => {
                    const selectedRow = row.id === selectedId;
                    return (
                      <tr
                        key={row.id}
                        className={`cursor-pointer transition ${
                          selectedRow ? 'bg-primary/10' : 'hover:bg-muted/40'
                        }`}
                        onClick={() => setSelectedId(row.id)}
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-foreground">{row.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {row.billingType}, GST {row.gstRatePercent}%
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">{row.family}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">{row.billingType}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">{row.unit}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">{row.gstRatePercent}</td>
                        <td className="px-3 py-2.5 font-medium">
                          {row.standardPaise != null ? formatRupees(row.standardPaise) : '—'}
                        </td>
                        <td className="px-3 py-2.5 font-medium">
                          {row.minimumPaise != null ? formatRupees(row.minimumPaise) : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant={row.active ? 'secondary' : 'outline'}>
                            {row.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
                            <Button size="xs" variant="outline" onClick={() => openEdit(row)}>
                              Edit
                            </Button>
                            <Button size="xs" variant="ghost" onClick={() => void toggleActive(row)}>
                              {row.active ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">
                Price history{selected ? `: ${selected.name}` : ''}
              </h2>
              {!selected ? (
                <p className="mt-2 text-sm text-muted-foreground">Select a service.</p>
              ) : historyLoading ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" />
                  Loading…
                </p>
              ) : historyError ? (
                <p className="mt-2 text-sm text-destructive">{historyError}</p>
              ) : history.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No prices yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {history.map((price) => (
                    <li
                      key={price.id}
                      className="flex items-start justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm"
                    >
                      <div>
                        <div className="font-medium text-foreground">
                          From{' '}
                          {new Date(price.effectiveFrom + 'T00:00:00').toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatRupees(price.standardPaise)} / {formatRupees(price.minimumPaise)}
                        </div>
                      </div>
                      <IndianRupee className="mt-0.5 size-3.5 text-muted-foreground" />
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] text-muted-foreground">
                Standard / minimum. Old prices are never changed.
              </p>
            </div>

            <form onSubmit={savePrice} className="space-y-3 rounded-xl border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">Add new price</h2>
              <div className="space-y-1.5">
                <Label htmlFor="effective-from">Effective from</Label>
                <Input
                  id="effective-from"
                  type="date"
                  value={priceForm.effectiveFrom}
                  onChange={(e) =>
                    setPriceForm((prev) => ({ ...prev, effectiveFrom: e.target.value }))
                  }
                  disabled={!selected}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="standard-price">Standard price, ₹</Label>
                <Input
                  id="standard-price"
                  inputMode="decimal"
                  placeholder={paiseToRupeeInput(selected?.standardPaise)}
                  value={priceForm.standardRupees}
                  onChange={(e) =>
                    setPriceForm((prev) => ({ ...prev, standardRupees: e.target.value }))
                  }
                  disabled={!selected}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="minimum-price">Minimum price, ₹</Label>
                <Input
                  id="minimum-price"
                  inputMode="decimal"
                  placeholder={paiseToRupeeInput(selected?.minimumPaise)}
                  value={priceForm.minimumRupees}
                  onChange={(e) =>
                    setPriceForm((prev) => ({ ...prev, minimumRupees: e.target.value }))
                  }
                  disabled={!selected}
                />
              </div>
              {priceError && <p className="text-sm text-destructive">{priceError}</p>}
              <Button type="submit" className="w-full" disabled={!selected || savingPrice}>
                {savingPrice ? 'Saving…' : 'Save price'}
              </Button>
            </form>
          </div>
        </div>
      )}

      {showServiceForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveService}
            className="w-full max-w-md space-y-4 rounded-xl border bg-card p-5 shadow-lg"
          >
            <h2 className="text-base font-semibold">
              {editingId ? 'Edit service' : 'Add service'}
            </h2>
            <div className="space-y-1.5">
              <Label htmlFor="svc-name">Name</Label>
              <Input
                id="svc-name"
                value={serviceForm.name}
                onChange={(e) => setServiceForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Family</Label>
                <Select
                  value={serviceForm.family}
                  onValueChange={(value) =>
                    setServiceForm((p) => ({ ...p, family: value as ServiceFamily }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FAMILIES.filter((f) => f !== 'All').map((f) => (
                      <SelectItem key={f} value={f}>
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Billing type</Label>
                <Select
                  value={serviceForm.billingType}
                  onValueChange={(value) =>
                    setServiceForm((p) => ({ ...p, billingType: value as ServiceBillingType }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BILLING_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="svc-unit">Unit</Label>
                <Input
                  id="svc-unit"
                  value={serviceForm.unit}
                  onChange={(e) => setServiceForm((p) => ({ ...p, unit: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="svc-gst">GST %</Label>
                <Input
                  id="svc-gst"
                  inputMode="decimal"
                  value={serviceForm.gstRatePercent}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, gstRatePercent: e.target.value }))
                  }
                  required
                />
              </div>
            </div>
            {serviceFormError && <p className="text-sm text-destructive">{serviceFormError}</p>}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowServiceForm(false)}
                disabled={savingService}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingService}>
                {savingService ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
