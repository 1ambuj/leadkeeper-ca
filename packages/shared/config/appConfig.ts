import { AppSettings, User, Holiday, LeadSourceItem, ClosedReasonItem } from '../types';

export const SYSTEM_USER: User = {
  id: 'system',
  name: 'System Automation',
  shortName: 'System',
  email: 'system@ssaca.in',
  mobile: '9811100000',
  role: 'admin',
  designation: 'Automated System Service',
  active: true,
  avatarColor: 'bg-slate-700 text-amber-400',
};

export const DEFAULT_HOLIDAYS: Holiday[] = [
  { id: 'hol-1', date: '2026-01-26', name: 'Republic Day' },
  { id: 'hol-2', date: '2026-08-15', name: 'Independence Day' },
  { id: 'hol-3', date: '2026-10-02', name: 'Mahatma Gandhi Jayanti' },
  { id: 'hol-4', date: '2026-10-20', name: 'Dussehra / Vijayadashami' },
  { id: 'hol-5', date: '2026-11-08', name: 'Diwali / Deepavali' },
];

export const DEFAULT_LEAD_SOURCES: LeadSourceItem[] = [
  { id: 'src-1', name: 'Referral', active: true },
  { id: 'src-2', name: 'Website', active: true },
  { id: 'src-3', name: 'Walk-in', active: true },
  { id: 'src-4', name: 'Call', active: true },
  { id: 'src-5', name: 'Manual', active: true },
  { id: 'src-6', name: 'Other', active: true },
];

export const DEFAULT_CLOSED_REASONS: ClosedReasonItem[] = [
  { id: 'clr-1', name: 'Price', active: true },
  { id: 'clr-2', name: 'Went elsewhere', active: true },
  { id: 'clr-3', name: 'No need', active: true },
  { id: 'clr-4', name: 'No response', active: true },
  { id: 'clr-5', name: 'Other', active: true },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  staleLimits: {
    Hot: 3,
    Warm: 7,
    Cold: 30,
  },
  escalationDays: {
    assigneeReminderDays: 1, // working days
    ownerEscalationDays: 3,  // working days
    adminEscalationDays: 7,  // working days
  },
  workingDays: [1, 2, 3, 4, 5, 6], // Monday to Saturday (0 = Sunday is off)
  holidays: DEFAULT_HOLIDAYS,
  reminderTimes: {
    morningDigestTime: '09:00',
    defaultFollowUpTime: '11:00',
    meetingReminderMinutes: 60,
    quietHoursStart: '20:00',
    quietHoursEnd: '08:00',
  },
  leadSources: DEFAULT_LEAD_SOURCES,
  closedReasons: DEFAULT_CLOSED_REASONS,
  priorityProbabilities: {
    Hot: 70,
    Warm: 40,
    Cold: 10,
  },
  visibility: {
    consultantsCanViewOtherLeads: true,
  },
  firstResponseLimitHours: 4,
};

export const APP_CONFIG = {
  staleLimits: DEFAULT_APP_SETTINGS.staleLimits,
  escalationDays: {
    assigneeReminderDays: DEFAULT_APP_SETTINGS.escalationDays.assigneeReminderDays,
    ownerEscalationDays: DEFAULT_APP_SETTINGS.escalationDays.ownerEscalationDays,
    partnerEscalationDays: DEFAULT_APP_SETTINGS.escalationDays.adminEscalationDays,
  },
  snoozeLimitWithoutReason: 3,
  maxConsecutiveNoAnswersBeforeAlert: 3,
  defaultReminderTime: DEFAULT_APP_SETTINGS.reminderTimes.morningDigestTime,
  defaultFollowUpTime: DEFAULT_APP_SETTINGS.reminderTimes.defaultFollowUpTime,
  workingDays: DEFAULT_APP_SETTINGS.workingDays,
  holidays: DEFAULT_APP_SETTINGS.holidays.map((h) => h.date),
  timeZone: 'Asia/Kolkata',
  defaultSimulatedDate: '2026-10-09',
};
