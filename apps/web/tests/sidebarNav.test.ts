import assert from 'node:assert/strict';
import {
  ADMIN_ONLY_TABS,
  ADMIN_SETTINGS_SECTIONS,
  canAccessSettingsSection,
  canAccessTab,
  homeTabForRole,
  navGroupsForRole,
  normalizeTab,
  settingsNavItem,
} from '../src/navigation/sidebarNav';

console.log('--- Running Sidebar Nav Role Order & Access Tests ---');

function flatTabs(role: 'admin' | 'consultant'): string[] {
  return navGroupsForRole(role).flatMap((g) => g.items.map((i) => i.tab));
}

function groupTitles(role: 'admin' | 'consultant'): string[] {
  return navGroupsForRole(role).map((g) => g.title);
}

// Consultant order: Work (Today, My Leads) then Insights (My stats / dashboard)
assert.deepEqual(groupTitles('consultant'), ['Work', 'Insights']);
assert.deepEqual(flatTabs('consultant'), ['today', 'leads', 'dashboard']);
assert.equal(
  navGroupsForRole('consultant')[0].items.map((i) => i.title).join('|'),
  "Today's Actions|My Leads"
);
assert.equal(navGroupsForRole('consultant')[1].items[0].title, 'My stats');

// Admin order: Overview, Work, Administration (Users, Audit, Outbox)
assert.deepEqual(groupTitles('admin'), ['Overview', 'Work', 'Administration']);
assert.deepEqual(flatTabs('admin'), [
  'dashboard',
  'today',
  'leads',
  'users',
  'services',
  'audit',
  'outbox',
]);
assert.equal(
  navGroupsForRole('admin')[2].items.map((i) => i.title).join('|'),
  'Users|Services & Prices|Audit Log|Email Outbox'
);
assert.equal(canAccessTab('consultant', 'services'), false);
assert.equal(canAccessTab('admin', 'services'), true);

// Settings is footer-only, not inside role groups
assert.ok(!flatTabs('consultant').includes('settings'));
assert.ok(!flatTabs('admin').includes('settings'));
assert.equal(settingsNavItem.tab, 'settings');

// No standalone notification-settings nav entry
assert.ok(!flatTabs('consultant').includes('notification-settings'));
assert.ok(!flatTabs('admin').includes('notification-settings'));

// Home by role
assert.equal(homeTabForRole('consultant'), 'today');
assert.equal(homeTabForRole('admin'), 'dashboard');

// Consultant blocked from admin-only tabs; settings still allowed
for (const tab of ADMIN_ONLY_TABS) {
  assert.equal(canAccessTab('consultant', tab), false, `consultant must not open ${tab}`);
  assert.equal(canAccessTab('admin', tab), true, `admin may open ${tab}`);
}
assert.equal(canAccessTab('consultant', 'settings'), true);
assert.equal(canAccessTab('consultant', 'notification-settings'), true);
assert.equal(canAccessTab('consultant', 'today'), true);
assert.equal(canAccessTab('consultant', 'dashboard'), true);
assert.equal(normalizeTab('notification-settings'), 'settings');

// Consultant cannot open admin Settings sections (logic guard, not only hidden UI)
assert.equal(canAccessSettingsSection('consultant', 'notifications'), true);
for (const section of ADMIN_SETTINGS_SECTIONS) {
  assert.equal(
    canAccessSettingsSection('consultant', section),
    false,
    `consultant must not open settings section ${section}`
  );
  assert.equal(canAccessSettingsSection('admin', section), true);
}

console.log('PASS: sidebarNav role orders and consultant admin-tab guards');
