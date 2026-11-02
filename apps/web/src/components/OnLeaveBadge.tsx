import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { User } from '@shared/types';
import { isUserOnLeave } from '@shared/utils/dateUtils';

type LeaveUser = Pick<User, 'onLeaveFrom' | 'onLeaveTo'> | null | undefined;

export function OnLeaveBadge({ user, date }: { user: LeaveUser; date: string }) {
  if (!isUserOnLeave(user, date) || !user?.onLeaveTo) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className="cursor-default">
          On leave
        </Badge>
      </TooltipTrigger>
      <TooltipContent>Returns {user.onLeaveTo}</TooltipContent>
    </Tooltip>
  );
}

export function userSelectLabel(user: User, date: string, extra = ''): string {
  const leave = isUserOnLeave(user, date) ? ` — On leave, back ${user.onLeaveTo}` : '';
  return `${user.name}${extra}${leave}`;
}
