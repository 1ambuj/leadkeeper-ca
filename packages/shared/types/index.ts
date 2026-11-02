export type UserRole = 'consultant' | 'admin';

export interface User {
  id: string;
  name: string;
  shortName: string;
  email: string;
  mobile: string;
  role: UserRole;
  designation: string;
  active: boolean;
  avatarColor: string;
  backupUserId?: string;
  onLeaveFrom?: string;
  onLeaveTo?: string;
  notificationPreferences?: {
    emailDigest: boolean;
    emailReminders: boolean;
  };
}

export type Priority = 'Hot' | 'Warm' | 'Cold';

export type LeadStatus =
  | 'New'
  | 'Consultation'
  | 'Proposal pending'
  | 'Proposal sent'
  | 'Contract pending'
  | 'Converted'
  | 'Closed'
  | 'Archived';

export type LeadSource =
  | 'Referral'
  | 'Manual'
  | 'Website'
  | 'Walk-in'
  | 'Call'
  | 'Other';

export type FollowUpStatus = 'Pending' | 'Done' | 'Rescheduled' | 'Missed' | 'Cancelled';

export type FollowUpType =
  | 'Call'
  | 'WhatsApp'
  | 'Email'
  | 'Meeting'
  | 'Send proposal'
  | 'Collect documents';

export type FollowUpOutcome =
  | 'Spoke, interested'
  | 'Asked to call later'
  | 'No answer'
  | 'Wants a proposal'
  | 'Not interested'
  | 'Not now';

export type ClosedReason =
  | 'Price'
  | 'Went elsewhere'
  | 'No need'
  | 'No response'
  | 'Other';

export interface Note {
  id: string;
  leadId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface FollowUp {
  id: string;
  leadId: string;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  type: FollowUpType;
  purpose: string;
  assignedToId: string;
  createdById: string;
  createdAt: string;
  status: FollowUpStatus;
  outcome?: FollowUpOutcome;
  outcomeNote?: string;
  completedAt?: string;
  completedById?: string;
  snoozeCount: number;
  nextFollowUpId?: string;
}

export interface Consultation {
  id: string;
  leadId: string;
  conductedById: string;
  conductedByName: string;
  dateTime: string;
  mode: 'Call' | 'Meeting' | 'Video';
  attendees: string;
  requirementsCaptured: string;
  documentsReceived: string;
  notes: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  pan?: string;
  city: string;
  source: LeadSource;
  referredBy?: string;
  services: string[];
  priority: Priority;
  status: LeadStatus;
  ownerId: string;
  createdById: string;
  createdAt: string;
  lastActivityAt: string;
  closedReason?: ClosedReason;
  closedNote?: string;
  archiveRevisitDate?: string;
  archiveReason?: string;
  previousStatus?: LeadStatus;
  staleNotificationSentAt?: string;
  consecutiveNoAnswers: number;
}

export type NotificationType =
  | 'due_today'
  | 'overdue_1d'
  | 'overdue_3d_owner'
  | 'overdue_7d_admin'
  | 'no_next_step'
  | 'revisit_reached'
  | 'stale_lead'
  | 'followup_assigned'
  | 'morning_digest'
  | 'meeting_reminder';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  leadId: string;
  leadName: string;
  followUpId?: string;
  createdAt: string;
  read: boolean;
  severity: 'info' | 'warning' | 'urgent';
}

export interface ActivityLog {
  id: string;
  leadId: string;
  leadName: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  timestamp: string;
  oldValue?: string;
  newValue?: string;
}

export interface DashboardStats {
  overdueCount: number;
  dueTodayCount: number;
  noNextStepCount: number;
  staleCount: number;
  openLeadsCount: number;
  convertedCount: number;
  completionRate: number;
}

export interface Holiday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
}

export interface LeadSourceItem {
  id: string;
  name: string;
  active: boolean;
}

export interface ClosedReasonItem {
  id: string;
  name: string;
  active: boolean;
}

export interface AppSettings {
  staleLimits: {
    Hot: number; // in days
    Warm: number;
    Cold: number;
  };
  escalationDays: {
    assigneeReminderDays: number; // working days
    ownerEscalationDays: number; // working days
    adminEscalationDays: number; // working days
  };
  workingDays: number[]; // [1,2,3,4,5,6] (0 = Sunday)
  holidays: Holiday[];
  reminderTimes: {
    morningDigestTime: string;
    defaultFollowUpTime: string;
    meetingReminderMinutes?: number;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  };
  leadSources: LeadSourceItem[];
  closedReasons: ClosedReasonItem[];
  priorityProbabilities: {
    Hot: number; // percentage (70)
    Warm: number; // percentage (40)
    Cold: number; // percentage (10)
  };
  visibility: {
    consultantsCanViewOtherLeads: boolean;
  };
}

export type EmailStatus = 'Queued' | 'Sent' | 'Failed';

/** A message waiting for a real email provider. Nothing is sent from this app. */
export interface EmailOutboxRecord {
  id: string;
  to: string;
  subject: string;
  body: string;
  relatedType: string;
  relatedId: string;
  status: EmailStatus;
  createdAt: string;
  userId: string;
}

/** One finished Excel/CSV import. */
export interface ImportHistoryRecord {
  id: string;
  fileName: string;
  fileHash: string;
  userId: string;
  userName: string;
  importedAt: string;
  importedCount: number;
  skippedCount: number;
  errorCount: number;
}
