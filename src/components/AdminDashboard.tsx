import React, { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  TrendingUp,
  AlertCircle,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Users,
  Flame,
  PieChart,
  ArrowRight,
  Award,
} from 'lucide-react';
import { checkNoNextStep } from '../domain';
import { isUserOnLeave } from '../utils/dateUtils';

interface AdminDashboardProps {
  onSelectLead: (leadId: string) => void;
  onOpenScheduleModal: (leadId: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onSelectLead,
  onOpenScheduleModal,
}) => {
  const {
    leads,
    followUps,
    users,
    currentUser,
    simulatedDate,
    settings,
    isLeadStale,
  } = useApp();

  // Visibility rule: if consultant cannot view others' leads, restrict numbers to own
  const canViewAll = currentUser.role === 'admin' || settings.visibility.consultantsCanViewOtherLeads;

  const visibleLeads = useMemo(() => {
    if (canViewAll) return leads;
    return leads.filter((l) => l.ownerId === currentUser.id);
  }, [leads, canViewAll, currentUser.id]);

  const visibleFollowUps = useMemo(() => {
    if (canViewAll) return followUps;
    return followUps.filter((f) => {
      const ld = leads.find((l) => l.id === f.leadId);
      return f.assignedToId === currentUser.id || ld?.ownerId === currentUser.id;
    });
  }, [followUps, leads, canViewAll, currentUser.id]);

  // Overdue follow-ups
  const overdueFollowUps = useMemo(() => {
    return visibleFollowUps.filter((f) => {
      if (f.status !== 'Pending') return false;
      const lead = visibleLeads.find((l) => l.id === f.leadId);
      if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') return false;
      return f.dueDate < simulatedDate;
    });
  }, [visibleFollowUps, visibleLeads, simulatedDate]);

  // Leads with no next step (Rule GR-01)
  const leadsWithNoNextStep = useMemo(() => {
    return visibleLeads.filter((lead) => checkNoNextStep(lead, visibleFollowUps));
  }, [visibleLeads, visibleFollowUps]);

  // Stale leads
  const staleLeads = useMemo(() => {
    return visibleLeads.filter((l) => isLeadStale(l));
  }, [visibleLeads, isLeadStale]);

  // Pipeline counts
  const pipelineCounts = useMemo(() => {
    const counts: Record<string, number> = {
      New: 0,
      Consultation: 0,
      'Proposal pending': 0,
      'Proposal sent': 0,
      'Contract pending': 0,
      Converted: 0,
      Closed: 0,
      Archived: 0,
    };
    visibleLeads.forEach((l) => {
      if (counts[l.status] !== undefined) {
        counts[l.status]++;
      }
    });
    return counts;
  }, [visibleLeads]);

  // Priority counts
  const priorityCounts = useMemo(() => {
    const counts = { Hot: 0, Warm: 0, Cold: 0 };
    visibleLeads.forEach((l) => {
      if (l.status !== 'Closed' && l.status !== 'Archived' && l.status !== 'Converted') {
        counts[l.priority]++;
      }
    });
    return counts;
  }, [visibleLeads]);

  // Consultant Discipline Metrics
  const consultantMetrics = useMemo(() => {
    const targetUsers = canViewAll ? users : users.filter((u) => u.id === currentUser.id);
    return targetUsers.map((user) => {
      const ownedOpenLeads = leads.filter(
        (l) => l.ownerId === user.id && l.status !== 'Closed' && l.status !== 'Archived' && l.status !== 'Converted'
      );
      const assignedPending = followUps.filter(
        (f) => f.assignedToId === user.id && f.status === 'Pending'
      );
      const userOverdue = assignedPending.filter((f) => f.dueDate < simulatedDate);
      const userDueToday = assignedPending.filter((f) => f.dueDate === simulatedDate);
      const userCompleted = followUps.filter(
        (f) => f.completedById === user.id || (f.assignedToId === user.id && f.status === 'Done')
      );

      const totalActionable = userCompleted.length + userOverdue.length;
      const disciplineScore =
        totalActionable === 0 ? 100 : Math.round((userCompleted.length / totalActionable) * 100);

      return {
        user,
        ownedCount: ownedOpenLeads.length,
        dueTodayCount: userDueToday.length,
        overdueCount: userOverdue.length,
        completedCount: userCompleted.length,
        disciplineScore,
      };
    });
  }, [users, leads, followUps, simulatedDate, canViewAll, currentUser.id]);

  // Firm completion rate
  const firmCompletionRate = useMemo(() => {
    const doneCount = visibleFollowUps.filter((f) => f.status === 'Done').length;
    const totalPendingOrDone = visibleFollowUps.filter((f) => f.status === 'Done' || f.status === 'Pending').length;
    return totalPendingOrDone > 0 ? Math.round((doneCount / totalPendingOrDone) * 100) : 100;
  }, [visibleFollowUps]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Partner Governance &amp; Discipline Dashboard</span>
            <span className="text-xs bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded border border-amber-300">
              Phase 1 &amp; Phase 2
            </span>
          </h1>
          <p className="text-xs text-slate-500">
            Real-time monitoring of pre-sales pipeline, SLA compliance, and safety net violations
          </p>
        </div>
      </div>

      {/* TOP KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>FOLLOW-UP COMPLETION</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-emerald-600">
            {firmCompletionRate}%
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Discipline score across firm</p>
        </div>

        <div className={`p-4 rounded-xl border shadow-2xs ${
          overdueFollowUps.length > 0 ? 'bg-rose-50 border-rose-300' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-center justify-between text-rose-800 text-xs font-semibold">
            <span>TOTAL OVERDUE</span>
            <AlertCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-rose-600">
            {overdueFollowUps.length}
          </div>
          <p className="text-[11px] text-rose-700 mt-1">Pending tasks past due date</p>
        </div>

        <div className={`p-4 rounded-xl border shadow-2xs ${
          leadsWithNoNextStep.length > 0 ? 'bg-red-50 border-red-400 ring-2 ring-red-400/30' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-center justify-between text-red-800 text-xs font-bold">
            <span>SAFETY NET BREACHES</span>
            <ShieldAlert className="w-4 h-4 text-red-600 animate-pulse" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-red-600">
            {leadsWithNoNextStep.length}
          </div>
          <p className="text-[11px] text-red-700 mt-1">Open leads with NO next step (GR-01)</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>STALE LEADS</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-amber-600">
            {staleLeads.length}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Exceeded activity SLA limits</p>
        </div>
      </div>

      {/* CONSULTANT DISCIPLINE SCORECARD */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600" />
              <span>Consultant Follow-up Discipline Scorecard</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Evaluates punctuality, completion volume, and overdue resolution per consultant
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="p-3">Consultant</th>
                <th className="p-3">Role</th>
                <th className="p-3 text-center">Open Leads</th>
                <th className="p-3 text-center">Due Today</th>
                <th className="p-3 text-center">Overdue</th>
                <th className="p-3 text-center">Completed</th>
                <th className="p-3 text-right">Discipline SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {consultantMetrics.map((m) => (
                <tr key={m.user.id} className="hover:bg-slate-50/80 transition">
                  <td className="p-3 font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${m.user.avatarColor}`}>
                      {m.user.shortName.charAt(0)}
                    </div>
                    <span>{m.user.name}</span>
                    {isUserOnLeave(m.user, simulatedDate) && (
                      <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-amber-100 text-amber-800 rounded-full border border-amber-300">
                        On Leave
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-slate-500 capitalize">{m.user.role}</td>
                  <td className="p-3 text-center font-bold text-slate-800">{m.ownedCount}</td>
                  <td className="p-3 text-center font-bold text-amber-600">{m.dueTodayCount}</td>
                  <td className="p-3 text-center font-bold">
                    <span className={m.overdueCount > 0 ? 'text-rose-600 bg-rose-50 px-2 py-0.5 rounded font-black' : 'text-slate-400'}>
                      {m.overdueCount}
                    </span>
                  </td>
                  <td className="p-3 text-center font-bold text-emerald-600">{m.completedCount}</td>
                  <td className="p-3 text-right">
                    <span className={`inline-block font-black px-2 py-0.5 rounded ${
                      m.disciplineScore >= 80
                        ? 'bg-emerald-100 text-emerald-800'
                        : m.disciplineScore >= 60
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}>
                      {m.disciplineScore}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* PIPELINE FUNNEL & PRIORITY DISTRIBUTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pipeline Stage Breakdown */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <span>Pre-Sales Funnel &amp; Pipeline Stages</span>
            </h3>
            <span className="text-[11px] text-slate-400">Total Leads: {leads.length}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 block uppercase font-bold">1. New Enquiries</span>
              <span className="text-xl font-bold text-slate-900">{pipelineCounts['New']}</span>
            </div>
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
              <span className="text-[10px] text-blue-700 block uppercase font-bold">2. Consultation</span>
              <span className="text-xl font-bold text-blue-900">{pipelineCounts['Consultation']}</span>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
              <span className="text-[10px] text-amber-800 block uppercase font-bold">3. Proposal Pending</span>
              <span className="text-xl font-bold text-amber-950">{pipelineCounts['Proposal pending']}</span>
            </div>
            <div className="p-3 rounded-lg bg-purple-50 border border-purple-200">
              <span className="text-[10px] text-purple-700 block uppercase font-bold">4. Proposal Sent</span>
              <span className="text-xl font-bold text-purple-900">{pipelineCounts['Proposal sent']}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
            <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200">
              <span className="text-[10px] text-indigo-700 block uppercase font-bold">5. Contract Pending</span>
              <span className="text-xl font-bold text-indigo-900">{pipelineCounts['Contract pending']}</span>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <span className="text-[10px] text-emerald-700 block uppercase font-bold">6. Converted Client</span>
              <span className="text-xl font-bold text-emerald-900">{pipelineCounts['Converted']}</span>
            </div>
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
              <span className="text-[10px] text-rose-700 block uppercase font-bold">Closed (Lost)</span>
              <span className="text-xl font-bold text-rose-900">{pipelineCounts['Closed']}</span>
            </div>
            <div className="p-3 rounded-lg bg-purple-50 border border-purple-200">
              <span className="text-[10px] text-purple-700 block uppercase font-bold">Archived (Hold)</span>
              <span className="text-xl font-bold text-purple-900">{pipelineCounts['Archived']}</span>
            </div>
          </div>
        </div>

        {/* Priority & Source Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Flame className="w-4 h-4 text-rose-500" />
            <span>Open Leads by Priority</span>
          </h3>

          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-rose-700">🔥 Hot Leads (SLA: 3 days)</span>
                <span className="text-rose-700 font-bold">{priorityCounts.Hot}</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2">
                <div
                  className="bg-rose-500 h-2 rounded-full"
                  style={{ width: `${(priorityCounts.Hot / (leads.length || 1)) * 100}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-amber-700">⚡ Warm Leads (SLA: 7 days)</span>
                <span className="text-amber-700 font-bold">{priorityCounts.Warm}</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2">
                <div
                  className="bg-amber-500 h-2 rounded-full"
                  style={{ width: `${(priorityCounts.Warm / (leads.length || 1)) * 100}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-blue-700">❄️ Cold Leads (SLA: 30 days)</span>
                <span className="text-blue-700 font-bold">{priorityCounts.Cold}</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2">
                <div
                  className="bg-blue-500 h-2 rounded-full"
                  style={{ width: `${(priorityCounts.Cold / (leads.length || 1)) * 100}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-800 mb-1.5">SLA Stale Limits Policy:</h4>
            <ul className="text-[11px] text-slate-500 space-y-1">
              <li>• Hot leads flagged if untouched &gt; 3 days</li>
              <li>• Warm leads flagged if untouched &gt; 7 days</li>
              <li>• Cold leads flagged if untouched &gt; 30 days</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
