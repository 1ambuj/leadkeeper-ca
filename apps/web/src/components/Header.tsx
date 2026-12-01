import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Clock,
  Bell,
  Plus,
  RefreshCw,
  FastForward,
  RotateCcw,
  BookOpen,
  ShieldAlert,
  ChevronDown,
  X,
} from 'lucide-react';

import { formatISTDateOnly } from '@shared/utils/dateUtils';
import { OnLeaveBadge } from './OnLeaveBadge';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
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
import {
  formatUnreadBadgeCount,
  SAFETY_BANNER_DISMISS_KEY,
  showDevTools,
} from '@/lib/uiDisplay';

interface HeaderProps {
  title: string;
  onOpenQuickAdd: () => void;
  onOpenNotifications: () => void;
  onOpenExplainer: () => void;
  setCurrentTab: (tab: string) => void;
  onSelectLeadId?: (id: string | null) => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  onOpenQuickAdd,
  onOpenNotifications,
  onOpenExplainer,
  setCurrentTab,
  onSelectLeadId,
}) => {
  const {
    currentUser,
    logout,
    simulatedDate,
    simulatedTime,
    setSimulatedTime,
    lastJobSummary,
    advanceSimulatedDays,
    resetSimulatedDate,
    notifications,
    noNextStepCount,
    resetAllData,
  } = useApp();

  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const unreadBadge = formatUnreadBadgeCount(unreadNotifCount);
  const isSimulatedAdvanced = simulatedDate !== '2026-10-09';
  const devTools = showDevTools();

  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(SAFETY_BANNER_DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const dismissBanner = () => {
    try {
      sessionStorage.setItem(SAFETY_BANNER_DISMISS_KEY, '1');
    } catch {
      /* ignore quota / private mode */
    }
    setBannerDismissed(true);
  };

  const goTo = (tab: string) => {
    onSelectLeadId?.(null);
    setCurrentTab(tab);
  };

  const showSafetyBanner = noNextStepCount > 0 && !bannerDismissed;

  return (
    <header className="sticky top-0 z-30 border-b bg-background">
      {showSafetyBanner && (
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
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-white hover:bg-white/15"
              onClick={dismissBanner}
              title="Dismiss for this session"
              aria-label="Dismiss safety banner"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex w-full items-center justify-between gap-3 px-3 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <SidebarTrigger />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{title}</p>
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              SSA &amp; Associates
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {devTools && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <Clock />
                  <span className="hidden sm:inline">{formatISTDateOnly(simulatedDate)} {simulatedTime}</span>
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
                  Move the clock to test reminders, the morning digest, and escalations.
                </p>
                <label className="block px-2 pb-2 text-xs text-muted-foreground">
                  Time
                  <input
                    type="time"
                    value={simulatedTime}
                    onChange={(event) => setSimulatedTime(event.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2 py-1 text-xs text-foreground"
                  />
                </label>
                {lastJobSummary && (
                  <p className="px-2 pb-2 text-xs text-foreground">{lastJobSummary}</p>
                )}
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
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="h-auto gap-2 px-2 py-1.5 sm:min-w-[11.5rem] sm:justify-start"
              >
                <Avatar size="sm" className="size-8">
                  <AvatarFallback className={`${currentUser.avatarColor} text-xs font-semibold`}>
                    {currentUser.shortName.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden min-w-0 flex-1 text-left sm:block">
                  <span className="block truncate text-sm font-medium leading-tight">
                    {currentUser.name}
                  </span>
                </span>
                <OnLeaveBadge user={currentUser} date={simulatedDate} />
                <ChevronDown className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="space-y-0.5 font-normal">
                <span className="block text-sm font-medium">{currentUser.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {currentUser.email}
                </span>
                <span className="mt-1 inline-flex">
                  {currentUser.role === 'admin' ? (
                    <Badge variant="secondary">Partner · Admin</Badge>
                  ) : (
                    <Badge variant="outline">Consultant</Badge>
                  )}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => goTo('settings')}>
                Settings &amp; notifications
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  void logout();
                }}
              >
                Sign out
              </DropdownMenuItem>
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
            {unreadBadge !== null && (
              <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold text-white">
                {unreadBadge}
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

          {devTools && (
            <Button variant="ghost" size="sm" onClick={resetAllData} title="Reset demo data">
              <RefreshCw />
              <span className="hidden lg:inline">Reset</span>
            </Button>
          )}

          <Button size="sm" onClick={onOpenQuickAdd}>
            <Plus />
            Add Lead
          </Button>
        </div>
      </div>
    </header>
  );
};
