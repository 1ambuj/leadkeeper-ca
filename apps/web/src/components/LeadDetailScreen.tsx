import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { FollowUp, Priority, FollowUpType, ClosedReason } from '@shared/types';
import {
  ArrowLeft,
  Building,
  User,
  Phone,
  MessageSquare,
  Mail,
  Calendar,
  Clock,
  ShieldAlert,
  AlertCircle,
  CheckCircle2,
  Plus,
  Flame,
  FileText,
  UserX,
  Archive,
  RefreshCw,
  Send,
  Users,
  Eye,
  UserPlus,
  X,
} from 'lucide-react';
import { buildClientWhatsAppMessage, canEditLead, formatRupees, rupeesStringToPaise } from '@shared/domain';
import { formatIST, formatISTDateOnly } from '@shared/utils/dateUtils';
import { OnLeaveBadge, userSelectLabel } from './OnLeaveBadge';
import { PriorityLabel } from './PriorityLabel';

interface LeadDetailScreenProps {
  leadId: string;
  onBack: () => void;
  onOpenCompleteModal: (followUp: FollowUp) => void;
  onOpenScheduleModal: () => void;
  onOpenConsultationModal: () => void;
  onOpenCloseArchiveModal: (mode: 'close' | 'archive' | 'reopen') => void;
}

export const LeadDetailScreen: React.FC<LeadDetailScreenProps> = ({
  leadId,
  onBack,
  onOpenCompleteModal,
  onOpenScheduleModal,
  onOpenConsultationModal,
  onOpenCloseArchiveModal,
}) => {
  const {
    leads,
    users,
    currentUser,
    simulatedDate,
    getLeadPendingFollowUp,
    getLeadFollowUps,
    getLeadNotes,
    getLeadActivities,
    addNote,
    updateLeadPriority,
    updateLeadPipeline,
    reassignFollowUp,
    snoozeFollowUp,
    isLeadStale,
    changeLeadOwner,
  } = useApp();

  const [newNoteText, setNewNoteText] = useState('');
  const [reassignUserId, setReassignUserId] = useState('');
  const [showReassignDropdown, setShowReassignDropdown] = useState(false);
  const [editingPipeline, setEditingPipeline] = useState(false);
  const [feeRupeesDraft, setFeeRupeesDraft] = useState('');
  const [closeDateDraft, setCloseDateDraft] = useState('');
  const [deadlineDraft, setDeadlineDraft] = useState('');
  const [pipelineError, setPipelineError] = useState('');
  const [pipelineSaving, setPipelineSaving] = useState(false);

  // Change owner modal state (Admin only)
  const [showChangeOwnerModal, setShowChangeOwnerModal] = useState(false);
  const [changeOwnerTargetId, setChangeOwnerTargetId] = useState('');
  const [changeOwnerReason, setChangeOwnerReason] = useState('');
  const [movePendingFollowUps, setMovePendingFollowUps] = useState(false);
  const [changeOwnerError, setChangeOwnerError] = useState<string | null>(null);

  const lead = leads.find((l) => l.id === leadId);
  if (!lead) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-slate-200">
        <h2 className="text-base font-bold text-slate-800">Lead not found</h2>
        <button
          onClick={onBack}
          className="mt-3 px-4 py-2 bg-slate-900 text-white rounded text-xs font-semibold cursor-pointer"
        >
          Return to Leads
        </button>
      </div>
    );
  }

  const pendingFu = getLeadPendingFollowUp(lead.id);
  const allFollowUps = getLeadFollowUps(lead.id);
  const notes = getLeadNotes(lead.id);
  const activities = getLeadActivities(lead.id);
  const owner = users.find((u) => u.id === lead.ownerId);
  const isStale = isLeadStale(lead);

  // Rule 4: Prevent a consultant from editing another consultant's lead unless they are assigned a follow-up on it.
  const editPermission = canEditLead(currentUser, lead, allFollowUps);
  const canEdit = editPermission.allowed;
  const isReadOnly = !canEdit;

  const isOverdue = pendingFu && pendingFu.dueDate < simulatedDate;
  const isDueToday = pendingFu && pendingFu.dueDate === simulatedDate;

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim() || isReadOnly) return;
    addNote(lead.id, newNoteText.trim());
    setNewNoteText('');
  };

  const handleReassign = (targetUserId: string) => {
    if (!pendingFu || isReadOnly) return;
    reassignFollowUp(pendingFu.id, targetUserId);
    setShowReassignDropdown(false);
  };

  const whatsappMessage = encodeURIComponent(
    buildClientWhatsAppMessage({
      contactPerson: lead.contactPerson,
      consultantShortName: currentUser.shortName,
      serviceHint: lead.services[0],
      purpose: pendingFu?.purpose,
    })
  );

  return (
    <div className="space-y-5">
      {isReadOnly && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3.5 text-xs flex items-center justify-between shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Read-only.</strong> {editPermission.allowed ? '' : editPermission.error}
            </span>
          </div>
          <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-2 py-0.5 rounded uppercase shrink-0">
            View Only
          </span>
        </div>
      )}

      {/* Top Navigation & Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-3 py-1.5 rounded-md border border-slate-200 shadow-2xs transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to List</span>
        </button>

        {/* Action Controls for Close / Archive / Reopen */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {isReadOnly ? (
            <span className="px-3 py-1.5 bg-slate-100 text-slate-600 border border-slate-200 rounded-md text-xs font-medium flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              <span>Actions restricted to lead owner</span>
            </span>
          ) : lead.status !== 'Closed' && lead.status !== 'Archived' ? (
            <>
              <button
                onClick={onOpenConsultationModal}
                className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-md text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Log Consultation</span>
              </button>

              <button
                onClick={() => onOpenCloseArchiveModal('archive')}
                className="px-3 py-1.5 bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-md text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive (Revisit Later)</span>
              </button>

              <button
                onClick={() => onOpenCloseArchiveModal('close')}
                className="px-3 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-md text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Close Lead</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => onOpenCloseArchiveModal('reopen')}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reopen lead</span>
            </button>
          )}
        </div>
      </div>

      {/* LEAD PROFILE HEADER CARD */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap mb-1.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {lead.companyName}
              </h1>

              {/* Priority Chips */}
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                {(['Hot', 'Warm', 'Cold'] as Priority[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => updateLeadPriority(lead.id, p)}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded transition cursor-pointer ${
                      lead.priority === p
                        ? p === 'Hot'
                          ? 'bg-rose-600 text-white shadow-2xs'
                          : p === 'Warm'
                          ? 'bg-amber-500 text-slate-950 shadow-2xs'
                          : 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PriorityLabel priority={p} />
                  </button>
                ))}
              </div>

              {/* Status Badge */}
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-900 text-white">
                {lead.status}
              </span>

              {isStale && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                  Stale lead (no activity within SLA)
                </span>
              )}
            </div>

            <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-slate-900 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                {lead.contactPerson}
              </span>
              <span>·</span>
              <span>{lead.city}</span>
              {lead.pan && (
                <>
                  <span>·</span>
                  <span className="font-mono bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
                    PAN: {lead.pan}
                  </span>
                </>
              )}
              {lead.email && (
                <>
                  <span>·</span>
                  <span>{lead.email}</span>
                </>
              )}
            </div>

            {/* Services Required */}
            <div className="mt-3 flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-slate-400 font-medium">Services:</span>
              {lead.services.map((svc) => (
                <span
                  key={svc}
                  className="text-xs font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200"
                >
                  {svc}
                </span>
              ))}
            </div>

            {/* Pipeline fee / dates */}
            <div className="mt-4 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-bold text-slate-800">Pipeline details</h3>
                {!isReadOnly && !editingPipeline && (
                  <button
                    type="button"
                    onClick={() => {
                      setFeeRupeesDraft(
                        lead.estimatedFeePaise != null
                          ? (lead.estimatedFeePaise / 100).toFixed(2)
                          : ''
                      );
                      setCloseDateDraft(lead.expectedCloseDate ?? '');
                      setDeadlineDraft(lead.statutoryDeadline ?? '');
                      setPipelineError('');
                      setEditingPipeline(true);
                    }}
                    className="text-[11px] font-semibold text-amber-700 hover:text-amber-800 underline cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>
              {editingPipeline ? (
                <div className="space-y-2">
                  {pipelineError && (
                    <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1">
                      {pipelineError}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Estimated fee (₹)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={feeRupeesDraft}
                        onChange={(e) => setFeeRupeesDraft(e.target.value)}
                        className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Expected close
                      </label>
                      <input
                        type="date"
                        value={closeDateDraft}
                        onChange={(e) => setCloseDateDraft(e.target.value)}
                        className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Statutory deadline
                      </label>
                      <input
                        type="date"
                        value={deadlineDraft}
                        onChange={(e) => setDeadlineDraft(e.target.value)}
                        className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={pipelineSaving}
                      onClick={async () => {
                        setPipelineError('');
                        let estimatedFeePaise: number | null = null;
                        if (feeRupeesDraft.trim()) {
                          const paise = rupeesStringToPaise(feeRupeesDraft);
                          if (paise === null) {
                            setPipelineError('Enter a valid rupee amount (e.g. 25000 or 1234.56).');
                            return;
                          }
                          estimatedFeePaise = paise;
                        }
                        setPipelineSaving(true);
                        const res = await updateLeadPipeline(lead.id, {
                          estimatedFeePaise,
                          expectedCloseDate: closeDateDraft || null,
                          statutoryDeadline: deadlineDraft || null,
                        });
                        setPipelineSaving(false);
                        if (!res.success) {
                          setPipelineError(res.error || 'Save failed.');
                          return;
                        }
                        setEditingPipeline(false);
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded cursor-pointer disabled:opacity-60"
                    >
                      {pipelineSaving ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPipeline(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Estimated fee</span>
                    <span className="font-semibold text-slate-800">
                      {lead.estimatedFeePaise != null
                        ? formatRupees(lead.estimatedFeePaise)
                        : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Expected close</span>
                    <span className="font-semibold text-slate-800">
                      {lead.expectedCloseDate
                        ? formatISTDateOnly(lead.expectedCloseDate)
                        : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Statutory deadline</span>
                    <span
                      className={`font-semibold ${
                        lead.statutoryDeadline ? 'text-rose-800' : 'text-slate-800'
                      }`}
                    >
                      {lead.statutoryDeadline
                        ? formatISTDateOnly(lead.statutoryDeadline)
                        : '—'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Quick Contact & Owner Info */}
          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <div className="text-left sm:text-right text-xs">
              <span className="text-slate-400 block text-[11px]">Lead owner</span>
              <div className="flex items-center gap-1.5 justify-start sm:justify-end flex-wrap">
                <span className="font-bold text-slate-800">{owner?.name}</span>
                <OnLeaveBadge user={owner} date={simulatedDate} />
              </div>
              {currentUser.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    const activeOtherUsers = users.filter((u) => u.active && u.id !== lead.ownerId);
                    setChangeOwnerTargetId(activeOtherUsers[0]?.id || '');
                    setChangeOwnerReason('');
                    setMovePendingFollowUps(false);
                    setChangeOwnerError(null);
                    setShowChangeOwnerModal(true);
                  }}
                  className="mt-1 text-[11px] text-amber-600 hover:text-amber-700 font-semibold underline cursor-pointer flex items-center gap-1 sm:ml-auto"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>Change Owner</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <a
                href={`tel:+91${lead.mobile}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call +91 {lead.mobile}</span>
              </a>

              <a
                href={`https://wa.me/91${lead.mobile}?text=${whatsappMessage}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </div>

        {/* Additional Metadata Details */}
        <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between flex-wrap gap-2">
          <div>
            <span>Source: <strong>{lead.source}</strong> {lead.referredBy ? `(Referred by: ${lead.referredBy})` : ''}</span>
            <span className="mx-2">·</span>
            <span>Created on: {formatISTDateOnly(lead.createdAt)}</span>
          </div>
          <div>
            <span>Consecutive Unanswered Calls: <strong>{lead.consecutiveNoAnswers}</strong></span>
          </div>
        </div>
      </div>

      {/* CRITICAL SAFETY NET ALERT IF NO PENDING FOLLOW-UP */}
      {!pendingFu && lead.status !== 'Closed' && lead.status !== 'Archived' && lead.status !== 'Converted' && (
        <div className="bg-red-50 border-2 border-red-500 rounded-xl p-4 shadow-sm flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-6 h-6 text-red-600 shrink-0" />
            <div>
              <h3 className="font-bold text-red-950 text-sm">
                No next step scheduled — every lead needs a next step
              </h3>
              <p className="text-xs text-red-800">
                Every open lead must always have exactly one pending next follow-up. Please schedule one now.
              </p>
            </div>
          </div>
          <button
            onClick={onOpenScheduleModal}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shadow transition flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Next Step</span>
          </button>
        </div>
      )}

      {/* CURRENT PENDING ACTION CARD */}
      {pendingFu && (
        <div
          className={`rounded-xl p-4 border shadow-sm transition ${
            isOverdue
              ? 'bg-rose-50/60 border-rose-300'
              : 'bg-amber-50/50 border-amber-300'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Current Next Step
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isOverdue
                      ? 'bg-rose-600 text-white'
                      : isDueToday
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isOverdue ? 'Overdue' : isDueToday ? 'Due Today' : `Due on ${pendingFu.dueDate}`}
                </span>
                {pendingFu.snoozeCount > 0 && (
                  <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">
                    Snoozed {pendingFu.snoozeCount}x
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-1">
                {pendingFu.type}: {pendingFu.purpose}
              </h3>
            </div>

            {/* Complete Action Button */}
            <div className="flex items-center gap-2">
              {!isReadOnly ? (
                <button
                  onClick={() => onOpenCompleteModal(pendingFu)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs shadow-sm transition flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Complete Follow-up</span>
                </button>
              ) : (
                <span className="text-xs text-slate-500 italic bg-white/80 px-2.5 py-1.5 rounded border border-slate-200">
                  Read-Only View
                </span>
              )}
            </div>
          </div>

          {/* Assignee & Ownership notice (GR-02) */}
          <div className="pt-2.5 border-t border-slate-200/60 flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-600 flex items-center gap-1.5 flex-wrap">
                <span>Assigned to: <strong>{users.find((u) => u.id === pendingFu.assignedToId)?.name}</strong></span>
                <OnLeaveBadge user={users.find((u) => u.id === pendingFu.assignedToId)} date={simulatedDate} />
              </span>

              {/* Reassign Follow-up button */}
              <div className="relative">
                <button
                  onClick={() => setShowReassignDropdown(!showReassignDropdown)}
                  className="text-[11px] text-amber-800 underline hover:text-amber-950 font-medium cursor-pointer"
                >
                  (Reassign to another consultant)
                </button>

                {showReassignDropdown && (
                  <div className="absolute left-0 mt-1 w-56 bg-white rounded-lg shadow-xl border border-slate-200 p-2 z-20">
                    <div className="text-[10px] font-bold text-slate-400 mb-1">
                      Lead owner remains {owner?.shortName}
                    </div>
                    {users.map((u) => (
                      <button
                        key={u.id}
                        onClick={() => handleReassign(u.id)}
                        className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-slate-100 flex items-center justify-between cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1">
                          {u.name}
                          <OnLeaveBadge user={u} date={simulatedDate} />
                        </span>
                        {u.id === pendingFu.assignedToId && <span className="text-emerald-600 text-[10px]">Current</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Quick Snooze Actions */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 text-[11px]">Snooze:</span>
              <button
                onClick={() => {
                  const res = snoozeFollowUp(pendingFu.id, 1);
                  if (!res.success && res.error) alert(res.error);
                }}
                className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer font-medium"
              >
                +1 Day
              </button>
              <button
                onClick={() => {
                  const res = snoozeFollowUp(pendingFu.id, 3);
                  if (!res.success && res.error) alert(res.error);
                }}
                className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer font-medium"
              >
                +3 Days
              </button>
              <button
                onClick={onOpenScheduleModal}
                className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer font-medium"
              >
                Reschedule
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT SPLIT: Add Note + Unified Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column: Quick Add Note Form (Rule GR-03: Permanent history) */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <h3 className="font-bold text-slate-900 text-sm mb-1 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-amber-500" />
              <span>Log note</span>
            </h3>
            <p className="text-[11px] text-slate-500 mb-3">
              Notes are permanently recorded and cannot be deleted.
            </p>

            <form onSubmit={handleAddNoteSubmit} className="space-y-2">
              <textarea
                required
                rows={3}
                disabled={isReadOnly}
                placeholder={
                  isReadOnly
                    ? 'Read-only: Notes can only be logged by the lead owner or firm partners.'
                    : 'Log discussion notes, client requirements, or compliance details...'
                }
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                className="w-full text-xs p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:bg-slate-50 disabled:text-slate-400"
              />
              <button
                type="submit"
                disabled={isReadOnly}
                className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-slate-300 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Save Permanent Note</span>
              </button>
            </form>
          </div>

          {/* Quick Client Info summary */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-xs space-y-2">
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
              Practice Info
            </h4>
            <div className="space-y-1 text-slate-600">
              <div className="flex justify-between">
                <span>Total Notes:</span>
                <span className="font-semibold text-slate-900">{notes.length}</span>
              </div>
              <div className="flex justify-between">
                <span>Follow-ups Logged:</span>
                <span className="font-semibold text-slate-900">{allFollowUps.length}</span>
              </div>
              <div className="flex justify-between">
                <span>Total Activities:</span>
                <span className="font-semibold text-slate-900">{activities.length}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Full Unified Timeline (Newest first) */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <span>Unified Activity &amp; Audit Timeline</span>
              <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-semibold">
                {activities.length} events
              </span>
            </h3>
            <span className="text-[11px] text-slate-400">Newest first</span>
          </div>

          {activities.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-200 p-8 text-center text-slate-500 text-xs">
              No activity logs recorded yet.
            </div>
          ) : (
            <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {activities.map((act) => (
                <div key={act.id} className="relative group">
                  {/* Dot */}
                  <div className="absolute -left-6 top-1 w-3 h-3 rounded-full border-2 border-white bg-amber-500 shadow-2xs group-hover:scale-125 transition" />

                  <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-xs">
                          {act.action}
                        </span>
                        <span className="text-[10px] text-slate-400">by {act.userName}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {formatIST(act.timestamp)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">
                      {act.details}
                    </p>

                    {act.oldValue && act.newValue && (
                      <div className="mt-1.5 text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                        <span className="line-through text-slate-400">{act.oldValue}</span>
                        <span>?</span>
                        <span className="font-bold text-slate-800">{act.newValue}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* CHANGE OWNER MODAL (ADMIN ONLY) */}
      {/* ------------------------------------------------------------- */}
      {showChangeOwnerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold">Change Lead Owner</h3>
              </div>
              <button
                onClick={() => setShowChangeOwnerModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setChangeOwnerError(null);
                if (!changeOwnerTargetId) {
                  setChangeOwnerError('Please select a new owner.');
                  return;
                }
                if (!changeOwnerReason.trim()) {
                  setChangeOwnerError('A mandatory reason is required to change lead ownership.');
                  return;
                }
                const res = await changeLeadOwner(
                  lead.id,
                  changeOwnerTargetId,
                  changeOwnerReason.trim(),
                  movePendingFollowUps
                );
                if (!res.success) {
                  setChangeOwnerError(res.error || 'Failed to change owner');
                  return;
                }
                setShowChangeOwnerModal(false);
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <span className="text-[11px] text-slate-400 block">Lead Company</span>
                <span className="font-bold text-slate-900 text-sm">{lead.companyName}</span>
                <div className="mt-1 text-[11px] text-slate-500">
                  Current Owner: <strong>{owner?.name || 'Unknown'}</strong>
                </div>
              </div>

              {changeOwnerError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-900 p-2.5 rounded text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{changeOwnerError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Select New Owner <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={changeOwnerTargetId}
                  onChange={(e) => setChangeOwnerTargetId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white font-medium"
                >
                  <option value="">Choose an active consultant/partner...</option>
                  {users
                    .filter((u) => u.active && u.id !== lead.ownerId)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {userSelectLabel(u, simulatedDate, u.role === 'admin' ? ' (Admin)' : ' (Consultant)')}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mandatory Transfer Reason <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={changeOwnerReason}
                  onChange={(e) => setChangeOwnerReason(e.target.value)}
                  placeholder="Explain why ownership is being transferred (e.g., Consultant reassignment, client preference, sector expertise)..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none resize-none"
                />
              </div>

              <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={movePendingFollowUps}
                    onChange={(e) => setMovePendingFollowUps(e.target.checked)}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="font-semibold text-slate-800 block">
                      Also transfer pending follow-ups to new owner
                    </span>
                    <span className="text-[11px] text-slate-500">
                      If unchecked, pending follow-ups stay with their current assignees.
                    </span>
                  </div>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowChangeOwnerModal(false)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs shadow-xs cursor-pointer"
                >
                  Confirm Owner Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
