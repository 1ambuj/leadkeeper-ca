# Business rules added for ownership, visibility, and editing

These rules live in `packages/shared/domain/accessRules.ts`. Screens read `visibleLeads` from app state. Services call the same functions, so a direct service call follows the same rule as the screen.

## Change owner

Only an Admin can change who owns a lead. The reason is required. Pending follow-ups stay with the people they are already assigned to unless the Admin ticks "Also move pending follow-ups". The lead timeline and the audit log store the old owner, the new owner, and the reason.

## Bulk reassign

An Admin can select several leads and move them together. The reason is required. Moving pending follow-ups is optional. The confirmation shows how many leads will move. Each lead gets its own timeline entry.

## Visibility

Settings has "Consultants can view other consultants' leads".

- An Admin always sees every lead.
- When the toggle is on, a consultant sees every lead.
- When the toggle is off, `getVisibleLeads` returns only leads that consultant owns.

The lead list (including All open, the owner filter, and search), Today, the dashboard, the header counts, and `getLeads(actor, settings)` all use that function. They do not each invent a separate filter.

## Who may edit a lead

- An Admin may edit every lead.
- A consultant may edit a lead they own.
- A consultant may also edit another consultant's lead when a pending follow-up on that lead is assigned to them.
- Otherwise the lead is read-only, and `updateLead`, notes, close, archive, reopen, and follow-up changes return: "You can view this lead, but only the owner or the assignee of a pending follow-up can change it."

Changing the owner is not one of those edits. It stays Admin-only even for the lead's owner.

## Import leads

Admin and Consultant can import from the lead list. The rules are pure functions in `packages/shared/domain/importRules.ts`.

- The template columns are company name, contact person, mobile, email, PAN, city, source, referred by, services, priority, owner email, and next follow-up date (`DD/MM/YYYY`). The Instructions sheet lists the current source, priority, and service values.
- `.xlsx` and `.csv` are accepted, up to 5 MB and 1,000 rows. Headers match by name, ignoring case and extra spaces.
- A row needs a contact name or a company name, a 10-digit mobile, a known source, a known priority, and a next follow-up date on today or later.
- PAN and email are checked only when the cell is filled. Unknown source, priority, or service values are errors.
- A blank owner email assigns the lead to the person importing it. A consultant cannot assign anyone else. An unknown email, an inactive user, or a user on leave with no backup is an error.
- A date on a non-working day or holiday is a warning. Those rows can be moved to the next working day. A date picker can fill rows that have no date, and that date is validated the same way.
- Duplicates use the same mobile, email, and PAN check as Quick Add, against saved leads and against other rows in the file. Duplicate rows are skipped unless the user ticks "Import duplicates anyway" and enters a reason.
- If the matching lead is hidden from that consultant, the preview says only "Duplicate of an existing lead (details hidden)".
- Confirm import writes the valid rows (and ticked duplicates) together. Each lead gets an activity "Imported from <file name>" and a pending Call follow-up with purpose "Initial follow-up (imported)".
- Error rows are not imported. The error file keeps the original row plus an error column.
- Each file is hashed. Uploading that file again warns who imported it and when. The duplicate check also stops a second copy of the same leads.
- The import is written to the audit log and to import history (file name, user, date, imported, skipped, errors). An Admin sees every history row. A consultant sees their own.
- A cell that starts with `=`, `+`, `-`, or `@` is rejected on import. On export those cells are prefixed with an apostrophe.

## Export

The lead list and the follow-up list export the rows currently on screen: the same filters, search, and `getVisibleLeads` result. Dates are `DD/MM/YYYY` and owners are names. Each export is written to the audit log with the user, what was exported, and the row count.

## Morning digest

`runReminderJob` creates one morning digest per active user at the digest time on a working day. It lists overdue follow-ups, due today, meetings today, leads with no next step, and stale leads, and it says "Open the Today screen." If every count is zero, that user gets no digest. Counts use `getVisibleLeads`. An Admin digest also lists firm-wide overdue counts per consultant. A user on leave gets no digest. Their items appear on the backup's digest under "Covering for <name>". The same user does not get a second digest on the same date.

## Meeting reminders

A pending Meeting follow-up gets one reminder when the clock reaches the configured minutes before the due time (default 60). Leave routing applies. Completing, cancelling, or rescheduling the follow-up stops the reminder immediately.

## Quiet hours

Non-urgent reminders are not created between quiet-hours start and end (default 20:00 to 08:00). The next run outside those hours creates them. Escalations are still created during quiet hours.

## Email outbox

Digest, reminder, and escalation notifications also create an outbox row unless the user turned that email off. Escalation emails are always created. In-app alerts cannot be turned off. The outbox is Admin only and cannot be edited or deleted. `emailService.send` only stores the row, so a real sender can replace that function later.

## Notification preferences

Each user can turn digest email and reminder email on or off from My notification settings. The change is written to the audit log.


