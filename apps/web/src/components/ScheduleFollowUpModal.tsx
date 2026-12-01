import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Lead, FollowUpType } from '@shared/types';
import { Calendar, AlertTriangle } from 'lucide-react';
import { canSnoozeFollowUp } from '@shared/domain';
import { NonWorkingDayPrompt } from './NonWorkingDayPrompt';
import { userSelectLabel } from './OnLeaveBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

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

  const existingPending = lead ? getLeadPendingFollowUp(lead.id) : null;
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
    if (!lead) return;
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
    <Sheet open={isOpen && !!lead} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-lg"
        showCloseButton
      >
        <SheetHeader className="border-b border-border bg-muted/40 px-5 py-4 text-left">
          <div className="flex items-start gap-3 pr-8">
            <div className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Calendar className="size-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <SheetTitle>
                {isRescheduling ? 'Reschedule follow-up' : 'Schedule next step'}
              </SheetTitle>
              <SheetDescription className="truncate">
                {lead?.companyName}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {willBeFourthSnooze && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-950">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="size-3.5 text-amber-600" />
                  4th postponement — reason required
                </div>
                <p className="mt-1 text-[11px] text-amber-800">
                  Firm policy allows 3 snoozes. The 4th needs a formal reason.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Quick pick</Label>
              <div className="flex flex-wrap gap-1.5">
                {quickChips.map((chip) => {
                  const targetD = getDateFromDays(chip.days);
                  const active = followUpDate === targetD;
                  return (
                    <Button
                      key={chip.label}
                      type="button"
                      size="sm"
                      variant={active ? 'default' : 'outline'}
                      className="h-7 text-xs"
                      onClick={() => setFollowUpDate(targetD)}
                    >
                      {chip.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="fu-date" className="text-xs">Due date *</Label>
                <Input
                  id="fu-date"
                  type="date"
                  required
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fu-type" className="text-xs">Type</Label>
                <select
                  id="fu-type"
                  value={followUpType}
                  onChange={(e) => setFollowUpType(e.target.value as FollowUpType)}
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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

            {lead && (
              <NonWorkingDayPrompt
                selectedDate={followUpDate}
                workingDays={settings.workingDays}
                holidays={settings.holidays}
                onDateChange={setFollowUpDate}
              />
            )}

            <div className="space-y-1.5">
              <Label htmlFor="fu-purpose" className="text-xs">Purpose / agenda *</Label>
              <Input
                id="fu-purpose"
                required
                placeholder="e.g. Discuss GST turnover and schedule audit"
                value={followUpPurpose}
                onChange={(e) => setFollowUpPurpose(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fu-assignee" className="text-xs">
                Assigned consultant
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Lead ownership stays unchanged.
              </p>
              <select
                id="fu-assignee"
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {users
                  .filter((u) => u.active)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {userSelectLabel(
                        u,
                        simulatedDate,
                        lead && u.id === lead.ownerId ? ' (Lead Owner)' : ''
                      )}
                    </option>
                  ))}
              </select>
            </div>

            {willBeFourthSnooze && (
              <div className="space-y-1.5">
                <Label htmlFor="fu-snooze" className="text-xs text-amber-900">
                  Reason for 4th postponement *
                </Label>
                <Input
                  id="fu-snooze"
                  required
                  placeholder="e.g. Client traveling until 20 Oct"
                  value={snoozeReason}
                  onChange={(e) => setSnoozeReason(e.target.value)}
                  className="border-amber-300"
                />
              </div>
            )}
          </div>

          <SheetFooter className="border-t border-border bg-muted/20 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Save follow-up</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
};
