import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { AppSettings, Holiday, LeadSourceItem, ClosedReasonItem } from '@shared/types';
import {
  Sliders,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Edit2,
  Save,
  RotateCcw,
  Eye,
  Percent,
  Check,
  X,
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NotificationSettingsPanel } from './NotificationSettingsScreen';
import { TargetsSettingsPanel } from './TargetsSettingsPanel';
import {
  ADMIN_SETTINGS_SECTIONS,
  canAccessSettingsSection,
  type SettingsSectionId,
} from '../navigation/sidebarNav';

export type SettingsTabId = SettingsSectionId;

function resolveSettingsTab(tab: string | undefined, isAdmin: boolean): SettingsTabId {
  if (!tab || tab === 'notifications' || tab === 'notification-settings') {
    return 'notifications';
  }
  if (!isAdmin) return 'notifications';
  if (tab === 'firm') return 'lead-rules';
  if ((ADMIN_SETTINGS_SECTIONS as readonly string[]).includes(tab)) {
    return tab as SettingsTabId;
  }
  return 'notifications';
}

interface SettingsScreenProps {
  /** Deep-link tab; `notification-settings` maps to My notifications. */
  initialTab?: string;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ initialTab }) => {
  const { currentUser, settings, updateSettings, resetSettings } = useApp();
  const isAdmin = currentUser.role === 'admin';

  // Local draft state for edits
  const [formData, setFormData] = useState<AppSettings>(settings);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTabId>(() =>
    resolveSettingsTab(initialTab, isAdmin)
  );

  // Holiday Add / Edit state
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [editingHolidayDate, setEditingHolidayDate] = useState('');
  const [editingHolidayName, setEditingHolidayName] = useState('');

  // Lead Source Add / Edit state
  const [newSourceName, setNewSourceName] = useState('');
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [editingSourceName, setEditingSourceName] = useState('');

  // Closed Reason Add / Edit state
  const [newReasonName, setNewReasonName] = useState('');
  const [editingReasonId, setEditingReasonId] = useState<string | null>(null);
  const [editingReasonName, setEditingReasonName] = useState('');

  // Sync draft when global settings load
  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  useEffect(() => {
    setActiveTab(resolveSettingsTab(initialTab, isAdmin));
  }, [initialTab, isAdmin]);

  // Consultants must stay on My notifications even if tab state is forced
  useEffect(() => {
    if (!isAdmin && activeTab !== 'notifications') {
      setActiveTab('notifications');
    }
  }, [isAdmin, activeTab]);

  const handleWorkingDayToggle = (dayIndex: number) => {
    if (!isAdmin) return;
    setFormData((prev) => {
      const exists = prev.workingDays.includes(dayIndex);
      const newDays = exists
        ? prev.workingDays.filter((d) => d !== dayIndex)
        : [...prev.workingDays, dayIndex].sort();
      return { ...prev, workingDays: newDays };
    });
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!newHolidayDate || !newHolidayName.trim()) return;

    const newHol: Holiday = {
      id: `hol-${crypto.randomUUID()}`,
      date: newHolidayDate,
      name: newHolidayName.trim(),
    };

    setFormData((prev) => ({
      ...prev,
      holidays: [...prev.holidays, newHol].sort((a, b) => a.date.localeCompare(b.date)),
    }));

    setNewHolidayDate('');
    setNewHolidayName('');
  };

  const handleStartEditHoliday = (hol: Holiday) => {
    setEditingHolidayId(hol.id);
    setEditingHolidayDate(hol.date);
    setEditingHolidayName(hol.name);
  };

  const handleSaveEditHoliday = () => {
    if (!isAdmin) return;
    if (!editingHolidayId || !editingHolidayDate || !editingHolidayName.trim()) return;

    setFormData((prev) => ({
      ...prev,
      holidays: prev.holidays.map((h) =>
        h.id === editingHolidayId
          ? { ...h, date: editingHolidayDate, name: editingHolidayName.trim() }
          : h
      ),
    }));

    setEditingHolidayId(null);
  };

  const handleDeleteHoliday = (id: string) => {
    if (!isAdmin) return;
    setFormData((prev) => ({
      ...prev,
      holidays: prev.holidays.filter((h) => h.id !== id),
    }));
  };

  // Lead source handlers
  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!newSourceName.trim()) return;
    const newSrc: LeadSourceItem = {
      id: `src-${crypto.randomUUID()}`,
      name: newSourceName.trim(),
      active: true,
    };
    setFormData((prev) => ({
      ...prev,
      leadSources: [...prev.leadSources, newSrc],
    }));
    setNewSourceName('');
  };

  const handleToggleSourceActive = (id: string) => {
    if (!isAdmin) return;
    setFormData((prev) => ({
      ...prev,
      leadSources: prev.leadSources.map((s) =>
        s.id === id ? { ...s, active: !s.active } : s
      ),
    }));
  };

  const handleSaveEditSource = (id: string) => {
    if (!isAdmin) return;
    if (!editingSourceName.trim()) return;
    setFormData((prev) => ({
      ...prev,
      leadSources: prev.leadSources.map((s) =>
        s.id === id ? { ...s, name: editingSourceName.trim() } : s
      ),
    }));
    setEditingSourceId(null);
  };

  // Closed reason handlers
  const handleAddClosedReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!newReasonName.trim()) return;
    const newReason: ClosedReasonItem = {
      id: `clr-${crypto.randomUUID()}`,
      name: newReasonName.trim(),
      active: true,
    };
    setFormData((prev) => ({
      ...prev,
      closedReasons: [...prev.closedReasons, newReason],
    }));
    setNewReasonName('');
  };

  const handleToggleReasonActive = (id: string) => {
    if (!isAdmin) return;
    setFormData((prev) => ({
      ...prev,
      closedReasons: prev.closedReasons.map((r) =>
        r.id === id ? { ...r, active: !r.active } : r
      ),
    }));
  };

  const handleSaveEditReason = (id: string) => {
    if (!isAdmin) return;
    if (!editingReasonName.trim()) return;
    setFormData((prev) => ({
      ...prev,
      closedReasons: prev.closedReasons.map((r) =>
        r.id === id ? { ...r, name: editingReasonName.trim() } : r
      ),
    }));
    setEditingReasonId(null);
  };

  const handleSaveAll = async () => {
    if (!isAdmin) return;
    setIsSaving(true);
    try {
      await updateSettings(formData);
      setSaveSuccessMsg('Settings updated successfully and logged in Audit Trail.');
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Failed to update settings:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetToDefaults = async () => {
    if (!isAdmin) return;
    if (window.confirm('Reset all firm configuration settings to factory default values?')) {
      const reset = await resetSettings();
      setFormData(reset);
      setSaveSuccessMsg('Settings reset to default values and logged.');
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    }
  };

  const adminToolbar = isAdmin ? (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Sliders className="w-4 h-4 text-amber-600 shrink-0" />
        <span>Firm configuration — changes are audited.</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleResetToDefaults}
          className="px-3 py-2 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1.5 border border-slate-300"
          title="Reset to default settings"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Defaults</span>
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={handleSaveAll}
          className="px-4 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white text-xs font-bold rounded-lg shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>
    </div>
  ) : null;

  const DAYS_OF_WEEK = [
    { label: 'Monday', value: 1 },
    { label: 'Tuesday', value: 2 },
    { label: 'Wednesday', value: 3 },
    { label: 'Thursday', value: 4 },
    { label: 'Friday', value: 5 },
    { label: 'Saturday', value: 6 },
    { label: 'Sunday', value: 0 },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-12 animate-in fade-in duration-200">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Your notification preferences
          {isAdmin ? ', plus firm-wide rules for partners.' : '.'}
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (!canAccessSettingsSection(currentUser.role, value)) {
            setActiveTab('notifications');
            return;
          }
          setActiveTab(resolveSettingsTab(value, isAdmin));
        }}
        className="gap-4"
      >
        <TabsList
          variant="line"
          className="h-auto w-full flex-wrap justify-start rounded-none border-b border-border bg-transparent p-0"
        >
          <TabsTrigger value="notifications" className="px-3 py-2 text-xs">
            My notifications
          </TabsTrigger>
          {isAdmin && (
            <>
              <TabsTrigger value="lead-rules" className="px-3 py-2 text-xs">
                Lead rules
              </TabsTrigger>
              <TabsTrigger value="reminders" className="px-3 py-2 text-xs">
                Reminders and escalation
              </TabsTrigger>
              <TabsTrigger value="calendar" className="px-3 py-2 text-xs">
                Working days and holidays
              </TabsTrigger>
              <TabsTrigger value="lists" className="px-3 py-2 text-xs">
                Lists
              </TabsTrigger>
              <TabsTrigger value="visibility" className="px-3 py-2 text-xs">
                Visibility
              </TabsTrigger>
              <TabsTrigger value="targets" className="px-3 py-2 text-xs">
                Targets
              </TabsTrigger>
            </>
          )}
        </TabsList>

        <TabsContent value="notifications" className="mt-0 outline-none">
          <NotificationSettingsPanel />
        </TabsContent>

        {isAdmin && (
          <TabsContent value="lead-rules" className="mt-0 space-y-6 outline-none">
      {adminToolbar}
      {saveSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-lg text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{saveSuccessMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* SECTION 1: STALE LEAD LIMITS */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Clock className="w-4 h-4 text-rose-600" />
            <h2 className="text-sm font-bold text-slate-900">1. Stale Lead Inactivity Limits (Days)</h2>
          </div>
          <p className="text-xs text-slate-500">
            Number of days without notes, follow-up completions, or consultations before an open lead is flagged as stale. Generates an alert to the owner.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-rose-800 mb-1">Hot Leads</label>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={formData.staleLimits.Hot}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      staleLimits: { ...prev.staleLimits, Hot: Number(e.target.value) || 1 },
                    }))
                  }
                  className="w-full text-xs p-2 border border-slate-300 rounded bg-white font-bold text-slate-800 focus:ring-1 focus:ring-amber-500"
                />
                <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">days</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-amber-800 mb-1">Warm Leads</label>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={formData.staleLimits.Warm}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      staleLimits: { ...prev.staleLimits, Warm: Number(e.target.value) || 1 },
                    }))
                  }
                  className="w-full text-xs p-2 border border-slate-300 rounded bg-white font-bold text-slate-800 focus:ring-1 focus:ring-amber-500"
                />
                <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">days</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-blue-800 mb-1">Cold Leads</label>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={formData.staleLimits.Cold}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      staleLimits: { ...prev.staleLimits, Cold: Number(e.target.value) || 1 },
                    }))
                  }
                  className="w-full text-xs p-2 border border-slate-300 rounded bg-white font-bold text-slate-800 focus:ring-1 focus:ring-amber-500"
                />
                <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">days</span>
              </div>
            </div>
          </div>
        </div>

        {/* PRIORITY PROBABILITIES (with Lead rules) */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
            <Percent className="w-4 h-4 text-amber-600" />
            <h3 className="text-xs font-bold text-slate-900">Priority Probabilities</h3>
          </div>
          <p className="text-[11px] text-slate-500">
            Conversion estimation probabilities used for weighted pipeline valuation.
          </p>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-rose-700">Hot Priority:</label>
              <div className="relative w-24">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={formData.priorityProbabilities.Hot}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      priorityProbabilities: {
                        ...prev.priorityProbabilities,
                        Hot: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="w-full text-xs p-1.5 border border-slate-300 rounded text-right pr-6 font-bold"
                />
                <span className="absolute right-2 top-1.5 text-xs text-slate-400">%</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-amber-700">Warm Priority:</label>
              <div className="relative w-24">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={formData.priorityProbabilities.Warm}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      priorityProbabilities: {
                        ...prev.priorityProbabilities,
                        Warm: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="w-full text-xs p-1.5 border border-slate-300 rounded text-right pr-6 font-bold"
                />
                <span className="absolute right-2 top-1.5 text-xs text-slate-400">%</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-blue-700">Cold Priority:</label>
              <div className="relative w-24">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={formData.priorityProbabilities.Cold}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      priorityProbabilities: {
                        ...prev.priorityProbabilities,
                        Cold: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="w-full text-xs p-1.5 border border-slate-300 rounded text-right pr-6 font-bold"
                />
                <span className="absolute right-2 top-1.5 text-xs text-slate-400">%</span>
              </div>
            </div>
          </div>
        </div>

        {/* First response SLA */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-3 md:col-span-2">
          <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
            <Clock className="w-4 h-4 text-sky-600" />
            <h3 className="text-xs font-bold text-slate-900">First response limit</h3>
          </div>
          <p className="text-[11px] text-slate-500">
            Hours allowed after lead creation before the first follow-up response is considered late
            (default 4). Priority probabilities stay Hot 70 / Warm 40 / Cold 10 unless you change them
            above.
          </p>
          <div className="flex items-center gap-3 max-w-xs">
            <label className="text-xs font-semibold text-slate-700 shrink-0">Limit (hours)</label>
            <input
              type="number"
              min={1}
              max={168}
              value={formData.firstResponseLimitHours ?? 4}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  firstResponseLimitHours: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="w-24 text-xs p-2 border border-slate-300 rounded bg-white font-bold text-slate-800 focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </div>
      </div>
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="reminders" className="mt-0 space-y-6 outline-none">
      {adminToolbar}
      {saveSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-lg text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{saveSuccessMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* SECTION 2: ESCALATION DAYS */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">2. Overdue Escalation Thresholds</h2>
          </div>
          <p className="text-xs text-slate-500">
            Escalation engine counts <strong>working days only</strong> (skips non-working days &amp; holidays). Assignee gets reminded every day; owner and partners are added when thresholds are crossed.
          </p>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <label className="text-xs text-slate-700">Assignee Daily Overdue Reminder starts after:</label>
              <div className="relative w-28 shrink-0">
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={formData.escalationDays.assigneeReminderDays}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      escalationDays: {
                        ...prev.escalationDays,
                        assigneeReminderDays: Number(e.target.value) || 1,
                      },
                    }))
                  }
                  className="w-full text-xs p-1.5 border border-slate-300 rounded text-right pr-10 font-bold"
                />
                <span className="absolute right-2 top-1.5 text-[10px] text-slate-400">work day</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label className="text-xs text-slate-700 font-medium">
                Lead Owner Escalation added at:
              </label>
              <div className="relative w-28 shrink-0">
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={formData.escalationDays.ownerEscalationDays}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      escalationDays: {
                        ...prev.escalationDays,
                        ownerEscalationDays: Number(e.target.value) || 3,
                      },
                    }))
                  }
                  className="w-full text-xs p-1.5 border border-slate-300 rounded text-right pr-10 font-bold text-amber-700"
                />
                <span className="absolute right-2 top-1.5 text-[10px] text-slate-400">work days</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label className="text-xs text-slate-700 font-bold text-rose-700">
                All Admins / Partner Escalation added at:
              </label>
              <div className="relative w-28 shrink-0">
                <input
                  type="number"
                  min={3}
                  max={30}
                  value={formData.escalationDays.adminEscalationDays}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      escalationDays: {
                        ...prev.escalationDays,
                        adminEscalationDays: Number(e.target.value) || 7,
                      },
                    }))
                  }
                  className="w-full text-xs p-1.5 border border-slate-300 rounded text-right pr-10 font-bold text-rose-700"
                />
                <span className="absolute right-2 top-1.5 text-[10px] text-slate-400">work days</span>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 4: REMINDER TIMES */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Clock className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">4. Scheduled Automation Times</h2>
          </div>
          <p className="text-xs text-slate-500">
            Set default times for morning reminders and new scheduled follow-up actions (IST). Non-urgent reminders wait during quiet hours. Escalations still go out.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Morning Digest Time
              </label>
              <input
                type="time"
                value={formData.reminderTimes.morningDigestTime}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reminderTimes: {
                      ...prev.reminderTimes,
                      morningDigestTime: e.target.value,
                    },
                  }))
                }
                className="w-full text-xs p-2 border border-slate-300 rounded bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Follow-up Time
              </label>
              <input
                type="time"
                value={formData.reminderTimes.defaultFollowUpTime}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reminderTimes: {
                      ...prev.reminderTimes,
                      defaultFollowUpTime: e.target.value,
                    },
                  }))
                }
                className="w-full text-xs p-2 border border-slate-300 rounded bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Meeting reminder (minutes before)
              </label>
              <input
                type="number"
                min={5}
                value={formData.reminderTimes.meetingReminderMinutes ?? 60}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reminderTimes: {
                      ...prev.reminderTimes,
                      meetingReminderMinutes: Number(e.target.value) || 60,
                    },
                  }))
                }
                className="w-full text-xs p-2 border border-slate-300 rounded bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quiet hours start
              </label>
              <input
                type="time"
                value={formData.reminderTimes.quietHoursStart || '20:00'}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reminderTimes: {
                      ...prev.reminderTimes,
                      quietHoursStart: e.target.value,
                    },
                  }))
                }
                className="w-full text-xs p-2 border border-slate-300 rounded bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quiet hours end
              </label>
              <input
                type="time"
                value={formData.reminderTimes.quietHoursEnd || '08:00'}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reminderTimes: {
                      ...prev.reminderTimes,
                      quietHoursEnd: e.target.value,
                    },
                  }))
                }
                className="w-full text-xs p-2 border border-slate-300 rounded bg-white"
              />
            </div>
          </div>
        </div>

      </div>
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="calendar" className="mt-0 space-y-6 outline-none">
      {adminToolbar}
      {saveSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-lg text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{saveSuccessMsg}</span>
        </div>
      )}

      {/* SECTION 3: WORKING DAYS & HOLIDAY LIST */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <Calendar className="w-4 h-4 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">3. Working Days &amp; Public Holiday Calendar</h2>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-800 mb-2">
            Firm Working Days (Check active working days):
          </label>
          <div className="flex flex-wrap gap-2">
            {DAYS_OF_WEEK.map((day) => {
              const isChecked = formData.workingDays.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => handleWorkingDayToggle(day.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer flex items-center gap-1.5 ${
                    isChecked
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[10px] font-bold border border-current">
                    {isChecked ? '?' : ''}
                  </span>
                  <span>{day.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            Follow-up scheduling prompts a move when dates land on unchecked days (e.g. Sunday).
          </p>
        </div>

        <div className="pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-slate-800">Firm Holiday List:</label>
            <span className="text-[11px] text-slate-500">{formData.holidays.length} configured</span>
          </div>

          {/* Add Holiday Form */}
          <form onSubmit={handleAddHoliday} className="flex flex-wrap sm:flex-nowrap gap-2 mb-3">
            <input
              type="date"
              required
              value={newHolidayDate}
              onChange={(e) => setNewHolidayDate(e.target.value)}
              className="text-xs p-2 border border-slate-300 rounded bg-white w-full sm:w-44"
            />
            <input
              type="text"
              required
              placeholder="Holiday name (e.g. Diwali / Deepavali)"
              value={newHolidayName}
              onChange={(e) => setNewHolidayName(e.target.value)}
              className="text-xs p-2 border border-slate-300 rounded bg-white flex-1"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded transition cursor-pointer flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Holiday</span>
            </button>
          </form>

          {/* Holiday Table / List */}
          <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
            {formData.holidays.map((hol) => {
              const isEditing = editingHolidayId === hol.id;
              return (
                <div key={hol.id} className="p-2.5 flex items-center justify-between gap-2 hover:bg-slate-50">
                  {isEditing ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="date"
                        value={editingHolidayDate}
                        onChange={(e) => setEditingHolidayDate(e.target.value)}
                        className="text-xs p-1 border border-slate-300 rounded w-36"
                      />
                      <input
                        type="text"
                        value={editingHolidayName}
                        onChange={(e) => setEditingHolidayName(e.target.value)}
                        className="text-xs p-1 border border-slate-300 rounded flex-1"
                      />
                      <button
                        type="button"
                        onClick={handleSaveEditHoliday}
                        className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                        title="Save"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingHolidayId(null)}
                        className="p-1 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-slate-800">{hol.date}</span>
                        <span className="text-slate-600">{hol.name}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEditHoliday(hol)}
                          className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded cursor-pointer"
                          title="Edit Holiday"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(hol.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          title="Delete Holiday"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="lists" className="mt-0 space-y-6 outline-none">
      {adminToolbar}
      {saveSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-lg text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{saveSuccessMsg}</span>
        </div>
      )}

      {/* SECTION 5: LEAD SOURCES & CLOSED REASONS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* LEAD SOURCES */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold text-slate-900">Lead Sources</h3>
            <span className="text-[10px] text-slate-400">Add / Rename / Deactivate</span>
          </div>

          <form onSubmit={handleAddSource} className="flex gap-1.5">
            <input
              type="text"
              placeholder="New source..."
              value={newSourceName}
              onChange={(e) => setNewSourceName(e.target.value)}
              className="text-xs p-1.5 border border-slate-300 rounded flex-1"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded"
            >
              Add
            </button>
          </form>

          <div className="max-h-48 overflow-y-auto space-y-1 divide-y divide-slate-100">
            {formData.leadSources.map((src) => {
              const isEditing = editingSourceId === src.id;
              return (
                <div key={src.id} className="pt-1.5 flex items-center justify-between text-xs gap-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1 flex-1">
                      <input
                        type="text"
                        value={editingSourceName}
                        onChange={(e) => setEditingSourceName(e.target.value)}
                        className="text-xs p-1 border border-slate-300 rounded flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEditSource(src.id)}
                        className="text-emerald-600 p-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSourceId(null)}
                        className="text-slate-400 p-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className={src.active ? 'text-slate-800' : 'text-slate-400 line-through'}>
                        {src.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSourceId(src.id);
                            setEditingSourceName(src.name);
                          }}
                          className="text-slate-400 hover:text-amber-600 p-1"
                          title="Rename"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSourceActive(src.id)}
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            src.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {src.active ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* CLOSED REASONS */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold text-slate-900">Closed Reasons</h3>
            <span className="text-[10px] text-slate-400">Add / Rename / Deactivate</span>
          </div>

          <form onSubmit={handleAddClosedReason} className="flex gap-1.5">
            <input
              type="text"
              placeholder="New closed reason..."
              value={newReasonName}
              onChange={(e) => setNewReasonName(e.target.value)}
              className="text-xs p-1.5 border border-slate-300 rounded flex-1"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded"
            >
              Add
            </button>
          </form>

          <div className="max-h-48 overflow-y-auto space-y-1 divide-y divide-slate-100">
            {formData.closedReasons.map((clr) => {
              const isEditing = editingReasonId === clr.id;
              return (
                <div key={clr.id} className="pt-1.5 flex items-center justify-between text-xs gap-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1 flex-1">
                      <input
                        type="text"
                        value={editingReasonName}
                        onChange={(e) => setEditingReasonName(e.target.value)}
                        className="text-xs p-1 border border-slate-300 rounded flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEditReason(clr.id)}
                        className="text-emerald-600 p-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingReasonId(null)}
                        className="text-slate-400 p-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className={clr.active ? 'text-slate-800' : 'text-slate-400 line-through'}>
                        {clr.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReasonId(clr.id);
                            setEditingReasonName(clr.name);
                          }}
                          className="text-slate-400 hover:text-amber-600 p-1"
                          title="Rename"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleReasonActive(clr.id)}
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            clr.active
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {clr.active ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="visibility" className="mt-0 space-y-6 outline-none">
      {adminToolbar}
      {saveSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-lg text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{saveSuccessMsg}</span>
        </div>
      )}

        {/* SECTION 6: VISIBILITY & PERMISSIONS */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Eye className="w-4 h-4 text-purple-600" />
            <h2 className="text-sm font-bold text-slate-900">6. Consultant Visibility &amp; Access</h2>
          </div>
          <p className="text-xs text-slate-500">
            Control whether consultants can view leads owned by other consultants in the CA firm.
          </p>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <input
                type="radio"
                name="consultantVisibility"
                checked={formData.visibility.consultantsCanViewOtherLeads === true}
                onChange={() =>
                  setFormData((prev) => ({
                    ...prev,
                    visibility: { consultantsCanViewOtherLeads: true },
                  }))
                }
                className="mt-0.5 text-amber-600 focus:ring-amber-500"
              />
              <div className="text-xs">
                <span className="font-bold text-slate-800">Yes — Firm-wide Transparency</span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Consultants can view all leads across the firm. Leads owned by another consultant are strictly <strong>read-only</strong>.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <input
                type="radio"
                name="consultantVisibility"
                checked={formData.visibility.consultantsCanViewOtherLeads === false}
                onChange={() =>
                  setFormData((prev) => ({
                    ...prev,
                    visibility: { consultantsCanViewOtherLeads: false },
                  }))
                }
                className="mt-0.5 text-amber-600 focus:ring-amber-500"
              />
              <div className="text-xs">
                <span className="font-bold text-slate-800">No — Isolated Consultant Pipeline</span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Consultants can only view leads that they own or are assigned to follow up.
                </p>
              </div>
            </label>
          </div>
        </div>
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="targets" className="mt-0 space-y-6 outline-none">
            <TargetsSettingsPanel />
          </TabsContent>
        )}

      </Tabs>
    </div>
  );
};
