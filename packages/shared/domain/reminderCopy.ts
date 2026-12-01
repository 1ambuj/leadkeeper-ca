/**
 * Calm, professional reminder language for in-app alerts, email, and WhatsApp.
 * Tone: calendar / CRM nudge — never “close the lead” or panic wording.
 */

export function coveringPrefix(coveringName?: string | null): string {
  return coveringName ? `While covering for ${coveringName}: ` : '';
}

export function coveringTitlePrefix(coveringName?: string | null): string {
  return coveringName ? `Covering · ${coveringName}: ` : '';
}

/** In-app / email source messages for reminder types. */
export const reminderCopy = {
  dueToday: (input: {
    coveringName?: string;
    companyName: string;
    type: string;
    dueTime: string;
    purpose: string;
  }) => ({
    title: `${coveringTitlePrefix(input.coveringName)}Gentle reminder · follow-up today`,
    message: `${coveringPrefix(input.coveringName)}You have a ${input.type.toLowerCase()} scheduled today at ${input.dueTime} with ${input.companyName}. Purpose: ${input.purpose}. A short update after the touchpoint keeps the pipeline accurate.`,
  }),

  overdueAssignee: (input: {
    coveringName?: string;
    companyName: string;
    dueDate: string;
    workingDaysOverdue: number;
  }) => ({
    title: `${coveringTitlePrefix(input.coveringName)}Friendly nudge · follow-up pending (${input.workingDaysOverdue} working day${input.workingDaysOverdue === 1 ? '' : 's'})`,
    message: `${coveringPrefix(input.coveringName)}Your follow-up with ${input.companyName} was due on ${input.dueDate} and is now ${input.workingDaysOverdue} working day${input.workingDaysOverdue === 1 ? '' : 's'} past due. When convenient, please connect with the client and log the outcome so the next step stays clear.`,
  }),

  overdueOwner: (input: {
    coveringName?: string;
    companyName: string;
    workingDaysOverdue: number;
    assigneeName: string;
  }) => ({
    title: `${coveringTitlePrefix(input.coveringName)}Owner visibility · delayed follow-up`,
    message: `${coveringPrefix(input.coveringName)}A follow-up on ${input.companyName} (assigned to ${input.assigneeName}) is ${input.workingDaysOverdue} working days past due. You may wish to check in with the assignee or support the next client touchpoint.`,
  }),

  overduePartner: (input: {
    coveringName?: string;
    companyName: string;
    workingDaysOverdue: number;
    ownerName: string;
    assigneeName: string;
  }) => ({
    title: `${coveringTitlePrefix(input.coveringName)}Partner attention · long-pending follow-up`,
    message: `${coveringPrefix(input.coveringName)}${input.companyName} has had no completed follow-up for ${input.workingDaysOverdue} working days. Owner: ${input.ownerName}. Assignee: ${input.assigneeName}. Kindly review ownership and the next planned client conversation.`,
  }),

  noNextStep: (input: { coveringName?: string; companyName: string }) => ({
    title: `${coveringTitlePrefix(input.coveringName)}Next step needed`,
    message: `${coveringPrefix(input.coveringName)}${input.companyName} is still open in the pipeline but has no pending follow-up. Please schedule a clear next step (call, meeting, or proposal) so the opportunity is not left idle.`,
  }),

  staleLead: (input: {
    coveringName?: string;
    companyName: string;
    priority: string;
    limitDays: number;
  }) => ({
    title: `${coveringTitlePrefix(input.coveringName)}Quiet opportunity · ${input.priority} priority`,
    message: `${coveringPrefix(input.coveringName)}${input.companyName} has had no recorded activity for more than ${input.limitDays} days (${input.priority} attention window). A brief client check-in or an updated next step would help keep momentum.`,
  }),

  revisitReached: (input: {
    coveringName?: string;
    companyName: string;
    archiveRevisitDate?: string;
    restoredStatus: string;
  }) => ({
    title: `${coveringTitlePrefix(input.coveringName)}Revisit date arrived`,
    message: `${coveringPrefix(input.coveringName)}${input.companyName} was set aside until ${input.archiveRevisitDate || 'today'} and is back on the active pipeline as “${input.restoredStatus}”. Please reconnect with the client and set the next follow-up.`,
  }),

  meetingSoon: (input: {
    coveringName?: string;
    companyName: string;
    dueTime: string;
    purpose: string;
    minutes: number;
  }) => ({
    title: input.coveringName
      ? `Covering · ${input.coveringName}: meeting in about ${input.minutes} minutes`
      : `Meeting starting soon · about ${input.minutes} minutes`,
    message: `${coveringPrefix(input.coveringName)}Upcoming ${input.dueTime} meeting with ${input.companyName}. Agenda: ${input.purpose}.`,
  }),

  consecutiveNoAnswer: (input: { companyName: string; count: number }) => ({
    title: `${input.count} unanswered calls`,
    message: `${input.companyName} has ${input.count} consecutive unanswered calls. Consider a polite WhatsApp note, trying a different time, or parking the opportunity with a revisit date — only if that fits the conversation.`,
  }),
};

/**
 * Polite WhatsApp draft to the *client* (opens in WhatsApp).
 * Not an internal system alert — sounds like a CA firm consultant.
 */
export function buildClientWhatsAppMessage(input: {
  contactPerson: string;
  consultantShortName: string;
  firmName?: string;
  serviceHint?: string;
  purpose?: string;
}): string {
  const firm = input.firmName?.trim() || 'SSA & Associates Chartered Accountants';
  const service = input.serviceHint?.trim() || 'professional services';
  const purposeBit = input.purpose?.trim()
    ? ` regarding ${input.purpose.trim()}`
    : ` regarding your ${service} requirements`;

  return (
    `Namaste ${input.contactPerson},\n\n` +
    `This is ${input.consultantShortName} from ${firm}${purposeBit}. ` +
    `Hope you are doing well.\n\n` +
    `Would you have a few minutes for a quick call at your convenience?\n\n` +
    `Thank you,\n${input.consultantShortName}`
  );
}
