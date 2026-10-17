import React from 'react';
import { X, BookOpen, Database, ShieldCheck, Clock, CheckCircle2 } from 'lucide-react';

interface DataModelExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataModelExplainerModal: React.FC<DataModelExplainerModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-bold text-base leading-tight">
                Architecture &amp; Data Model Guide
              </h2>
              <p className="text-[11px] text-slate-400">
                SSA Pre-Sales Tracker specification &amp; implementation breakdown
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

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto text-xs text-slate-700">
          {/* Section 1: Philosophy & Safety Net */}
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4">
            <h3 className="font-bold text-slate-900 text-sm mb-1 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-700" />
              <span>Core Principle: "NO LEAD IS EVER FORGOTTEN"</span>
            </h3>
            <p className="text-slate-800 leading-relaxed">
              Traditional spreadsheets fail because consultants forget to schedule the next date, reminders are ignored, or a consultant goes on leave. The SSA Pre-Sales Tracker solves this with strict invariants enforced at the state layer:
            </p>
            <ul className="list-disc list-inside mt-2 space-y-1 text-slate-700">
              <li><strong>Rule GR-01:</strong> Every open lead MUST have exactly 1 pending next follow-up. Saving or closing without it is blocked.</li>
              <li><strong>Rule GR-02:</strong> Follow-ups can be reassigned to any consultant, but lead ownership NEVER changes.</li>
              <li><strong>Rule GR-03:</strong> History is permanent. Completed follow-ups and notes can never be deleted.</li>
              <li><strong>Rule GR-07 / BR-10:</strong> Mandatory reasons for closing and archiving (with mandatory revisit dates).</li>
            </ul>
          </div>

          {/* Section 2: Data Models */}
          <div className="space-y-4">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-200 pb-2">
              <Database className="w-4 h-4 text-blue-600" />
              <span>Entity Data Model Breakdown</span>
            </h3>

            {/* User */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>1. User (Consultant &amp; Partner / Admin)</span>
                <span className="text-[10px] font-mono text-slate-500">User</span>
              </div>
              <p className="text-slate-600">
                Key fields: <code>id, name, shortName, email, mobile, role ('consultant' | 'admin'), active, backupUserId, onLeaveFrom/To</code>.
              </p>
              <p className="text-slate-500 text-[11px]">
                Role switcher lets you test Amit, Neha, Rahul (Consultants) and Mr. Sharma (Admin/Partner).
              </p>
            </div>

            {/* Lead */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>2. Lead</span>
                <span className="text-[10px] font-mono text-slate-500">Lead</span>
              </div>
              <p className="text-slate-600">
                Key fields: <code>id, companyName, contactPerson, mobile, email, pan, city, source, referredBy, services[], priority (Hot/Warm/Cold), status, ownerId, createdById, createdAt, lastActivityAt, closedReason, archiveRevisitDate, consecutiveNoAnswers</code>.
              </p>
              <p className="text-slate-500 text-[11px]">
                Maintains lead status across: New → Consultation → Proposal pending → Proposal sent → Contract pending → Converted, Closed, Archived.
              </p>
            </div>

            {/* FollowUp */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>3. FollowUp</span>
                <span className="text-[10px] font-mono text-slate-500">FollowUp</span>
              </div>
              <p className="text-slate-600">
                Key fields: <code>id, leadId, dueDate, dueTime, type ('Call'|'WhatsApp'|'Meeting'|'Send proposal'|'Collect documents'), purpose, assignedToId, status ('Pending'|'Done'|'Rescheduled'|'Cancelled'), outcome, outcomeNote, completedAt, snoozeCount, nextFollowUpId</code>.
              </p>
              <p className="text-slate-500 text-[11px]">
                Outcome is mandatory for completion. Supports 6 outcomes from specification F07. Snoozing is capped at 3 times (4th requires mandatory reason).
              </p>
            </div>

            {/* Notification */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>4. Notification (Reminder &amp; Escalation Engine)</span>
                <span className="text-[10px] font-mono text-slate-500">Notification</span>
              </div>
              <p className="text-slate-600">
                Key fields: <code>id, userId, type, title, message, leadId, followUpId, createdAt, read, severity ('info'|'warning'|'urgent')</code>.
              </p>
              <p className="text-slate-500 text-[11px]">
                Automatic escalation ladder: Due today → Assignee; 1 day overdue → Assignee reminder; 3 days overdue → Lead Owner; 7 days overdue → Senior Partner (Mr. Sharma).
              </p>
            </div>

            {/* ActivityLog */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>5. ActivityLog (Rule GR-04)</span>
                <span className="text-[10px] font-mono text-slate-500">ActivityLog</span>
              </div>
              <p className="text-slate-600">
                Key fields: <code>id, leadId, leadName, userId, userName, action, details, oldValue, newValue, timestamp</code>.
              </p>
              <p className="text-slate-500 text-[11px]">
                Permanent immutable audit trail of every status change, note, follow-up, and reassignment.
              </p>
            </div>
          </div>

          {/* Section 3: Time Simulation Engine */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>How the Time Simulator Works</span>
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Clicking <strong>+1 Day, +3 Days, or +7 Days</strong> advances the virtual calendar date from Oct 9, 2026. The reminder engine immediately runs:
            </p>
            <ol className="list-decimal list-inside space-y-1 text-slate-700">
              <li>Evaluates pending follow-ups and calculates days past due.</li>
              <li>Generates appropriate escalation alerts to Assignee, Lead Owner, and Partner.</li>
              <li>Checks Archived leads: when a lead reaches its revisit date, it automatically wakes up and is restored to "New" with a fresh follow-up for its owner!</li>
              <li>Evaluates Stale Lead SLAs (Hot &gt; 3d, Warm &gt; 7d, Cold &gt; 30d).</li>
            </ol>
          </div>
        </div>

        <div className="bg-slate-100 px-6 py-3 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition cursor-pointer"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
