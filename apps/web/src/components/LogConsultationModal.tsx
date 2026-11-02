import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Lead } from '@shared/types';
import { X, Users, Calendar, FileText, CheckCircle2 } from 'lucide-react';

interface LogConsultationModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
}

export const LogConsultationModal: React.FC<LogConsultationModalProps> = ({
  isOpen,
  onClose,
  lead,
}) => {
  const { simulatedDate, logConsultation } = useApp();

  const [mode, setMode] = useState<'Call' | 'Meeting' | 'Video'>('Meeting');
  const [attendees, setAttendees] = useState(lead?.contactPerson || '');
  const [requirements, setRequirements] = useState('');
  const [docsReceived, setDocsReceived] = useState('');
  const [notes, setNotes] = useState('');

  // Next step (Mandatory per F05)
  const [nextDate, setNextDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [nextPurpose, setNextPurpose] = useState('Prepare and share formal engagement proposal');

  if (!isOpen || !lead) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requirements.trim()) {
      alert('Requirements captured is required.');
      return;
    }
    if (!nextDate || !nextPurpose.trim()) {
      alert('Rule GR-01 / F05: Choosing next step date and purpose is mandatory.');
      return;
    }

    logConsultation(
      lead.id,
      mode,
      attendees,
      requirements.trim(),
      docsReceived.trim(),
      notes.trim(),
      'Wants a proposal',
      nextDate,
      nextPurpose.trim()
    );

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-bold text-base leading-tight">Log Client Consultation (F05)</h2>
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

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Consultation Mode *
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as any)}
                className="w-full p-2 border border-slate-300 rounded bg-white"
              >
                <option value="Meeting">Meeting (In Person / Office)</option>
                <option value="Call">Phone Call</option>
                <option value="Video">Video Call (Google Meet / Zoom)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Attendees *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Director Harshvardhan, CFO Rajesh"
                value={attendees}
                onChange={(e) => setAttendees(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded bg-white"
              >
              </input>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Requirements Captured *
            </label>
            <textarea
              required
              rows={2}
              placeholder="e.g. Client needs statutory audit for 2 manufacturing entities with turnover 18 Cr. Also monthly GST reconciliation."
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Documents Received (if any)
            </label>
            <input
              type="text"
              placeholder="e.g. Previous 2 years audited balance sheets, GSTR-3B filings"
              value={docsReceived}
              onChange={(e) => setDocsReceived(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              General Notes &amp; Discussion Points
            </label>
            <textarea
              rows={2}
              placeholder="Internal notes on client expectations, budget, or timelines..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded bg-white"
            />
          </div>

          {/* Mandatory Next Step Block */}
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 space-y-2">
            <div className="font-bold text-slate-900 flex items-center justify-between">
              <span>Mandatory Next Step (F05 Rule)</span>
              <span className="text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded font-bold">
                Moves status to Consultation
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                  Follow-up Date *
                </label>
                <input
                  type="date"
                  required
                  value={nextDate}
                  onChange={(e) => setNextDate(e.target.value)}
                  className="w-full p-1.5 border border-slate-300 rounded bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                  Next Step Purpose *
                </label>
                <input
                  type="text"
                  required
                  value={nextPurpose}
                  onChange={(e) => setNextPurpose(e.target.value)}
                  className="w-full p-1.5 border border-slate-300 rounded bg-white"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold rounded-lg shadow-md transition cursor-pointer"
            >
              Record Consultation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
