import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Lead, FollowUpType } from '../types';
import { X, Calendar, Clock, AlertTriangle, Check } from 'lucide-react';
import { canSnoozeFollowUp } from '../domain';
import { NonWorkingDayPrompt } from './NonWorkingDayPrompt';
import { isUserOnLeave } from '../utils/dateUtils';

interface ScheduleFollowUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
}

export const ScheduleFollowUpModal: React.FC<ScheduleFollowUpModalProps> = ({
  isOpen,
  onClose,
  lead,
}) => {
  const {
    currentUser,
    users,
    simulatedDate,
    settings,
    scheduleFollowUp,
    getLeadPendingFollowUp,
  } = useApp();

  const [followUpDate, setFollowUpDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 2);
    return d.toISOString().split('T')[0];
  });
  const [followUpType, setFollowUpType] = useState<FollowUpType>('Call');
  const [followUpPurpose, setFollowUpPurpose] = useState('');
  const [assignedToId, setAssignedToId] = useState<string>(currentUser.id);
  const [snoozeReason, setSnoozeReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !lead) return null;

  const existingPending = getLeadPendingFollowUp(lead.id);
  const isRescheduling = !!existingPending;
  const currentSnoozeCount = existingPending ? existingPending.snoozeCount : 0;
  const willBeFourthSnooze = currentSnoozeCount >= 3;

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!followUpDate) {
      setErrorMsg('Due date is mandatory.');
      return;
    }

    if (!followUpPurpose.trim()) {
      setErrorMsg('Purpose is mandatory.');
      return;
    }

    if (existingPending) {
      const check = canSnoozeFollowUp(existingPending, snoozeReason);
      if (!check.isValid) {
        setErrorMsg(check.error || 'Snooze limit exceeded. Reason required.');
        return;
      }
    }

    const res = scheduleFollowUp(
      lead.id,
      followUpDate,
      followUpPurpose.trim(),
      followUpType,
      assignedToId,
      snoozeReason.trim() || undefined
    );

    if (res.success) {
      onClose();
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-bold text-base leading-tight">
                {isRescheduling ? 'Reschedule Follow-up' : 'Schedule Next Step'}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-300 text-rose-800 text-xs p-3 rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {willBeFourthSnooze && (
            <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs p-3 rounded-lg">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>4th Postponement Rule: Reason Required</span>
              </div>
              <p className="text-[11px] text-amber-800 mt-1">
                Firm discipline policy permits 3 snoozes. For the 4th postponement, a formal reason must be entered.
              </p>
            </div>
          )}

          {/* Quick Date Chips */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Quick Pick Date:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {quickChips.map((chip) => {
                const targetD = getDateFromDays(chip.days);
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setFollowUpDate(targetD)}
                    className={`text-xs px-2.5 py-1 rounded-md font-medium border transition cursor-pointer ${
                      followUpDate === targetD
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full text-xs p-2 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Follow-up Type
              </label>
              <select
                value={followUpType}
                onChange={(e) => setFollowUpType(e.target.value as FollowUpType)}
                className="w-full text-xs p-2 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
              >
                <option value="Call">Call</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Meeting">Meeting (In person)</option>
                <option value="Send proposal">Send Proposal</option>
                <option value="Collect documents">Collect Documents</option>
                <option value="Email">Email</option>
              </select>
            </div>
          </div>

          <NonWorkingDayPrompt
            selectedDate={followUpDate}
            workingDays={settings.workingDays}
            holidays={settings.holidays}
            onDateChange={setFollowUpDate}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Purpose / Agenda *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Call to discuss GST turnover details and schedule audit"
              value={followUpPurpose}
              onChange={(e) => setFollowUpPurpose(e.target.value)}
              className="w-full text-xs p-2 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Assigned Consultant (Rule GR-02: Lead ownership stays unchanged)
            </label>
            <select
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
              className="w-full text-xs p-2 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
            >
              {users
                .filter((u) => u.active)
                .map((u) => {
                  const onLeave = isUserOnLeave(u, simulatedDate);
                  return (
                    <option key={u.id} value={u.id}>
                      {u.name} {u.id === lead.ownerId ? '(Lead Owner)' : ''} {onLeave ? '🏖️ (On Leave)' : ''}
                    </option>
                  );
                })}
            </select>
          </div>

          {willBeFourthSnooze && (
            <div>
              <label className="block text-xs font-semibold text-amber-900 mb-1">
                Mandatory Reason for 4th Postponement *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Client traveling abroad until 20th Oct, requested delay"
                value={snoozeReason}
                onChange={(e) => setSnoozeReason(e.target.value)}
                className="w-full text-xs p-2 border border-amber-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
              />
            </div>
          )}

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
              className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold rounded-lg text-xs shadow-md transition cursor-pointer"
            >
              Save Follow-up
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
