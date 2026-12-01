import {
  Calendar,
  IndianRupee,
  LayoutDashboard,
  Mail,
  ScrollText,
  Settings,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@shared/types';

export type NavItem = {
  title: string;
  tab: string;
  icon: LucideIcon;
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

/** Tabs that consultants must never open (nav + App.tsx guard). */
export const ADMIN_ONLY_TABS = ['users', 'services', 'audit', 'outbox'] as const;

export type AdminOnlyTab = (typeof ADMIN_ONLY_TABS)[number];

const consultantNav: NavGroup[] = [
  {
    title: 'Work',
    items: [
      { title: "Today's Actions", tab: 'today', icon: Calendar },
      { title: 'My Leads', tab: 'leads', icon: UserCheck },
    ],
  },
  {
    title: 'Insights',
    items: [{ title: 'My stats', tab: 'dashboard', icon: LayoutDashboard }],
  },
];

const adminNav: NavGroup[] = [
  {
    title: 'Overview',
    items: [{ title: 'Dashboard', tab: 'dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Work',
    items: [
      { title: "Today's Actions", tab: 'today', icon: Calendar },
      { title: 'All Leads', tab: 'leads', icon: UserCheck },
    ],
  },
  {
    title: 'Administration',
    items: [
      { title: 'Users', tab: 'users', icon: Users },
      { title: 'Services & Prices', tab: 'services', icon: IndianRupee },
      { title: 'Audit Log', tab: 'audit', icon: ScrollText },
      { title: 'Email Outbox', tab: 'outbox', icon: Mail },
    ],
  },
];

/** Pinned in SidebarFooter for every role. */
export const settingsNavItem: NavItem = {
  title: 'Settings',
  tab: 'settings',
  icon: Settings,
};

export function navGroupsForRole(role: UserRole): NavGroup[] {
  return role === 'admin' ? adminNav : consultantNav;
}

/** @deprecated Use navGroupsForRole — kept name for older imports in tests. */
export function visibleNav(isAdmin: boolean): NavGroup[] {
  return navGroupsForRole(isAdmin ? 'admin' : 'consultant');
}

export function homeTabForRole(role: UserRole): string {
  return role === 'admin' ? 'dashboard' : 'today';
}

export function normalizeTab(tab: string): string {
  return tab === 'notification-settings' ? 'settings' : tab;
}

export function canAccessTab(role: UserRole, tab: string): boolean {
  const normalized = normalizeTab(tab);
  if ((ADMIN_ONLY_TABS as readonly string[]).includes(normalized)) {
    return role === 'admin';
  }
  return true;
}

/** Settings screen sections; only "notifications" is available to consultants. */
export const ADMIN_SETTINGS_SECTIONS = [
  'lead-rules',
  'reminders',
  'calendar',
  'lists',
  'visibility',
  'targets',
] as const;

export type SettingsSectionId =
  | 'notifications'
  | (typeof ADMIN_SETTINGS_SECTIONS)[number];

export function canAccessSettingsSection(
  role: UserRole,
  section: string
): boolean {
  if (section === 'notifications' || section === 'notification-settings') {
    return true;
  }
  if ((ADMIN_SETTINGS_SECTIONS as readonly string[]).includes(section)) {
    return role === 'admin';
  }
  return false;
}

export function itemLabel(item: NavItem, _isAdmin?: boolean): string {
  return item.title;
}

export function pageTitle(tab: string, isAdmin: boolean): string {
  const role: UserRole = isAdmin ? 'admin' : 'consultant';
  const normalized = normalizeTab(tab);

  if (normalized === 'settings') return 'Settings';

  for (const group of navGroupsForRole(role)) {
    const item = group.items.find((entry) => entry.tab === normalized);
    if (item) return item.title;
  }

  if (settingsNavItem.tab === normalized) return settingsNavItem.title;
  return 'SSA Pre-Sales Tracker';
}
