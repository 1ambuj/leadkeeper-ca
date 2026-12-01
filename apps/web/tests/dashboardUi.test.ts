import assert from 'node:assert/strict';
import { shortRupees } from '@shared/domain';
import {
  drillDownLeadsTab,
  formatPct,
  kpiProgress,
  resolvePeriod,
  varianceCue,
} from '../src/lib/dashboardUi';
import { itemLabel, navGroupsForRole } from '../src/navigation/sidebarNav';

console.log('--- dashboardUi + sidebar labels ---');

assert.equal(shortRupees(4_20_000_00), '₹4.2L');
assert.equal(shortRupees(1_20_00_000_00), '₹1.2Cr');

assert.equal(formatPct(null), 'No data');
assert.equal(formatPct(88), '88%');
assert.equal(kpiProgress(18, null), null);
assert.equal(kpiProgress(18, 25), 72);

const noTarget = varianceCue(10, null, true);
assert.equal(noTarget.tone, 'neutral');
assert.match(noTarget.label, /No target/i);

const ahead = varianceCue(30, 25, true);
assert.equal(ahead.tone, 'good');

assert.equal(drillDownLeadsTab('follow_up_overdue'), 'overdue');
assert.equal(drillDownLeadsTab('no_next_step'), 'no_next_step');
assert.equal(drillDownLeadsTab('stale'), 'stale');
assert.equal(drillDownLeadsTab('statutory_deadline'), null);

const month = resolvePeriod('this_month', '2026-12-15');
assert.equal(month.from, '2026-12-01');
assert.equal(month.to, '2026-12-31');

const last = resolvePeriod('last_month', '2026-12-15');
assert.equal(last.from, '2026-11-01');
assert.equal(last.to, '2026-11-30');

assert.equal(navGroupsForRole('consultant')[1].items[0].title, 'My stats');
assert.equal(navGroupsForRole('admin')[0].items[0].title, 'Dashboard');
assert.equal(
  itemLabel(navGroupsForRole('consultant')[1].items[0]),
  'My stats'
);

console.log('PASS: dashboardUi tile states, drill-down, shortRupees, sidebar labels');
