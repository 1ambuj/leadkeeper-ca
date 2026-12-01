import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { FollowUp, Lead, FollowUpOutcome, FollowUpType, ClosedReason } from '@shared/types';
import {
  CheckCircle2,
  Calendar,
  AlertTriangle,
  Clock,
  PhoneCall,
  FileText,
  UserX,
  Archive,
  PhoneForwarded,
} from 'lucide-react';
import { canCompleteFollowUp } from '@shared/domain';
import { NonWorkingDayPrompt } from './NonWorkingDayPrompt';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from 'cn';

interface CompleteFollowUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  followUp: FollowUp | null;
  lead: Lead | null;
}

function OutcomeCard({
  active,
  onClick,
  icon,
  title,
  hint,
  activeClass,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  hint: string;
  activeClass: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col justify-between rounded-xl border p-3 text-left transition',
        active
          ? activeClass
          : 'border-border bg-background hover:bg-muted/50 text-foreground'
      )}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium">{icon}{title}</div>
      <span className="mt-1 block text-[10px] text-muted-foreground">{hint}</span>
    </button>
  );
}

export const CompleteFollowUpModal: React.FC<CompleteFollowUpModalProps> = ({
  isOpen,
  onClose,
  followUp,
  lead,
}) => {
  const { currentUser, simulatedDate, settings, completeFollowUp } = useApp();

  const [outcome, setOutcome] = useState<FollowUpOutcome | null>(null);
  const [outcomeNote, setOutcomeNote] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [nextFollowUpType, setNextFollowUpType] = useState<FollowUpType>('Call');
  const [nextFollowUpPurpose, setNextFollowUpPurpose] = useState('');
  const [nextAssigneeId, setNextAssigneeId] = useState(currentUser.id);
  const [closedReason, setClosedReason] = useState<ClosedReason>('Price');
  const [closedNote, setClosedNote] = useState('');
  const [archiveRevisitDate, setArchiveRevisitDate] = useState(() => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  });
  const [archiveReason, setArchiveReason] = useState(
    'Client requested to contact after financial year end / next quarter'
  );
  const [errorMsg, setErrorMsg] = useState('');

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
      setNextFollowUpDate(getDateFromDays(3));
      setNextFollowUpPurpose('Call back as requested by client');
      setNextFollowUpType('Call');
    } else if (selected === 'Wants a proposal') {
      setNextFollowUpDate(getDateFromDays(2));
      setNextFollowUpPurpose('Prepare & email formal quotation / engagement proposal');
      setNextFollowUpType('Send proposal');
    } else if (selected === 'Spoke, interested') {
      setNextFollowUpDate(getDateFromDays(3));
      setNextFollowUpPurpose('Follow up on required documentation & scope discussion');
      setNextFollowUpType('Call');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUp || !lead) return;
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

    if (res.success) onClose();
    else if (res.error) setErrorMsg(res.error);
  };

  const nextAttemptCount = lead ? lead.consecutiveNoAnswers + 1 : 1;

  return (
    <Sheet
      open={isOpen && !!followUp && !!lead}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-xl" showCloseButton>
        <SheetHeader className="border-b border-border bg-muted/40 px-5 py-4 text-left">
          <div className="flex items-start gap-3 pr-8">
            <div className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <CheckCircle2 className="size-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <SheetTitle>Complete follow-up</SheetTitle>
              <SheetDescription className="truncate">
                {lead?.companyName} — {lead?.contactPerson}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {followUp && (
          <div className="flex items-center justify-between border-b border-border bg-muted/20 px-5 py-2.5 text-xs">
            <div className="min-w-0">
              <span className="font-medium text-foreground">{followUp.type}: </span>
              <span className="text-muted-foreground">{followUp.purpose}</span>
            </div>
            <span className="shrink-0 text-[11px] text-muted-foreground">Due {followUp.dueDate}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs">Select outcome *</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <OutcomeCard
                  active={outcome === 'Spoke, interested'}
                  onClick={() => handleSelectOutcome('Spoke, interested')}
                  icon={<PhoneCall className="size-3.5 text-emerald-600" />}
                  title="Spoke, interested"
                  hint="Set next action"
                  activeClass="border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/30 text-emerald-950"
                />
                <OutcomeCard
                  active={outcome === 'Asked to call later'}
                  onClick={() => handleSelectOutcome('Asked to call later')}
                  icon={<Clock className="size-3.5 text-amber-600" />}
                  title="Call later"
                  hint="Quick date pick"
                  activeClass="border-amber-500 bg-amber-50 ring-2 ring-amber-400/30 text-amber-950"
                />
                <OutcomeCard
                  active={outcome === 'No answer'}
                  onClick={() => handleSelectOutcome('No answer')}
                  icon={<PhoneForwarded className="size-3.5 text-orange-600" />}
                  title="No answer"
                  hint="Auto next-day retry"
                  activeClass="border-orange-500 bg-orange-50 ring-2 ring-orange-400/30 text-orange-950"
                />
                <OutcomeCard
                  active={outcome === 'Wants a proposal'}
                  onClick={() => handleSelectOutcome('Wants a proposal')}
                  icon={<FileText className="size-3.5 text-blue-600" />}
                  title="Wants proposal"
                  hint="Move pipeline stage"
                  activeClass="border-blue-500 bg-blue-50 ring-2 ring-blue-400/30 text-blue-950"
                />
                <OutcomeCard
                  active={outcome === 'Not interested'}
                  onClick={() => handleSelectOutcome('Not interested')}
                  icon={<UserX className="size-3.5 text-rose-600" />}
                  title="Not interested"
                  hint="Close with reason"
                  activeClass="border-rose-500 bg-rose-50 ring-2 ring-rose-400/30 text-rose-950"
                />
                <OutcomeCard
                  active={outcome === 'Not now'}
                  onClick={() => handleSelectOutcome('Not now')}
                  icon={<Archive className="size-3.5 text-violet-600" />}
                  title="Not now"
                  hint="Archive + revisit"
                  activeClass="border-violet-500 bg-violet-50 ring-2 ring-violet-400/30 text-violet-950"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="outcome-note" className="text-xs">Outcome notes *</Label>
              <Textarea
                id="outcome-note"
                required
                rows={2}
                placeholder="e.g. Spoke with client. Needs proposal by Monday."
                value={outcomeNote}
                onChange={(e) => setOutcomeNote(e.target.value)}
              />
            </div>

            {outcome === 'No answer' && (
              <div className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs text-orange-950">
                <div className="flex items-center justify-between font-semibold">
                  <span>Auto-retry next working day</span>
                  <span className="rounded-md bg-orange-200 px-2 py-0.5 text-[10px]">
                    Attempt #{nextAttemptCount}
                  </span>
                </div>
                {nextAttemptCount >= 3 && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-100 p-2 text-[11px] text-amber-900">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    3 unanswered calls ? consider WhatsApp or archive.
                  </div>
                )}
              </div>
            )}

            {outcome === 'Wants a proposal' && (
              <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-blue-950">
                  <FileText className="size-3.5" />
                  Move to Proposal pending
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-blue-950">Proposal due date</Label>
                  <Input
                    type="date"
                    value={nextFollowUpDate}
                    onChange={(e) => setNextFollowUpDate(e.target.value)}
                    className="bg-background"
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

            {(outcome === 'Spoke, interested' || outcome === 'Asked to call later') && (
              <div className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <Calendar className="size-3.5 text-primary" />
                  Next follow-up (required)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickChips.map((chip) => {
                    const targetD = getDateFromDays(chip.days);
                    return (
                      <Button
                        key={chip.label}
                        type="button"
                        size="sm"
                        variant={nextFollowUpDate === targetD ? 'default' : 'outline'}
                        className="h-7 text-xs"
                        onClick={() => setNextFollowUpDate(targetD)}
                      >
                        {chip.label}
                      </Button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Date *</Label>
                    <Input
                      type="date"
                      required
                      value={nextFollowUpDate}
                      onChange={(e) => setNextFollowUpDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Type</Label>
                    <select
                      value={nextFollowUpType}
                      onChange={(e) => setNextFollowUpType(e.target.value as FollowUpType)}
                      className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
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
                <div className="space-y-1.5">
                  <Label className="text-[11px]">Purpose *</Label>
                  <Input
                    required
                    value={nextFollowUpPurpose}
                    onChange={(e) => setNextFollowUpPurpose(e.target.value)}
                    placeholder="e.g. Finalize quote terms"
                  />
                </div>
              </div>
            )}

            {outcome === 'Not interested' && (
              <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-rose-950">
                  <UserX className="size-3.5" />
                  Close lead
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-rose-950">Reason *</Label>
                  <select
                    value={closedReason}
                    onChange={(e) => setClosedReason(e.target.value as ClosedReason)}
                    className="h-8 w-full rounded-lg border border-rose-200 bg-background px-2.5 text-sm"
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
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-rose-950">Note (optional)</Label>
                  <Input
                    value={closedNote}
                    onChange={(e) => setClosedNote(e.target.value)}
                    className="bg-background"
                    placeholder="Optional closing detail"
                  />
                </div>
              </div>
            )}

            {outcome === 'Not now' && (
              <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-violet-950">
                  <Archive className="size-3.5" />
                  Archive (BR-10)
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-violet-950">Revisit date *</Label>
                  <Input
                    type="date"
                    required
                    value={archiveRevisitDate}
                    onChange={(e) => setArchiveRevisitDate(e.target.value)}
                    className="bg-background"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-violet-950">Reason *</Label>
                  <Input
                    required
                    value={archiveReason}
                    onChange={(e) => setArchiveReason(e.target.value)}
                    className="bg-background"
                  />
                </div>
              </div>
            )}
          </div>
          <SheetFooter className="border-t border-border bg-muted/20 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!outcome}>
            <CheckCircle2 className="size-4" />
              Complete
            </Button>
          </SheetFooter>
        b</form>
      </SheetContent>
    </Sheet>
  );
};
