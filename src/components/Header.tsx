import React from 'react';
import { useApp } from '../context/AppContext';
import {
  Calendar,
  Clock,
  UserCheck,
  Bell,
  Plus,
  RefreshCw,
  FastForward,
  RotateCcw,
  BookOpen,
  ShieldAlert,
  ChevronDown,
  Sliders,
  Users as UsersIcon,
} from 'lucide-react';

import { formatISTDateOnly, isUserOnLeave } from '../utils/dateUtils';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface HeaderProps {
  onOpenQuickAdd: () => void;
  onOpenNotifications: () => void;
  onOpenExplainer: () => void;
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onSelectLeadId?: (id: string | null) => void;
}

const NAV = [
  { id: 'today', label: "Today's Actions", icon: Calendar },
  { id: 'leads', label: 'All Leads', icon: UserCheck },
  { id: 'dashboard', label: 'Partner Dashboard' },
  { id: 'audit', label: 'Audit Log' },
] as const;

export const Header: React.FC<HeaderProps> = ({
  onOpenQuickAdd,
  onOpenNotifications,
  onOpenExplainer,
  currentTab,
  setCurrentTab,
  onSelectLeadId,
}) => {
  const {
    users,
    currentUser,
    setCurrentUser,
    simulatedDate,
    advanceSimulatedDays,
    resetSimulatedDate,
    notifications,
    noNextStepCount,
    resetAllData,
  } = useApp();

  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const isSimulatedAdvanced = simulatedDate !== '2026-10-09';

  const goTo = (tab: string) => {
    onSelectLeadId?.(null);
    setCurrentTab(tab);
  };

  return (
    <header className="sticky top-0 z-30 border-b bg-background">
      {noNextStepCount > 0 && (
        <div className="bg-destructive px-4 py-1.5 text-xs font-medium text-white">
          <div className="mx-auto flex w-full max-w-7xl items-center gap-2">
            <ShieldAlert className="size-4 shrink-0" />
            <span>
              <strong>Safety net:</strong> {noNextStepCount} open lead
              {noNextStepCount > 1 ? 's have' : ' has'} no pending follow-up. Every lead needs a next step.
            </span>
            <Button
              variant="link"
              size="xs"
              className="ml-auto text-white"
              onClick={() => goTo('leads')}
            >
              Fix in Lead List
            </Button>
          </div>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-3 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-semibold tracking-tight text-primary-foreground">
            SSA
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight sm:text-base">
                SSA Pre-Sales Tracker
              </span>
              <Badge variant="secondary" className="hidden md:inline-flex">
                CA Firm
              </Badge>
            </div>
            <p className="hidden text-xs text-muted-foreground sm:block">
              SSA &amp; Associates · No lead ever forgotten
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Clock />
                <span className="hidden sm:inline">{formatISTDateOnly(simulatedDate)}</span>
                {isSimulatedAdvanced && (
                  <Badge variant="secondary" className="hidden lg:inline-flex">
                    Shifted
                  </Badge>
                )}
                <ChevronDown className="size-3 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="flex items-center justify-between font-normal">
                <span className="text-sm font-medium">Reminder simulator</span>
                {isSimulatedAdvanced && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => resetSimulatedDate()}
                  >
                    <RotateCcw />
                    Reset
                  </Button>
                )}
              </DropdownMenuLabel>
              <p className="px-2 pb-2 text-xs text-muted-foreground">
                Move the clock to test reminders and 1, 3, and 7 day escalations.
              </p>
              <div className="grid grid-cols-3 gap-1.5 px-1 pb-1">
                {[1, 3, 7].map((days) => (
                  <Button
                    key={days}
                    variant="secondary"
                    size="sm"
                    onClick={() => advanceSimulatedDays(days)}
                  >
                    <FastForward />
                    +{days}
                  </Button>
                ))}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => resetSimulatedDate()}>
                Reset to 9 Oct 2026
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Avatar size="sm">
                  <AvatarFallback className={currentUser.avatarColor}>
                    {currentUser.shortName.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden text-left sm:block">
                  <span className="block text-xs font-medium leading-none">
                    {currentUser.shortName}
                  </span>
                  <span className="text-[10px] font-normal text-muted-foreground">
                    {currentUser.role === 'admin' ? 'Admin / Partner' : 'Consultant'}
                  </span>
                </span>
                {isUserOnLeave(currentUser, simulatedDate) && (
                  <Badge variant="outline">Leave</Badge>
                )}
                <ChevronDown className="size-3 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel>Switch user</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {users.map((user) => {
                const onLeave = isUserOnLeave(user, simulatedDate);
                return (
                  <DropdownMenuItem
                    key={user.id}
                    onClick={() => setCurrentUser(user)}
                    className="items-start gap-2"
                  >
                    <Avatar size="sm">
                      <AvatarFallback className={user.avatarColor}>
                        {user.shortName.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{user.name}</span>
                        {user.role === 'admin' && <Badge variant="secondary">Partner</Badge>}
                        {onLeave && <Badge variant="outline">On leave</Badge>}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {user.designation}
                      </span>
                    </span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <ThemeToggle />

          <Button
            variant="outline"
            size="icon"
            onClick={onOpenNotifications}
            title="Notifications"
            className="relative"
          >
            <Bell />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold text-white">
                {unreadNotifCount}
              </span>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="hidden lg:inline-flex"
            onClick={onOpenExplainer}
          >
            <BookOpen />
            Rules
          </Button>

          <Button size="sm" onClick={onOpenQuickAdd}>
            <Plus />
            Add Lead
          </Button>
        </div>
      </div>

      <div className="border-t bg-muted/40">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 overflow-x-auto px-3 sm:px-6">
          <nav className="flex items-center gap-1 py-1.5">
            {NAV.map((item) => {
              const Icon = 'icon' in item ? item.icon : null;
              const active = currentTab === item.id;
              return (
                <Button
                  key={item.id}
                  variant={active ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => goTo(item.id)}
                >
                  {Icon ? <Icon /> : null}
                  {item.label}
                  {item.id === 'dashboard' && (
                    <Badge variant={active ? 'secondary' : 'outline'}>
                      {currentUser.role === 'admin' ? 'Admin' : 'Mine'}
                    </Badge>
                  )}
                </Button>
              );
            })}
            {currentUser.role === 'admin' && (
              <>
                <Button
                  variant={currentTab === 'users' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => goTo('users')}
                >
                  <UsersIcon />
                  Users
                </Button>
                <Button
                  variant={currentTab === 'settings' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => goTo('settings')}
                >
                  <Sliders />
                  Settings
                </Button>
              </>
            )}
          </nav>
          <Button variant="ghost" size="sm" onClick={resetAllData} title="Reset demo data">
            <RefreshCw />
            <span className="hidden md:inline">Reset demo</span>
          </Button>
        </div>
      </div>
    </header>
  );
};
