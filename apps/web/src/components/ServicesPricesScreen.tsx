import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatRupees, rupeesStringToPaise } from '@shared/domain';
import type { ServiceBillingType, ServiceFamily, ServicePrice } from '@shared/types';
import { addCalendarDays, todayIstYmd } from '@shared/utils/istPeriod';
import { IndianRupee, Loader2, MoreHorizontal, Plus, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

const emptyServiceForm = () => ({
  name: '',
  family: 'Recurring' as ServiceFamily,
  billingType: 'Monthly' as ServiceBillingType,
  unit: '',
  gstRatePercent: '18',
  requiresAcceptanceCheck: false,
  effectiveFrom: todayIstYmd(),
  standardRupees: '',
  minimumRupees: '',
});

function parsePositiveRupees(raw: string): { ok: true; paise: number } | { ok: false; error: string } {
  const paise = rupeesStringToPaise(raw);
  if (paise == null) {
    return {
      ok: false,
      error: 'Enter a valid amount greater than zero with at most two decimal places.',
    };
  }
  return { ok: true, paise };
}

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
    effectiveFrom: todayIstYmd(),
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

  const latestPriceDate = useMemo(() => {
    if (history.length === 0) return null;
    return history.reduce((latest, row) =>
      row.effectiveFrom > latest ? row.effectiveFrom : latest
    , history[0].effectiveFrom);
  }, [history]);

  const minNewPriceDate = useMemo(
    () => (latestPriceDate ? addCalendarDays(latestPriceDate, 1) : undefined),
    [latestPriceDate]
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

  useEffect(() => {
    if (!selectedId) return;
    const nextDefault = minNewPriceDate && minNewPriceDate > todayIstYmd()
      ? minNewPriceDate
      : todayIstYmd();
    setPriceForm((prev) => ({
      ...prev,
      effectiveFrom: prev.effectiveFrom && (!minNewPriceDate || prev.effectiveFrom >= minNewPriceDate)
        ? prev.effectiveFrom
        : nextDefault,
      standardRupees: '',
      minimumRupees: '',
    }));
    setPriceError(null);
  }, [selectedId, minNewPriceDate]);

  const openCreate = () => {
    setEditingId(null);
    setServiceForm(emptyServiceForm());
    setServiceFormError(null);
    setShowServiceForm(true);
  };

  const openEdit = (row: ServiceListItem) => {
    setEditingId(row.id);
    setServiceForm({
      ...emptyServiceForm(),
      name: row.name,
      family: row.family,
      billingType: row.billingType,
      unit: row.unit,
      gstRatePercent: String(row.gstRatePercent),
      requiresAcceptanceCheck: row.requiresAcceptanceCheck,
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
      if (editingId) {
        await patchService(editingId, {
          name: serviceForm.name.trim(),
          family: serviceForm.family,
          billingType: serviceForm.billingType,
          unit: serviceForm.unit.trim(),
          gstRatePercent: gst,
          requiresAcceptanceCheck: serviceForm.requiresAcceptanceCheck,
        });
      } else {
        const standard = parsePositiveRupees(serviceForm.standardRupees);
        const minimum = parsePositiveRupees(serviceForm.minimumRupees);
        if (!serviceForm.effectiveFrom) {
          setServiceFormError('Effective from is required.');
          setSavingService(false);
          return;
        }
        if (!standard.ok) {
          setServiceFormError(`Standard price: ${standard.error}`);
          setSavingService(false);
          return;
        }
        if (!minimum.ok) {
          setServiceFormError(`Minimum price: ${minimum.error}`);
          setSavingService(false);
          return;
        }
        if (minimum.paise > standard.paise) {
          setServiceFormError('Minimum cannot be above the standard price.');
          setSavingService(false);
          return;
        }
        const created = await createService({
          name: serviceForm.name.trim(),
          family: serviceForm.family,
          billingType: serviceForm.billingType,
          unit: serviceForm.unit.trim(),
          gstRatePercent: gst,
          requiresAcceptanceCheck: serviceForm.requiresAcceptanceCheck,
          initialPrice: {
            standardPaise: standard.paise,
            minimumPaise: minimum.paise,
            effectiveFrom: serviceForm.effectiveFrom,
          },
        });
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

    if (!priceForm.effectiveFrom) {
      setPriceError('Effective from is required.');
      return;
    }
    if (latestPriceDate && priceForm.effectiveFrom <= latestPriceDate) {
      setPriceError(
        `Effective from must be after the latest price (${latestPriceDate}).`
      );
      return;
    }

    const standard = parsePositiveRupees(priceForm.standardRupees);
    const minimum = parsePositiveRupees(priceForm.minimumRupees);
    if (!standard.ok) {
      setPriceError(`Standard price: ${standard.error}`);
      return;
    }
    if (!minimum.ok) {
      setPriceError(`Minimum price: ${minimum.error}`);
      return;
    }
    if (minimum.paise > standard.paise) {
      setPriceError('Minimum cannot be above the standard price.');
      return;
    }

    setSavingPrice(true);
    try {
      await addServicePrice(selectedId, {
        standardPaise: standard.paise,
        minimumPaise: minimum.paise,
        effectiveFrom: priceForm.effectiveFrom,
      });
      setPriceForm({
        effectiveFrom: addCalendarDays(priceForm.effectiveFrom, 1),
        standardRupees: '',
        minimumRupees: '',
      });
      await Promise.all([refresh(), loadHistory(selectedId)]);
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : 'Could not save price.');
    } finally {
      setSavingPrice(false);
    }
  };

  const statusBadge = (row: ServiceListItem) => {
    if (!row.active) {
      return <Badge variant="outline">Inactive</Badge>;
    }
    if (row.standardPaise == null) {
      return <Badge variant="outline">No price</Badge>;
    }
    return <Badge variant="secondary">Active</Badge>;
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
          <div className="rounded-xl border bg-card xl:col-span-2">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="w-[32%] px-3 py-2.5 font-medium">Service</th>
                  <th className="w-[14%] px-3 py-2.5 font-medium">Family</th>
                  <th className="w-[12%] px-3 py-2.5 font-medium">Unit</th>
                  <th className="w-[14%] px-3 py-2.5 font-medium">Standard</th>
                  <th className="w-[14%] px-3 py-2.5 font-medium">Minimum</th>
                  <th className="w-[10%] px-3 py-2.5 font-medium">Status</th>
                  <th className="w-[4%] px-2 py-2.5 font-medium" />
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
                        <div className="truncate font-medium text-foreground">{row.name}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {row.billingType}, GST {row.gstRatePercent}%
                        </div>
                      </td>
                      <td className="truncate px-3 py-2.5 text-muted-foreground">{row.family}</td>
                      <td className="truncate px-3 py-2.5 text-muted-foreground">{row.unit}</td>
                      <td className="px-3 py-2.5 font-medium">
                        {row.standardPaise != null ? formatRupees(row.standardPaise) : '—'}
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        {row.minimumPaise != null ? formatRupees(row.minimumPaise) : '—'}
                      </td>
                      <td className="px-3 py-2.5">{statusBadge(row)}</td>
                      <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon-xs" variant="ghost" aria-label="Actions">
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(row)}>
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void toggleActive(row)}>
                              {row.active ? 'Deactivate' : 'Activate'}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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

            {!selected ? (
              <div className="rounded-xl border bg-card p-4">
                <h2 className="text-sm font-semibold text-foreground">Add new price</h2>
                <p className="mt-2 text-sm text-muted-foreground">Select a service</p>
              </div>
            ) : (
              <form onSubmit={savePrice} className="space-y-3 rounded-xl border bg-card p-4">
                <h2 className="text-sm font-semibold text-foreground">
                  Add new price for {selected.name}
                </h2>
                <div className="space-y-1.5">
                  <Label htmlFor="effective-from">Effective from</Label>
                  <Input
                    id="effective-from"
                    type="date"
                    value={priceForm.effectiveFrom}
                    min={minNewPriceDate}
                    onChange={(e) =>
                      setPriceForm((prev) => ({ ...prev, effectiveFrom: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="standard-price">Standard price, ₹</Label>
                  <Input
                    id="standard-price"
                    inputMode="decimal"
                    placeholder="e.g. 5000 or 5000.00"
                    value={priceForm.standardRupees}
                    onChange={(e) =>
                      setPriceForm((prev) => ({ ...prev, standardRupees: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="minimum-price">Minimum price, ₹</Label>
                  <Input
                    id="minimum-price"
                    inputMode="decimal"
                    placeholder="e.g. 3500 or 3500.00"
                    value={priceForm.minimumRupees}
                    onChange={(e) =>
                      setPriceForm((prev) => ({ ...prev, minimumRupees: e.target.value }))
                    }
                  />
                </div>
                {priceError && <p className="text-sm text-destructive">{priceError}</p>}
                <Button type="submit" className="w-full" disabled={savingPrice}>
                  {savingPrice ? 'Saving…' : 'Save price'}
                </Button>
              </form>
            )}
          </div>
        </div>
      )}

      {showServiceForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveService}
            className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-xl border bg-card p-5 shadow-lg"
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
                <p className="text-xs text-muted-foreground">
                  Charged per what? e.g. per return, per month, per job
                </p>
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
            <label className="flex items-start gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-primary"
                checked={serviceForm.requiresAcceptanceCheck}
                onChange={(e) =>
                  setServiceForm((p) => ({
                    ...p,
                    requiresAcceptanceCheck: e.target.checked,
                  }))
                }
              />
              <span>
                Needs a client acceptance check (for example audit work)
              </span>
            </label>

            {!editingId && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
                <h3 className="text-sm font-medium text-foreground">First price</h3>
                <div className="space-y-1.5">
                  <Label htmlFor="svc-effective">Effective from</Label>
                  <Input
                    id="svc-effective"
                    type="date"
                    value={serviceForm.effectiveFrom}
                    onChange={(e) =>
                      setServiceForm((p) => ({ ...p, effectiveFrom: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="svc-standard">Standard price, ₹</Label>
                  <Input
                    id="svc-standard"
                    inputMode="decimal"
                    placeholder="e.g. 5000 or 5000.00"
                    value={serviceForm.standardRupees}
                    onChange={(e) =>
                      setServiceForm((p) => ({ ...p, standardRupees: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="svc-minimum">Minimum price, ₹</Label>
                  <Input
                    id="svc-minimum"
                    inputMode="decimal"
                    placeholder="e.g. 3500 or 3500.00"
                    value={serviceForm.minimumRupees}
                    onChange={(e) =>
                      setServiceForm((p) => ({ ...p, minimumRupees: e.target.value }))
                    }
                    required
                  />
                </div>
              </div>
            )}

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
