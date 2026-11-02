import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { FollowUp, Lead, FollowUpOutcome, FollowUpType, ClosedReason } from '@shared/types';
import {
  X,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  Clock,
  PhoneCall,
  FileText,
  UserX,
  Archive,
  PhoneForwarded,
  Sparkles,
} from 'lucide-react';
import { canCompleteFollowUp } from '@shared/domain';
import { NonWorkingDayPrompt } from './NonWorkingDayPrompt';

interface CompleteFollowUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  followUp: FollowUp | null;
  lead: Lead | null;
}

export const CompleteFollowUpModal: React.FC<CompleteFollowUpModalProps> = ({
  isOpen,
  onClose,
  followUp,
  lead,
}) => {
  const {
    currentUser,
    users,
    simulatedDate,
    settings,
    completeFollowUp,
  } = useApp();

  const [outcome, setOutcome] = useState<FollowUpOutcome | null>(null);
  const [outcomeNote, setOutcomeNote] = useState('');

  // Sub-fields for 'Spoke, interested' & 'Asked to call later' & 'Wants a proposal'
  const [nextFollowUpDate, setNextFollowUpDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [nextFollowUpType, setNextFollowUpType] = useState<FollowUpType>('Call');
  const [nextFollowUpPurpose, setNextFollowUpPurpose] = useState('');
  const [nextAssigneeId, setNextAssigneeId] = useState(currentUser.id);

  // Sub-fields for 'Not interested' (Close Lead)
  const [closedReason, setClosedReason] = useState<ClosedReason>('Price');
  const [closedNote, setClosedNote] = useState('');

  // Sub-fields for 'Not now' (Archive Lead)
  const [archiveRevisitDate, setArchiveRevisitDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  });
  const [archiveReason, setArchiveReason] = useState('Client requested to contact after financial year end / next quarter');

  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !followUp || !lead) return null;

  const getDateFromDays = (days: number) => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  };

  const quickChips = [
    { label: 'Tomorrow', days: 1 },
    { label: '3 Days', days: 3 },
    { label: '1 Week', days: 7 },
    { label: '10 Days', days: 10 },
    { label: '1 Month', days: 30 },
  ];

  const handleSelectOutcome = (selected: FollowUpOutcome) => {
    setOutcome(selected);
    setErrorMsg('');

    if (selected === 'Asked to call later') {
      const d = getDateFromDays(3);
      setNextFollowUpDate(d);
      setNextFollowUpPurpose('Call back as requested by client');
      setNextFollowUpType('Call');
    } else if (selected === 'Wants a proposal') {
      const d = getDateFromDays(2);
      setNextFollowUpDate(d);
      setNextFollowUpPurpose('Prepare & email formal quotation / engagement proposal');
      setNextFollowUpType('Send proposal');
    } else if (selected === 'Spoke, interested') {
      const d = getDateFromDays(3);
      setNextFollowUpDate(d);
      setNextFollowUpPurpose('Follow up on required documentation & scope discussion');
      setNextFollowUpType('Call');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const validation = canCompleteFollowUp({
      outcome: outcome || undefined,
      outcomeNote,
      nextFollowUpDate,
      closedReason,
      archiveRevisitDate,
      archiveReason,
    });

    if (!validation.isValid || !outcome) {
      setErrorMsg(validation.error || 'Outcome selection is mandatory.');
      return;
    }

    if (!outcomeNote.trim()) {
      setErrorMsg('Please enter a brief note about the call or meeting outcome.');
      return;
    }

    const res = await completeFollowUp({
      followUpId: followUp.id,
      outcome,
      outcomeNote: outcomeNote.trim(),
      nextFollowUpDate,
      nextFollowUpType,
      nextFollowUpPurpose,
      nextFollowUpAssigneeId: nextAssigneeId,
      closedReason,
      closedNote: closedNote.trim(),
      archiveRevisitDate,
      archiveReason: archiveReason.trim(),
    });

    if (res.success) {
      onClose();
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const nextAttemptCount = lead.consecutiveNoAnswers + 1;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-bold text-base leading-tight">Complete Follow-up</h2>
              <p className="text-[11px] text-slate-400">
                {lead.companyName} • {lead.contactPerson} ({lead.mobile})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Task Summary */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 text-xs flex items-center justify-between">
          <div>
            <span className="font-semibold text-slate-700">{followUp.type}: </span>
            <span className="text-slate-600">{followUp.purpose}</span>
          </div>
          <span className="text-[11px] text-slate-400">Due: {followUp.dueDate}</span>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-300 text-rose-800 text-xs p-3 rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Outcome Selection Grid */}
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-2">
              Select Outcome * (Designed for 3-tap quick completion)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {/* 1. Spoke, interested */}
              <button
                type="button"
                onClick={() => handleSelectOutcome('Spoke, interested')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
                  outcome === 'Spoke, interested'
                    ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-400/40 text-emerald-950 font-semibold'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs">
                  <PhoneCall className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Spoke, Interested</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">Set next action</span>
              </button>

              {/* 2. Asked to call later */}
              <button
                type="button"
                onClick={() => handleSelectOutcome('Asked to call later')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
                  outcome === 'Asked to call later'
                    ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/40 text-amber-950 font-semibold'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs">
                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Call Later</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">Quick date pick</span>
              </button>

              {/* 3. No answer */}
              <button
                type="button"
                onClick={() => handleSelectOutcome('No answer')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
                  outcome === 'No answer'
                    ? 'bg-orange-50 border-orange-500 ring-2 ring-orange-400/40 text-orange-950 font-semibold'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs">
                  <PhoneForwarded className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  <span>No Answer</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">Auto next-day retry</span>
              </button>

              {/* 4. Wants a proposal */}
              <button
                type="button"
                onClick={() => handleSelectOutcome('Wants a proposal')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
                  outcome === 'Wants a proposal'
                    ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-400/40 text-blue-950 font-semibold'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs">
                  <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Wants Proposal</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">Move pipeline stage</span>
              </button>

              {/* 5. Not interested */}
              <button
                type="button"
                onClick={() => handleSelectOutcome('Not interested')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
                  outcome === 'Not interested'
                    ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-400/40 text-rose-950 font-semibold'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs">
                  <UserX className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Not Interested</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">Close with reason</span>
              </button>

              {/* 6. Not now */}
              <button
                type="button"
                onClick={() => handleSelectOutcome('Not now')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
                  outcome === 'Not now'
                    ? 'bg-purple-50 border-purple-500 ring-2 ring-purple-400/40 text-purple-950 font-semibold'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs">
                  <Archive className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span>Not Now (Archive)</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">Revisit date</span>
              </button>
            </div>
          </div>

          {/* Outcome Note (Mandatory for transparency & audit) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Outcome Summary &amp; Notes *
            </label>
            <textarea
              required
              rows={2}
              placeholder="e.g. Spoke with client. Discussed statutory audit turnover. Needs proposal by Monday."
              value={outcomeNote}
              onChange={(e) => setOutcomeNote(e.target.value)}
              className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-amber-500 focus:outline-none"
            />
          </div>

          {/* DYNAMIC SUB-SECTIONS BASED ON SELECTED OUTCOME */}

          {/* CASE A: No Answer */}
          {outcome === 'No answer' && (
            <div className="bg-orange-50 border border-orange-300 rounded-lg p-3 text-xs space-y-2">
              <div className="font-bold text-orange-950 flex items-center justify-between">
                <span>Auto-Retry Scheduled for Next Working Day</span>
                <span className="bg-orange-200 text-orange-900 font-bold px-2 py-0.5 rounded text-[10px]">
                  Attempt #{nextAttemptCount}
                </span>
              </div>
              <p className="text-orange-900 text-[11px]">
                The system will automatically schedule a retry call tomorrow (or Monday if weekend).
              </p>
              {nextAttemptCount >= 3 && (
                <div className="bg-amber-100 border border-amber-300 rounded p-2 text-amber-900 text-[11px] font-medium flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    Warning: 3 consecutive unanswered calls. Suggest sending WhatsApp template or Archiving this lead.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* CASE B: Wants a Proposal */}
          {outcome === 'Wants a proposal' && (
            <div className="bg-blue-50 border border-blue-300 rounded-lg p-3 text-xs space-y-2.5">
              <div className="font-bold text-blue-950 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-700" />
                <span>Move to "Proposal Pending" &amp; Schedule Task</span>
              </div>
              <p className="text-blue-900 text-[11px]">
                Lead status will automatically update to <strong>Proposal pending</strong>.
              </p>
              <div>
                <label className="block text-[11px] font-semibold text-blue-950 mb-1">
                  Proposal Due Date:
                </label>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="w-full text-xs p-2 border border-blue-200 rounded bg-white"
                />
              </div>

              <NonWorkingDayPrompt
                selectedDate={nextFollowUpDate}
                workingDays={settings.workingDays}
                holidays={settings.holidays}
                onDateChange={setNextFollowUpDate}
              />
            </div>
          )}

          {/* CASE C: Spoke, interested OR Asked to call later */}
          {(outcome === 'Spoke, interested' || outcome === 'Asked to call later') && (
            <div className="bg-amber-50/80 border border-amber-300 rounded-lg p-3 space-y-2.5 text-xs">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-amber-700" />
                <span>Next Follow-up Scheduling (Rule GR-01)</span>
              </div>

              {/* Quick Chips */}
              <div className="flex flex-wrap gap-1">
                {quickChips.map((chip) => {
                  const targetD = getDateFromDays(chip.days);
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setNextFollowUpDate(targetD)}
                      className={`text-xs px-2.5 py-1 rounded font-medium border transition cursor-pointer ${
                        nextFollowUpDate === targetD
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-100'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Follow-up Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={nextFollowUpDate}
                    onChange={(e) => setNextFollowUpDate(e.target.value)}
                    className="w-full text-xs p-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Action Type
                  </label>
                  <select
                    value={nextFollowUpType}
                    onChange={(e) => setNextFollowUpType(e.target.value as FollowUpType)}
                    className="w-full text-xs p-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="Call">Call</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Meeting">Meeting</option>
                    <option value="Send proposal">Send Proposal</option>
                    <option value="Collect documents">Collect Documents</option>
                  </select>
                </div>
              </div>

              <NonWorkingDayPrompt
                selectedDate={nextFollowUpDate}
                workingDays={settings.workingDays}
                holidays={settings.holidays}
                onDateChange={setNextFollowUpDate}
              />

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Next Action Purpose *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Call to finalize quote terms"
                  value={nextFollowUpPurpose}
                  onChange={(e) => setNextFollowUpPurpose(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-300 rounded bg-white"
                />
              </div>
            </div>
          )}

          {/* CASE D: Not interested (Close Lead) */}
          {outcome === 'Not interested' && (
            <div className="bg-rose-50 border border-rose-300 rounded-lg p-3 space-y-2 text-xs">
              <div className="font-bold text-rose-950 flex items-center gap-1.5">
                <UserX className="w-4 h-4 text-rose-700" />
                <span>Close Lead (Reason Mandatory - Rule GR-07)</span>
              </div>
              <p className="text-rose-900 text-[11px]">
                Closing will cancel pending reminders and mark the lead as Closed.
              </p>
              <div>
                <label className="block text-[11px] font-semibold text-rose-950 mb-1">
                  Primary Reason *
                </label>
                <select
                  value={closedReason}
                  onChange={(e) => setClosedReason(e.target.value as ClosedReason)}
                  className="w-full text-xs p-1.5 border border-rose-200 rounded bg-white"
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
                <label className="block text-[11px] font-semibold text-rose-950 mb-1">
                  Closing Note Details (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Expected ?1,500/mo fee, below firm minimum of ?5,000"
                  value={closedNote}
                  onChange={(e) => setClosedNote(e.target.value)}
                  className="w-full text-xs p-1.5 border border-rose-200 rounded bg-white"
                />
              </div>
            </div>
          )}

          {/* CASE E: Not now (Archive Lead) */}
          {outcome === 'Not now' && (
            <div className="bg-purple-50 border border-purple-300 rounded-lg p-3 space-y-2 text-xs">
              <div className="font-bold text-purple-950 flex items-center gap-1.5">
                <Archive className="w-4 h-4 text-purple-700" />
                <span>Archive Lead (Revisit Date Mandatory - Rule BR-10)</span>
              </div>
              <p className="text-purple-900 text-[11px]">
                On the revisit date, the system automatically returns the lead to the open list with a reminder!
              </p>
              <div>
                <label className="block text-[11px] font-semibold text-purple-950 mb-1">
                  Revisit Date *
                </label>
                <input
                  type="date"
                  required
                  value={archiveRevisitDate}
                  onChange={(e) => setArchiveRevisitDate(e.target.value)}
                  className="w-full text-xs p-1.5 border border-purple-200 rounded bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-purple-950 mb-1">
                  Archive Reason *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Reconnect after board meeting in next quarter"
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  className="w-full text-xs p-1.5 border border-purple-200 rounded bg-white"
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!outcome}
              className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold rounded-lg text-xs shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Complete Follow-up</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
