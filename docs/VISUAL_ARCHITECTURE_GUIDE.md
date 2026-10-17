# 🎨 Visual Architecture & Flow Diagrams

**Purpose:** Visual representations of how the application works

---

## 📊 Project Structure Tree

```
ssa-pre-sales-tracker/
│
├── 📁 src/
│   ├── 📁 types/
│   │   └── index.ts .................. All TypeScript interfaces
│   │
│   ├── 📁 config/
│   │   └── appConfig.ts .............. Constants and configuration
│   │
│   ├── 📁 domain/ (Business Rules - The Brain)
│   │   ├── validation.ts ............. Input validation
│   │   ├── statusRules.ts ............ Status transitions
│   │   ├── leadRules.ts .............. Lead lifecycle rules
│   │   ├── followUpRules.ts .......... Follow-up logic ⭐
│   │   ├── escalationRules.ts ........ Auto-escalation
│   │   └── index.ts .................. Exports
│   │
│   ├── 📁 utils/ (Helper Functions)
│   │   └── dateUtils.ts .............. Date manipulation
│   │
│   ├── 📁 data/ (Initial Data)
│   │   └── seedData.ts ............... Demo data
│   │
│   ├── 📁 services/ (Business Logic)
│   │   ├── storageHelper.ts .......... LocalStorage wrapper
│   │   ├── activityLogService.ts ..... Audit logging
│   │   ├── userService.ts ............ User operations
│   │   ├── leadService.ts ............ Lead operations ⭐
│   │   ├── followUpService.ts ........ Follow-up operations ⭐
│   │   ├── consultationService.ts .... Consultation logging
│   │   ├── noteService.ts ............ Notes management
│   │   ├── notificationService.ts .... Notifications
│   │   ├── settingsService.ts ........ Settings
│   │   └── index.ts .................. Exports
│   │
│   ├── 📁 context/ (State Management)
│   │   └── AppContext.tsx ............ Global state ⭐
│   │
│   ├── 📁 components/ (UI)
│   │   ├── Header.tsx ................ Navigation
│   │   ├── TodayScreen.tsx ........... Today's tasks ⭐
│   │   ├── LeadListScreen.tsx ........ All leads list ⭐
│   │   ├── LeadDetailScreen.tsx ...... Lead details ⭐
│   │   ├── AdminDashboard.tsx ........ Analytics
│   │   ├── AuditLogScreen.tsx ........ Activity logs
│   │   ├── UsersScreen.tsx ........... User management
│   │   ├── SettingsScreen.tsx ........ Settings
│   │   ├── QuickAddLeadModal.tsx ..... Create lead
│   │   ├── ScheduleFollowUpModal.tsx . Schedule follow-up
│   │   ├── CompleteFollowUpModal.tsx . Complete follow-up
│   │   ├── LogConsultationModal.tsx .. Log meeting
│   │   ├── CloseArchiveModal.tsx ..... Close/archive lead
│   │   ├── NonWorkingDayPrompt.tsx ... Weekend warning
│   │   ├── NotificationsModal.tsx .... Notifications
│   │   └── DataModelExplainerModal.tsx Help docs
│   │
│   ├── App.tsx ....................... Root component
│   ├── main.tsx ...................... App bootstrap
│   └── index.css ..................... Global styles
│
├── 📁 tests/
│   └── *.test.ts ..................... Test files
│
├── 📁 docs/
│   ├── API_CONTRACT.md ............... API documentation
│   ├── CODEBASE_READING_GUIDE.md ..... Reading order guide ⭐
│   ├── FILE_BY_FILE_EXPLANATION.md ... Detailed explanations
│   └── VISUAL_ARCHITECTURE_GUIDE.md .. This file
│
├── index.html ........................ HTML entry point
├── package.json ...................... Dependencies
├── tsconfig.json ..................... TypeScript config
├── vite.config.ts .................... Vite config
└── README.md ......................... Project overview

⭐ = Most important files to understand
```

---

## 🏗️ Layered Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    🖥️  UI LAYER                             │
│                     (Components)                             │
│  - Header, Screens, Modals                                   │
│  - User interactions                                         │
│  - Display data                                              │
└────────────────────────┬────────────────────────────────────┘
                         │ Reads data
                         │ Triggers actions
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 🔄  STATE LAYER                              │
│                   (AppContext)                               │
│  - Global state management                                   │
│  - Single source of truth                                    │
│  - Coordinates components & services                         │
└────────────────────────┬────────────────────────────────────┘
                         │ Calls services
                         │ Updates state
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 💼  SERVICE LAYER                            │
│                  (Business Logic)                            │
│  - leadService, followUpService, etc.                        │
│  - CRUD operations                                           │
│  - Orchestrate domain rules                                  │
└────────────────────────┬────────────────────────────────────┘
                         │ Validates using
                         │ Calculates with
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 🧠  DOMAIN LAYER                             │
│                  (Business Rules)                            │
│  - Status transitions                                        │
│  - Follow-up scheduling                                      │
│  - Validation rules                                          │
│  - Pure logic (no side effects)                              │
└────────────────────────┬────────────────────────────────────┘
                         │ Uses utilities
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 🔧  UTILITIES                                │
│                 (Helper Functions)                           │
│  - Date manipulation                                         │
│  - Formatting                                                │
│  - Common calculations                                       │
└────────────────────────┬────────────────────────────────────┘
                         │ Reads/writes
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 💾  DATA LAYER                               │
│                    (Storage)                                 │
│  - LocalStorage (browser)                                    │
│  - storageHelper abstraction                                 │
│  - Persistence                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔄 Data Flow: Complete Follow-Up Example

```
┌─────────────────────────────────────────────────────────────┐
│ 1. USER ACTION                                               │
│    User clicks "Complete" button on follow-up                │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│ 2. COMPONENT (TodayScreen.tsx)                               │
│    Opens CompleteFollowUpModal                               │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│ 3. MODAL (CompleteFollowUpModal.tsx)                         │
│    User enters outcome notes                                 │
│    Clicks "Submit"                                           │
│    Calls: context.completeFollowUp(id, notes)                │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│ 4. CONTEXT (AppContext.tsx)                                  │
│    Receives request                                          │
│    Forwards to: followUpService.completeFollowUp()           │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│ 5. SERVICE (followUpService.ts)                              │
│    a. Load follow-ups from storage                           │
│    b. Find follow-up by ID                                   │
│    c. Update properties:                                     │
│       - completedAt = now                                    │
│       - completedBy = currentUser.id                         │
│       - outcome = notes                                      │
│    d. Call activityLogService.logActivity()                  │
│    e. Check if should schedule next follow-up:               │
│       - Get lead status                                      │
│       - Call followUpRules.shouldScheduleFollowUp()          │
│       - If yes, call autoScheduleFollowUp()                  │
│    f. Save to storage                                        │
│    g. Return updated follow-up                               │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ├─────────────────────────────────┐
                  │                                 │
                  ▼                                 ▼
┌─────────────────────────────┐   ┌────────────────────────────┐
│ activityLogService          │   │ followUpRules              │
│ Logs: "follow_up_completed" │   │ Calculate next follow-up   │
│ Saves to storage            │   │ Skip weekends/holidays     │
└─────────────────────────────┘   └────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│ 6. BACK TO CONTEXT                                           │
│    Receives updated follow-up                                │
│    Updates global state:                                     │
│    - followUps array (mark as complete)                      │
│    - activityLogs array (new log entry)                      │
│    React triggers re-render                                  │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│ 7. UI UPDATE                                                 │
│    All components watching this data re-render:              │
│    - TodayScreen: follow-up marked complete ✅               │
│    - LeadDetailScreen: timeline updated                      │
│    - AdminDashboard: stats updated                           │
│    User sees success message                                 │
└─────────────────────────────────────────────────────────────┘
```

---

## 📋 Lead Status Flow Diagram

```
                    🆕 new
                      │
                      │ Initial contact made
                      ▼
                 📞 contacted
                      │
          ┌───────────┼───────────┐
          │           │           │
          │           │           │ Not interested
          │           │           ▼
          │           │      🚫 not_interested
          │           │           │
          │           │           │
          │           │           ▼
          │           │       🗄️ closed
          │           │
          │           │ Meeting scheduled
          │           ▼
          │     📅 consultation_scheduled
          │           │
          │           │ Consultation done
          │           ▼
          │      📄 proposal_sent
          │           │
          │   ┌───────┼───────┐
          │   │       │       │
          │   │       │       │ Lost deal
          │   │       │       ▼
          │   │       │    ❌ lost
          │   │       │       │
          │   │       │       ▼
          │   │       │   🗄️ closed
          │   │       │
          │   │       │ Negotiating
          │   │       ▼
          │   │   💬 negotiation
          │   │       │
          │   │   ┌───┼───┐
          │   │   │       │
          │   │   │       │ Won deal!
          │   │   │       ▼
          │   │   │    ✅ won
          │   │   │       │
          │   │   │       │
          │   │   │       ▼
          │   │   │   🗄️ closed
          │   │   │
          │   │   │ Lost deal
          │   │   ▼
          │   │ ❌ lost
          │   │   │
          │   │   ▼
          │   │ 🗄️ closed
          │   │
          │   │ Not interested
          │   ▼
          🚫 not_interested
              │
              ▼
          🗄️ closed
```

### Status Descriptions:

- **new** - Just created, no contact yet
- **contacted** - Initial contact made (call/email)
- **consultation_scheduled** - Meeting/call scheduled
- **proposal_sent** - Quote/proposal sent to prospect
- **negotiation** - Discussing terms and pricing
- **won** - Deal closed successfully! 🎉
- **lost** - Deal lost to competitor or other reasons
- **not_interested** - Prospect not interested
- **closed** - Terminal state, lead archived

---

## ⏰ Follow-Up Auto-Scheduling Logic

```
┌─────────────────────────────────────────────────────────────┐
│ TRIGGER: Lead status changes                                 │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│ Check: Should schedule follow-up for this status?            │
│ (followUpRules.shouldScheduleFollowUp)                       │
└─────────────────┬───────────────────────────────────────────┘
                  │
          ┌───────┴───────┐
          │               │
          ▼               ▼
     ❌ No             ✅ Yes
  (Terminal status)  (Active status)
   - won                  │
   - lost                 │
   - closed               ▼
   EXIT          ┌─────────────────────────────┐
                 │ Get default interval        │
                 │ new: 1 day                  │
                 │ contacted: 3 days           │
                 │ consultation: 7 days        │
                 │ proposal_sent: 5 days       │
                 │ negotiation: 2 days         │
                 └────────┬────────────────────┘
                          │
                          ▼
                 ┌─────────────────────────────┐
                 │ Calculate target date       │
                 │ targetDate = today + days   │
                 └────────┬────────────────────┘
                          │
                          ▼
                 ┌─────────────────────────────┐
                 │ Check if working day        │
                 │ (Mon-Fri, not holiday)      │
                 └────────┬────────────────────┘
                          │
                  ┌───────┴───────┐
                  │               │
                  ▼               ▼
           ✅ Working day   ❌ Weekend/Holiday
                  │               │
                  │               ▼
                  │        ┌──────────────┐
                  │        │ Add 1 day    │
                  │        └──────┬───────┘
                  │               │
                  │               ▼
                  │        ┌──────────────┐
                  │        │ Check again  │
                  │        └──────┬───────┘
                  │               │
                  │           (Loop until
                  │            working day)
                  │               │
                  └───────┬───────┘
                          │
                          ▼
                 ┌─────────────────────────────┐
                 │ Create follow-up record     │
                 │ - scheduledFor = targetDate │
                 │ - assignedTo = leadOwner    │
                 │ - type = 'call'             │
                 └────────┬────────────────────┘
                          │
                          ▼
                 ┌─────────────────────────────┐
                 │ Create notification         │
                 │ "Follow-up scheduled"       │
                 └────────┬────────────────────┘
                          │
                          ▼
                 ┌─────────────────────────────┐
                 │ Save to storage             │
                 └─────────────────────────────┘
```

### Example Calculation:

```
Scenario: Status changed to "contacted" on Thursday, Jan 9

Step 1: Get interval
  → contacted = 3 days

Step 2: Calculate target
  → Thursday + 3 days = Sunday, Jan 12

Step 3: Check working day
  → Sunday? NO (weekend)
  → Add 1 day → Monday, Jan 13
  → Monday? YES ✅

Result: Follow-up scheduled for Monday, Jan 13
```

---

## 🔔 Notification System Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    NOTIFICATION TRIGGERS                     │
└─────────────────────────────────────────────────────────────┘
        │              │              │              │
        │              │              │              │
        ▼              ▼              ▼              ▼
┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌──────────┐
│ Follow-up   │ │ Follow-up   │ │ Lead        │ │ Status   │
│ due today   │ │ overdue     │ │ stale       │ │ changed  │
│ (scheduled  │ │ (3+ days)   │ │ (7+ days no │ │ by other │
│ for today)  │ │             │ │ activity)   │ │ user     │
└──────┬──────┘ └──────┬──────┘ └──────┬──────┘ └────┬─────┘
       │               │               │              │
       │               │               │              │
       └───────────────┴───────────────┴──────────────┘
                       │
                       ▼
       ┌───────────────────────────────────┐
       │ notificationService               │
       │ .createNotification()             │
       └───────────────┬───────────────────┘
                       │
                       ▼
       ┌───────────────────────────────────┐
       │ Create notification record:       │
       │ - id (unique)                     │
       │ - userId (recipient)              │
       │ - type (notification type)        │
       │ - message (description)           │
       │ - leadId (if applicable)          │
       │ - isRead = false                  │
       │ - createdAt = now                 │
       └───────────────┬───────────────────┘
                       │
                       ▼
       ┌───────────────────────────────────┐
       │ Save to storage                   │
       └───────────────┬───────────────────┘
                       │
                       ▼
       ┌───────────────────────────────────┐
       │ Update global state               │
       │ Context.notifications array       │
       └───────────────┬───────────────────┘
                       │
                       ▼
       ┌───────────────────────────────────┐
       │ UI Updates:                       │
       │ - Bell icon badge shows count     │
       │ - User sees notification in list  │
       │ - Can click to view lead          │
       └───────────────────────────────────┘
```

---

## 🗄️ Data Relationships

```
┌─────────────────────────────────────────────────────────────┐
│                         User                                 │
│  - id                                                        │
│  - name, email, role                                         │
└──────────┬───────────────────────────────────────────┬──────┘
           │ owns                              assigns │
           │                                           │
           ▼                                           ▼
┌──────────────────────────┐            ┌─────────────────────┐
│        Lead              │◄───────────│   ActivityLog       │
│  - id                    │ logs       │  - leadId (FK)      │
│  - assignedTo (FK: User) │            │  - userId (FK)      │
│  - status                │            │  - action           │
│  - estimatedValue        │            └─────────────────────┘
│  - createdAt             │
└──────────┬───────────────┘
           │ has many
           │
           ├──────────────────┬──────────────────┬───────────┐
           │                  │                  │           │
           ▼                  ▼                  ▼           ▼
┌──────────────────┐ ┌────────────────┐ ┌──────────┐ ┌──────────┐
│   FollowUp       │ │ Consultation   │ │   Note   │ │ Notif.   │
│  - leadId (FK)   │ │  - leadId (FK) │ │ -leadId  │ │ -leadId  │
│  - assignedTo    │ │  - conductedBy │ │ -content │ │ -userId  │
│  - scheduledFor  │ │  - outcome     │ │ -created │ │ -type    │
│  - completedAt   │ │  - notes       │ │  By      │ │ -isRead  │
└──────────────────┘ └────────────────┘ └──────────┘ └──────────┘
```

### Relationships:
- **User → Lead**: One user owns many leads (assignedTo)
- **Lead → FollowUp**: One lead has many follow-ups
- **Lead → Consultation**: One lead has many consultations
- **Lead → Note**: One lead has many notes
- **User → Notification**: One user receives many notifications
- **Lead/User → ActivityLog**: Logs track actions on leads by users

---

## 🎯 Component Interaction Map

```
                   ┌──────────────┐
                   │   App.tsx    │
                   │ (Root)       │
                   └──────┬───────┘
                          │
          ┌───────────────┴────────────────┐
          │                                │
          ▼                                ▼
  ┌───────────────┐              ┌─────────────────┐
  │ AppContext    │◄─────────────│   Header.tsx    │
  │ (State Mgmt)  │              │ - Navigation    │
  └───────┬───────┘              │ - Notifications │
          │                      └─────────────────┘
          │ provides state to
          │
          ├──────────┬──────────┬──────────┬──────────┬──────────┐
          │          │          │          │          │          │
          ▼          ▼          ▼          ▼          ▼          ▼
    ┌─────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌─────────┐
    │ Today   │ │ Lead   │ │ Lead   │ │ Admin  │ │ Users  │ │Settings │
    │ Screen  │ │ List   │ │ Detail │ │ Dash   │ │ Screen │ │ Screen  │
    └────┬────┘ └───┬────┘ └───┬────┘ └────────┘ └────────┘ └─────────┘
         │          │          │
         │ opens    │ opens    │ opens
         │          │          │
         ▼          ▼          ▼
    ┌─────────────────────────────────┐
    │         Modals                  │
    │  - QuickAddLeadModal            │
    │  - ScheduleFollowUpModal        │
    │  - CompleteFollowUpModal        │
    │  - LogConsultationModal         │
    │  - CloseArchiveModal            │
    │  - NotificationsModal           │
    └─────────────────────────────────┘
```

---

## 🔒 Permission System

```
┌─────────────────────────────────────────────────────────────┐
│                      USER ROLES                              │
└─────────────────────────────────────────────────────────────┘
          │
          ├──────────────────┬──────────────────┬──────────────┐
          │                  │                  │              │
          ▼                  ▼                  ▼              │
    ┌──────────┐      ┌──────────┐      ┌──────────┐         │
    │  Admin   │      │  Sales   │      │  Viewer  │         │
    └────┬─────┘      └────┬─────┘      └────┬─────┘         │
         │                 │                  │               │
         │ CAN DO:         │ CAN DO:          │ CAN DO:       │
         │                 │                  │               │
         ▼                 ▼                  ▼               │
  ✅ Everything      ✅ View all leads    ✅ View all leads   │
  ✅ Manage users    ✅ Create leads      ❌ Cannot create    │
  ✅ View analytics  ✅ Edit own leads    ❌ Cannot edit      │
  ✅ Edit settings   ✅ Schedule F/U      ❌ Cannot delete    │
  ✅ Delete leads    ✅ Log consultation  ✅ View reports     │
  ✅ Reassign leads  ✅ Add notes                             │
  ✅ View audit log  ❌ Cannot delete                         │
                    ❌ Cannot reassign                        │
```

---

## 📱 Screen Navigation Map

```
                    ┌─────────────┐
                    │   Header    │
                    │ (Always)    │
                    └─────┬───────┘
                          │
        ┌─────────────────┼─────────────────┬──────────────┐
        │                 │                 │              │
        ▼                 ▼                 ▼              ▼
  ┌──────────┐     ┌──────────┐     ┌──────────┐   ┌──────────┐
  │  Today   │     │  Leads   │     │  Users   │   │  Admin   │
  │  Screen  │     │  List    │     │  Screen  │   │Dashboard │
  └────┬─────┘     └────┬─────┘     └──────────┘   └──────────┘
       │                │
       │ click lead     │ click lead
       │                │
       └────────┬───────┘
                │
                ▼
         ┌──────────────┐
         │ Lead Detail  │
         │   Screen     │
         └──────────────┘
                │
                │ actions
                │
       ┌────────┼────────┬─────────┬──────────┐
       │        │        │         │          │
       ▼        ▼        ▼         ▼          ▼
   [Edit]  [Schedule] [Log]  [Complete] [Archive]
   [Lead]   [F/U]     [Cons]   [F/U]     [Lead]
```

---

## 💾 Storage Structure

```
localStorage
├── ssa_leads: Lead[]
│   └── [{ id, name, email, status, ... }, ...]
│
├── ssa_users: User[]
│   └── [{ id, name, email, role, ... }, ...]
│
├── ssa_follow_ups: FollowUp[]
│   └── [{ id, leadId, scheduledFor, ... }, ...]
│
├── ssa_consultations: Consultation[]
│   └── [{ id, leadId, conductedAt, ... }, ...]
│
├── ssa_notes: Note[]
│   └── [{ id, leadId, content, ... }, ...]
│
├── ssa_notifications: Notification[]
│   └── [{ id, userId, type, isRead, ... }, ...]
│
├── ssa_activity_logs: ActivityLog[]
│   └── [{ id, timestamp, action, ... }, ...]
│
├── ssa_settings: Settings
│   └── { workingDays, holidays, intervals, ... }
│
└── ssa_current_user: string (user ID)
```

---

## ⚡ Quick Command Reference

### Common User Actions & Code Path

| User Action | Component | Context Method | Service | Domain Rule |
|------------|-----------|---------------|---------|-------------|
| Add new lead | QuickAddLeadModal | createLead() | leadService | validation |
| Change status | LeadDetailScreen | updateLeadStatus() | leadService | statusRules |
| Schedule F/U | ScheduleFollowUpModal | scheduleFollowUp() | followUpService | followUpRules |
| Complete F/U | CompleteFollowUpModal | completeFollowUp() | followUpService | followUpRules |
| Log meeting | LogConsultationModal | logConsultation() | consultationService | - |
| Archive lead | CloseArchiveModal | archiveLead() | leadService | - |
| View today | TodayScreen | getTodaysFollowUps() | followUpService | - |

---

## 🎓 Learning Path Visualization

```
BEGINNER         INTERMEDIATE           ADVANCED
   │                   │                    │
   ▼                   ▼                    ▼
Start Here!      Build Features      Optimize & Scale
   │                   │                    │
   ├─ Types            ├─ Services          ├─ Performance
   ├─ Config           ├─ Context           ├─ Testing
   ├─ Domain Rules     ├─ Components        ├─ Refactoring
   ├─ Utils            ├─ State Mgmt        └─ Architecture
   └─ Data Layer       └─ Full Features
   
   30 mins             2-3 hours           Ongoing
```

---

## 📊 File Importance Rating

### ⭐⭐⭐ Critical (Must Understand):
1. `types/index.ts` - All data structures
2. `context/AppContext.tsx` - Global state
3. `services/leadService.ts` - Core business logic
4. `domain/followUpRules.ts` - Key business rules
5. `components/LeadDetailScreen.tsx` - Main UI

### ⭐⭐ Important (Should Understand):
6. `services/followUpService.ts`
7. `components/TodayScreen.tsx`
8. `components/LeadListScreen.tsx`
9. `domain/statusRules.ts`
10. `services/storageHelper.ts`

### ⭐ Supporting (Good to Know):
11. All other services
12. All other domain rules
13. Modal components
14. Utility functions

---

**Navigation:**
- 📖 [Reading Guide](./CODEBASE_READING_GUIDE.md) - Step-by-step reading order
- 📄 [File Details](./FILE_BY_FILE_EXPLANATION.md) - Detailed file explanations
- 🎨 [This File] - Visual architecture guide

Happy coding! 🚀
