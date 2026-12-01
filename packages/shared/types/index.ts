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
  /** Optional pipeline fee estimate in paise. */
  estimatedFeePaise?: number | null;
  expectedCloseDate?: string | null;
  statutoryDeadline?: string | null;
}

/** Tenant / practice entity. */
export interface Firm {
  id: string;
  name: string;
  shortName: string;
  active: boolean;
  createdAt: string;
}

export type ServiceFamily =
  | 'Recurring'
  | 'Annual'
  | 'One-time'
  | 'Notice'
  | 'Advisory';

export type ServiceBillingType = 'One-time' | 'Monthly' | 'Yearly';

export interface Service {
  id: string;
  firmId: string;
  name: string;
  family: ServiceFamily;
  billingType: ServiceBillingType;
  unit: string;
  gstRatePercent: number;
  requiresAcceptanceCheck: boolean;
  active: boolean;
  createdAt: string;
}

/** Append-only price book row (money in paise). */
export interface ServicePrice {
  id: string;
  firmId: string;
  serviceId: string;
  standardPaise: number;
  minimumPaise: number;
  effectiveFrom: string;
  createdBy: string;
  createdAt: string;
}

export type ProposalStatus =
  | 'Draft'
  | 'Pending approval'
  | 'Sent'
  | 'Negotiating'
  | 'Accepted'
  | 'Rejected'
  | 'Expired'
  | 'Superseded';

export type ProposalVersionStatus = ProposalStatus;

export interface Proposal {
  id: string;
  firmId: string;
  leadId: string;
  currentVersionNo: number;
  status: ProposalStatus;
  createdBy: string;
  createdAt: string;
}

export interface ProposalVersion {
  id: string;
  proposalId: string;
  versionNo: number;
  status: ProposalVersionStatus;
  validityDate?: string;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  notes?: string;
  exclusions?: string;
  assumptions?: string;
  sentAt?: string;
  sentVia?: string;
  acceptedAt?: string;
  snapshot?: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
}

export interface ProposalItem {
  id: string;
  versionId: string;
  serviceId: string;
  description: string;
  quantity: number;
  unitStandardPaise: number;
  unitMinimumPaise: number;
  unitQuotedPaise: number;
  gstRatePercent: number;
  lineSubtotalPaise: number;
  lineGstPaise: number;
  belowMinimumReasonCode?: string;
  belowMinimumComment?: string;
}

export type PriceApprovalDecision = 'Pending' | 'Approved' | 'Rejected';

export interface PriceApproval {
  id: string;
  versionId: string;
  requestedBy: string;
  approverId?: string;
  reason: string;
  decision: PriceApprovalDecision;
  decisionComment?: string;
  requestedAt: string;
  decidedAt?: string;
}

export interface ProposalEvent {
  id: string;
  versionId: string;
  event: string;
  actorId?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface LeadStageHistory {
  id: string;
  leadId: string;
  fromStatus?: string;
  toStatus: string;
  changedBy?: string;
  changedAt: string;
  backfilled?: boolean;
}

export type TargetScope = 'firm' | 'consultant';

/** Monthly pipeline targets (money in paise). month = first day of month YYYY-MM-DD. */
export interface Target {
  id: string;
  firmId: string;
  scope: TargetScope;
  userId?: string;
  month: string;
  targetNewLeads: number;
  targetWonCount: number;
  targetWonValuePaise: number;
  createdAt: string;
  updatedAt: string;
}

export type AttentionSeverity = 'critical' | 'high' | 'warning';

export interface DashboardAttentionItem {
  leadId: string;
  companyName: string;
  severity: AttentionSeverity;
  reason: string;
  rule:
    | 'statutory_deadline'
    | 'follow_up_overdue'
    | 'no_next_step'
    | 'first_response_breach'
    | 'stale';
  deadline?: string;
  estimatedFeePaise?: number | null;
}

export interface DashboardFunnelStage {
  stage: LeadStatus;
  reached: number;
  conversionFromPreviousPct: number | null;
  avgDaysInStage: number | null;
}

export interface DashboardWeeklyBucket {
  weekStart: string;
  weekEnd: string;
  labelStart: string;
  labelEnd: string;
  forecastPaise: number;
  wonCount: number;
  wonValuePaise: number;
}

export interface DashboardDisciplineRow {
  userId: string;
  name: string;
  role: UserRole;
  openLeads: number;
  followUpsDueInPeriod: number;
  onTimePct: number | null;
  overdueNow: number;
  noNextStep: number;
  onLeave: boolean;
}

export interface DashboardSourceRow {
  source: string;
  leads: number;
  converted: number;
  conversionPct: number | null;
  wonValuePaise: number;
}

export interface DashboardReferrerRow {
  referredBy: string;
  leads: number;
  converted: number;
  conversionPct: number | null;
  wonValuePaise: number;
}

export interface DashboardLostReasonRow {
  reason: string;
  count: number;
  valuePaise: number;
}

/** GET /api/dashboard response — see docs/DASHBOARD_METRICS.md. */
export interface DashboardResponse {
  period: { from: string; to: string; asOf: string; days: number; elapsedDays: number };
  scope: { firmWide: boolean; consultantId: string | null };
  newLeads: {
    count: number;
    target: number | null;
    pace: number | null;
  };
  won: {
    count: number;
    valuePaise: number;
    targetCount: number | null;
    targetValuePaise: number | null;
    missingFeeCount: number;
  };
  forecast: {
    weightedPaise: number;
    unscheduledPaise: number;
  };
  pipelineCoverage: number | null;
  onTimeFollowUps: {
    rate: number | null;
    numerator: number;
    denominator: number;
  };
  firstResponse: {
    medianHours: number | null;
    limitHours: number;
    breaches: number;
    responded: number;
    unansweredPastLimit: number;
  };
  needsAttention: {
    items: DashboardAttentionItem[];
    counts: { critical: number; high: number; warning: number };
    total: number;
  };
  weekly: DashboardWeeklyBucket[];
  funnel: DashboardFunnelStage[];
  discipline: DashboardDisciplineRow[];
  sources: DashboardSourceRow[];
  referrers: DashboardReferrerRow[];
  lostReasons: DashboardLostReasonRow[];
  dataQuality: {
    openNoFee: number;
    openNoExpectedClose: number;
    flags: string[];
  };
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
  /** Hours allowed before first follow-up / response is considered late. */
  firstResponseLimitHours: number;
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
