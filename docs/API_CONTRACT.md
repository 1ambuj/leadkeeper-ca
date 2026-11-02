# SSA Pre-Sales Tracker ? REST API Contract
> Backend Specification & Data Service API Contract for SSA & Associates Chartered Accountants  
> **Rule Enforcement: GR-01 to GR-08**

This document specifies the target REST API endpoints corresponding to the data service layer in `apps/web/src/services/`. Each endpoint maps 1:1 with an asynchronous service function and pure domain rules in `packages/shared/domain/`.

---

## ?? Authentication & Roles
All requests require standard Bearer token authorization:
- `Authorization: Bearer <JWT_TOKEN>`

### Roles
- `admin` (Mr. S. Sharma ? Senior Partner): Unrestricted access to firm-wide leads, escalation alerts, partner dashboards, and audit trails.
- `consultant` (Amit Verma, Neha Joshi, Rahul Mehta): Access to own leads and assigned follow-ups.

---

## 1. Leads API (`leadService.ts`)

### 1.1 List All Leads
- **Method:** `GET`
- **Path:** `/api/leads`
- **Caller:** `admin` (sees all leads). A consultant sees every lead only when Settings `consultantsCanViewOtherLeads` is on. When it is off, `getLeads(actor, settings)` uses `getVisibleLeads` and returns that consultant's own leads. The lead list, Today screen, dashboard, and lead detail all use that same function.
- **Query Parameters:**
  - `status?: string` (`New`, `Consultation`, `Proposal pending`, `Proposal sent`, `Contract pending`, `Converted`, `Closed`, `Archived`)
  - `priority?: string` (`Hot`, `Warm`, `Cold`)
  - `ownerId?: string`
  - `search?: string` (matches company name, contact, phone last 4 digits, PAN, email)
- **Response (200 OK):**
```json
[
  {
    "id": "c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c",
    "companyName": "Kalyan Electronics Pvt Ltd",
    "contactPerson": "Mr. Rajesh Kalyan",
    "mobile": "9820194821",
    "email": "rajesh@kalyanelec.in",
    "pan": "AABCK1234D",
    "city": "Mumbai",
    "source": "Referral",
    "referredBy": "CA Singhania (Pune)",
    "services": ["Statutory Audit", "GST Return & Audit"],
    "priority": "Hot",
    "status": "Proposal pending",
    "ownerId": "u2",
    "createdById": "u2",
    "createdAt": "2026-10-02T10:00:00.000Z",
    "lastActivityAt": "2026-10-08T15:30:00.000Z",
    "consecutiveNoAnswers": 0
  }
]
```

### 1.2 Get Lead By ID
- **Method:** `GET`
- **Path:** `/api/leads/:id`
- **Caller:** `admin`, `consultant` (owner or assigned)
- **Response (200 OK):** `Lead` object
- **Error (404 Not Found):** `{"error": "Lead not found"}`

### 1.3 Create Lead
- **Method:** `POST`
- **Path:** `/api/leads`
- **Caller:** `admin`, `consultant`
- **Business Rules Enforced:**
  - `GR-01`: A mandatory next follow-up date and purpose must be provided. Blocked without it.
  - `GR-06`: Mobile must be 10-digit Indian number (`^[6-9]\d{9}$`). PAN must match `^[A-Z]{5}[0-9]{4}[A-Z]{1}$`.
  - `F02 Duplicate Check`: Checks mobile, email, PAN. If duplicate exists, requires `duplicateOverrideReason`.
- **Request Body:**
```json
{
  "companyName": "Apex Biotech LLP",
  "contactPerson": "Dr. Sunita Deshmukh",
  "mobile": "9822098765",
  "email": "sunita@apexbiotech.in",
  "pan": "AAAFZ9876M",
  "city": "Pune",
  "source": "Walk-in",
  "services": ["Company Incorporation & MCA", "Statutory Audit"],
  "priority": "Hot",
  "ownerId": "u3",
  "duplicateOverrideReason": "Separate entity with same promoter"
}
```
- **Response (201 Created):** Created `Lead` object.

### 1.4 Update Lead
- **Method:** `PATCH`
- **Path:** `/api/leads/:id`
- **Caller:** `admin`, Lead Owner
- **Request Body:**
```json
{
  "priority": "Warm",
  "services": ["GST Return & Audit"]
}
```
- **Response (200 OK):** Updated `Lead` object.

### 1.5 Close Lead
- **Method:** `POST`
- **Path:** `/api/leads/:id/close`
- **Caller:** `admin`, Lead Owner
- **Business Rules Enforced:**
  - `GR-07`: `reason` is strictly mandatory from allowed enum (`Price`, `Went elsewhere`, `No need`, `No response`, `Other`).
  - `GR-08`: Cancels all pending follow-ups and dismisses active reminders for this lead.
- **Request Body:**
```json
{
  "reason": "Price",
  "note": "Client expected retainer below firm minimum fee."
}
```
- **Response (200 OK):** Updated `Lead` object with `status: "Closed"`.

### 1.6 Archive Lead
- **Method:** `POST`
- **Path:** `/api/leads/:id/archive`
- **Caller:** `admin`, Lead Owner
- **Business Rules Enforced:**
  - `GR-07 & BR-10`: `archiveRevisitDate` and `archiveReason` are strictly mandatory.
  - `GR-08`: Cancels all pending follow-ups. System auto-reopens on revisit date.
- **Request Body:**
```json
{
  "archiveRevisitDate": "2026-11-15",
  "archiveReason": "Client board meeting postponed to mid-November."
}
```
- **Response (200 OK):** Updated `Lead` object with `status: "Archived"`.

### 1.7 Reopen Lead
- **Method:** `POST`
- **Path:** `/api/leads/:id/reopen`
- **Caller:** `admin`, Lead Owner
- **Business Rules Enforced:**
  - `GR-07 & GR-01`: `reason`, `followUpDate`, and `followUpPurpose` are strictly mandatory.
- **Request Body:**
```json
{
  "reason": "Client reached out requesting quotation for FY 24-25 audit.",
  "followUpDate": "2026-10-15",
  "followUpPurpose": "Initial re-engagement call to finalize scope."
}
```
- **Response (200 OK):** Updated `Lead` object with `status: "New"`.

### 1.8 Change Owner
- **Method:** `POST`
- **Path:** `/api/leads/:id/owner`
- **Service:** `planOwnerChange` then `saveLeads` and `saveFollowUps`
- **Caller:** `admin` only
- **Body:** `newOwnerId`, `reason` (required), `movePendingFollowUps` (optional, default false)
- **Rules:** Pending follow-ups stay with their current assignees unless `movePendingFollowUps` is true. The lead timeline and the audit log both receive `Owner Changed` with the old owner, the new owner, and the reason.

### 1.9 Bulk Reassign
- **Method:** `POST`
- **Path:** `/api/leads/bulk-owner`
- **Service:** `planOwnerChange` for the selected ids
- **Caller:** `admin` only
- **Body:** `leadIds`, `newOwnerId`, `reason` (required), `movePendingFollowUps` (optional)
- **Rules:** One confirmation covers the count. Each lead gets its own `Bulk Reassign` timeline entry. A consultant who calls this receives `Only an Admin can change a lead owner.`

### 1.10 Edit Permission
- **Service:** `canEditLead`, enforced again inside `updateLead`, `closeLead`, `archiveLead`, `reopenLead`, `createNote`, `reassignFollowUp`, and `rescheduleFollowUp`
- **Caller:** `admin` can change every lead. A consultant can change a lead they own, or a lead that has a pending follow-up assigned to them. Any other consultant gets `You can view this lead, but only the owner or the assignee of a pending follow-up can change it.` The lead detail screen shows that sentence in a read-only state.

---

## 2. Follow-Ups API (`followUpService.ts`)

### 2.1 List Follow-Ups
- **Method:** `GET`
- **Path:** `/api/follow-ups`
- **Caller:** `admin` (all), `consultant` (assigned to user or owned leads)
- **Query Parameters:**
  - `leadId?: string`
  - `status?: string` (`Pending`, `Done`, `Rescheduled`, `Cancelled`)
  - `assignedToId?: string`
  - `dueDate?: string`
- **Response (200 OK):** Array of `FollowUp` objects.

### 2.2 Create Follow-Up
- **Method:** `POST`
- **Path:** `/api/follow-ups`
- **Caller:** `admin`, `consultant`
- **Business Rules Enforced:**
  - `GR-01`: Must include due date and purpose.
  - `GR-02`: Follow-up can be assigned to any active consultant; lead ownership remains unchanged.
  - `Snooze Limit`: If rescheduling an existing follow-up for the 4th time, `snoozeReason` is mandatory.
- **Request Body:**
```json
{
  "leadId": "c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c",
  "dueDate": "2026-10-14",
  "dueTime": "11:00",
  "type": "Call",
  "purpose": "Follow up on tax audit quotation sent Tuesday",
  "assignedToId": "u4",
  "snoozeReason": "Client traveling abroad until Wednesday"
}
```
- **Response (201 Created):** Created `FollowUp` object.

### 2.3 Complete Follow-Up
- **Method:** `POST`
- **Path:** `/api/follow-ups/:id/complete`
- **Caller:** `admin`, Assignee, Lead Owner
- **Business Rules Enforced:**
  - `F07`: Outcome is strictly mandatory (`Spoke, interested`, `Asked to call later`, `No answer`, `Wants a proposal`, `Not interested`, `Not now`).
  - `GR-03`: Completed follow-up status is set to `Done` with `outcome` and `outcomeNote`. Record is never deleted.
  - `GR-08`: Active reminders for this follow-up are immediately cancelled.
- **Request Body:**
```json
{
  "outcome": "Spoke, interested",
  "outcomeNote": "Client confirmed turnover is 8.5 Cr. Requested formal audit proposal.",
  "nextFollowUpDate": "2026-10-16",
  "nextFollowUpType": "Send proposal",
  "nextFollowUpPurpose": "Send engagement terms and quotation",
  "nextFollowUpAssigneeId": "u2"
}
```
- **Response (200 OK):**
```json
{
  "completedFollowUp": {
    "id": "fu-1",
    "status": "Done",
    "outcome": "Spoke, interested",
    "completedAt": "2026-10-13T09:45:00.000Z"
  },
  "nextFollowUp": {
    "id": "d2e3f4a5-b6c7-8d9e-0f1a-2b3c4d5e6f7a",
    "dueDate": "2026-10-16",
    "status": "Pending"
  }
}
```

### 2.4 Reassign Follow-Up
- **Method:** `POST`
- **Path:** `/api/follow-ups/:id/reassign`
- **Caller:** `admin`, Lead Owner, Current Assignee
- **Business Rules Enforced:**
  - `GR-02`: Follow-up assignee changes, but lead ownership strictly remains with original owner.
- **Request Body:**
```json
{
  "newAssigneeId": "u4"
}
```
- **Response (200 OK):** Updated `FollowUp` object.

---

## 3. Consultations API (`consultationService.ts`)

### 3.1 List Consultations for Lead
- **Method:** `GET`
- **Path:** `/api/leads/:leadId/consultations`
- **Caller:** `admin`, `consultant`
- **Response (200 OK):** Array of `Consultation` objects.

### 3.2 Log Consultation
- **Method:** `POST`
- **Path:** `/api/leads/:leadId/consultations`
- **Caller:** `admin`, `consultant`
- **Business Rules Enforced:**
  - `F05`: Moves lead status from `New` to `Consultation`.
  - `GR-01`: Next step (follow-up date and purpose) is mandatory upon saving.
- **Request Body:**
```json
{
  "mode": "Meeting",
  "attendees": "Director Harshvardhan, CFO Rajesh",
  "requirementsCaptured": "Statutory audit for 2 manufacturing units in Vapi and Sanand",
  "documentsReceived": "Audited financials FY 23-24, GSTR-3B filings",
  "notes": "Discussed timeline for audit completion by August 31st.",
  "nextFollowUpDate": "2026-10-16",
  "nextFollowUpPurpose": "Present proposal engagement terms to board"
}
```
- **Response (201 Created):** Created `Consultation` object.

---

## 4. Notes API (`noteService.ts`)

### 4.1 List Notes for Lead
- **Method:** `GET`
- **Path:** `/api/leads/:leadId/notes`
- **Caller:** `admin`, `consultant`
- **Response (200 OK):** Array of `Note` objects (newest first).

### 4.2 Add Note
- **Method:** `POST`
- **Path:** `/api/leads/:leadId/notes`
- **Caller:** `admin`, `consultant`
- **Business Rules Enforced:**
  - `GR-03`: Notes cannot be edited or deleted once saved; history is permanent.
- **Request Body:**
```json
{
  "content": "Received Section 148A notice for unrecorded bank deposit. Preparing reply draft."
}
```
- **Response (201 Created):** Created `Note` object.

---

## 5. Notifications API (`notificationService.ts`)

### 5.1 List Notifications
- **Method:** `GET`
- **Path:** `/api/notifications`
- **Caller:** `admin` (all), `consultant` (own)
- **Query Parameters:** `unreadOnly?: boolean`
- **Response (200 OK):** Array of `Notification` objects.

### 5.2 Mark Notification as Read
- **Method:** `PATCH`
- **Path:** `/api/notifications/:id/read`
- **Caller:** Owner of notification, `admin`
- **Response (200 OK):** Updated `Notification` object.

### 5.3 Mark All as Read
- **Method:** `POST`
- **Path:** `/api/notifications/mark-all-read`
- **Caller:** All authenticated users
- **Response (200 OK):** `{"success": true}`

---

## 6. Activity Logs API (`activityLogService.ts`)

### 6.1 List Activity Logs (Firm-Wide Audit Trail)
- **Method:** `GET`
- **Path:** `/api/activity-logs`
- **Caller:** `admin` (sees all firm logs), `consultant` (own actions)
- **Business Rules Enforced:**
  - `GR-04`: Immutable audit trail tracking `who`, `when`, `action`, `details`, `oldValue`, `newValue`. Records cannot be deleted or modified.
- **Query Parameters:**
  - `leadId?: string`
  - `userId?: string`
  - `limit?: number`
- **Response (200 OK):** Array of `ActivityLog` objects.

---

## 7. Users API (`userService.ts`)

Admin checks live in `packages/shared/domain/userRules.ts`. The Users screen is not the only gate. A consultant who calls these functions gets `Only an active Admin can change users.`

Every successful change writes an activity log with `oldValue` and `newValue`.

### 7.1 List Users
- **Method:** `GET`
- **Path:** `/api/users`
- **Service:** `getUsers()`
- **Caller:** All authenticated users
- **Response (200 OK):** Array of `User` objects.

### 7.2 Get Current Authenticated User
- **Method:** `GET`
- **Path:** `/api/users/me`
- **Service:** `getCurrentUserId()`
- **Caller:** All authenticated users
- **Response (200 OK):** Current `User` object.

### 7.3 Add User
- **Method:** `POST`
- **Path:** `/api/users`
- **Service:** `planCreateUser` then `createUser`
- **Caller:** `admin`
- **Rules:** Name, designation, valid email, 10-digit mobile, and a unique email are required. Role is `consultant` or `admin`.
- **Audit:** `User Created`

### 7.4 Edit User
- **Method:** `PATCH`
- **Path:** `/api/users/:id`
- **Service:** `planUpdateUser` then `updateUser`
- **Caller:** `admin`
- **Rules:** Same field checks as add. Changing the role or active flag of the last active Admin is rejected with `At least one active Admin must always exist.`
- **Audit:** `User Updated`, and `Role Changed` when the role changes.

### 7.5 Deactivate User
- **Method:** `POST`
- **Path:** `/api/users/:id/deactivate`
- **Service:** `planUserDeactivation` then `commitUserGraph`
- **Caller:** `admin`
- **Rules:** Open leads are every lead this user owns whose status is not `Closed` and not `Converted` (Archived still counts). Pending follow-ups on those leads, and any pending follow-up assigned to this user, also block deactivation until `newOwnerId` is sent. The move of leads, follow-ups, and `active: false` is one write. If a later write fails, the previous users, leads, and follow-ups are restored.
- **Audit:** `Owner Reassigned`, `Follow-up Reassigned`, `User Deactivated`

### 7.6 Reactivate User
- **Method:** `POST`
- **Path:** `/api/users/:id/reactivate`
- **Service:** `planUpdateUser` with `active: true`, then `updateUser`
- **Caller:** `admin`
- **Audit:** `User Reactivated`

### 7.7 Mark On Leave
- **Method:** `POST`
- **Path:** `/api/users/:id/leave`
- **Service:** `planStartLeave` then `updateUser`
- **Caller:** `admin`
- **Body:** `fromDate`, `toDate`, `backupUserId`
- **Rules:** The backup is active, is not the same person, and is not on leave on any day in that range.
- **Audit:** `Leave Started`

### 7.8 End Leave Early
- **Method:** `POST`
- **Path:** `/api/users/:id/leave/end`
- **Service:** `planEndLeave` then `updateUser`
- **Caller:** `admin`
- **Audit:** `Leave Ended`

### 7.9 Reminder Job
- **Service:** `runReminderJob`
- **Caller:** The app, when the simulated date changes and when leave starts or ends.
- **Rules:** If today is inside a user's leave dates, reminders, overdue notices, and escalations for that user go to the backup. The title and message include `Covering for <name>`. The same user, follow-up, lead, type, and date are not notified twice. Outside the leave dates, the original user receives the reminder.

---

## 8. Import and export

Rules live in `packages/shared/domain/importRules.ts`. File read and download live in `spreadsheetService.ts`. History lives in `importHistoryService.ts`.

### 8.1 Download template
- **Service:** `downloadImportTemplate(sources, services)`
- **Caller:** `admin`, `consultant`
- **Result:** `lead-import-template.xlsx` with a Leads sheet (one example row) and an Instructions sheet built from the current source list, priorities, and service names.

### 8.2 Read an upload
- **Service:** `fileTooLarge(size)`, `readImportMatrix(fileName, data)`, then `classifyImportRows(...)`
- **Caller:** `admin`, `consultant`
- **Rules:** `.xlsx` or `.csv`, max 5 MB, max 1,000 data rows. Headers match by name. Each row is `valid`, `warning`, `duplicate`, or `error`.

### 8.3 Confirm import
- **Service:** `buildImportedRecords` then `commitLeadImport` (saves leads, follow-ups, activity logs, and `addImportHistory`)
- **Caller:** `admin`, `consultant`
- **Rules:** Only valid and warning rows are created, plus duplicate rows when the user ticks the box and enters a reason. A consultant can only import leads they own. A consultant who matches a hidden lead sees `Duplicate of an existing lead (details hidden)`.
- **Audit:** one `Lead Import` summary, plus `Imported from <file name>` on each new lead.

### 8.4 Import history
- **Service:** `getImportHistory()`, `visibleImportHistory(history, user)`, `findPriorImport(history, fileHash)`
- **Caller:** `admin` sees every row. `consultant` sees rows where `userId` is their own.

### 8.5 Export leads
- **Service:** `buildLeadExportRows(getVisibleLeads(...), users, followUps)` then `downloadTable`
- **Caller:** The signed-in user, limited to leads they can already see and to the current list filters.
- **Audit:** `logExport('leads', rowCount)` writes action `Export`.

### 8.6 Export follow-ups
- **Service:** `buildFollowUpExportRows(visibleFollowUps, visibleLeads, users)` then `downloadTable`
- **Caller:** The signed-in user. Follow-ups for hidden leads are left out.
- **Audit:** `logExport('follow-ups', rowCount)`.

### 8.7 Formula protection
- **Service:** `protectSpreadsheetCell` on export, `formulaInjectionError` on import.
- A value starting with `=`, `+`, `-`, or `@` is prefixed with `'` on export and rejected on import.

---

## 9. Reminders, digest, and email

`runReminderJob` in `packages/shared/domain/escalationRules.ts` is the only job. It returns notifications and outbox rows. See `docs/REMINDER_JOB.md`.

### 9.1 Run the job
- **Service:** `runReminderJob(followUps, leads, date, users, settings, existingNotifications, time)`
- **Caller:** The app, when Simulate time changes. A server can call the same function every 5 minutes.
- **Caller roles:** The job itself uses each user's role. Admins receive firm-wide digest lines. Consultants receive only `getVisibleLeads` for that user.

### 9.2 Email outbox
- **Service:** `emailService.send(to, subject, body, relatedType, relatedId, userId)`, `getOutbox()`
- **Caller:** The reminder job writes rows. The Email Outbox screen is `admin` only.
- **Rules:** Status is `Queued`, `Sent`, or `Failed`. This app only writes `Queued`. No edit or delete.

### 9.3 Notification preferences
- **Service:** `updateNotificationPreferences({ emailDigest, emailReminders })`
- **Caller:** The signed-in user, for their own row.
- **Audit:** `Notification Preferences` with old and new values.
- **Rules:** In-app alerts and escalation emails cannot be turned off.


