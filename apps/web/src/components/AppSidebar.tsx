import { useApp } from '../context/AppContext';
import {
  itemLabel,
  navGroupsForRole,
  normalizeTab,
  settingsNavItem,
} from '../navigation/sidebarNav';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from '@/components/ui/sidebar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

interface AppSidebarProps {
  currentTab: string;
  onSelect: (tab: string) => void;
}

export function AppSidebar({ currentTab, onSelect }: AppSidebarProps) {
  const { currentUser, overdueCount } = useApp();
  const { setOpenMobile } = useSidebar();
  const isAdmin = currentUser.role === 'admin';
  const groups = navGroupsForRole(currentUser.role);
  const activeTab = normalizeTab(currentTab);
  const SettingsIcon = settingsNavItem.icon;

  const select = (tab: string) => {
    onSelect(tab);
    setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
            SSA
          </div>
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-sm font-semibold">Pre-Sales Tracker</p>
            <p className="truncate text-xs text-muted-foreground">SSA &amp; Associates</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const label = itemLabel(item, isAdmin);
                  const showOverdueBadge = item.tab === 'today' && overdueCount > 0;
                  return (
                    <SidebarMenuItem key={item.tab}>
                      <SidebarMenuButton
                        isActive={activeTab === item.tab}
                        tooltip={label}
                        onClick={() => select(item.tab)}
                      >
                        <span className="relative">
                          <Icon />
                          {showOverdueBadge && (
                            <span
                              className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-destructive opacity-0 group-data-[collapsible=icon]:opacity-100"
                              aria-hidden
                            />
                          )}
                        </span>
                        <span>{label}</span>
                      </SidebarMenuButton>
                      {showOverdueBadge && (
                        <SidebarMenuBadge className="bg-destructive text-white peer-data-active/menu-button:text-white">
                          {overdueCount}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t">
        <SidebarSeparator className="mx-0" />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={activeTab === settingsNavItem.tab}
              tooltip={settingsNavItem.title}
              onClick={() => select(settingsNavItem.tab)}
            >
              <SettingsIcon />
              <span>{settingsNavItem.title}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        <div className="flex items-center gap-2 rounded-md px-2 py-1.5 group-data-[collapsible=icon]:justify-center">
          <Avatar size="sm" className="size-8 shrink-0">
            <AvatarFallback className={`${currentUser.avatarColor} text-xs font-semibold`}>
              {currentUser.shortName.charAt(0)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-sm font-medium leading-tight">{currentUser.name}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {currentUser.role === 'admin' ? 'Partner · Admin' : 'Consultant'}
            </p>
          </div>
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
