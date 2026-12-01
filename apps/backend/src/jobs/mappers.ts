/**
 * Map Postgres rows → shared domain shapes for runReminderJob.
 */
import type {
  ActivityLog,
  AppSettings,
  Consultation,
  EmailOutboxRecord,
  FollowUp,
  Holiday,
  ImportHistoryRecord,
  Lead,
  LeadStatus,
  Note,
  Notification,
  User,
} from '@shared/types';
import { DEFAULT_APP_SETTINGS } from '@shared/config/appConfig';

function isoDate(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function isoDateTime(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function mapUserRow(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    name: String(row.name),
    shortName: String(row.short_name ?? row.name),
    email: String(row.email ?? ''),
    mobile: String(row.mobile ?? ''),
    role: row.role === 'admin' ? 'admin' : 'consultant',
    designation: String(row.designation ?? ''),
    active: Boolean(row.active),
    avatarColor: String(row.avatar_color ?? 'bg-slate-500'),
    backupUserId: row.backup_user_id ? String(row.backup_user_id) : undefined,
    onLeaveFrom: row.on_leave_from ? isoDate(row.on_leave_from) : undefined,
    onLeaveTo: row.on_leave_to ? isoDate(row.on_leave_to) : undefined,
    notificationPreferences: {
      emailDigest: row.email_digest_enabled !== false,
      emailReminders: row.email_reminders_enabled !== false,
    },
  };
}

export function mapLeadRow(row: Record<string, unknown>): Lead {
  return {
    id: String(row.id),
    companyName: String(row.company_name ?? ''),
    contactPerson: String(row.contact_person ?? ''),
    mobile: String(row.mobile ?? ''),
    email: String(row.email ?? ''),
    pan: row.pan ? String(row.pan) : undefined,
    city: String(row.city ?? ''),
    source: (row.source as Lead['source']) || 'Manual',
    referredBy: row.referred_by ? String(row.referred_by) : undefined,
    services: Array.isArray(row.services) ? (row.services as string[]) : [],
    priority: (row.priority as Lead['priority']) || 'Warm',
    status: (row.status as LeadStatus) || 'New',
    ownerId: String(row.owner_id),
    createdById: String(row.created_by_id),
    createdAt: isoDateTime(row.created_at),
    lastActivityAt: isoDateTime(row.last_activity_at ?? row.created_at),
    closedReason: row.closed_reason as Lead['closedReason'],
    closedNote: row.closed_note ? String(row.closed_note) : undefined,
    archiveRevisitDate: row.archive_revisit_date
      ? isoDate(row.archive_revisit_date)
      : undefined,
    archiveReason: row.archive_reason ? String(row.archive_reason) : undefined,
    previousStatus: row.previous_status as Lead['previousStatus'],
    staleNotificationSentAt: row.stale_notification_sent_at
      ? isoDateTime(row.stale_notification_sent_at)
      : undefined,
    consecutiveNoAnswers: Number(row.consecutive_no_answers ?? 0),
    estimatedFeePaise:
      row.estimated_fee_paise != null && row.estimated_fee_paise !== ''
        ? Number(row.estimated_fee_paise)
        : undefined,
    expectedCloseDate: row.expected_close_date
      ? isoDate(row.expected_close_date)
      : undefined,
    statutoryDeadline: row.statutory_deadline
      ? isoDate(row.statutory_deadline)
      : undefined,
  };
}

export function mapFollowUpRow(row: Record<string, unknown>): FollowUp {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    dueDate: isoDate(row.due_date),
    dueTime: row.due_time ? String(row.due_time).slice(0, 5) : undefined,
    type: row.type as FollowUp['type'],
    purpose: String(row.purpose ?? ''),
    assignedToId: String(row.assigned_to_id),
    createdById: String(row.created_by_id),
    createdAt: isoDateTime(row.created_at),
    status: (row.status as FollowUp['status']) || 'Pending',
    outcome: row.outcome as FollowUp['outcome'],
    outcomeNote: row.outcome_note ? String(row.outcome_note) : undefined,
    completedAt: row.completed_at ? isoDateTime(row.completed_at) : undefined,
    completedById: row.completed_by_id ? String(row.completed_by_id) : undefined,
    snoozeCount: Number(row.snooze_count ?? 0),
    nextFollowUpId: row.next_follow_up_id ? String(row.next_follow_up_id) : undefined,
  };
}

export function mapConsultationRow(row: Record<string, unknown>): Consultation {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    conductedById: String(row.conducted_by_id),
    conductedByName: String(row.conducted_by_name ?? ''),
    dateTime: isoDateTime(row.date_time),
    mode: (row.mode as Consultation['mode']) || 'Call',
    attendees: String(row.attendees ?? ''),
    requirementsCaptured: String(row.requirements_captured ?? ''),
    documentsReceived: String(row.documents_received ?? ''),
    notes: String(row.notes ?? ''),
    createdAt: isoDateTime(row.created_at),
  };
}

export function mapNoteRow(row: Record<string, unknown>): Note {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    authorId: String(row.author_id),
    authorName: String(row.author_name ?? row.authorName ?? ''),
    content: String(row.text ?? row.content ?? ''),
    createdAt: isoDateTime(row.created_at),
  };
}

export function mapActivityLogRow(row: Record<string, unknown>): ActivityLog {
  return {
    id: String(row.id),
    leadId: String(row.lead_id ?? row.entity_id ?? ''),
    leadName: String(row.lead_name ?? ''),
    userId: String(row.actor_id ?? ''),
    userName: String(row.actor_name ?? ''),
    action: String(row.action ?? ''),
    details: String(row.details ?? ''),
    timestamp: isoDateTime(row.created_at),
    oldValue: row.old_value != null ? String(row.old_value) : undefined,
    newValue: row.new_value != null ? String(row.new_value) : undefined,
  };
}

export function mapEmailOutboxRow(row: Record<string, unknown>): EmailOutboxRecord {
  return {
    id: String(row.id),
    to: String(row.to_email ?? ''),
    subject: String(row.subject ?? ''),
    body: String(row.body ?? ''),
    relatedType: String(row.related_type ?? ''),
    relatedId: String(row.related_id ?? ''),
    status: (row.status as EmailOutboxRecord['status']) || 'Queued',
    createdAt: isoDateTime(row.created_at),
    userId: row.to_user_id ? String(row.to_user_id) : '',
  };
}

export function mapImportHistoryRow(row: Record<string, unknown>): ImportHistoryRecord {
  return {
    id: String(row.id),
    fileName: String(row.file_name ?? ''),
    fileHash: String(row.file_hash ?? ''),
    userId: String(row.user_id ?? ''),
    userName: String(row.user_name ?? ''),
    importedAt: isoDateTime(row.created_at),
    importedCount: Number(row.imported ?? 0),
    skippedCount: Number(row.skipped ?? 0),
    errorCount: Number(row.errored ?? 0),
  };
}

export function mapNotificationRow(row: Record<string, unknown>): Notification {
  const message = String(row.message ?? '');
  const titleSplit = message.split('\n\n');
  const title = titleSplit.length > 1 ? titleSplit[0] : String(row.type ?? 'alert');
  const body = titleSplit.length > 1 ? titleSplit.slice(1).join('\n\n') : message;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: row.type as Notification['type'],
    title,
    message: body,
    leadId: row.lead_id ? String(row.lead_id) : '',
    leadName: '',
    followUpId: row.follow_up_id ? String(row.follow_up_id) : undefined,
    createdAt: isoDateTime(row.created_at),
    read: Boolean(row.read_at),
    severity: 'info',
  };
}

export function buildDedupeKey(
  n: Pick<Notification, 'userId' | 'type' | 'followUpId' | 'leadId' | 'createdAt'>,
  day: string
): string {
  const anchor = n.followUpId || n.leadId || 'none';
  return `${day}|${n.type}|${n.userId}|${anchor}`;
}

export function mergeAppSettings(
  data: unknown,
  holidays: Holiday[] = []
): AppSettings {
  const raw = data && typeof data === 'object' ? (data as Partial<AppSettings>) : {};
  return {
    ...DEFAULT_APP_SETTINGS,
    ...raw,
    staleLimits: { ...DEFAULT_APP_SETTINGS.staleLimits, ...raw.staleLimits },
    escalationDays: {
      ...DEFAULT_APP_SETTINGS.escalationDays,
      ...raw.escalationDays,
    },
    reminderTimes: {
      ...DEFAULT_APP_SETTINGS.reminderTimes,
      ...raw.reminderTimes,
    },
    priorityProbabilities: {
      ...DEFAULT_APP_SETTINGS.priorityProbabilities,
      ...raw.priorityProbabilities,
    },
    visibility: {
      ...DEFAULT_APP_SETTINGS.visibility,
      ...raw.visibility,
    },
    firstResponseLimitHours:
      typeof raw.firstResponseLimitHours === 'number' &&
      Number.isFinite(raw.firstResponseLimitHours) &&
      raw.firstResponseLimitHours > 0
        ? raw.firstResponseLimitHours
        : DEFAULT_APP_SETTINGS.firstResponseLimitHours,
    leadSources: raw.leadSources?.length
      ? raw.leadSources
      : DEFAULT_APP_SETTINGS.leadSources,
    closedReasons: raw.closedReasons?.length
      ? raw.closedReasons
      : DEFAULT_APP_SETTINGS.closedReasons,
    workingDays: raw.workingDays?.length
      ? raw.workingDays
      : DEFAULT_APP_SETTINGS.workingDays,
    holidays: holidays.length ? holidays : raw.holidays || DEFAULT_APP_SETTINGS.holidays,
  };
}
