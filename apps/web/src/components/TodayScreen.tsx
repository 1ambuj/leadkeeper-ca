import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { FollowUp, Lead } from '@shared/types';
import {
  Phone,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
  MoreVertical,
  Plus,
  Building,
  User,
  Filter,
} from 'lucide-react';
import { buildClientWhatsAppMessage, checkNoNextStep, buildFollowUpExportRows } from '@shared/domain';
import { downloadTable } from '../services/spreadsheetService';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getDaysDifference, formatISTDateOnly, isUserOnLeave } from '@shared/utils/dateUtils';
import { OnLeaveBadge, userSelectLabel } from './OnLeaveBadge';
import { PriorityLabel } from './PriorityLabel';

interface TodayScreenProps {
  onOpenCompleteModal: (followUp: FollowUp, lead: Lead) => void;
  onOpenScheduleModal: (lead: Lead) => void;
  onSelectLead: (leadId: string) => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  onOpenCompleteModal,
  onOpenScheduleModal,
  onSelectLead,
}) => {
  const {
    currentUser,
    users,
    visibleLeads: leads,
    followUps,
    notes,
    simulatedDate,
    snoozeFollowUp,
    overdueCount,
    dueTodayCount,
    noNextStepCount,
    staleCount,
    logExport,
  } = useApp();

  const [filterAssignee, setFilterAssignee] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Calculate users currently on leave for whom currentUser is backup
  const coveringForUsers = useMemo(() => {
    return users.filter(
      (u) => u.backupUserId === currentUser.id && isUserOnLeave(u, simulatedDate)
    );
  }, [users, currentUser, simulatedDate]);

  const coveringForUserIds = useMemo(() => {
    return new Set(coveringForUsers.map((u) => u.id));
  }, [coveringForUsers]);

  // Leads with NO NEXT STEP (Critical safety net - Rule GR-01)
  const leadsWithNoNextStep = useMemo(() => {
    return leads.filter((lead) => {
      if (currentUser.role !== 'admin') {
        const isOwnedByMe = lead.ownerId === currentUser.id;
        const isCovering = coveringForUserIds.has(lead.ownerId);
        if (!isOwnedByMe && !isCovering) return false;
      }
      return checkNoNextStep(lead, followUps);
    });
  }, [leads, followUps, currentUser, coveringForUserIds]);

  // Relevant pending follow-ups for the current user / admin (including backup coverage)
  const relevantFollowUps = useMemo(() => {
    return followUps.filter((f) => {
      if (f.status !== 'Pending') return false;
      const lead = leads.find((l) => l.id === f.leadId);
      if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') return false;

      // Filter by role
      if (currentUser.role !== 'admin') {
        // Consultant sees their assigned follow-ups OR their owned leads' follow-ups
        // OR items for colleagues they are covering for while on leave
        const isAssignedToMe = f.assignedToId === currentUser.id;
        const isOwnedByMe = lead.ownerId === currentUser.id;
        const isCovering = coveringForUserIds.has(f.assignedToId) || coveringForUserIds.has(lead.ownerId);

        if (!isAssignedToMe && !isOwnedByMe && !isCovering) return false;
      } else {
        // Admin: respect assignee filter if set
        if (filterAssignee !== 'all' && f.assignedToId !== filterAssignee) return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesClient = lead.companyName.toLowerCase().includes(q) || lead.contactPerson.toLowerCase().includes(q);
        const matchesPurpose = f.purpose.toLowerCase().includes(q);
        const matchesMobile = lead.mobile.includes(q);
        if (!matchesClient && !matchesPurpose && !matchesMobile) return false;
      }

      return true;
    });
  }, [followUps, leads, currentUser, filterAssignee, searchQuery, coveringForUserIds]);

  // Compute 7 days ahead for "This Week"
  const weekAheadDate = useMemo(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }, [simulatedDate]);

  const coveringGroups = useMemo(() => {
    return coveringForUsers
      .map((person) => ({
        person,
        items: relevantFollowUps.filter((followUp) => {
          if (followUp.assignedToId === currentUser.id) return false;
          const lead = leads.find((item) => item.id === followUp.leadId);
          if (!lead) return false;
          if (followUp.assignedToId === person.id) return true;
          const assigneeIsAlsoCovered = coveringForUsers.some((other) => other.id === followUp.assignedToId);
          return lead.ownerId === person.id && !assigneeIsAlsoCovered;
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [coveringForUsers, relevantFollowUps, currentUser.id, leads]);

  const coveredFollowUpIds = useMemo(() => {
    return new Set(coveringGroups.flatMap((group) => group.items.map((item) => item.id)));
  }, [coveringGroups]);

  const ownFollowUps = useMemo(() => {
    return relevantFollowUps.filter((followUp) => !coveredFollowUpIds.has(followUp.id));
  }, [relevantFollowUps, coveredFollowUpIds]);

  // Categorize the signed-in user's own follow-ups. Covered work is a separate group.
  const overdueFollowUps = useMemo(() => {
    return ownFollowUps
      .filter((f) => f.dueDate < simulatedDate)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [ownFollowUps, simulatedDate]);

  const dueTodayFollowUps = useMemo(() => {
    return ownFollowUps
      .filter((f) => f.dueDate === simulatedDate)
      .sort((a, b) => (a.dueTime || '10:00').localeCompare(b.dueTime || '10:00'));
  }, [ownFollowUps, simulatedDate]);

  const thisWeekFollowUps = useMemo(() => {
    return ownFollowUps
      .filter((f) => f.dueDate > simulatedDate && f.dueDate <= weekAheadDate)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [ownFollowUps, simulatedDate, weekAheadDate]);

  // Helper to calculate days overdue
  const getDaysOverdue = (dueDate: string) => {
    const diff = getDaysDifference(simulatedDate, dueDate);
    return diff > 0 ? diff : 1;
  };

  const getLeadById = (id: string): Lead | undefined => {
    return leads.find((l) => l.id === id);
  };

  const getLastNote = (leadId: string) => {
    const leadNotes = notes
      .filter((n) => n.leadId === leadId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return leadNotes[0];
  };

  const renderFollowUpCard = (f: FollowUp, isOverdue = false) => {
    const lead = getLeadById(f.leadId);
    if (!lead) return null;

    const lastNote = getLastNote(lead.id);
    const daysOverdue = isOverdue ? getDaysOverdue(f.dueDate) : 0;
    const assignee = users.find((u) => u.id === f.assignedToId);
    const owner = users.find((u) => u.id === lead.ownerId);
    const isAssignedToOther = f.assignedToId !== lead.ownerId;

    // Escalation state
    const isOwnerEscalated = daysOverdue >= 3 && daysOverdue < 7;
    const isPartnerEscalated = daysOverdue >= 7;

    const whatsappMessage = encodeURIComponent(
      buildClientWhatsAppMessage({
        contactPerson: lead.contactPerson,
        consultantShortName: currentUser.shortName,
        serviceHint: lead.services[0],
        purpose: f.purpose,
      })
    );

    return (
      <div
        key={f.id}
        className={`bg-white rounded-lg shadow-sm border transition hover:shadow-md ${
          isOverdue
            ? isPartnerEscalated
              ? 'border-red-500 bg-red-50/20'
              : 'border-rose-300'
            : 'border-slate-200'
        }`}
      >
        <div className="p-3.5 sm:p-4">
          {/* Header row: Company & Badges */}
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => onSelectLead(lead.id)}
                  className="font-bold text-slate-900 text-sm sm:text-base hover:text-amber-700 text-left transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Building className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{lead.companyName}</span>
                </button>

                {/* Priority Badge */}
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    lead.priority === 'Hot'
                      ? 'bg-rose-100 text-rose-700 border border-rose-200'
                      : lead.priority === 'Warm'
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                  }`}
                >
                  <PriorityLabel priority={lead.priority} />
                </span>

                {/* Status Badge */}
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {lead.status}
                </span>
                {!isAssignedToOther && <OnLeaveBadge user={assignee} date={simulatedDate} />}

                {/* Covering for colleague badge */}
                {(coveringForUserIds.has(f.assignedToId) || (coveringForUserIds.has(lead.ownerId) && f.assignedToId !== currentUser.id)) && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 border border-amber-300">
                    Covering for {coveringForUserIds.has(f.assignedToId) ? (assignee?.shortName || assignee?.name) : (owner?.shortName || owner?.name)}
                  </span>
                )}

                {/* Overdue Badge */}
                {isOverdue && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      isPartnerEscalated
                        ? 'bg-red-600 text-white animate-pulse'
                        : isOwnerEscalated
                        ? 'bg-orange-600 text-white'
                        : 'bg-rose-100 text-rose-800 border border-rose-300'
                    }`}
                  >
                    <AlertCircle className="w-3 h-3" />
                    {daysOverdue}d overdue
                    {isPartnerEscalated && ' — Partner Escalated'}
                    {!isPartnerEscalated && isOwnerEscalated && ' — Owner Alerted'}
                  </span>
                )}
              </div>

              {/* Subtitle: Contact Person, City, Services */}
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-1 flex-wrap">
                <span className="flex items-center gap-1 text-slate-700 font-medium">
                  <User className="w-3 h-3 text-slate-400" />
                  {lead.contactPerson}
                </span>
                <span>·</span>
                <span>{lead.city}</span>
                <span>·</span>
                <span className="text-slate-600 font-medium">{lead.services.slice(0, 2).join(', ')}</span>
              </div>
            </div>

            {/* Time / Due Date */}
            <div className="text-right shrink-0">
              <span className="text-xs font-semibold text-slate-700 block">
                {f.dueTime || '10:00'}
              </span>
              <span className="text-[11px] text-slate-400 block">
                {f.dueDate === simulatedDate ? 'Today' : f.dueDate}
              </span>
            </div>
          </div>

          {/* Follow-up Purpose Callout */}
          <div className="bg-slate-50 rounded-md p-2.5 mb-2.5 border border-slate-100 flex items-start gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200 shrink-0">
              {f.type}
            </span>
            <div className="text-xs text-slate-800 font-medium leading-relaxed">
              {f.purpose}
            </div>
          </div>

          {/* Assigner badge if assigned to someone else */}
          {isAssignedToOther && (
            <div className="text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded mb-2 border border-amber-200/60 flex items-center justify-between">
              <span className="flex items-center gap-1.5 flex-wrap">
                <span><strong>Assigned to:</strong> {assignee?.name}</span>
                <OnLeaveBadge user={assignee} date={simulatedDate} />
              </span>
              <span className="text-amber-700 flex items-center gap-1.5 flex-wrap">
                <span>Lead Owner: {owner?.name}</span>
                <OnLeaveBadge user={owner} date={simulatedDate} />
              </span>
            </div>
          )}

          {/* Last Note Preview */}
          {lastNote ? (
            <div className="text-[11px] text-slate-500 bg-slate-50/50 p-2 rounded mb-3 border-l-2 border-slate-300">
              <span className="font-semibold text-slate-600">{lastNote.authorName}:</span> {lastNote.content}
            </div>
          ) : (
            <div className="text-[11px] text-slate-400 italic mb-3">No notes logged yet.</div>
          )}

          {/* Action Buttons Row: Call (blue), WhatsApp (green), Complete (primary) */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
            <div className="flex items-center gap-1.5">
              {/* Call ? sky/blue so it does not clash with WhatsApp green */}
              <a
                href={`tel:+91${lead.mobile}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 transition"
                title={`Call ${lead.contactPerson} (${lead.mobile})`}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call ({lead.mobile.slice(-4)})</span>
              </a>

              {/* WhatsApp ? brand green */}
              <a
                href={`https://wa.me/91${lead.mobile}?text=${whatsappMessage}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition"
                title="Send WhatsApp Message"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>

            <div className="flex items-center gap-2">
              {/* Quick Snooze +1 Day */}
              <button
                onClick={() => {
                  const res = snoozeFollowUp(f.id, 1);
                  if (!res.success && res.error) {
                    alert(res.error);
                  }
                }}
                className="px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground bg-secondary hover:bg-muted rounded-md border border-border transition cursor-pointer"
                title={`Postpone by 1 day (Snoozed ${f.snoozeCount} time${f.snoozeCount === 1 ? '' : 's'})`}
              >
                +1d
              </button>

              {/* Complete ? shadcn primary (dark) so it stands out on amber cards */}
              <button
                onClick={() => onOpenCompleteModal(f, lead)}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Complete</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* ACTIVE LEAVE COVERAGE BANNER */}
      {coveringForUsers.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3.5 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping shrink-0"></span>
            <span>
              <strong>Active Leave Coverage:</strong> You are currently covering for{' '}
              <strong>{coveringForUsers.map((u) => u.name).join(', ')}</strong>. Their follow-up reminders and escalations are included in your queue below.
            </span>
          </div>
          <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-2 py-0.5 rounded-full uppercase shrink-0">
            Backup Duty
          </span>
        </div>
      )}

      {/* TOP SUMMARY STAT COUNTERS */}
      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const rows = buildFollowUpExportRows(relevantFollowUps, leads, users);
            downloadTable('follow-ups.xlsx', 'Follow-ups', rows);
            logExport('follow-ups', Math.max(rows.length - 1, 0));
          }}
        >
          Export follow-ups
        </Button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Overdue Counter */}
        <div className={`p-4 rounded-xl border shadow-sm transition ${
          overdueCount > 0 ? 'bg-rose-50 border-rose-300 text-rose-950' : 'bg-white border-slate-200 text-slate-800'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-700">Overdue Follow-ups</span>
            <AlertCircle className={`w-5 h-5 ${overdueCount > 0 ? 'text-rose-600 animate-pulse' : 'text-slate-400'}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-rose-600">{overdueCount}</span>
            <span className="text-xs text-rose-700 font-medium">needs immediate attention</span>
          </div>
        </div>

        {/* Due Today Counter */}
        <div className="p-4 rounded-xl border bg-white border-slate-200 shadow-sm text-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700">Due Today</span>
            <Calendar className="w-5 h-5 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-amber-600">{dueTodayCount}</span>
            <span className="text-xs text-slate-500 font-medium">scheduled for today</span>
          </div>
        </div>

        {/* Safety Net: No Next Step Counter */}
        <div className={`p-4 rounded-xl border shadow-sm transition ${
          noNextStepCount > 0
            ? 'bg-red-50 border-red-400 text-red-950 ring-2 ring-red-400/30'
            : 'bg-white border-slate-200 text-slate-800'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-red-700">No next step</span>
            <ShieldAlert className={`w-5 h-5 ${noNextStepCount > 0 ? 'text-red-600 animate-bounce' : 'text-emerald-500'}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-red-600">{noNextStepCount}</span>
            <span className="text-xs text-red-700 font-medium">
              {noNextStepCount > 0 ? 'Rule violation!' : 'All leads safe'}
            </span>
          </div>
        </div>

        {/* Stale Leads Counter */}
        <div className="p-4 rounded-xl border bg-white border-slate-200 shadow-sm text-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Stale Leads</span>
            <Clock className="w-5 h-5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-700">{staleCount}</span>
            <span className="text-xs text-slate-500 font-medium">inactive beyond SLA</span>
          </div>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-sm flex-wrap">
        <div className="flex-1 min-w-[200px]">
          <input
            type="text"
            placeholder="Search by client name, mobile or purpose..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>

        {currentUser.role === 'admin' && (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Filter className="size-3.5" /> Consultant
            </span>
            <Select value={filterAssignee} onValueChange={setFilterAssignee}>
              <SelectTrigger size="sm" className="min-w-[11rem]">
                <SelectValue placeholder="All consultants" />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="all">All consultants</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {userSelectLabel(u, simulatedDate, ` (${u.shortName})`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* CRITICAL SAFETY NET ALERT BLOCK: Leads with No Next Step */}
      {leadsWithNoNextStep.length > 0 && (
        <div className="bg-red-50 border-2 border-red-500 rounded-xl p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-red-600 text-white rounded-lg shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-red-950 text-sm">
                  SAFETY NET TRIGGERED: {leadsWithNoNextStep.length} Open Lead{leadsWithNoNextStep.length > 1 ? 's have' : ' has'} No Pending Follow-up
                </h3>
                <span className="text-[11px] bg-red-200 text-red-900 font-bold px-2 py-0.5 rounded">
                  Every lead needs a next step
                </span>
              </div>
              <p className="text-xs text-red-800 mt-1 mb-3">
                Under firm policy, no open lead can sit without a scheduled next step. Leads without next steps will be forgotten!
              </p>

              <div className="space-y-2">
                {leadsWithNoNextStep.map((lead) => (
                  <div
                    key={lead.id}
                    className="bg-white p-3 rounded-lg border border-red-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900 text-xs sm:text-sm">
                        {lead.companyName} ({lead.contactPerson})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Owner: {users.find((u) => u.id === lead.ownerId)?.name} — Priority: {lead.priority} — Status: {lead.status}
                      </div>
                    </div>
                    <button
                      onClick={() => onOpenScheduleModal(lead)}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold transition flex items-center gap-1 shadow-sm cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Schedule Next Step</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {coveringGroups.map((group) => (
        <section key={group.person.id} className="space-y-3">
          <div className="flex items-center justify-between border-b border-amber-200 pb-2">
            <h2 className="font-bold text-slate-900 text-base">
              Covering for {group.person.name}
              <span className="ml-2 text-xs font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                {group.items.length}
              </span>
            </h2>
            <span className="text-xs text-amber-800">Back {group.person.onLeaveTo}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {group.items.map((followUp) => renderFollowUpCard(followUp, followUp.dueDate < simulatedDate))}
          </div>
        </section>
      ))}

      {/* 1. OVERDUE BLOCK (RED) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-rose-600 animate-pulse" />
            <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
              Overdue Follow-ups
              <span className="text-xs font-bold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                {overdueFollowUps.length}
              </span>
            </h2>
          </div>
          <span className="text-xs text-rose-600 font-medium">Requires immediate resolution</span>
        </div>

        {overdueFollowUps.length === 0 ? (
          <div className="bg-slate-50 border border-dashed border-slate-200 rounded-lg p-6 text-center text-slate-500 text-xs">
            Great job! No overdue follow-ups for your active view.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {overdueFollowUps.map((f) => renderFollowUpCard(f, true))}
          </div>
        )}
      </section>

      {/* 2. DUE TODAY BLOCK */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-amber-500" />
            <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
              Due Today
              <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                {dueTodayFollowUps.length}
              </span>
            </h2>
          </div>
          {import.meta.env.DEV || import.meta.env.VITE_DEV_TOOLS === 'true' ? (
            <span className="text-xs text-slate-500 font-medium">Simulated: {simulatedDate}</span>
          ) : null}
        </div>

        {dueTodayFollowUps.length === 0 ? (
          <div className="bg-slate-50 border border-dashed border-slate-200 rounded-lg p-6 text-center text-slate-500 text-xs">
            No follow-ups scheduled for today. Check upcoming tasks below or add new leads!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {dueTodayFollowUps.map((f) => renderFollowUpCard(f, false))}
          </div>
        )}
      </section>

      {/* 3. THIS WEEK (COMING UP) BLOCK */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-blue-500" />
            <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
              Coming Up This Week (Next 7 Days)
              <span className="text-xs font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                {thisWeekFollowUps.length}
              </span>
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-medium">Pipeline visibility</span>
        </div>

        {thisWeekFollowUps.length === 0 ? (
          <div className="bg-slate-50 border border-dashed border-slate-200 rounded-lg p-6 text-center text-slate-500 text-xs">
            No upcoming follow-ups scheduled in the next 7 days.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {thisWeekFollowUps.map((f) => renderFollowUpCard(f, false))}
          </div>
        )}
      </section>
    </div>
  );
};
