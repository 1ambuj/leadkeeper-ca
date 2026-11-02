# ?? SSA Pre-Sales Tracker - Codebase Reading Guide

**Version:** 1.0  
**Last Updated:** October 15, 2026  
**Purpose:** A step-by-step guide to understand the entire codebase

---

## ?? How to Use This Guide

This guide provides the **optimal reading order** to understand the codebase from foundation to implementation. Follow this sequence to build a complete mental model of how the application works.

**Reading Time Estimate:** 3-4 hours for complete understanding

---

## ?? Reading Order: Foundation to Implementation

### **Phase 1: Understanding the Data (START HERE)**

These files define WHAT data your application manages.

#### 1?? **`src/types/index.ts`** ? START HERE
**Read First!** This is your application's dictionary.

**What it contains:**
- `Lead` - The main entity (customer/prospect)
- `User` - People using the system
- `FollowUp` - Scheduled future actions
- `Consultation` - Meeting records
- `Note` - Comments on leads
- `Notification` - User alerts
- `ActivityLog` - Audit trail
- `Settings` - App configuration

**Why read first:**
- Defines the "shape" of all data
- Every other file references these types
- Understanding these types = understanding 50% of the app

**Key concepts to grasp:**
```typescript
// A Lead has:
- Basic info (name, email, phone)
- Status (new, contacted, consultation_scheduled, etc.)
- Assignment (which user owns it)
- Timestamps (created, updated)

// Status Flow:
new ? contacted ? consultation_scheduled ? proposal_sent ? 
won/lost ? closed/archived
```

---

#### 2?? **`src/config/appConfig.ts`**
**Configuration constants**

**What it contains:**
- Lead statuses and their display colors
- User roles (admin, sales, viewer)
- Default settings
- Business rules constants

**Why read second:**
- Shows the valid values for your types
- Defines the "rules of the game"
- Small file, easy to digest

**Key takeaways:**
- What statuses exist
- What roles can do what
- Default follow-up intervals

---

### **Phase 2: Business Rules (The Brain)**

These files define HOW your application makes decisions.

#### 3?? **`packages/shared/domain/validation.ts`**
**Data validation rules**

**What it contains:**
- Email validation
- Phone number validation
- Required field checks
- Data format rules

**Logic flow:**
```
User enters data ? Validation checks ? 
? Valid: Continue | ? Invalid: Show error
```

**Key functions:**
- `validateEmail()` - Is this a valid email?
- `validatePhone()` - Is this a valid phone?
- `validateLead()` - Is this lead data complete?

---

#### 4?? **`packages/shared/domain/statusRules.ts`**
**Status transition rules**

**What it contains:**
- Which status can change to which
- What happens when status changes
- Validation for status transitions

**Logic flow:**
```
Current Status ? User requests change ? Check if allowed ? 
? Allowed: Update | ? Not allowed: Block
```

**Example:**
```
Can't go from "new" directly to "won"
Must go: new ? contacted ? consultation ? proposal ? won
```

---

#### 5?? **`packages/shared/domain/leadRules.ts`**
**Lead lifecycle rules**

**What it contains:**
- When leads become "stale" (no activity for X days)
- Auto-close rules for inactive leads
- Lead priority calculations
- Business logic for lead management

**Key concepts:**
- Stale lead = No follow-up action for 7+ days
- High priority = Recent activity + high value
- Auto-escalation rules

---

#### 6?? **`packages/shared/domain/followUpRules.ts`** ? IMPORTANT
**Follow-up scheduling logic**

**What it contains:**
- Default follow-up intervals by lead status
- Working days calculation (excludes weekends/holidays)
- Auto-scheduling rules
- Follow-up completion rules

**Logic flow:**
```
Status changes ? Calculate next follow-up date ? 
Skip weekends/holidays ? Create follow-up reminder
```

**Key functions:**
- `getDefaultFollowUpInterval()` - How many days until next follow-up?
- `calculateNextFollowUpDate()` - When should we follow up?
- `isWorkingDay()` - Is this a weekend or holiday?

**Working days logic:**
```
If today is Friday ? Next follow-up = Monday (skips weekend)
If holiday ? Skip to next working day
```

---

#### 7?? **`packages/shared/domain/escalationRules.ts`**
**Auto-escalation logic**

**What it contains:**
- When to escalate a lead to manager
- Overdue follow-up detection
- Notification triggers

**Logic flow:**
```
Follow-up overdue by 3+ days ? Auto-escalate ? 
Notify manager + assigned user
```

---

#### 8?? **`packages/shared/domain/index.ts`**
**Domain layer exports**

Just exports all domain functions. Read last in this phase.

---

### **Phase 3: Utilities (Helper Tools)**

#### 9?? **`src/utils/dateUtils.ts`**
**Date manipulation helpers**

**What it contains:**
- Format dates for display
- Calculate date differences
- Check if date is past/future
- Working days calculations

**Key functions:**
- `formatDate()` - Convert Date to "Jan 15, 2026"
- `addDays()` - Add X days to a date
- `isToday()` - Is this date today?
- `daysBetween()` - How many days between two dates?

**Used by:** Almost every file that deals with dates

---

### **Phase 4: Data Layer (Storage)**

#### ?? **`apps/web/src/services/storageHelper.ts`**
**LocalStorage abstraction**

**What it contains:**
- Save data to browser storage
- Load data from browser storage
- Clear storage
- Storage key management

**Why it exists:**
- Hides localStorage complexity
- Provides type-safe storage
- Makes testing easier

**Key functions:**
- `saveToStorage()` - Save data
- `loadFromStorage()` - Load data
- `clearStorage()` - Reset all data

**How it works:**
```
Service needs data ? storageHelper.loadFromStorage('leads') ? 
Returns array of leads from browser storage
```

---

#### 1??1?? **`src/data/seedData.ts`**
**Initial demo data**

**What it contains:**
- Sample users (admin, sales rep)
- Sample leads with various statuses
- Sample follow-ups and consultations
- Demo data for testing

**When it's used:**
- First time app loads (no data in storage)
- Reset to demo data
- Testing features

**Read this to see:**
- Examples of real data structures
- How entities relate to each other
- Complete data samples

---

### **Phase 5: Services (Business Logic Implementation)**

Now you understand the data and rules. Services combine them into actions.

#### 1??2?? **`apps/web/src/services/userService.ts`**
**User management**

**What it contains:**
- Get all users
- Get user by ID
- Create new user
- Update user
- Delete user
- Check if user is admin

**Logic flow:**
```
Component requests users ? userService.getUsers() ? 
Load from storage ? Return users array
```

**Key functions:**
- `getUsers()` - Get all users
- `getUserById()` - Find specific user
- `createUser()` - Add new user
- `updateUser()` - Modify user
- `isAdmin()` - Check admin role

---

#### 1??3?? **`apps/web/src/services/activityLogService.ts`**
**Activity audit trail**

**What it contains:**
- Log every action in the system
- Get activity logs
- Filter logs by user/lead/date
- Activity types (created, updated, status_changed, etc.)

**Logic flow:**
```
Any action happens ? logActivity() ? 
Create log entry with timestamp, user, action ? Save to storage
```

**Activity types:**
- `created` - New lead created
- `updated` - Lead modified
- `status_changed` - Status updated
- `follow_up_scheduled` - Follow-up created
- `consultation_logged` - Meeting recorded

**Read this now because:** Other services call this to log activities

---

#### 1??4?? **`apps/web/src/services/leadService.ts`** ? CORE SERVICE
**Lead management (THE MAIN SERVICE)**

**What it contains:**
- Create, read, update, delete leads
- Change lead status
- Assign leads to users
- Search and filter leads
- Get leads by status/user
- Archive/restore leads

**Logic flow example - Creating a lead:**
```
1. User fills form in QuickAddLeadModal
2. Component calls leadService.createLead(data)
3. Service validates data (domain/validation)
4. Service creates lead with ID and timestamps
5. Service saves to storage
6. Service logs activity (activityLogService)
7. Service may auto-schedule follow-up (followUpService)
8. Returns new lead to component
```

**Key functions:**
- `getLeads()` - Get all leads
- `createLead()` - Add new lead
- `updateLead()` - Modify lead
- `updateLeadStatus()` - Change status (triggers follow-up)
- `archiveLead()` - Archive lead
- `restoreLead()` - Restore archived lead

**Status change logic:**
```
updateLeadStatus(leadId, newStatus, userId) ?
  1. Validate status transition (statusRules)
  2. Update lead.status
  3. Set lead.statusChangedAt
  4. Log activity
  5. Auto-schedule next follow-up (followUpRules)
  6. Check if needs escalation
  7. Create notifications
```

---

#### 1??5?? **`apps/web/src/services/followUpService.ts`** ? IMPORTANT
**Follow-up management**

**What it contains:**
- Schedule follow-ups
- Complete follow-ups
- Get overdue follow-ups
- Get today's follow-ups
- Auto-scheduling logic

**Logic flow - Auto-scheduling:**
```
Lead status changes ? followUpService.autoScheduleFollowUp() ?
  1. Get default interval from followUpRules
  2. Calculate next date (skip weekends/holidays)
  3. Create follow-up record
  4. Save to storage
  5. Create notification
```

**Logic flow - Completing follow-up:**
```
User marks follow-up complete ? completeFollowUp() ?
  1. Update follow-up.completedAt
  2. Update follow-up.completedBy
  3. Add completion notes
  4. Log activity
  5. Check if lead needs status update
  6. May schedule next follow-up
```

**Key functions:**
- `scheduleFollowUp()` - Create follow-up
- `completeFollowUp()` - Mark as done
- `getTodaysFollowUps()` - What's due today
- `getOverdueFollowUps()` - What's late
- `autoScheduleFollowUp()` - Auto-create follow-up

---

#### 1??6?? **`apps/web/src/services/consultationService.ts`**
**Consultation (meeting) management**

**What it contains:**
- Log consultations/meetings
- Get consultations for a lead
- Update consultation details
- Track consultation outcomes

**Logic flow:**
```
User logs consultation ? consultationService.logConsultation() ?
  1. Create consultation record
  2. Link to lead
  3. Record user who logged it
  4. Save consultation notes/outcome
  5. May update lead status
  6. Log activity
```

---

#### 1??7?? **`apps/web/src/services/noteService.ts`**
**Notes management**

**What it contains:**
- Add notes to leads
- Get notes for a lead
- Update/delete notes

**Simple service:**
```
User adds note ? noteService.addNote() ?
  1. Create note with timestamp
  2. Link to lead
  3. Save to storage
  4. Log activity
```

---

#### 1??8?? **`apps/web/src/services/notificationService.ts`**
**Notification system**

**What it contains:**
- Create notifications
- Get unread notifications
- Mark notifications as read
- Notification types (follow_up_due, lead_stale, escalation, etc.)

**Logic flow:**
```
System event occurs ? notificationService.createNotification() ?
  1. Create notification record
  2. Set recipient user
  3. Set notification type
  4. Set message
  5. Save as unread
  6. User sees badge on bell icon
```

**Notification triggers:**
- Follow-up due today
- Follow-up overdue
- Lead stale (no activity for 7 days)
- Lead escalated to manager
- Status changed by another user

---

#### 1??9?? **`apps/web/src/services/settingsService.ts`**
**Settings management**

**What it contains:**
- Get app settings
- Update settings
- Default settings
- User preferences

**Settings include:**
- Working days (Mon-Fri)
- Holidays list
- Follow-up intervals
- Notification preferences
- Auto-escalation rules

---

#### 2??0?? **`apps/web/src/services/index.ts`**
**Service layer exports**

Just exports all services. Read last in this phase.

---

### **Phase 6: State Management**

#### 2??1?? **`src/context/AppContext.tsx`** ? IMPORTANT
**Global state management**

**What it contains:**
- React Context for sharing data across components
- State for leads, users, follow-ups, etc.
- Functions to update global state
- Current user session

**How it works:**
```
AppContext wraps entire app ?
  Any component can access:
    - All leads
    - All users
    - Current logged-in user
    - Functions to update data

Component calls context.createLead() ?
  Context calls leadService.createLead() ?
  Context updates global state ?
  All components re-render with new data
```

**Key state:**
- `leads` - All leads array
- `users` - All users array
- `followUps` - All follow-ups array
- `currentUser` - Logged-in user
- `notifications` - User notifications

**Key functions:**
- `createLead()` - Add lead to global state
- `updateLead()` - Update lead in global state
- `deleteLead()` - Remove lead from global state
- `refreshData()` - Reload from storage

**Read this to understand:**
- How components share data
- Where data lives in memory
- How updates propagate through app

---

### **Phase 7: UI Components (The Interface)**

Now you understand data, rules, services, and state. Time to see the UI.

#### **Component Reading Order:**

#### 2??2?? **`src/components/Header.tsx`**
**Navigation bar**

**What it shows:**
- App logo/title
- Navigation tabs (Today, Leads, Admin, etc.)
- Notifications bell with badge
- User menu

**Simple component** - Good starting point for UI

---

#### 2??3?? **`src/components/QuickAddLeadModal.tsx`**
**Lead creation form**

**What it does:**
1. Shows form with lead fields
2. User fills: name, email, phone, source, budget
3. User clicks "Add Lead"
4. Validates input (domain/validation)
5. Calls context.createLead()
6. Closes modal
7. Shows success message

**Read this to learn:**
- How forms work
- How validation is called
- How context is used
- Modal patterns

---

#### 2??4?? **`src/components/LeadListScreen.tsx`** ? IMPORTANT
**Main leads list view**

**What it shows:**
- Table of all leads
- Search and filters
- Status badges
- Action buttons
- Quick actions (call, email, schedule)

**Logic flow:**
```
Component mounts ?
  Gets leads from context.leads ?
  Applies filters/search ?
  Renders table with filtered leads ?
  User clicks lead ? Navigate to LeadDetailScreen
```

**Key features:**
- Search by name/email/phone
- Filter by status
- Filter by assigned user
- Sort by date/status/name
- Pagination
- Bulk actions

---

#### 2??5?? **`src/components/LeadDetailScreen.tsx`** ? IMPORTANT
**Individual lead details**

**What it shows:**
- Full lead information
- Status history timeline
- Follow-ups list (past and future)
- Consultations list
- Notes section
- Activity log

**Actions available:**
- Update lead info
- Change status
- Schedule follow-up
- Log consultation
- Add note
- Archive/restore
- Delete

**This is the most complex component** - Shows integration of all services

**Read this to learn:**
- How multiple services work together
- How data relationships work
- Complex component structure

---

#### 2??6?? **`src/components/TodayScreen.tsx`**
**Today's dashboard**

**What it shows:**
- Follow-ups due today
- Overdue follow-ups (in red)
- Quick actions
- Daily summary stats

**Logic flow:**
```
Component mounts ?
  Calls followUpService.getTodaysFollowUps() ?
  Calls followUpService.getOverdueFollowUps() ?
  Renders lists ?
  User clicks "Complete" ? CompleteFollowUpModal opens
```

---

#### 2??7?? **`src/components/ScheduleFollowUpModal.tsx`**
**Follow-up scheduling form**

**What it does:**
1. Shows form with date/time picker
2. Shows default date from followUpRules
3. Warns if date is weekend/holiday
4. User selects date and adds notes
5. Calls followUpService.scheduleFollowUp()
6. Creates notification
7. Closes modal

**Special logic:**
- Checks if selected date is working day
- Shows NonWorkingDayPrompt if not
- User can override or pick new date

---

#### 2??8?? **`src/components/CompleteFollowUpModal.tsx`**
**Follow-up completion form**

**What it does:**
1. Shows follow-up details
2. User adds outcome notes
3. User may update lead status
4. Calls followUpService.completeFollowUp()
5. May auto-schedule next follow-up
6. Closes modal

---

#### 2??9?? **`src/components/LogConsultationModal.tsx`**
**Consultation logging form**

**What it does:**
1. User enters consultation details:
   - Date/time
   - Duration
   - Outcome
   - Notes
   - Next steps
2. Calls consultationService.logConsultation()
3. May update lead status
4. Closes modal

---

#### 3??0?? **`src/components/CloseArchiveModal.tsx`**
**Lead closing/archiving**

**What it does:**
1. User selects close reason (won/lost/not_interested)
2. User adds closing notes
3. Calls leadService.updateLeadStatus('closed')
4. Calls leadService.archiveLead()
5. Closes modal

---

#### 3??1?? **`src/components/NonWorkingDayPrompt.tsx`**
**Weekend/holiday warning**

**What it does:**
- Shows warning when user schedules on non-working day
- Offers to auto-select next working day
- User can override and keep selected date

---

#### 3??2?? **`src/components/NotificationsModal.tsx`**
**Notifications center**

**What it shows:**
- List of user notifications
- Unread vs. read
- Notification types with icons
- Action buttons

**Actions:**
- Click notification ? Navigate to related lead
- Mark as read
- Mark all as read
- Clear all

---

#### 3??3?? **`src/components/AdminDashboard.tsx`** ? COMPLEX
**Admin analytics dashboard**

**What it shows:**
- Key metrics (total leads, conversion rate, etc.)
- Charts (leads by status, by source, over time)
- Team performance stats
- Stale leads alerts
- System health

**Data calculations:**
- Conversion rate = (won / total) ? 100
- Average time to close
- Follow-up completion rate
- User performance metrics

**This is the most data-heavy component**

---

#### 3??4?? **`src/components/AuditLogScreen.tsx`**
**Activity audit trail viewer**

**What it shows:**
- All system activities
- Filter by user/lead/date/action type
- Timeline view
- Activity details

**Uses:** activityLogService to display all logged actions

---

#### 3??5?? **`src/components/UsersScreen.tsx`**
**User management**

**What it shows:**
- List of all users
- User details (role, email, phone)
- Active/inactive status
- On leave dates

**Actions:**
- Create user
- Edit user
- Deactivate user
- Set user on leave

---

#### 3??6?? **`src/components/SettingsScreen.tsx`**
**App settings**

**What it allows:**
- Configure working days
- Add holidays
- Set follow-up intervals
- Configure escalation rules
- Set notification preferences

---

#### 3??7?? **`src/components/DataModelExplainerModal.tsx`**
**Help/documentation modal**

Shows data model explanation and help docs

---

### **Phase 8: Application Entry Points**

#### 3??8?? **`src/App.tsx`**
**Root component**

**What it does:**
```
1. Wraps app with AppContext (provides global state)
2. Manages routing/navigation
3. Shows Header
4. Renders current screen based on user selection
5. Handles user session
```

**Component structure:**
```
<AppContext.Provider>
  <Header />
  {currentScreen === 'today' && <TodayScreen />}
  {currentScreen === 'leads' && <LeadListScreen />}
  {currentScreen === 'admin' && <AdminDashboard />}
  {/* etc */}
</AppContext.Provider>
```

---

#### 3??9?? **`src/main.tsx`**
**Application bootstrap**

**What it does:**
```
1. Import React
2. Import App component
3. Render App to DOM
4. Initialize app
```

**This is where the app starts!**

---

#### 4??0?? **`index.html`**
**HTML entry point**

Basic HTML file with:
- `<div id="root">` - Where React renders
- Links to main.tsx
- Meta tags

---

### **Phase 9: Configuration Files**

#### 4??1?? **`tsconfig.json`**
TypeScript compiler configuration

#### 4??2?? **`vite.config.ts`**
Vite bundler configuration

#### 4??3?? **`package.json`**
Dependencies and scripts

---

## ?? Data Flow Example: Complete Follow-Up

Let's trace a complete action through the entire system:

### **Scenario: User completes a follow-up**

```
1. USER ACTION:
   User clicks "Complete" on follow-up in TodayScreen

2. COMPONENT (TodayScreen.tsx):
   Opens CompleteFollowUpModal

3. COMPONENT (CompleteFollowUpModal.tsx):
   User fills outcome notes
   User clicks "Submit"
   Calls: context.completeFollowUp(followUpId, notes)

4. CONTEXT (AppContext.tsx):
   Receives call
   Forwards to: followUpService.completeFollowUp()

5. SERVICE (followUpService.ts):
   a. Loads follow-ups from storage (storageHelper)
   b. Finds follow-up by ID
   c. Updates follow-up:
      - completedAt = now
      - completedBy = currentUser.id
      - outcome = notes
   d. Calls: activityLogService.logActivity()
   e. Saves follow-ups back to storage
   f. May call: autoScheduleFollowUp() for next one
   g. Calls: notificationService.createNotification()
   h. Returns updated follow-up

6. SERVICE (activityLogService.ts):
   Creates activity log entry:
   - type: 'follow_up_completed'
   - leadId
   - userId
   - timestamp
   - details
   Saves to storage

7. SERVICE (notificationService.ts):
   If next follow-up scheduled:
   - Creates notification
   - type: 'follow_up_scheduled'
   - recipient: assigned user
   - Saves to storage

8. CONTEXT (AppContext.tsx):
   Receives updated follow-up
   Updates global state:
   - followUps array updated
   - activityLogs array updated
   - notifications array updated
   React triggers re-render

9. COMPONENTS RE-RENDER:
   - TodayScreen shows follow-up as completed
   - NotificationsModal shows new notification
   - Header bell badge updates count

10. USER SEES:
    - Follow-up marked complete ?
    - Success message
    - Next follow-up appears in list
    - Notification badge increments
```

**Files involved (in order):**
1. TodayScreen.tsx
2. CompleteFollowUpModal.tsx
3. AppContext.tsx
4. followUpService.ts
5. storageHelper.ts
6. activityLogService.ts
7. notificationService.ts
8. followUpRules.ts (for auto-scheduling)
9. dateUtils.ts (for date calculations)

---

## ?? Key Architectural Patterns

### **1. Layered Architecture**
```
UI Layer (Components)
    ? calls
Service Layer (Business Logic)
    ? uses
Domain Layer (Business Rules)
    ? validates
Data Layer (Storage)
```

### **2. Separation of Concerns**
- Components = Display only
- Services = Business logic
- Domain = Rules
- Utils = Helpers

### **3. Single Source of Truth**
- AppContext holds all data
- Components read from context
- Updates go through context
- Context calls services
- Services update storage

### **4. Dependency Flow**
```
Components ? Context ? Services ? Domain ? Utils
(Never backwards!)
```

---

## ?? Summary: Key Files to Master

**Must understand (90% of functionality):**
1. `types/index.ts` - Data structures
2. `context/AppContext.tsx` - State management
3. `services/leadService.ts` - Lead operations
4. `services/followUpService.ts` - Follow-up logic
5. `domain/followUpRules.ts` - Business rules
6. `components/LeadDetailScreen.tsx` - Main UI
7. `components/TodayScreen.tsx` - Daily workflow

**Master these 7 files = Understand the entire app!**

---

## ?? Next Steps After Reading

1. **Run the app** and use it while reading code
2. **Add console.log()** statements to trace data flow
3. **Modify one small feature** to test understanding
4. **Read test files** to see example usage
5. **Draw diagrams** of the data flow for major features

---

## ? Quick Reference: "Where Do I Find..."

**Where is data stored?**
? Browser localStorage (via storageHelper.ts)

**Where are leads created?**
? leadService.ts ? createLead()

**Where are status changes handled?**
? leadService.ts ? updateLeadStatus()

**Where are follow-ups scheduled?**
? followUpService.ts ? scheduleFollowUp()

**Where are business rules defined?**
? domain/*.ts files

**Where is the UI built?**
? components/*.tsx files

**Where is global state managed?**
? context/AppContext.tsx

**Where are types defined?**
? types/index.ts

**Where is activity logged?**
? activityLogService.ts ? logActivity()

**Where are notifications created?**
? notificationService.ts ? createNotification()

---

## ?? Understanding Checklist

After reading, you should be able to answer:

- ? What data structures exist?
- ? How do statuses flow?
- ? When are follow-ups auto-scheduled?
- ? How is data stored and retrieved?
- ? How do components share data?
- ? What happens when a lead status changes?
- ? How are working days calculated?
- ? When are notifications created?
- ? How is activity logged?
- ? What are the user roles and permissions?

---

**Happy Learning! ??**

Start with Phase 1 and work your way through. Take your time, and remember: understanding the foundation (data + rules) makes everything else easy!
