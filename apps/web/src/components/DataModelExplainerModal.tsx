import React from 'react';
import { BookOpen, Database, ShieldCheck, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

interface DataModelExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataModelExplainerModal: React.FC<DataModelExplainerModalProps> = ({
  isOpen,
  onClose,
}) => {
  return (
    <Sheet open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-xl" showCloseButton>
        <SheetHeader className="border-b border-border bg-muted/40 px-5 py-4 text-left">
          <div className="flex items-start gap-3 pr-8">
            <div className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BookOpen className="size-4" />
            </div>
            <div className="space-y-1">
              <SheetTitle>Rules & data model</SheetTitle>
              <SheetDescription>
                How the tracker enforces “no lead forgotten”
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs text-muted-foreground">
          <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="size-4 text-primary" />
              Core rules
            </h3>
            <ul className="list-inside list-disc space-y-1.5 leading-relaxed">
              <li>
                <strong className="text-foreground">Next step:</strong> Every open lead must have
                exactly one pending follow-up.
              </li>
              <li>
                <strong className="text-foreground">Ownership:</strong> Follow-ups can be reassigned;
                lead ownership does not change with that.
              </li>
              <li>
                <strong className="text-foreground">History:</strong> History is permanent — completed
                follow-ups and notes are not deleted.
              </li>
              <li>
                <strong className="text-foreground">Close / archive:</strong> Closing and archiving
                need mandatory reasons (archive needs a revisit date).
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="flex items-center gap-2 border-b border-border pb-2 text-sm font-semibold text-foreground">
              <Database className="size-4 text-primary" />
              Main entities
            </h3>

            {[
              {
                title: 'User',
                body: 'Consultants and admins, leave dates, backup cover, notification prefs.',
              },
              {
                title: 'Lead',
                body: 'Company, contact, services, priority, status pipeline, owner, archive/close fields.',
              },
              {
                title: 'Follow-up',
                body: 'Due date, type, purpose, assignee, outcome, snooze count (4th needs a reason).',
              },
              {
                title: 'Notification',
                body: 'Due today → owner escalations → partner alerts; digests and meeting reminders.',
              },
              {
                title: 'Activity log',
                body: 'Immutable audit of status changes, notes, reassignments, and imports.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-lg border border-border bg-background p-3"
              >
                <div className="font-semibold text-foreground">{item.title}</div>
                <p className="mt-1 leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Clock className="size-4 text-primary" />
              Time simulator
            </h3>
            <p className="leading-relaxed">
              Advancing simulated date runs the reminder engine: overdue escalations, archive
              revisit wake-ups, and stale-lead alerts — without waiting for real calendar days.
            </p>
          </div>
        </div>

        <SheetFooter className="border-t border-border bg-muted/20">
          <Button onClick={onClose} className="w-full sm:w-auto">
            Close guide
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
