import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { DashboardResponse } from '@shared/types';
import { shortRupees } from '@shared/domain';
import { istYmdFromInstant } from '@shared/utils/istPeriod';
import { fetchDashboard } from '../services/dashboardService';
import { downloadSheets } from '../services/spreadsheetService';
import {
  asOfClockLabel,
  coverageLabel,
  drillDownLeadsTab,
  formatHours,
  formatPct,
  kpiProgress,
  resolvePeriod,
  varianceCue,
  type PeriodPreset,
} from '../lib/dashboardUi';
import { showDevTools } from '@/lib/uiDisplay';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Gauge,
  RefreshCw,
  ShieldAlert,
  Target,
  TrendingUp,
  UserPlus,
} from 'lucide-react';

interface AdminDashboardProps {
  onSelectLead: (leadId: string) => void;
  onOpenScheduleModal: (leadId: string) => void;
  onOpenLeadsTab?: (tab: string) => void;
  onOpenSettingsTargets?: () => void;
}

const weeklyChartConfig = {
  forecast: { label: 'Forecast', color: 'var(--chart-1)' },
  won: { label: 'Won', color: 'var(--chart-3)' },
} satisfies ChartConfig;

const funnelChartConfig = {
  reached: { label: 'Reached', color: 'var(--chart-2)' },
} satisfies ChartConfig;

const lostChartConfig = {
  count: { label: 'Count', color: 'var(--chart-5)' },
} satisfies ChartConfig;

type KpiAccent = 'sky' | 'emerald' | 'indigo' | 'teal' | 'amber' | 'violet';

const kpiAccent: Record<
  KpiAccent,
  { card: string; bar: string; label: string; iconWrap: string }
> = {
  sky: {
    card: 'border-sky-200/80 bg-sky-50/50 dark:border-sky-900/50 dark:bg-sky-950/30',
    bar: 'bg-sky-600 dark:bg-sky-400',
    label: 'text-sky-800 dark:text-sky-300',
    iconWrap: 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300',
  },
  emerald: {
    card: 'border-emerald-200/80 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/30',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
    label: 'text-emerald-800 dark:text-emerald-300',
    iconWrap: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300',
  },
  indigo: {
    card: 'border-indigo-200/80 bg-indigo-50/50 dark:border-indigo-900/50 dark:bg-indigo-950/30',
    bar: 'bg-indigo-600 dark:bg-indigo-400',
    label: 'text-indigo-800 dark:text-indigo-300',
    iconWrap: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300',
  },
  teal: {
    card: 'border-teal-200/80 bg-teal-50/50 dark:border-teal-900/50 dark:bg-teal-950/30',
    bar: 'bg-teal-600 dark:bg-teal-400',
    label: 'text-teal-800 dark:text-teal-300',
    iconWrap: 'bg-teal-100 text-teal-700 dark:bg-teal-900/60 dark:text-teal-300',
  },
  amber: {
    card: 'border-amber-200/80 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/30',
    bar: 'bg-amber-500 dark:bg-amber-400',
    label: 'text-amber-900 dark:text-amber-300',
    iconWrap: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300',
  },
  violet: {
    card: 'border-violet-200/80 bg-violet-50/50 dark:border-violet-900/50 dark:bg-violet-950/30',
    bar: 'bg-violet-600 dark:bg-violet-400',
    label: 'text-violet-800 dark:text-violet-300',
    iconWrap: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300',
  },
};

function ProgressBar({
  value,
  barClass = 'bg-primary',
}: {
  value: number | null;
  barClass?: string;
}) {
  if (value == null) return null;
  return (
    <div
      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-[width] ${barClass}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

function toneClass(tone: 'good' | 'warn' | 'bad' | 'neutral'): string {
  if (tone === 'good') return 'text-emerald-700 dark:text-emerald-400';
  if (tone === 'warn') return 'text-amber-700 dark:text-amber-400';
  if (tone === 'bad') return 'text-destructive';
  return 'text-muted-foreground';
}

function toneIcon(tone: 'good' | 'warn' | 'bad' | 'neutral') {
  if (tone === 'good') return <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />;
  if (tone === 'bad') return <AlertCircle className="size-3.5 shrink-0" aria-hidden />;
  if (tone === 'warn') return <AlertTriangle className="size-3.5 shrink-0" aria-hidden />;
  return null;
}

function severityBadgeClass(severity: 'critical' | 'high' | 'warning'): string {
  if (severity === 'critical') {
    return 'border-transparent bg-rose-600 text-white dark:bg-rose-500';
  }
  if (severity === 'high') {
    return 'border-transparent bg-amber-500 text-slate-950 dark:bg-amber-400 dark:text-slate-950';
  }
  return 'border-transparent bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-slate-100';
}

function SectionTitle({
  title,
  description,
  accentClass,
}: {
  title: string;
  description?: string;
  accentClass: string;
}) {
  return (
    <CardHeader className="border-b">
      <div className="flex items-center gap-2">
        <span className={`size-2.5 rounded-full ${accentClass}`} aria-hidden />
        <CardTitle className="text-sm">{title}</CardTitle>
      </div>
      {description ? <CardDescription>{description}</CardDescription> : null}
    </CardHeader>
  );
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onSelectLead,
  onOpenLeadsTab,
  onOpenSettingsTargets,
}) => {
  const { currentUser, users, simulatedDate, logExport } = useApp();
  const isAdmin = currentUser.role === 'admin';
  const useSimulated = showDevTools();

  const [preset, setPreset] = useState<PeriodPreset>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [consultantId, setConsultantId] = useState<string>('all');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const asOfYmd = useSimulated ? simulatedDate : istYmdFromInstant(new Date());

  const period = useMemo(
    () =>
      resolvePeriod(
        preset,
        asOfYmd,
        preset === 'custom' && customFrom && customTo
          ? { from: customFrom, to: customTo }
          : undefined
      ),
    [preset, asOfYmd, customFrom, customTo]
  );

  const consultants = useMemo(
    () => users.filter((u) => u.active && u.role === 'consultant'),
    [users]
  );

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    fetchDashboard({
      from: period.from,
      to: period.to,
      consultantId: isAdmin && consultantId !== 'all' ? consultantId : undefined,
      asOf: useSimulated ? asOfYmd : undefined,
      signal: controller.signal,
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [period.from, period.to, consultantId, isAdmin, useSimulated, asOfYmd, reloadKey]);

  const handleExport = () => {
    if (!data) return;
    const sheets = [
      {
        name: 'KPIs',
        rows: [
          ['Metric', 'Actual', 'Target', 'Notes'],
          [
            'New leads',
            data.newLeads.count,
            data.newLeads.target ?? 'No target',
            `Pace ${data.newLeads.pace ?? '—'}`,
          ],
          [
            'Won value (paise)',
            data.won.valuePaise,
            data.won.targetValuePaise ?? 'No target',
            `Count ${data.won.count}`,
          ],
          ['Forecast (paise)', data.forecast.weightedPaise, '', `Unscheduled ${data.forecast.unscheduledPaise}`],
          [
            'On-time follow-ups %',
            data.onTimeFollowUps.rate ?? 'No data',
            '',
            `${data.onTimeFollowUps.numerator}/${data.onTimeFollowUps.denominator}`,
          ],
          [
            'First response (h)',
            data.firstResponse.medianHours ?? 'No data',
            data.firstResponse.limitHours,
            `Breaches ${data.firstResponse.breaches}`,
          ],
          ['Pipeline coverage', data.pipelineCoverage ?? 'No data', '', ''],
        ],
      },
      {
        name: 'Needs attention',
        rows: [
          ['Severity', 'Reason', 'Company', 'Lead ID'],
          ...data.needsAttention.items.map((i) => [
            i.severity,
            i.reason,
            i.companyName,
            i.leadId,
          ]),
        ],
      },
      {
        name: 'Weekly',
        rows: [
          ['Week start', 'Week end', 'Forecast paise', 'Won count', 'Won value paise'],
          ...data.weekly.map((w) => [
            w.labelStart,
            w.labelEnd,
            w.forecastPaise,
            w.wonCount,
            w.wonValuePaise,
          ]),
        ],
      },
      {
        name: 'Funnel',
        rows: [
          ['Stage', 'Reached', 'Conversion %', 'Avg days'],
          ...data.funnel.map((f) => [
            f.stage,
            f.reached,
            f.conversionFromPreviousPct ?? '',
            f.avgDaysInStage ?? '',
          ]),
        ],
      },
      {
        name: 'Discipline',
        rows: [
          ['Name', 'Open leads', 'Due in period', 'On-time %', 'Overdue', 'No next step', 'On leave'],
          ...data.discipline.map((d) => [
            d.name,
            d.openLeads,
            d.followUpsDueInPeriod,
            d.onTimePct ?? 'No data',
            d.overdueNow,
            d.noNextStep,
            d.onLeave ? 'Yes' : 'No',
          ]),
        ],
      },
      {
        name: 'Sources',
        rows: [
          ['Source', 'Leads', 'Converted', 'Rate %', 'Won value paise'],
          ...data.sources.map((s) => [
            s.source,
            s.leads,
            s.converted,
            s.conversionPct ?? '',
            s.wonValuePaise,
          ]),
        ],
      },
      {
        name: 'Referrers',
        rows: [
          ['Referrer', 'Leads', 'Converted', 'Rate %', 'Won value paise'],
          ...data.referrers.map((r) => [
            r.referredBy,
            r.leads,
            r.converted,
            r.conversionPct ?? '',
            r.wonValuePaise,
          ]),
        ],
      },
      {
        name: 'Lost reasons',
        rows: [
          ['Reason', 'Count', 'Value paise'],
          ...data.lostReasons.map((r) => [r.reason, r.count, r.valuePaise]),
        ],
      },
    ];
    downloadSheets(`dashboard-${period.from}_${period.to}.xlsx`, sheets);
    const rowCount = sheets.reduce((n, s) => n + Math.max(0, s.rows.length - 1), 0);
    void logExport('dashboard', rowCount);
  };

  const title = isAdmin ? 'Dashboard' : 'My stats';

  /** Chart uses lakh-rupees so Y-axis labels stay short and don't clip. */
  const paiseToLakh = (paise: number) =>
    Math.round((paise / 10_000_000) * 10) / 10;

  const weeklyData = (data?.weekly ?? []).map((w) => ({
    label: w.labelStart.slice(5),
    forecast: paiseToLakh(w.forecastPaise),
    won: paiseToLakh(w.wonValuePaise),
    forecastLabel: shortRupees(w.forecastPaise),
    wonLabel: shortRupees(w.wonValuePaise),
  }));

  const paceLineLakh =
    data?.won.targetValuePaise != null && data.period.days > 0
      ? paiseToLakh(
          Math.round(
            (data.won.targetValuePaise * data.period.elapsedDays) /
              data.period.days
          )
        )
      : null;

  const funnelData = (data?.funnel ?? []).map((f) => ({
    stage: f.stage === 'Converted' ? 'Signed' : f.stage,
    reached: f.reached,
    conversion: f.conversionFromPreviousPct,
  }));

  const lostTotal = (data?.lostReasons ?? []).reduce((n, r) => n + r.count, 0);
  const lostData = (data?.lostReasons ?? []).map((r) => ({
    reason: r.reason,
    count: r.count,
    pct: lostTotal > 0 ? Math.round((r.count / lostTotal) * 100) : 0,
  }));

  const newVar = varianceCue(
    data?.newLeads.count ?? 0,
    data?.newLeads.target ?? null,
    true
  );
  const wonVar = varianceCue(
    data?.won.valuePaise ?? 0,
    data?.won.targetValuePaise ?? null,
    true
  );
  const frMedian = data?.firstResponse.medianHours ?? null;
  const frLimit = data?.firstResponse.limitHours ?? 4;
  const frTone =
    frMedian == null
      ? ('neutral' as const)
      : frMedian <= frLimit
        ? ('good' as const)
        : ('bad' as const);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
          <p className="text-xs text-muted-foreground">
            {asOfClockLabel(asOfYmd, useSimulated)} · {period.from} → {period.to}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={preset}
            onValueChange={(v) => setPreset(v as PeriodPreset)}
          >
            <SelectTrigger className="w-[140px]" aria-label="Period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="this_month">This month</SelectItem>
              <SelectItem value="last_month">Last month</SelectItem>
              <SelectItem value="this_quarter">This quarter</SelectItem>
              <SelectItem value="custom">Custom range</SelectItem>
            </SelectContent>
          </Select>
          {preset === 'custom' && (
            <>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                aria-label="From date"
              />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                aria-label="To date"
              />
            </>
          )}
          {isAdmin && (
            <Select value={consultantId} onValueChange={setConsultantId}>
              <SelectTrigger className="w-[160px]" aria-label="Consultant filter">
                <SelectValue placeholder="All consultants" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All consultants</SelectItem>
                {consultants.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.shortName || u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={!data || loading}
            className="gap-1.5"
          >
            <Download className="size-3.5" aria-hidden />
            Download Excel
          </Button>
        </div>
      </div>

      {error && (
        <Card className="border-destructive/40">
          <CardContent className="flex items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-2 text-sm text-destructive">
              <AlertCircle className="size-4 shrink-0" aria-hidden />
              <span>{error}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setReloadKey((k) => k + 1)}
              className="gap-1.5"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {loading &&
          Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} size="sm">
              <CardHeader>
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-3 w-24" />
              </CardHeader>
            </Card>
          ))}

        {!loading && data && (
          <>
            <Card size="sm" className={kpiAccent.sky.card}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className={kpiAccent.sky.label}>New leads</CardDescription>
                  <span className={`rounded-md p-1 ${kpiAccent.sky.iconWrap}`}>
                    <UserPlus className="size-3.5" aria-hidden />
                  </span>
                </div>
                <CardTitle className="text-2xl tabular-nums">
                  {data.newLeads.count}
                  {data.newLeads.target != null ? (
                    <span className="text-muted-foreground text-base font-normal">
                      {' '}
                      / {data.newLeads.target}
                    </span>
                  ) : null}
                </CardTitle>
                {data.newLeads.target == null ? (
                  <p className="text-[11px] text-muted-foreground">
                    No target set
                    {isAdmin && onOpenSettingsTargets && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          className="underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={onOpenSettingsTargets}
                        >
                          Settings
                        </button>
                      </>
                    )}
                  </p>
                ) : (
                  <p className={`flex items-center gap-1 text-[11px] ${toneClass(newVar.tone)}`}>
                    {toneIcon(newVar.tone)}
                    <span>
                      {newVar.label}
                      {data.newLeads.pace != null ? ` · Pace ${data.newLeads.pace}` : ''}
                    </span>
                  </p>
                )}
                <ProgressBar
                  value={kpiProgress(data.newLeads.count, data.newLeads.target)}
                  barClass={kpiAccent.sky.bar}
                />
              </CardHeader>
            </Card>

            <Card size="sm" className={kpiAccent.emerald.card}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className={kpiAccent.emerald.label}>Won value</CardDescription>
                  <span className={`rounded-md p-1 ${kpiAccent.emerald.iconWrap}`}>
                    <Target className="size-3.5" aria-hidden />
                  </span>
                </div>
                <CardTitle className="text-2xl tabular-nums">
                  {shortRupees(data.won.valuePaise)}
                  {data.won.targetValuePaise != null ? (
                    <span className="text-muted-foreground text-base font-normal">
                      {' '}
                      / {shortRupees(data.won.targetValuePaise)}
                    </span>
                  ) : null}
                </CardTitle>
                {data.won.targetValuePaise == null ? (
                  <p className="text-[11px] text-muted-foreground">No target set</p>
                ) : (
                  <p className={`flex items-center gap-1 text-[11px] ${toneClass(wonVar.tone)}`}>
                    {toneIcon(wonVar.tone)}
                    <span>
                      {wonVar.label} · {data.won.count} won
                    </span>
                  </p>
                )}
                <ProgressBar
                  value={kpiProgress(data.won.valuePaise, data.won.targetValuePaise)}
                  barClass={kpiAccent.emerald.bar}
                />
              </CardHeader>
            </Card>

            <Card size="sm" className={kpiAccent.indigo.card}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className={kpiAccent.indigo.label}>Forecast</CardDescription>
                  <span className={`rounded-md p-1 ${kpiAccent.indigo.iconWrap}`}>
                    <TrendingUp className="size-3.5" aria-hidden />
                  </span>
                </div>
                <CardTitle className="text-2xl tabular-nums">
                  {shortRupees(data.forecast.weightedPaise)}
                </CardTitle>
                <p className="text-[11px] text-muted-foreground">
                  Still to close
                  {data.forecast.unscheduledPaise > 0
                    ? ` · Unscheduled ${shortRupees(data.forecast.unscheduledPaise)}`
                    : ''}
                </p>
              </CardHeader>
            </Card>

            <Card size="sm" className={kpiAccent.teal.card}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className={kpiAccent.teal.label}>
                    On-time follow-ups
                  </CardDescription>
                  <span className={`rounded-md p-1 ${kpiAccent.teal.iconWrap}`}>
                    <CheckCircle2 className="size-3.5" aria-hidden />
                  </span>
                </div>
                <CardTitle className="text-2xl tabular-nums">
                  {formatPct(data.onTimeFollowUps.rate)}
                </CardTitle>
                <p className="text-[11px] text-muted-foreground">
                  {data.onTimeFollowUps.denominator === 0
                    ? 'No data'
                    : `${data.onTimeFollowUps.numerator} of ${data.onTimeFollowUps.denominator} due`}
                </p>
                <ProgressBar
                  value={data.onTimeFollowUps.rate}
                  barClass={kpiAccent.teal.bar}
                />
              </CardHeader>
            </Card>

            <Card size="sm" className={kpiAccent.amber.card}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className={kpiAccent.amber.label}>
                    First response
                  </CardDescription>
                  <span className={`rounded-md p-1 ${kpiAccent.amber.iconWrap}`}>
                    <Clock className="size-3.5" aria-hidden />
                  </span>
                </div>
                <CardTitle className="text-2xl tabular-nums">
                  {formatHours(frMedian)}
                </CardTitle>
                <p className={`flex items-center gap-1 text-[11px] ${toneClass(frTone)}`}>
                  {toneIcon(frTone)}
                  <span>
                    Limit {frLimit} h
                    {data.firstResponse.breaches > 0
                      ? ` · ${data.firstResponse.breaches} breaches`
                      : ''}
                  </span>
                </p>
                <ProgressBar
                  value={
                    frMedian == null || frLimit <= 0
                      ? null
                      : Math.min(100, Math.round((frMedian / frLimit) * 100))
                  }
                  barClass={kpiAccent.amber.bar}
                />
              </CardHeader>
            </Card>

            <Card size="sm" className={kpiAccent.violet.card}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className={kpiAccent.violet.label}>
                    Pipeline coverage
                  </CardDescription>
                  <span className={`rounded-md p-1 ${kpiAccent.violet.iconWrap}`}>
                    <Gauge className="size-3.5" aria-hidden />
                  </span>
                </div>
                <CardTitle className="text-2xl tabular-nums">
                  {coverageLabel(data.pipelineCoverage)}
                </CardTitle>
                <p className="text-[11px] text-muted-foreground">
                  Open pipeline ÷ remaining target
                </p>
              </CardHeader>
            </Card>
          </>
        )}
      </div>

      {/* Middle: attention + weekly */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="border-rose-200/70 dark:border-rose-900/40">
          <SectionTitle
            title="Needs attention"
            description={
              data
                ? `${data.needsAttention.total} item${data.needsAttention.total === 1 ? '' : 's'}`
                : '—'
            }
            accentClass="bg-rose-500"
          />
          <CardContent className="pt-3">
            {loading && (
              <div className="space-y-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            )}
            {!loading && data && data.needsAttention.items.length === 0 && (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Nothing needs attention in this period.
              </p>
            )}
            {!loading && data && data.needsAttention.items.length > 0 && (
              <ul className="divide-y divide-border">
                {data.needsAttention.items.map((item) => {
                  const leadsTab = drillDownLeadsTab(item.rule);
                  return (
                    <li
                      key={`${item.leadId}-${item.rule}-${item.reason}`}
                      className="flex items-start gap-2 py-2.5 text-xs"
                    >
                      <Badge
                        className={`shrink-0 capitalize ${severityBadgeClass(item.severity)}`}
                      >
                        {item.severity === 'critical' && (
                          <ShieldAlert className="size-3 mr-1" aria-hidden />
                        )}
                        {item.severity === 'high' && (
                          <AlertTriangle className="size-3 mr-1" aria-hidden />
                        )}
                        {item.severity === 'warning' ? 'Watch' : item.severity}
                      </Badge>
                      <div className="min-w-0 flex-1">
                        <p className="text-foreground">
                          {item.reason}
                          <span className="text-muted-foreground"> · {item.companyName}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {leadsTab && onOpenLeadsTab && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="h-7 px-2"
                            onClick={() => onOpenLeadsTab(leadsTab)}
                          >
                            List
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="h-7 px-2 gap-1"
                          onClick={() => onSelectLead(item.leadId)}
                        >
                          Open
                          <ExternalLink className="size-3" aria-hidden />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {/* Aggregate drill-downs for overdue / no next step / stale */}
            {!loading && data && onOpenLeadsTab && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                {data.needsAttention.counts.high > 0 && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => onOpenLeadsTab('overdue')}
                    >
                      Overdue follow-ups
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => onOpenLeadsTab('no_next_step')}
                    >
                      No next step
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => onOpenLeadsTab('stale')}
                    >
                      Stale leads
                    </Button>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-sky-200/70 dark:border-sky-900/40">
          <SectionTitle
            title="Forecast and won, by week"
            description="Rupees · grouped bars"
            accentClass="bg-sky-500"
          />
          <CardContent className="pt-3">
            {loading && <Skeleton className="h-48 w-full" />}
            {!loading && weeklyData.length === 0 && (
              <p className="text-xs text-muted-foreground py-8 text-center">No weekly data.</p>
            )}
            {!loading && weeklyData.length > 0 && (
              <>
                <ChartContainer
                  config={weeklyChartConfig}
                  className="aspect-[16/9] w-full min-h-[220px]"
                >
                  <BarChart
                    data={weeklyData}
                    accessibilityLayer
                    margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={52}
                      tickMargin={6}
                      tickFormatter={(v) => `₹${v}L`}
                      domain={[0, 'auto']}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          formatter={(value, name) => (
                            <div className="flex w-full items-center justify-between gap-4">
                              <span className="text-muted-foreground">
                                {name === 'forecast' ? 'Forecast' : 'Won'}
                              </span>
                              <span className="font-mono font-medium tabular-nums text-foreground">
                                ₹{value}L
                              </span>
                            </div>
                          )}
                        />
                      }
                    />
                    <Bar dataKey="forecast" fill="var(--color-forecast)" radius={2} />
                    <Bar dataKey="won" fill="var(--color-won)" radius={2} />
                    {paceLineLakh != null && (
                      <ReferenceLine
                        y={paceLineLakh}
                        stroke="var(--foreground)"
                        strokeDasharray="4 4"
                        label={{ value: 'Pace', position: 'insideTopRight', fontSize: 10 }}
                      />
                    )}
                  </BarChart>
                </ChartContainer>
                <p className="sr-only">
                  Weekly forecast versus won values in lakhs of rupees
                  {paceLineLakh != null
                    ? `, with target pace line at ₹${paceLineLakh}L`
                    : ''}
                  .
                </p>
                <table className="mt-2 w-full text-[11px] text-muted-foreground">
                  <caption className="sr-only">Weekly forecast and won</caption>
                  <thead>
                    <tr className="text-left">
                      <th className="py-1 font-medium">Week</th>
                      <th className="py-1 font-medium">Forecast</th>
                      <th className="py-1 font-medium">Won</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeklyData.map((w) => (
                      <tr key={w.label} className="border-t border-border">
                        <td className="py-1">{w.label}</td>
                        <td className="py-1 tabular-nums">{w.forecastLabel}</td>
                        <td className="py-1 tabular-nums">{w.wonLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Lower grid */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-4">
        <Card className="xl:col-span-1 border-indigo-200/70 dark:border-indigo-900/40">
          <SectionTitle
            title="Funnel"
            description="Cohort created in period"
            accentClass="bg-indigo-500"
          />
          <CardContent className="pt-3">
            {loading && <Skeleton className="h-40 w-full" />}
            {!loading && funnelData.every((f) => f.reached === 0) && (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No leads created in this period.
              </p>
            )}
            {!loading && funnelData.some((f) => f.reached > 0) && (
              <>
                <ChartContainer config={funnelChartConfig} className="aspect-[4/3] w-full">
                  <BarChart
                    data={funnelData}
                    layout="vertical"
                    accessibilityLayer
                    margin={{ top: 4, right: 36, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="stage"
                      width={108}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 10 }}
                      tickMargin={4}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="reached" fill="var(--color-reached)" radius={2}>
                      <LabelList
                        dataKey="conversion"
                        position="right"
                        formatter={(v) => (v == null || v === '' ? '' : `${v}%`)}
                        className="fill-muted-foreground text-[10px]"
                      />
                    </Bar>
                  </BarChart>
                </ChartContainer>
                <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                  {funnelData.map((f) => (
                    <li key={f.stage}>
                      {f.stage}: {f.reached}
                      {f.conversion != null ? ` (${f.conversion}% from prior)` : ''}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        {isAdmin && (
          <Card className="border-teal-200/70 dark:border-teal-900/40">
            <SectionTitle
              title="On-time follow-ups by consultant"
              description="Discipline for the period"
              accentClass="bg-teal-500"
            />
            <CardContent className="pt-3 space-y-3">
              {loading && <Skeleton className="h-32 w-full" />}
              {!loading && (data?.discipline.length ?? 0) === 0 && (
                <p className="text-xs text-muted-foreground py-6 text-center">No consultants.</p>
              )}
              {!loading &&
                data?.discipline.map((row) => (
                  <div key={row.userId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {row.name}
                        {row.onLeave ? (
                          <span className="ml-1 text-muted-foreground">(on leave)</span>
                        ) : null}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatPct(row.onTimePct)}
                      </span>
                    </div>
                    <ProgressBar value={row.onTimePct} barClass={kpiAccent.teal.bar} />
                    <p className="text-[10px] text-muted-foreground">
                      {row.overdueNow} overdue · {row.noNextStep} no next step · {row.openLeads}{' '}
                      open
                    </p>
                  </div>
                ))}
            </CardContent>
          </Card>
        )}

        <Card
          className={`${isAdmin ? '' : 'xl:col-span-1'} border-violet-200/70 dark:border-violet-900/40`}
        >
          <SectionTitle
            title="Sources and referrers"
            description="Created in period"
            accentClass="bg-violet-500"
          />
          <CardContent className="pt-3 overflow-x-auto">
            {loading && <Skeleton className="h-32 w-full" />}
            {!loading && data && (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="py-1.5 font-medium">Source</th>
                    <th className="py-1.5 font-medium">Leads</th>
                    <th className="py-1.5 font-medium">Signed</th>
                    <th className="py-1.5 font-medium">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-muted-foreground">
                        No data
                      </td>
                    </tr>
                  )}
                  {data.sources.map((s) => (
                    <tr key={s.source} className="border-b border-border/60">
                      <td className="py-1.5 font-medium text-foreground">{s.source}</td>
                      <td className="py-1.5 tabular-nums">{s.leads}</td>
                      <td className="py-1.5 tabular-nums">{s.converted}</td>
                      <td className="py-1.5 tabular-nums">{formatPct(s.conversionPct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!loading && data && data.referrers.length > 0 && (
              <div className="mt-4">
                <p className="text-[11px] font-medium text-foreground mb-1">Top referrers</p>
                <ul className="space-y-1 text-[11px] text-muted-foreground">
                  {data.referrers.slice(0, 5).map((r) => (
                    <li key={r.referredBy}>
                      {r.referredBy}: {r.leads} leads · {formatPct(r.conversionPct)} ·{' '}
                      {shortRupees(r.wonValuePaise)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-rose-200/70 dark:border-rose-900/40">
          <SectionTitle
            title="Lost reasons"
            description="Closed in period"
            accentClass="bg-rose-500"
          />
          <CardContent className="pt-3">
            {loading && <Skeleton className="h-32 w-full" />}
            {!loading && lostData.length === 0 && (
              <p className="text-xs text-muted-foreground py-6 text-center">No lost leads.</p>
            )}
            {!loading && lostData.length > 0 && (
              <>
                <ChartContainer config={lostChartConfig} className="aspect-[4/3] w-full">
                  <BarChart data={lostData} layout="vertical" accessibilityLayer>
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="reason"
                      width={90}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 10 }}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="count" fill="var(--color-count)" radius={2}>
                      {lostData.map((entry) => (
                        <Cell key={entry.reason} fill="var(--color-count)" />
                      ))}
                      <LabelList
                        dataKey="pct"
                        position="right"
                        formatter={(v) => `${v}%`}
                        className="fill-muted-foreground text-[10px]"
                      />
                    </Bar>
                  </BarChart>
                </ChartContainer>
                <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                  {lostData.map((r) => (
                    <li key={r.reason}>
                      {r.reason}: {r.count} ({r.pct}%)
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {!loading && data && (data.dataQuality.openNoFee > 0 || data.dataQuality.flags.length > 0) && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300/70 bg-amber-50/80 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100">
          <ShieldAlert className="size-3.5 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
          <p>
            Data quality:{' '}
            {data.dataQuality.openNoFee > 0 && (
              <>
                {data.dataQuality.openNoFee} open lead
                {data.dataQuality.openNoFee === 1 ? '' : 's'} with no fee
                {onOpenLeadsTab && (
                  <>
                    {' '}
                    —{' '}
                    <button
                      type="button"
                      className="underline underline-offset-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onOpenLeadsTab('all_open')}
                    >
                      open leads
                    </button>
                  </>
                )}
                {'. '}
              </>
            )}
            {data.dataQuality.flags.join(' · ')}
          </p>
        </div>
      )}
    </div>
  );
};
