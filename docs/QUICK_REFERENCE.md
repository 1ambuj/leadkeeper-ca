# ? Quick Reference Cheat Sheet

Fast lookup for common tasks and patterns.

---

## ?? File Locations (Quick Find)

```
Types:        src/types/index.ts
Config:       src/config/appConfig.ts
Context:      src/context/AppContext.tsx
Storage:      apps/web/src/services/storageHelper.ts

Services:     apps/web/src/services/
  - Lead:           leadService.ts
  - Follow-up:      followUpService.ts
  - User:           userService.ts
  - Notification:   notificationService.ts
  - Activity Log:   activityLogService.ts

Domain Rules: packages/shared/domain/
  - Validation:     validation.ts
  - Status:         statusRules.ts
  - Follow-ups:     followUpRules.ts
  - Escalation:     escalationRules.ts

Utils:        src/utils/dateUtils.ts
Seed Data:    src/data/seedData.ts

Components:   src/components/
  - Main:           App.tsx
  - Header:         Header.tsx
  - Today:          TodayScreen.tsx
  - Lead List:      LeadListScreen.tsx
  - Lead Detail:    LeadDetailScreen.tsx
  - Admin:          AdminDashboard.tsx
```

---

## ?? Common Tasks

### Add a New Lead

**Component:** `QuickAddLeadModal.tsx`
```typescript
// 1. Get context
const { createLead } = useContext(AppContext)

// 2. Validate data
const { valid, errors } = validateLead(leadData)

// 3. Create lead
const newLead = createLead({
  name: 'John Doe',
  email: 'john@example.com',
  phone: '1234567890',
  source: 'website',
  assignedTo: currentUser.id,
  estimatedValue: 50000
})
```

**Service:** `leadService.ts ? createLead()`

---

### Update Lead Status

**Component:** `LeadDetailScreen.tsx`
```typescript
// Get context
const { updateLeadStatus } = useContext(AppContext)

// Check if transition is valid
if (!canTransitionStatus(lead.status, newStatus)) {
  alert('Invalid status transition')
  return
}

// Update status
updateLeadStatus(lead.id, newStatus, currentUser.id)
// This auto-schedules follow-up if needed
```

**Service:** `leadService.ts ? updateLeadStatus()`  
**Rules:** `statusRules.ts ? canTransitionStatus()`

---

### Schedule Follow-Up

**Component:** `ScheduleFollowUpModal.tsx`
```typescript
// Get context
const { scheduleFollowUp } = useContext(AppContext)

// Get default date
const defaultDate = calculateNextFollowUpDate(
  new Date(),
  lead.status,
  settings
)

// Check if working day
if (!isWorkingDay(selectedDate, settings)) {
  // Show warning
}

// Schedule
scheduleFollowUp({
  leadId: lead.id,
  scheduledFor: selectedDate,
  type: 'call',
  notes: 'Follow up on proposal',
  assignedTo: lead.assignedTo
})
```

**Service:** `followUpService.ts ? scheduleFollowUp()`  
**Rules:** `followUpRules.ts ? calculateNextFollowUpDate()`

---

### Complete Follow-Up

**Component:** `CompleteFollowUpModal.tsx`
```typescript
// Get context
const { completeFollowUp } = useContext(AppContext)

// Complete
completeFollowUp(followUp.id, {
  outcome: 'Discussed pricing, sending revised proposal',
  notes: 'Client interested in premium package'
})
// This may auto-schedule next follow-up
```

**Service:** `followUpService.ts ? completeFollowUp()`

---

### Log Activity

**Any Service:**
```typescript
import { logActivity } from './activityLogService'

// Log an action
logActivity(
  'status_changed',           // action type
  currentUser.id,             // who did it
  'Changed status to won',    // description
  lead.id,                    // related lead
  { oldStatus: 'negotiation', newStatus: 'won' }  // metadata
)
```

**Service:** `activityLogService.ts ? logActivity()`

---

### Create Notification

**Any Service:**
```typescript
import { createNotification } from './notificationService'

createNotification({
  userId: lead.assignedTo,
  type: 'follow_up_due',
  message: `Follow-up due today for ${lead.name}`,
  leadId: lead.id
})
```

**Service:** `notificationService.ts ? createNotification()`

---

## ?? Data Flow Pattern

**Every action follows this pattern:**

```
1. User Interaction (Component)
   ?
2. Context Method Call
   ?
3. Service Method
   ?
4. Domain Validation/Rules
   ?
5. Storage (save/load)
   ?
6. Log Activity
   ?
7. Create Notification (if needed)
   ?
8. Update Global State
   ?
9. UI Re-renders
```

---

## ?? Storage Keys

```typescript
STORAGE_KEYS = {
  LEADS: 'ssa_leads',
  USERS: 'ssa_users',
  FOLLOW_UPS: 'ssa_follow_ups',
  CONSULTATIONS: 'ssa_consultations',
  NOTES: 'ssa_notes',
  NOTIFICATIONS: 'ssa_notifications',
  ACTIVITY_LOGS: 'ssa_activity_logs',
  SETTINGS: 'ssa_settings',
  CURRENT_USER: 'ssa_current_user'
}
```

**Usage:**
```typescript
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from './storageHelper'

// Load
const leads = loadFromStorage<Lead[]>(STORAGE_KEYS.LEADS, [])

// Save
saveToStorage(STORAGE_KEYS.LEADS, updatedLeads)
```

---

## ?? Lead Statuses

```typescript
STATUSES = [
  'new',                     // Just created
  'contacted',               // Initial contact made
  'consultation_scheduled',  // Meeting scheduled
  'proposal_sent',           // Quote sent
  'negotiation',             // Discussing terms
  'won',                     // Deal closed! ??
  'lost',                    // Deal lost
  'not_interested',          // Prospect not interested
  'closed'                   // Archived
]
```

**Colors:**
```typescript
STATUS_COLORS = {
  new: 'blue',
  contacted: 'purple',
  consultation_scheduled: 'orange',
  proposal_sent: 'yellow',
  negotiation: 'pink',
  won: 'green',
  lost: 'red',
  not_interested: 'gray',
  closed: 'gray'
}
```

---

## ?? User Roles

```typescript
ROLES = ['admin', 'sales', 'viewer']

Permissions:
  admin:  Everything
  sales:  Create/edit own leads, schedule follow-ups
  viewer: View only
```

---

## ? Default Follow-Up Intervals

```typescript
INTERVALS = {
  new: 1,                    // Next day
  contacted: 3,              // 3 days
  consultation_scheduled: 7, // 1 week
  proposal_sent: 5,          // 5 days
  negotiation: 2             // 2 days (hot!)
}
```

---

## ?? Notification Types

```typescript
NOTIFICATION_TYPES = [
  'follow_up_due',       // Follow-up scheduled for today
  'follow_up_overdue',   // Follow-up not completed
  'lead_stale',          // No activity for 7+ days
  'escalation',          // Follow-up 3+ days overdue
  'status_changed',      // Status changed by another user
  'lead_assigned'        // Lead assigned to you
]
```

---

## ?? Validation Rules

### Email
```typescript
validateEmail('user@example.com')  // true
validateEmail('invalid-email')     // false
```

### Phone
```typescript
validatePhone('1234567890')        // true
validatePhone('123-456-7890')      // true
validatePhone('(123) 456-7890')    // true
validatePhone('123')               // false
```

### Lead
```typescript
const { valid, errors } = validateLead({
  name: 'John Doe',
  email: 'john@example.com',
  phone: '1234567890'
})
```

---

## ?? Date Utilities

```typescript
import { 
  formatDate, 
  addDays, 
  daysBetween,
  isToday,
  isSameDay 
} from './utils/dateUtils'

formatDate(new Date())              // "Jan 15, 2026"
addDays(new Date(), 3)              // 3 days from now
daysBetween(date1, date2)           // Number of days
isToday(date)                       // true/false
isSameDay(date1, date2)             // true/false
```

---

## ?? Permission Checks

```typescript
// Check if user is admin
const isAdmin = user.role === 'admin'

// Check if user can edit lead
const canEdit = user.role === 'admin' || lead.assignedTo === user.id

// Check if user can delete
const canDelete = user.role === 'admin'

// Check if user is on leave
const isOnLeave = user.onLeaveFrom && user.onLeaveTo &&
  new Date() >= user.onLeaveFrom && new Date() <= user.onLeaveTo
```

---

## ?? Business Rules Checklist

### Status Change:
- ? Check `canTransitionStatus()`
- ? Update `statusChangedAt`
- ? Log activity
- ? Auto-schedule follow-up if needed

### Follow-Up Scheduling:
- ? Calculate date with `calculateNextFollowUpDate()`
- ? Check `isWorkingDay()`
- ? Create notification
- ? Log activity

### Lead Creation:
- ? Validate with `validateLead()`
- ? Generate unique ID
- ? Set timestamps
- ? Log activity
- ? Auto-schedule first follow-up

---

## ?? Debugging Tips

### Check Storage
```javascript
// In browser console
localStorage.getItem('ssa_leads')
localStorage.getItem('ssa_follow_ups')
```

### Clear Storage
```javascript
localStorage.clear()
// Then refresh page to load seed data
```

### Trace Execution
```typescript
// Add console.logs
console.log('Creating lead:', leadData)
console.log('Lead created:', newLead)
console.log('Follow-up scheduled:', followUp)
```

### Check State
```typescript
// In component
console.log('Context state:', {
  leads,
  followUps,
  currentUser
})
```

---

## ?? Component Patterns

### Using Context
```typescript
import { useContext } from 'react'
import { AppContext } from '../context/AppContext'

function MyComponent() {
  const {
    leads,              // All leads
    currentUser,        // Current user
    createLead,         // Function
    updateLead,         // Function
  } = useContext(AppContext)
  
  // Use them...
}
```

### Modal Pattern
```typescript
const [isOpen, setIsOpen] = useState(false)

return (
  <>
    <button onClick={() => setIsOpen(true)}>Open</button>
    
    {isOpen && (
      <div className="modal">
        <form onSubmit={handleSubmit}>
          {/* Form fields */}
          <button type="submit">Save</button>
          <button onClick={() => setIsOpen(false)}>Cancel</button>
        </form>
      </div>
    )}
  </>
)
```

---

## ?? Context API Reference

```typescript
interface AppContextType {
  // State
  leads: Lead[]
  users: User[]
  followUps: FollowUp[]
  consultations: Consultation[]
  notes: Note[]
  notifications: Notification[]
  activityLogs: ActivityLog[]
  settings: Settings
  currentUser: User | null
  
  // Lead methods
  createLead: (data) => Lead
  updateLead: (id, data) => void
  deleteLead: (id) => void
  updateLeadStatus: (id, status, userId) => void
  archiveLead: (id) => void
  restoreLead: (id) => void
  
  // Follow-up methods
  scheduleFollowUp: (data) => FollowUp
  completeFollowUp: (id, outcome) => void
  
  // Other methods
  logConsultation: (data) => Consultation
  addNote: (leadId, content) => Note
  markNotificationRead: (id) => void
  updateSettings: (settings) => void
}
```

---

## ?? Tailwind Common Classes

```css
/* Buttons */
.btn-primary: bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700
.btn-secondary: bg-gray-200 px-4 py-2 rounded hover:bg-gray-300
.btn-danger: bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700

/* Status Badges */
.badge: px-3 py-1 rounded-full text-sm font-medium
.badge-green: bg-green-100 text-green-800
.badge-red: bg-red-100 text-red-800
.badge-blue: bg-blue-100 text-blue-800

/* Cards */
.card: bg-white rounded-lg shadow-md p-6
.card-hover: hover:shadow-lg transition-shadow

/* Modals */
.modal-backdrop: fixed inset-0 bg-black bg-opacity-50
.modal-content: bg-white rounded-lg p-6 max-w-2xl mx-auto
```

---

## ?? Search & Filter Examples

```typescript
// Search leads by name
const filtered = leads.filter(lead =>
  lead.name.toLowerCase().includes(searchTerm.toLowerCase())
)

// Filter by status
const newLeads = leads.filter(lead => lead.status === 'new')

// Filter by assigned user
const myLeads = leads.filter(lead => lead.assignedTo === currentUser.id)

// Get today's follow-ups
const today = followUps.filter(f =>
  !f.completedAt && isToday(f.scheduledFor)
)

// Get overdue follow-ups
const overdue = followUps.filter(f =>
  !f.completedAt && f.scheduledFor < new Date()
)
```

---

## ?? Type Definitions (Quick Reference)

```typescript
type LeadStatus = 'new' | 'contacted' | 'consultation_scheduled' | 
                  'proposal_sent' | 'negotiation' | 'won' | 'lost' | 
                  'not_interested' | 'closed'

type UserRole = 'admin' | 'sales' | 'viewer'

type FollowUpType = 'call' | 'email' | 'meeting' | 'task'

type Priority = 'high' | 'medium' | 'low'

type NotificationType = 'follow_up_due' | 'lead_stale' | 'escalation' | 
                        'status_changed' | 'lead_assigned'
```

---

## ?? Settings Structure

```typescript
const settings: Settings = {
  workingDays: [1, 2, 3, 4, 5],  // Mon-Fri
  holidays: [
    new Date('2026-01-01'),      // New Year
    new Date('2026-12-25')       // Christmas
  ],
  followUpIntervals: {
    new: 1,
    contacted: 3,
    // ...
  },
  escalationThreshold: 3,        // Days
  staleLeadThreshold: 7,         // Days
  notificationPreferences: {
    email: true,
    push: false
  }
}
```

---

## ?? Common Calculations

### Days until follow-up
```typescript
const daysUntil = daysBetween(new Date(), followUp.scheduledFor)
```

### Lead age
```typescript
const ageInDays = daysBetween(lead.createdAt, new Date())
```

### Is lead stale?
```typescript
const daysSinceContact = daysBetween(
  lead.lastContactedAt || lead.createdAt,
  new Date()
)
const isStale = daysSinceContact > 7
```

### Conversion rate
```typescript
const wonLeads = leads.filter(l => l.status === 'won').length
const totalLeads = leads.length
const conversionRate = (wonLeads / totalLeads) * 100
```

---

## ?? Testing Checklist

Before committing code:

- [ ] Data validates correctly
- [ ] Status transitions work
- [ ] Follow-ups schedule correctly
- [ ] Dates skip weekends/holidays
- [ ] Notifications created
- [ ] Activity logged
- [ ] UI updates (check console for errors)
- [ ] Storage saves/loads correctly
- [ ] No TypeScript errors

---

## ?? npm Commands

```bash
npm run dev      # Start dev server (port 3000)
npm run build    # Build for production
npm run preview  # Preview production build
npm run lint     # Check TypeScript types
```

---

## ?? Emergency Fixes

### App won't load
```javascript
// Clear storage in console
localStorage.clear()
// Refresh page
```

### Data corrupted
```typescript
// In browser console
localStorage.clear()
// Then in app, load seed data
```

### Follow-ups not scheduling
- Check `followUpRules.ts` logic
- Verify `settings.workingDays`
- Check `settings.holidays`
- Add console.logs to trace

### Status won't change
- Check `statusRules.ts ? canTransitionStatus()`
- Verify allowed transitions
- Check permissions

---

## ?? Learning Resources

1. **Start:** [docs/README.md](./README.md)
2. **Learn:** [docs/CODEBASE_READING_GUIDE.md](./CODEBASE_READING_GUIDE.md)
3. **Reference:** [docs/FILE_BY_FILE_EXPLANATION.md](./FILE_BY_FILE_EXPLANATION.md)
4. **Visualize:** [docs/VISUAL_ARCHITECTURE_GUIDE.md](./VISUAL_ARCHITECTURE_GUIDE.md)
5. **Quick:** This file!

---

**Last Updated:** October 15, 2026  
**Keep this handy while coding!** ??
