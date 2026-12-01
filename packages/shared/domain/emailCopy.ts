/**
 * Professional email subject/body — calendar / CRM reminder tone.
 * No “close your lead” language. CTAs help log outcomes or open the record.
 */
import type { FollowUp, Lead, Notification, NotificationType, User } from '../types';

export type EmailCopyContext = {
  appBaseUrl?: string;
  leads?: Lead[];
  followUps?: FollowUp[];
  firmName?: string;
};

function firmLabel(ctx: EmailCopyContext): string {
  return ctx.firmName?.trim() || 'SSA Pre-Sales Tracker';
}

function baseUrl(ctx: EmailCopyContext): string {
  return (ctx.appBaseUrl || '').replace(/\/$/, '');
}

/** Deep link into the web app for a lead / complete-follow-up action. */
export function buildAppDeepLink(
  ctx: EmailCopyContext,
  opts: { leadId?: string; followUpId?: string; action?: 'complete' | 'schedule' | 'view' }
): string {
  const root = baseUrl(ctx);
  if (!root) return '';
  const params = new URLSearchParams();
  if (opts.leadId) params.set('leadId', opts.leadId);
  if (opts.followUpId) params.set('followUpId', opts.followUpId);
  if (opts.action) params.set('action', opts.action);
  const qs = params.toString();
  return qs ? `${root}/?${qs}` : `${root}/`;
}

function greeting(user: User): string {
  const name = user.shortName || user.name.split(' ')[0] || 'there';
  return `Namaste ${name},`;
}

function leadBlock(lead: Lead | undefined, leadName: string): string[] {
  if (!lead && !leadName) return [];
  const lines = ['Opportunity snapshot'];
  lines.push(`• Client / prospect: ${lead?.companyName || leadName}`);
  if (lead?.contactPerson) lines.push(`• Contact: ${lead.contactPerson}`);
  if (lead?.mobile) lines.push(`• Mobile: ${lead.mobile}`);
  if (lead?.city) lines.push(`• City: ${lead.city}`);
  if (lead?.priority) lines.push(`• Priority: ${lead.priority}`);
  if (lead?.status) lines.push(`• Stage: ${lead.status}`);
  if (lead?.services?.length) lines.push(`• Service interest: ${lead.services.slice(0, 2).join(', ')}`);
  return lines;
}

function followUpBlock(fu: FollowUp | undefined): string[] {
  if (!fu) return [];
  return [
    'Planned touchpoint',
    `• Channel: ${fu.type}`,
    `• When: ${fu.dueDate}${fu.dueTime ? ` · ${fu.dueTime}` : ''}`,
    `• Purpose: ${fu.purpose}`,
  ];
}

function actionBlock(
  ctx: EmailCopyContext,
  opts: { leadId?: string; followUpId?: string; canComplete: boolean; needsSchedule: boolean }
): string[] {
  const view = buildAppDeepLink(ctx, {
    leadId: opts.leadId,
    followUpId: opts.followUpId,
    action: 'view',
  });
  const complete = buildAppDeepLink(ctx, {
    leadId: opts.leadId,
    followUpId: opts.followUpId,
    action: 'complete',
  });
  const schedule = buildAppDeepLink(ctx, {
    leadId: opts.leadId,
    action: 'schedule',
  });

  const lines = ['Quick actions'];
  let n = 1;
  if (opts.canComplete && complete) {
    lines.push(`${n}. Log today’s outcome (call / WhatsApp / meeting notes): ${complete}`);
    n += 1;
  }
  if (opts.needsSchedule && schedule) {
    lines.push(`${n}. Schedule the next conversation: ${schedule}`);
    n += 1;
  }
  if (view) {
    lines.push(`${n}. Open the full lead record: ${view}`);
  }
  if (lines.length === 1) {
    lines.push('1. Open Today in SSA Pre-Sales Tracker when you are free.');
  }
  lines.push('');
  lines.push(
    'Tip: You do not need to close the opportunity unless the client has clearly declined. Logging the outcome and setting a next step is enough.'
  );
  return lines;
}

function footer(ctx: EmailCopyContext): string {
  return [
    '—',
    `${firmLabel(ctx)}`,
    'Automated pipeline reminder for your practice — similar to a calendar nudge.',
    'Please do not reply to this email. Client information is confidential.',
  ].join('\n');
}

function typeHeadline(type: NotificationType): { tag: string; headline: string } {
  switch (type) {
    case 'due_today':
      return { tag: 'Reminder', headline: 'Your follow-up is scheduled for today' };
    case 'overdue_1d':
      return { tag: 'Gentle nudge', headline: 'A planned follow-up is still open' };
    case 'overdue_3d_owner':
      return { tag: 'Owner note', headline: 'A follow-up on your lead needs attention' };
    case 'overdue_7d_admin':
      return { tag: 'Partner visibility', headline: 'Long-pending follow-up for review' };
    case 'meeting_reminder':
      return { tag: 'Meeting', headline: 'Client meeting starting soon' };
    case 'no_next_step':
      return { tag: 'Next step', headline: 'Please set the next conversation' };
    case 'stale_lead':
      return { tag: 'Quiet opportunity', headline: 'This prospect has been quiet for a while' };
    case 'revisit_reached':
      return { tag: 'Revisit', headline: 'Time to reconnect with this prospect' };
    case 'followup_assigned':
      return { tag: 'Assigned', headline: 'A follow-up was shared with you' };
    case 'morning_digest':
      return { tag: 'Briefing', headline: 'Your morning pre-sales briefing' };
    default:
      return { tag: 'Reminder', headline: 'Pre-sales pipeline update' };
  }
}

export function buildReminderEmailSubject(
  notification: Notification,
  ctx: EmailCopyContext = {}
): string {
  const { tag, headline } = typeHeadline(notification.type);
  const firm = firmLabel(ctx);
  if (notification.type === 'morning_digest') {
    return `${firm}: ${headline}`;
  }
  const lead = notification.leadName?.trim();
  if (lead) {
    return `${tag}: ${headline} · ${lead}`;
  }
  return `${tag}: ${headline}`;
}

export function buildReminderEmailBody(
  notification: Notification,
  user: User,
  ctx: EmailCopyContext = {}
): string {
  const lead = ctx.leads?.find((l) => l.id === notification.leadId);
  const followUp = notification.followUpId
    ? ctx.followUps?.find((f) => f.id === notification.followUpId)
    : ctx.followUps?.find(
        (f) => f.leadId === notification.leadId && f.status === 'Pending'
      );

  const { headline } = typeHeadline(notification.type);
  const canComplete = Boolean(
    followUp &&
      followUp.status === 'Pending' &&
      (notification.type === 'due_today' ||
        notification.type === 'overdue_1d' ||
        notification.type === 'overdue_3d_owner' ||
        notification.type === 'overdue_7d_admin' ||
        notification.type === 'meeting_reminder' ||
        notification.type === 'followup_assigned')
  );
  const needsSchedule =
    notification.type === 'no_next_step' ||
    notification.type === 'revisit_reached' ||
    notification.type === 'stale_lead';

  const sections: string[] = [
    greeting(user),
    '',
    headline + '.',
    '',
    notification.message.trim(),
  ];

  if (notification.type !== 'morning_digest') {
    const lb = leadBlock(lead, notification.leadName);
    if (lb.length) sections.push('', ...lb);
    const fb = followUpBlock(followUp);
    if (fb.length) sections.push('', ...fb);
    sections.push(
      '',
      ...actionBlock(ctx, {
        leadId: notification.leadId || lead?.id,
        followUpId: followUp?.id || notification.followUpId,
        canComplete,
        needsSchedule,
      })
    );
  } else {
    const today = buildAppDeepLink(ctx, {});
    sections.push('');
    sections.push('Your worklist');
    sections.push(
      today
        ? `• Open Today: ${today}`
        : '• Sign in to SSA Pre-Sales Tracker and open Today.'
    );
    sections.push('');
    sections.push(
      'Keep opportunities warm by logging outcomes and planning the next touchpoint — closing is only for clear declines.'
    );
  }

  sections.push('', footer(ctx));
  return sections.join('\n');
}
