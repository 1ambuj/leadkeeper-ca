/**
 * Pure rules for Excel/CSV import and export.
 * No storage and no spreadsheet library here.
 */

import { ActivityLog, AppSettings, FollowUp, ImportHistoryRecord, Lead, Priority, User } from '../types';
import { getNonWorkingDayReason, getNextWorkingDay, isUserOnLeave } from '../utils/dateUtils';
import { getVisibleLeads } from './accessRules';
import { checkDuplicates, validateMobile, validatePan } from './validation';

export type ImportFieldKey =
  | 'companyName'
  | 'contactPerson'
  | 'mobile'
  | 'email'
  | 'pan'
  | 'city'
  | 'source'
  | 'referredBy'
  | 'services'
  | 'priority'
  | 'ownerEmail'
  | 'followUpDate';

export type ImportRowStatus = 'valid' | 'duplicate' | 'error' | 'warning';

export const IMPORT_COLUMNS: { key: ImportFieldKey; header: string }[] = [
  { key: 'companyName', header: 'Company name' },
  { key: 'contactPerson', header: 'Contact person' },
  { key: 'mobile', header: 'Mobile' },
  { key: 'email', header: 'Email' },
  { key: 'pan', header: 'PAN' },
  { key: 'city', header: 'City' },
  { key: 'source', header: 'Source' },
  { key: 'referredBy', header: 'Referred by' },
  { key: 'services', header: 'Services' },
  { key: 'priority', header: 'Priority' },
  { key: 'ownerEmail', header: 'Owner email' },
  { key: 'followUpDate', header: 'Next follow-up date' },
];

const HEADER_ALIASES: Record<ImportFieldKey, string[]> = {
  companyName: ['company name', 'company'],
  contactPerson: ['contact person', 'contact name', 'contact'],
  mobile: ['mobile', 'mobile number', 'phone'],
  email: ['email', 'email address'],
  pan: ['pan'],
  city: ['city'],
  source: ['source'],
  referredBy: ['referred by'],
  services: ['services', 'service'],
  priority: ['priority'],
  ownerEmail: ['owner email', 'owner'],
  followUpDate: ['next follow-up date', 'next follow up date', 'follow-up date', 'follow up date'],
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PRIORITIES: Priority[] = ['Hot', 'Warm', 'Cold'];

export interface ImportCellRow {
  [key: string]: string;
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  pan: string;
  city: string;
  source: string;
  referredBy: string;
  services: string;
  priority: string;
  ownerEmail: string;
  followUpDate: string;
}

export interface ClassifiedImportRow {
  rowNumber: number;
  cells: ImportCellRow;
  status: ImportRowStatus;
  reasons: string[];
  followUpDateIso: string;
  ownerId: string;
  companyName: string;
  contactPerson: string;
  source: string;
  priority: Priority | '';
  services: string[];
  duplicateHidden: boolean;
}

export interface ImportPreview {
  rows: ClassifiedImportRow[];
  counts: { valid: number; duplicate: number; error: number; warning: number };
  priorImport: ImportHistoryRecord | null;
}

export function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Match columns by header text. Order does not matter. */
export function matchImportHeaders(headerRow: string[]): {
  ok: boolean;
  error?: string;
  indexes: Partial<Record<ImportFieldKey, number>>;
} {
  const indexes: Partial<Record<ImportFieldKey, number>> = {};
  headerRow.forEach((header, index) => {
    const normalized = normalizeHeader(header);
    if (!normalized) return;
    (Object.keys(HEADER_ALIASES) as ImportFieldKey[]).forEach((key) => {
      if (HEADER_ALIASES[key].includes(normalized) && indexes[key] === undefined) {
        indexes[key] = index;
      }
    });
  });

  const missing: string[] = [];
  if (indexes.companyName === undefined && indexes.contactPerson === undefined) {
    missing.push('Company name or Contact person');
  }
  (['mobile', 'source', 'priority', 'followUpDate'] as ImportFieldKey[]).forEach((key) => {
    if (indexes[key] === undefined) {
      missing.push(IMPORT_COLUMNS.find((column) => column.key === key)?.header || key);
    }
  });

  if (missing.length > 0) {
    return { ok: false, error: `Missing column: ${missing.join(', ')}`, indexes };
  }
  return { ok: true, indexes };
}

export function cellsFromSheetRow(
  raw: string[],
  indexes: Partial<Record<ImportFieldKey, number>>
): ImportCellRow {
  const read = (key: ImportFieldKey) => {
    const index = indexes[key];
    if (index === undefined) return '';
    return String(raw[index] ?? '').trim();
  };
  return {
    companyName: read('companyName'),
    contactPerson: read('contactPerson'),
    mobile: read('mobile'),
    email: read('email'),
    pan: read('pan'),
    city: read('city'),
    source: read('source'),
    referredBy: read('referredBy'),
    services: read('services'),
    priority: read('priority'),
    ownerEmail: read('ownerEmail'),
    followUpDate: read('followUpDate'),
  };
}

/** Spreadsheet formula injection. Export prefixes; import rejects the same characters. */
export function protectSpreadsheetCell(value: string): string {
  const text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) return `'${text}`;
  return text;
}

export function formulaInjectionError(value: string): string | null {
  const text = value.trim().replace(/^'+/, '');
  if (/^[=+\-@]/.test(text)) return 'Cell looks like a spreadsheet formula';
  return null;
}

export function hashImportContent(content: string): string {
  let hash = 5381;
  for (let i = 0; i < content.length; i += 1) {
    hash = ((hash << 5) + hash) ^ content.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

export function findPriorImport(
  history: ImportHistoryRecord[],
  fileHash: string
): ImportHistoryRecord | null {
  return history.find((record) => record.fileHash === fileHash) || null;
}

export function visibleImportHistory(
  history: ImportHistoryRecord[],
  user: User
): ImportHistoryRecord[] {
  if (user.role === 'admin') return history;
  return history.filter((record) => record.userId === user.id);
}

export function parseImportDate(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== day) {
    return null;
  }
  return iso;
}

export function formatImportDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

function matchList(value: string, allowed: string[]): string | null {
  const found = allowed.find((item) => item.toLowerCase() === value.trim().toLowerCase());
  return found || null;
}

export function applyDefaultFollowUpDate(rows: ImportCellRow[], dateIso: string): ImportCellRow[] {
  const display = formatImportDate(dateIso);
  return rows.map((row) => (row.followUpDate.trim() ? row : { ...row, followUpDate: display }));
}

export function moveWarningDatesToNextWorkingDay(
  rows: ClassifiedImportRow[],
  settings: AppSettings
): ImportCellRow[] {
  return rows.map((row) => {
    if (row.status !== 'warning' || !row.followUpDateIso) return row.cells;
    const next = getNextWorkingDay(row.followUpDateIso, settings.workingDays, settings.holidays, false);
    return { ...row.cells, followUpDate: formatImportDate(next) };
  });
}

export function classifyImportRows(input: {
  rows: ImportCellRow[];
  actor: User;
  users: User[];
  existingLeads: Lead[];
  settings: AppSettings;
  allowedSources: string[];
  allowedServices: string[];
  today: string;
  fileHash?: string;
  history?: ImportHistoryRecord[];
}): ImportPreview {
  const visibleIds = new Set(getVisibleLeads(input.actor, input.existingLeads, input.settings).map((lead) => lead.id));
  const classified: ClassifiedImportRow[] = [];

  input.rows.forEach((cells, index) => {
    const reasons: string[] = [];
    const warnings: string[] = [];
    let duplicateHidden = false;

    (Object.values(cells) as string[]).forEach((value) => {
      const formulaError = formulaInjectionError(value);
      if (formulaError && !reasons.includes(formulaError)) reasons.push(formulaError);
    });

    const companyName = cells.companyName.trim();
    const contactPerson = cells.contactPerson.trim();
    if (!companyName && !contactPerson) {
      reasons.push('Contact name or company name is required');
    }

    const mobileResult = validateMobile(cells.mobile);
    if (!mobileResult.isValid) {
      const digits = cells.mobile.replace(/\D/g, '');
      reasons.push(digits.length === 10 ? (mobileResult.error || 'Mobile must be 10 digits') : 'Mobile must be 10 digits');
    }

    if (cells.pan.trim()) {
      const panResult = validatePan(cells.pan);
      if (!panResult.isValid) reasons.push(panResult.error || 'PAN format is invalid');
    }

    if (cells.email.trim() && !EMAIL_PATTERN.test(cells.email.trim())) {
      reasons.push('Email format is invalid');
    }

    const source = matchList(cells.source, input.allowedSources);
    if (!cells.source.trim()) reasons.push('Source is required');
    else if (!source) reasons.push('Source is not in the allowed list');

    const priority = matchList(cells.priority, PRIORITIES) as Priority | null;
    if (!cells.priority.trim()) reasons.push('Priority is required');
    else if (!priority) reasons.push('Priority is not in the allowed list');

    const services = cells.services
      .split(/[,;]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => matchList(item, input.allowedServices));
    if (services.some((item) => item === null)) {
      reasons.push('One or more services are not in the allowed list');
    }

    let owner: User | undefined;
    if (!cells.ownerEmail.trim()) {
      owner = input.actor;
    } else {
      owner = input.users.find((user) => user.email.toLowerCase() === cells.ownerEmail.trim().toLowerCase());
      if (!owner) reasons.push('Owner email not found');
      else if (!owner.active) reasons.push('Owner is inactive');
    }

    if (owner && owner.active && isUserOnLeave(owner, input.today) && !owner.backupUserId) {
      reasons.push('Owner is on leave and has no backup');
    }

    if (owner && input.actor.role !== 'admin' && owner.id !== input.actor.id) {
      reasons.push('A consultant can only import leads they own');
    }

    let followUpDateIso = '';
    if (!cells.followUpDate.trim()) {
      reasons.push('Next follow-up date is required');
    } else {
      const parsed = parseImportDate(cells.followUpDate);
      if (!parsed) reasons.push('Next follow-up date must be DD/MM/YYYY');
      else if (parsed < input.today) reasons.push('Next follow-up date is in the past');
      else {
        followUpDateIso = parsed;
        const nonWorking = getNonWorkingDayReason(parsed, input.settings.workingDays, input.settings.holidays);
        if (nonWorking) warnings.push(`Next follow-up date falls on ${nonWorking}`);
      }
    }

    const cleanMobile = cells.mobile.replace(/\D/g, '').slice(-10);
    if (cleanMobile.length === 10) {
      const existingMatches = checkDuplicates(input.existingLeads, cleanMobile, cells.email, cells.pan);
      const earlierRows = classified.filter((row) => {
        const earlierMobile = row.cells.mobile.replace(/\D/g, '').slice(-10);
        const sameMobile = earlierMobile.length === 10 && earlierMobile === cleanMobile;
        const sameEmail = cells.email.trim() && row.cells.email.trim().toLowerCase() === cells.email.trim().toLowerCase();
        const samePan = cells.pan.trim() && row.cells.pan.trim().toUpperCase() === cells.pan.trim().toUpperCase();
        return sameMobile || sameEmail || samePan;
      });
      if (existingMatches.length > 0) {
        const hidden = existingMatches.every((lead) => !visibleIds.has(lead.id));
        duplicateHidden = hidden;
        reasons.push(hidden ? 'Duplicate of an existing lead (details hidden)' : `Duplicate of ${existingMatches[0].companyName}`);
      }
      if (earlierRows.length > 0) {
        reasons.push(`Duplicate of row ${earlierRows[0].rowNumber} in this file`);
      }
    }

    let status: ImportRowStatus = 'valid';
    if (reasons.some((reason) => reason.startsWith('Duplicate'))) status = 'duplicate';
    if (reasons.some((reason) => !reason.startsWith('Duplicate'))) status = 'error';
    else if (status !== 'duplicate' && warnings.length > 0) status = 'warning';

    const row: ClassifiedImportRow = {
      rowNumber: index + 2,
      cells,
      status,
      reasons: status === 'warning' ? warnings : reasons,
      followUpDateIso,
      ownerId: owner?.id || '',
      companyName: companyName || contactPerson,
      contactPerson: contactPerson || companyName,
      source: source || '',
      priority: priority || '',
      services: services.filter((item): item is string => Boolean(item)),
      duplicateHidden,
    };
    classified.push(row);
  });

  const counts = {
    valid: classified.filter((row) => row.status === 'valid').length,
    duplicate: classified.filter((row) => row.status === 'duplicate').length,
    error: classified.filter((row) => row.status === 'error').length,
    warning: classified.filter((row) => row.status === 'warning').length,
  };

  return {
    rows: classified,
    counts,
    priorImport: input.fileHash ? findPriorImport(input.history || [], input.fileHash) : null,
  };
}

export function rowsReadyToImport(
  rows: ClassifiedImportRow[],
  includeDuplicates: boolean,
  duplicateReason: string
): { ok: boolean; error?: string; rows: ClassifiedImportRow[] } {
  const selected = rows.filter((row) => {
    if (row.status === 'valid' || row.status === 'warning') return true;
    return row.status === 'duplicate' && includeDuplicates;
  });
  if (includeDuplicates && rows.some((row) => row.status === 'duplicate') && !duplicateReason.trim()) {
    return { ok: false, error: 'Enter a reason to import duplicate rows.', rows: [] };
  }
  if (selected.length === 0) {
    return { ok: false, error: 'There are no rows ready to import.', rows: [] };
  }
  return { ok: true, rows: selected };
}

export function buildImportedRecords(input: {
  rows: ClassifiedImportRow[];
  actor: User;
  fileName: string;
  nowIso: string;
  includeDuplicates: boolean;
  duplicateReason: string;
  nextIds: () => string;
}): { leads: Lead[]; followUps: FollowUp[]; logs: Omit<ActivityLog, 'id'>[]; error?: string } {
  const ready = rowsReadyToImport(input.rows, input.includeDuplicates, input.duplicateReason);
  if (!ready.ok) return { leads: [], followUps: [], logs: [], error: ready.error };

  const leads: Lead[] = [];
  const followUps: FollowUp[] = [];
  const logs: Omit<ActivityLog, 'id'>[] = [];

  ready.rows.forEach((row) => {
    const leadId = input.nextIds();
    const lead: Lead = {
      id: leadId,
      companyName: row.companyName,
      contactPerson: row.contactPerson,
      mobile: row.cells.mobile.replace(/\D/g, '').slice(-10),
      email: row.cells.email.trim(),
      pan: row.cells.pan.trim().toUpperCase() || undefined,
      city: row.cells.city.trim(),
      source: row.source as Lead['source'],
      referredBy: row.cells.referredBy.trim() || undefined,
      services: row.services,
      priority: row.priority as Priority,
      status: 'New',
      ownerId: row.ownerId,
      createdById: input.actor.id,
      createdAt: input.nowIso,
      lastActivityAt: input.nowIso,
      consecutiveNoAnswers: 0,
    };
    leads.push(lead);
    followUps.push({
      id: input.nextIds(),
      leadId,
      dueDate: row.followUpDateIso,
      type: 'Call',
      purpose: 'Initial follow-up (imported)',
      assignedToId: row.ownerId,
      createdById: input.actor.id,
      status: 'Pending',
      snoozeCount: 0,
      createdAt: input.nowIso,
    });
    logs.push({
      leadId,
      leadName: lead.companyName,
      userId: input.actor.id,
      userName: input.actor.name,
      action: `Imported from ${input.fileName}`,
      details: input.includeDuplicates && row.status === 'duplicate'
        ? `Imported from ${input.fileName}. Duplicate reason: ${input.duplicateReason.trim()}`
        : `Imported from ${input.fileName}`,
      timestamp: input.nowIso,
    });
  });

  return { leads, followUps, logs };
}

export function buildLeadExportRows(leads: Lead[], users: User[], followUps: FollowUp[] = []): string[][] {
  const header = ['Company name', 'Contact person', 'Mobile', 'Email', 'PAN', 'City', 'Source', 'Priority', 'Status', 'Owner', 'Next follow-up', 'Created'];
  const body = leads.map((lead) => {
    const owner = users.find((user) => user.id === lead.ownerId);
    const pending = followUps.find((item) => item.leadId === lead.id && item.status === 'Pending');
    return [
      lead.companyName,
      lead.contactPerson,
      lead.mobile,
      lead.email || '',
      lead.pan || '',
      lead.city,
      lead.source,
      lead.priority,
      lead.status,
      owner?.name || '',
      pending ? formatImportDate(pending.dueDate) : '',
      formatImportDate(lead.createdAt),
    ].map(protectSpreadsheetCell);
  });
  return [header, ...body];
}

export function buildFollowUpExportRows(
  followUps: FollowUp[],
  leads: Lead[],
  users: User[]
): string[][] {
  const header = ['Company', 'Due date', 'Type', 'Purpose', 'Assignee', 'Status'];
  const visibleIds = new Set(leads.map((lead) => lead.id));
  const body = followUps
    .filter((item) => visibleIds.has(item.leadId))
    .map((item) => {
      const lead = leads.find((row) => row.id === item.leadId);
      const assignee = users.find((user) => user.id === item.assignedToId);
      return [
        lead?.companyName || '',
        formatImportDate(item.dueDate),
        item.type,
        item.purpose,
        assignee?.name || '',
        item.status,
      ].map(protectSpreadsheetCell);
    });
  return [header, ...body];
}

export function exportUsesVisibleLeads(actor: User, leads: Lead[], settings: AppSettings): Lead[] {
  return getVisibleLeads(actor, leads, settings);
}

export function canImportLeads(user: User): boolean {
  return user.role === 'admin' || user.role === 'consultant';
}

export function priorImportMessage(record: ImportHistoryRecord): string {
  const when = new Date(record.importedAt);
  const dateText = Number.isNaN(when.getTime()) ? record.importedAt.slice(0, 10) : when.toLocaleDateString('en-GB');
  return `This file was already imported on ${dateText} by ${record.userName}`;
}

export function instructionLines(sources: string[], services: string[]): string[][] {
  return [
    ['Allowed source values'],
    ...sources.map((item) => [item]),
    [''],
    ['Allowed priority values'],
    ...PRIORITIES.map((item) => [item]),
    [''],
    ['Allowed service names'],
    ...services.map((item) => [item]),
    [''],
    ['Dates use DD/MM/YYYY. Leave owner email blank to assign the lead to yourself.'],
  ];
}

