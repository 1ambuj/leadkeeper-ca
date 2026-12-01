import { Priority } from '@shared/types';
import { cn } from '@/lib/utils';

const DOT: Record<Priority, string> = {
  Hot: 'bg-rose-500',
  Warm: 'bg-amber-500',
  Cold: 'bg-blue-500',
};

export function PriorityDot({
  priority,
  className,
}: {
  priority: Priority;
  className?: string;
}) {
  return (
    <span
      className={cn('inline-block size-1.5 shrink-0 rounded-full', DOT[priority], className)}
      aria-hidden
    />
  );
}

/** Coloured dot + Hot / Warm / Cold (no emoji). */
export function PriorityLabel({
  priority,
  className,
  suffix,
}: {
  priority: Priority;
  className?: string;
  suffix?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <PriorityDot priority={priority} />
      <span>
        {priority}
        {suffix ?? ''}
      </span>
    </span>
  );
}
