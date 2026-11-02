import { DEFAULT_APP_SETTINGS } from '@shared/config/appConfig';
import { SERVICE_OPTIONS } from '../src/data/seedData';
import {
  applyDefaultFollowUpDate,
  buildFollowUpExportRows,
  buildImportedRecords,
  buildLeadExportRows,
  classifyImportRows,
  findPriorImport,
  formatImportDate,
  hashImportContent,
  matchImportHeaders,
  moveWarningDatesToNextWorkingDay,
  protectSpreadsheetCell,
  visibleImportHistory,
  type ImportCellRow,
} from '@shared/domain';
import { getVisibleLeads } from '@shared/domain';
import { FollowUp, ImportHistoryRecord, Lead, User } from '@shared/types';

console.log('--- Running Import & Export Tests ---');

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function person(id: string, role: User['role'], name: string, extra: Partial<User> = {}): User {
  return {
    id,
    name,
    shortName: name.split(' ')[0],
    email: `${id}@ssa.test`,
    mobile: '9876543210',
    role,
    designation: role === 'admin' ? 'Admin' : 'Consultant',
    active: true,
    avatarColor: 'bg-slate-600',
    ...extra,
  };
}

const admin = person('admin-a', 'admin', 'Suresh Sharma');
const consultant = person('owner-a', 'consultant', 'Amit Verma');
const other = person('other-a', 'consultant', 'Neha Joshi');
const inactive = person('off-a', 'consultant', 'Priya Shah', { active: false, email: 'priya@ssa.test' });
const onLeave = person('leave-a', 'consultant', 'Rahul Roy', {
  email: 'rahul@ssa.test',
  onLeaveFrom: '2026-10-01',
  onLeaveTo: '2026-10-20',
});

const today = '2026-10-09';
const sources = DEFAULT_APP_SETTINGS.leadSources.filter((item) => item.active).map((item) => item.name);
const hiddenSettings = { ...DEFAULT_APP_SETTINGS, visibility: { consultantsCanViewOtherLeads: false } };

function row(overrides: Partial<ImportCellRow> = {}): ImportCellRow {
  return {
    companyName: 'Example Traders',
    contactPerson: 'R. Mehta',
    mobile: '9876543210',
    email: 'mehta@example.com',
    pan: 'ABCDE1234F',
    city: 'Mumbai',
    source: 'Referral',
    referredBy: '',
    services: 'GST Return & Audit',
    priority: 'Warm',
    ownerEmail: '',
    followUpDate: '12/10/2026',
    ...overrides,
  };
}

function classify(rows: ImportCellRow[], actor: User = admin, existing: Lead[] = [], settings = DEFAULT_APP_SETTINGS) {
  return classifyImportRows({
    rows,
    actor,
    users: [admin, consultant, other, inactive, onLeave],
    existingLeads: existing,
    settings,
    allowedSources: sources,
    allowedServices: SERVICE_OPTIONS,
    today,
  });
}

const reversed = matchImportHeaders([
  '  NEXT   FOLLOW-UP DATE ',
  'Priority',
  'Owner email',
  'Services',
  'SOURCE',
  'Referred by',
  'City',
  'pan',
  'Email',
  'Mobile',
  'Contact person',
  'Company   name',
]);
assert(reversed.ok, reversed.error || 'headers should match');
assert(reversed.indexes.mobile === 9, 'mobile column should be found by header, not position');
assert(reversed.indexes.companyName === 11, 'company name should ignore extra spaces and case');
assert(!matchImportHeaders(['Company name', 'Mobile']).ok, 'missing required columns should fail');

const mobileError = classify([row({ mobile: '12345' })]).rows[0];
assert(mobileError.status === 'error' && mobileError.reasons.includes('Mobile must be 10 digits'), 'bad mobile');

const panError = classify([row({ pan: 'BADPAN' })]).rows[0];
assert(panError.status === 'error' && panError.reasons.some((reason) => reason.includes('PAN')), 'bad PAN');

const emailError = classify([row({ email: 'not-an-email' })]).rows[0];
assert(emailError.status === 'error' && emailError.reasons.includes('Email format is invalid'), 'bad email');

const nameError = classify([row({ companyName: '', contactPerson: '   ' })]).rows[0];
assert(nameError.reasons.includes('Contact name or company name is required'), 'missing name');

const sourceError = classify([row({ source: 'Billboard' })]).rows[0];
assert(sourceError.reasons.includes('Source is not in the allowed list'), 'unknown source');

const priorityError = classify([row({ priority: 'Urgent' })]).rows[0];
assert(priorityError.reasons.includes('Priority is not in the allowed list'), 'unknown priority');

const pastError = classify([row({ followUpDate: '01/10/2026' })]).rows[0];
assert(pastError.reasons.includes('Next follow-up date is in the past'), 'past follow-up date');

const missingDate = classify([row({ followUpDate: '' })]).rows[0];
assert(missingDate.reasons.includes('Next follow-up date is required'), 'missing follow-up date');
const withDefault = classify(applyDefaultFollowUpDate([row({ followUpDate: '' })], '2026-10-12')).rows[0];
assert(withDefault.status === 'valid' && withDefault.followUpDateIso === '2026-10-12', 'default date fills a blank row and is still validated');

const holiday = classify([row({ followUpDate: '20/10/2026' })]).rows[0];
assert(holiday.status === 'warning' && holiday.reasons.some((reason) => reason.includes('Dussehra')), 'holiday is a warning');
const moved = classify(moveWarningDatesToNextWorkingDay([holiday], DEFAULT_APP_SETTINGS)).rows[0];
assert(moved.status === 'valid' && moved.followUpDateIso === '2026-10-21', 'move warning to the next working day');

const consultantOther = classify([row({ ownerEmail: other.email })], consultant).rows[0];
assert(consultantOther.reasons.includes('A consultant can only import leads they own'), 'consultant cannot assign another owner');
const consultantSelf = classify([row({ ownerEmail: '' })], consultant).rows[0];
assert(consultantSelf.status === 'valid' && consultantSelf.ownerId === consultant.id, 'blank owner becomes the importer');
const adminAssigns = classify([row({ ownerEmail: consultant.email })], admin).rows[0];
assert(adminAssigns.status === 'valid' && adminAssigns.ownerId === consultant.id, 'admin can assign another active owner');
assert(classify([row({ ownerEmail: 'missing@ssa.test' })]).rows[0].reasons.includes('Owner email not found'), 'unknown owner');
assert(classify([row({ ownerEmail: inactive.email })]).rows[0].reasons.includes('Owner is inactive'), 'inactive owner');
assert(classify([row({ ownerEmail: onLeave.email })], admin).rows[0].reasons.includes('Owner is on leave and has no backup'), 'leave without backup');

const inFile = classify([
  row({ mobile: '9876543210', email: 'one@example.com', pan: 'ABCDE1234F' }),
  row({ companyName: 'Second Co', mobile: '9876543210', email: 'two@example.com', pan: 'AAAAA9999A' }),
]);
assert(inFile.rows[1].status === 'duplicate' && inFile.rows[1].reasons.includes('Duplicate of row 2 in this file'), 'duplicate inside the file');

const existing: Lead = {
  id: 'lead-existing',
  companyName: 'Hidden Traders',
  contactPerson: 'Hidden',
  mobile: '9123456780',
  email: 'hidden@example.com',
  pan: 'BBBBB1111B',
  city: 'Pune',
  source: 'Website',
  services: [],
  priority: 'Cold',
  status: 'New',
  ownerId: other.id,
  createdById: other.id,
  createdAt: '2026-10-01T00:00:00.000Z',
  lastActivityAt: '2026-10-01T00:00:00.000Z',
  consecutiveNoAnswers: 0,
};
const visibleDup = classify([row({ mobile: '9123456780', email: '', pan: '' })], admin, [existing]).rows[0];
assert(visibleDup.status === 'duplicate' && visibleDup.reasons.includes('Duplicate of Hidden Traders'), 'duplicate of an existing lead');
const hiddenDup = classify([row({ mobile: '9123456780', email: '', pan: '' })], consultant, [existing], hiddenSettings).rows[0];
assert(
  hiddenDup.duplicateHidden && hiddenDup.reasons.includes('Duplicate of an existing lead (details hidden)'),
  'consultant must not see the other owner details'
);
assert(!hiddenDup.reasons.some((reason) => reason.includes('Hidden Traders')), 'hidden duplicate message stays generic');

const formula = classify([row({ companyName: '=SUM(1+1)' })]).rows[0];
assert(formula.reasons.includes('Cell looks like a spreadsheet formula'), 'formula-like import cell is rejected');
assert(protectSpreadsheetCell('=cmd') === "'=cmd", 'export prefixes =');
assert(protectSpreadsheetCell('+1') === "'+1", 'export prefixes +');
assert(protectSpreadsheetCell('-1') === "'-1", 'export prefixes -');
assert(protectSpreadsheetCell('@cmd') === "'@cmd", 'export prefixes @');
assert(protectSpreadsheetCell('Safe') === 'Safe', 'plain text is unchanged');

const sameHash = hashImportContent(JSON.stringify([row()]));
const prior: ImportHistoryRecord = {
  id: 'imp-1',
  fileName: 'leads.xlsx',
  fileHash: sameHash,
  userId: admin.id,
  userName: admin.name,
  importedAt: '2026-10-09T10:00:00.000Z',
  importedCount: 1,
  skippedCount: 0,
  errorCount: 0,
};
const found = findPriorImport([prior], sameHash);
assert(found?.userName === admin.name, 'same file hash finds the earlier import');
assert(findPriorImport([prior], 'different') === null, 'a different file is not a reimport');
const ownHistory = visibleImportHistory([prior, { ...prior, id: 'imp-2', userId: consultant.id, userName: consultant.name }], consultant);
assert(ownHistory.length === 1 && ownHistory[0].userId === consultant.id, 'consultant history is only their own');

const hiddenLead: Lead = { ...existing, id: 'lead-hidden', companyName: '=Other Co', mobile: '9000000001', ownerId: other.id };
const ownLead: Lead = { ...existing, id: 'lead-own', companyName: 'My Co', mobile: '9000000002', ownerId: consultant.id, email: 'mine@example.com' };
const exported = buildLeadExportRows(getVisibleLeads(consultant, [hiddenLead, ownLead], hiddenSettings), [consultant, other]);
assert(exported.some((line) => line.includes('My Co')), 'export includes a visible lead');
assert(!exported.some((line) => line.join(' ').includes('Other Co')), 'export omits a lead the user cannot see');
assert(exported.some((line) => line.includes("'=Other Co")) === false, 'hidden formula lead is not exported');
assert(exported[0][0] === 'Company name', 'export has a header row');
assert(formatImportDate('2026-10-12') === '12/10/2026', 'dates export as DD/MM/YYYY');

const followUp: FollowUp = {
  id: 'fu-1',
  leadId: hiddenLead.id,
  dueDate: '2026-10-12',
  type: 'Call',
  purpose: 'Check',
  assignedToId: other.id,
  createdById: other.id,
  createdAt: '2026-10-01T00:00:00.000Z',
  status: 'Pending',
  snoozeCount: 0,
};
const followExport = buildFollowUpExportRows([followUp], getVisibleLeads(consultant, [hiddenLead, ownLead], hiddenSettings), [other]);
assert(followExport.length === 1, 'follow-up export drops rows for hidden leads');

const built = buildImportedRecords({
  rows: classify([row()]).rows,
  actor: admin,
  fileName: 'leads.xlsx',
  nowIso: '2026-10-09T10:00:00.000Z',
  includeDuplicates: false,
  duplicateReason: '',
  nextIds: () => 'new-id',
});
assert(built.leads.length === 1, 'valid row becomes a lead');
assert(built.followUps[0].type === 'Call' && built.followUps[0].purpose === 'Initial follow-up (imported)', 'imported follow-up');
assert(built.logs[0].action === 'Imported from leads.xlsx', 'activity names the file');

const blocked = buildImportedRecords({
  rows: inFile.rows,
  actor: admin,
  fileName: 'leads.xlsx',
  nowIso: '2026-10-09T10:00:00.000Z',
  includeDuplicates: true,
  duplicateReason: '   ',
  nextIds: () => 'new-id',
});
assert(blocked.error === 'Enter a reason to import duplicate rows.', 'duplicate import needs a reason');

console.log('? Import & export tests passed');
