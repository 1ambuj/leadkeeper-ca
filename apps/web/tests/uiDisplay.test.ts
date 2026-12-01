import assert from 'node:assert/strict';
import { formatRupees } from '@shared/domain';
import {
  formatUnreadBadgeCount,
  rateTone,
} from '../src/lib/uiDisplay';

console.log('--- uiDisplay: bell badge & rate tones ---');

assert.equal(formatUnreadBadgeCount(0), null);
assert.equal(formatUnreadBadgeCount(-1), null);
assert.equal(formatUnreadBadgeCount(1), '1');
assert.equal(formatUnreadBadgeCount(9), '9');
assert.equal(formatUnreadBadgeCount(10), '9+');
assert.equal(formatUnreadBadgeCount(99), '9+');

assert.equal(rateTone(null), 'none');
assert.equal(rateTone(100), 'green');
assert.equal(rateTone(90), 'green');
assert.equal(rateTone(89), 'amber');
assert.equal(rateTone(70), 'amber');
assert.equal(rateTone(69), 'red');
assert.equal(rateTone(0), 'red');

assert.equal(formatRupees(300_000), '₹3,000.00');
assert.equal(formatRupees(9_000_000), '₹90,000.00');
assert.equal(formatRupees(123_456_700), '₹12,34,567.00');

console.log('  uiDisplay tests passed.');
