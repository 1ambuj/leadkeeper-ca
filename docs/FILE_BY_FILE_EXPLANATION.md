# ?? File-by-File Detailed Explanation

**Purpose:** Deep dive into each file's logic, functions, and implementation details

---

## ??? Table of Contents

1. [Types & Interfaces](#types--interfaces)
2. [Configuration](#configuration)
3. [Domain Logic](#domain-logic)
4. [Utilities](#utilities)
5. [Data Layer](#data-layer)
6. [Services](#services)
7. [Context](#context)
8. [Components](#components)

---

## Types & Interfaces

### `src/types/index.ts`

**Purpose:** Define all data structures used in the application

**Key Interfaces:**

#### `Lead`
```typescript
interface Lead {
  id: string                    // Unique identifier (UUID)
  name: string                  // Lead's full name
  email: string                 // Contact email
  phone: string                 // Contact phone
  company?: string              // Optional company name
  source: string                // Where lead came from (website, referral, etc.)
  status: LeadStatus            // Current status in pipeline
  assignedTo: string            // User ID of assigned sales rep
  createdAt: Date              // When lead was created
  updatedAt: Date              // Last modification time
  statusChangedAt: Date        // When status last changed
  lastContactedAt?: Date       // Last communication date
  estimatedValue?: number      // Potential deal value
  priority: 'high' | 'medium' | 'low'
  tags: string[]               // Categorization tags
  isArchived: boolean          // Whether archived
  archivedAt?: Date           // When archived
  previousStatus?: LeadStatus  // Status before archive (for restore)
}
```

**Logic:**
- `id` is generated using crypto.randomUUID() or similar
- `status` follows a specific flow (see statusRules.ts)
- `assignedTo` references a User.id
- `isArchived` flags soft-deleted leads
- `previousStatus` enables restore functionality

#### `User`
```typescript
interface User {
  id: string                    // Unique identifier
  name: string                  // Full name
  email: string                 // Login email
  role: 'admin' | 'sales' | 'viewer'
  phone?: string
  isActive: boolean             // Can login?
  createdAt: Date
  onLeaveFrom?: Date           // Leave start date
  onLeaveTo?: Date             // Leave end date
}
```

**Logic:**
- `role` determines permissions (see domain/leadRules.ts)
- `isActive` = false disables user
- Leave dates make user unavailable for lead assignment

#### `FollowUp`
```typescript
interface FollowUp {
  id: string
  leadId: string                // Links to Lead
  assignedTo: string            // User responsible
  scheduledFor: Date            // When to follow up
  type: 'call' | 'email' | 'meeting' | 'task'
  notes: string                 // What to discuss
  completedAt?: Date           // When completed (null = pending)
  completedBy?: string         // Who completed it
  outcome?: string             // Result of follow-up
  createdAt: Date
  createdBy: string            // Who scheduled it
}
```

**Logic:**
- `completedAt === null` means pending
- `scheduledFor < now` means overdue
- `completedBy` may differ from `assignedTo` (manager completing)

#### `Consultation`
```typescript
interface Consultation {
  id: string
  leadId: string               // Links to Lead
  conductedAt: Date           // When meeting happened
  conductedBy: string         // User who conducted
  duration: number            // Minutes
  outcome: 'positive' | 'neutral' | 'negative'
  notes: string               // Meeting notes
  nextSteps?: string          // Action items
  createdAt: Date
}
```

**Logic:**
- Used to track actual meetings/calls
- `outcome` affects lead scoring
- May trigger status change

#### `Note`
```typescript
interface Note {
  id: string
  leadId: string              // Links to Lead
  content: string             // Note text
  createdBy: string           // User who wrote it
  createdAt: Date
  updatedAt?: Date           // If edited
}
```

Simple entity for adding comments to leads

#### `Notification`
```typescript
interface Notification {
  id: string
  userId: string              // Recipient
  type: 'follow_up_due' | 'lead_stale' | 'escalation' | 'status_changed'
  message: string             // Display text
  leadId?: string            // Related lead (optional)
  isRead: boolean            // Has user seen it?
  createdAt: Date
}
```

**Logic:**
- `isRead = false` shows in notifications bell
- Clicking notification navigates to `leadId`
- Types determine icon and color

#### `ActivityLog`
```typescript
interface ActivityLog {
  id: string
  timestamp: Date             // When action occurred
  userId: string              // Who did it
  leadId?: string            // Related lead (optional)
  action: string             // Type of action
  details: string            // Action details
  metadata?: any             // Additional data (status change, etc.)
}
```

**Logic:**
- Immutable audit trail
- Every significant action creates log entry
- Used for compliance and debugging

#### `Settings`
```typescript
interface Settings {
  workingDays: number[]       // 1=Monday, 7=Sunday
  holidays: Date[]            // Non-working dates
  followUpIntervals: {        // Default follow-up days by status
    [status: string]: number
  }
  escalationThreshold: number // Days until escalation
  staleLeadThreshold: number  // Days until lead considered stale
  notificationPreferences: {
    email: boolean
    push: boolean
  }
}
```

---

## Configuration

### `src/config/appConfig.ts`

**Purpose:** Central configuration constants

**Content:**

```typescript
export const LEAD_STATUSES = [
  'new',
  'contacted',
  'consultation_scheduled',
  'proposal_sent',
  'negotiation',
  'won',
  'lost',
  'not_interested',
  'closed',
] as const

export const STATUS_COLORS: Record<string, string> = {
  new: 'blue',
  contacted: 'purple',
  consultation_scheduled: 'orange',
  proposal_sent: 'yellow',
  negotiation: 'pink',
  won: 'green',
  lost: 'red',
  not_interested: 'gray',
  closed: 'gray',
}

export const USER_ROLES = ['admin', 'sales', 'viewer'] as const

export const DEFAULT_FOLLOW_UP_INTERVALS: Record<string, number> = {
  new: 1,                      // Follow up next day
  contacted: 3,                // Follow up in 3 days
  consultation_scheduled: 7,   // Follow up in a week
  proposal_sent: 5,            // Follow up in 5 days
  negotiation: 2,              // Follow up in 2 days (hot lead!)
}

export const ESCALATION_THRESHOLD_DAYS = 3  // Escalate after 3 days overdue
export const STALE_LEAD_THRESHOLD_DAYS = 7  // Stale after 7 days no activity
```

**Usage:**
- Import these constants throughout the app
- Ensures consistency
- Easy to modify business rules

---

## Domain Logic

### `packages/shared/domain/validation.ts`

**Purpose:** Input validation functions

**Functions:**

#### `validateEmail(email: string): boolean`
```typescript
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}
```
**Logic:** Simple regex for email format

#### `validatePhone(phone: string): boolean`
```typescript
export function validatePhone(phone: string): boolean {
  // Remove non-digits
  const digits = phone.replace(/\D/g, '')
  // Must be 10 digits
  return digits.length === 10
}
```
**Logic:** Accepts various formats (123-456-7890, (123) 456-7890, etc.)

#### `validateLead(lead: Partial<Lead>): { valid: boolean; errors: string[] }`
```typescript
export function validateLead(lead: Partial<Lead>) {
  const errors: string[] = []
  
  if (!lead.name || lead.name.trim().length === 0) {
    errors.push('Name is required')
  }
  
  if (lead.email && !validateEmail(lead.email)) {
    errors.push('Invalid email format')
  }
  
  if (lead.phone && !validatePhone(lead.phone)) {
    errors.push('Phone must be 10 digits')
  }
  
  if (lead.estimatedValue && lead.estimatedValue < 0) {
    errors.push('Estimated value cannot be negative')
  }
  
  return {
    valid: errors.length === 0,
    errors
  }
}
```

**Usage:**
```typescript
const { valid, errors } = validateLead(newLeadData)
if (!valid) {
  alert(errors.join('\n'))
  return
}
// Proceed with creation...
```

---

### `packages/shared/domain/statusRules.ts`

**Purpose:** Status transition validation and logic

**Functions:**

#### `canTransitionStatus(from: LeadStatus, to: LeadStatus): boolean`
```typescript
const ALLOWED_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  new: ['contacted', 'not_interested'],
  contacted: ['consultation_scheduled', 'not_interested', 'lost'],
  consultation_scheduled: ['proposal_sent', 'not_interested', 'lost'],
  proposal_sent: ['negotiation', 'lost', 'not_interested'],
  negotiation: ['won', 'lost'],
  won: ['closed'],
  lost: ['closed'],
  not_interested: ['closed'],
  closed: [], // Terminal state (but can restore archived)
}

export function canTransitionStatus(
  from: LeadStatus, 
  to: LeadStatus
): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false
}
```

**Logic:**
- Prevents invalid status jumps (e.g., new ? won)
- Enforces pipeline progression
- `closed` is terminal (except restore from archive)

**Usage:**
```typescript
if (!canTransitionStatus(lead.status, newStatus)) {
  alert(`Cannot change from ${lead.status} to ${newStatus}`)
  return
}
```

#### `getNextSteps(status: LeadStatus): string[]`
```typescript
export function getNextSteps(status: LeadStatus): string[] {
  const steps: Record<LeadStatus, string[]> = {
    new: ['Make initial contact', 'Research company', 'Prepare pitch'],
    contacted: ['Schedule consultation', 'Send information', 'Follow up'],
    consultation_scheduled: ['Prepare agenda', 'Send calendar invite', 'Research needs'],
    proposal_sent: ['Follow up on proposal', 'Answer questions', 'Schedule next call'],
    negotiation: ['Address objections', 'Finalize terms', 'Prepare contract'],
    won: ['Send contract', 'Onboard client', 'Celebrate!'],
    lost: ['Document lessons learned', 'Keep in touch'],
    not_interested: ['Archive with notes', 'Add to nurture campaign'],
    closed: ['Archive lead'],
  }
  return steps[status] || []
}
```

**Logic:** Provides guidance to sales rep on what to do next

---

### `packages/shared/domain/leadRules.ts`

**Purpose:** Lead lifecycle business rules

**Functions:**

#### `isLeadStale(lead: Lead): boolean`
```typescript
export function isLeadStale(lead: Lead): boolean {
  const daysSinceContact = daysBetween(
    lead.lastContactedAt || lead.createdAt,
    new Date()
  )
  return daysSinceContact > STALE_LEAD_THRESHOLD_DAYS
}
```

**Logic:**
- Lead is "stale" if no contact for 7+ days
- Uses `lastContactedAt` or `createdAt` if never contacted
- Triggers notifications

#### `calculateLeadPriority(lead: Lead): 'high' | 'medium' | 'low'`
```typescript
export function calculateLeadPriority(lead: Lead) {
  let score = 0
  
  // High estimated value = higher priority
  if (lead.estimatedValue > 100000) score += 3
  else if (lead.estimatedValue > 50000) score += 2
  else score += 1
  
  // Recent activity = higher priority
  const daysSinceUpdate = daysBetween(lead.updatedAt, new Date())
  if (daysSinceUpdate < 2) score += 3
  else if (daysSinceUpdate < 7) score += 2
  else score += 1
  
  // Advanced status = higher priority (close to closing)
  if (['negotiation', 'proposal_sent'].includes(lead.status)) {
    score += 3
  }
  
  if (score >= 7) return 'high'
  if (score >= 4) return 'medium'
  return 'low'
}
```

**Logic:**
- Combines value, activity, and status
- Auto-calculates priority
- Higher score = higher priority

#### `shouldAutoClose(lead: Lead): boolean`
```typescript
export function shouldAutoClose(lead: Lead): boolean {
  // Auto-close "not_interested" or "lost" after 30 days
  if (!['not_interested', 'lost'].includes(lead.status)) {
    return false
  }
  
  const daysSinceStatusChange = daysBetween(
    lead.statusChangedAt,
    new Date()
  )
  
  return daysSinceStatusChange > 30
}
```

**Logic:**
- Lost/not interested leads auto-close after 30 days
- Keeps pipeline clean
- Can be overridden manually

---

### `packages/shared/domain/followUpRules.ts`

**Purpose:** Follow-up scheduling logic (CRITICAL FILE)

**Functions:**

#### `getDefaultFollowUpInterval(status: LeadStatus): number`
```typescript
export function getDefaultFollowUpInterval(status: LeadStatus): number {
  return DEFAULT_FOLLOW_UP_INTERVALS[status] || 3  // Default 3 days
}
```

**Logic:** Returns number of days until next follow-up based on status

#### `calculateNextFollowUpDate(fromDate: Date, status: LeadStatus, settings: Settings): Date`
```typescript
export function calculateNextFollowUpDate(
  fromDate: Date,
  status: LeadStatus,
  settings: Settings
): Date {
  const intervalDays = getDefaultFollowUpInterval(status)
  let nextDate = addDays(fromDate, intervalDays)
  
  // Skip non-working days
  while (!isWorkingDay(nextDate, settings)) {
    nextDate = addDays(nextDate, 1)
  }
  
  return nextDate
}
```

**Logic:**
1. Get interval (e.g., 3 days)
2. Add days to fromDate
3. Check if working day
4. If not (weekend/holiday), move to next day
5. Repeat until working day found
6. Return that date

**Example:**
```
Status: contacted (3 day interval)
From: Friday, Jan 10
Raw next date: Monday, Jan 13 ? (working day)
Return: Monday, Jan 13

Status: contacted (3 day interval)
From: Thursday, Jan 9
Raw next date: Sunday, Jan 12 ? (weekend)
Move to: Monday, Jan 13 ? (working day)
Return: Monday, Jan 13
```

#### `isWorkingDay(date: Date, settings: Settings): boolean`
```typescript
export function isWorkingDay(date: Date, settings: Settings): boolean {
  // Check if weekend
  const dayOfWeek = date.getDay() // 0=Sunday, 6=Saturday
  if (!settings.workingDays.includes(dayOfWeek)) {
    return false
  }
  
  // Check if holiday
  const isHoliday = settings.holidays.some(holiday =>
    isSameDay(holiday, date)
  )
  
  return !isHoliday
}
```

**Logic:**
- Default working days: Monday-Friday (1-5)
- Excludes dates in holidays array
- Returns false for weekends and holidays

#### `shouldScheduleFollowUp(status: LeadStatus): boolean`
```typescript
export function shouldScheduleFollowUp(status: LeadStatus): boolean {
  // Don't auto-schedule for terminal statuses
  const terminalStatuses = ['won', 'lost', 'not_interested', 'closed']
  return !terminalStatuses.includes(status)
}
```

**Logic:**
- Active statuses get auto-scheduled follow-ups
- Terminal statuses (won, closed, etc.) don't need follow-ups

---

### `packages/shared/domain/escalationRules.ts`

**Purpose:** Auto-escalation logic for overdue follow-ups

**Functions:**

#### `shouldEscalate(followUp: FollowUp): boolean`
```typescript
export function shouldEscalate(followUp: FollowUp): boolean {
  // Don't escalate if already completed
  if (followUp.completedAt) return false
  
  // Check if overdue
  const now = new Date()
  if (followUp.scheduledFor > now) return false  // Not due yet
  
  // Calculate days overdue
  const daysOverdue = daysBetween(followUp.scheduledFor, now)
  
  return daysOverdue >= ESCALATION_THRESHOLD_DAYS  // 3+ days
}
```

**Logic:**
- Only escalate pending follow-ups
- Must be 3+ days overdue
- Returns boolean

#### `getEscalationTarget(assignedUser: User, allUsers: User[]): User | null`
```typescript
export function getEscalationTarget(
  assignedUser: User,
  allUsers: User[]
): User | null {
  // Find user's manager (admin users)
  const admins = allUsers.filter(u => u.role === 'admin' && u.isActive)
  
  if (admins.length === 0) return null
  
  // Return first available admin
  return admins[0]
}
```

**Logic:**
- Escalates to admin users (managers)
- If multiple admins, picks first
- Returns null if no admin available

---

## Utilities

### `src/utils/dateUtils.ts`

**Purpose:** Date manipulation helpers

**Functions:**

#### `formatDate(date: Date): string`
```typescript
export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
  // Returns: "Jan 15, 2026"
}
```

#### `formatDateTime(date: Date): string`
```typescript
export function formatDateTime(date: Date): string {
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
  // Returns: "Jan 15, 2026, 3:30 PM"
}
```

#### `addDays(date: Date, days: number): Date`
```typescript
export function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}
```

#### `daysBetween(date1: Date, date2: Date): number`
```typescript
export function daysBetween(date1: Date, date2: Date): number {
  const diffTime = Math.abs(date2.getTime() - date1.getTime())
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
  return diffDays
}
```

#### `isToday(date: Date): boolean`
```typescript
export function isToday(date: Date): boolean {
  const today = new Date()
  return isSameDay(date, today)
}
```

#### `isSameDay(date1: Date, date2: Date): boolean`
```typescript
export function isSameDay(date1: Date, date2: Date): boolean {
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  )
}
```

---

## Data Layer

### `apps/web/src/services/storageHelper.ts`

**Purpose:** LocalStorage abstraction layer

**Why it exists:** 
- Centralizes storage logic
- Provides type safety
- Makes testing easier
- Could easily swap to different storage (IndexedDB, API, etc.)

**Functions:**

#### `saveToStorage<T>(key: string, data: T): void`
```typescript
export function saveToStorage<T>(key: string, data: T): void {
  try {
    const serialized = JSON.stringify(data)
    localStorage.setItem(key, serialized)
  } catch (error) {
    console.error(`Error saving to storage [${key}]:`, error)
    throw new Error(`Failed to save data to storage`)
  }
}
```

**Logic:**
- Converts data to JSON string
- Saves to localStorage
- Handles errors gracefully

#### `loadFromStorage<T>(key: string, defaultValue: T): T`
```typescript
export function loadFromStorage<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key)
    if (!item) return defaultValue
    
    return JSON.parse(item) as T
  } catch (error) {
    console.error(`Error loading from storage [${key}]:`, error)
    return defaultValue
  }
}
```

**Logic:**
- Tries to load from localStorage
- Parses JSON
- Returns defaultValue if not found or error
- Never throws (safe fallback)

#### `clearStorage(key: string): void`
```typescript
export function clearStorage(key: string): void {
  localStorage.removeItem(key)
}
```

#### `clearAllStorage(): void`
```typescript
export function clearAllStorage(): void {
  localStorage.clear()
}
```

**Storage Keys:**
```typescript
export const STORAGE_KEYS = {
  LEADS: 'ssa_leads',
  USERS: 'ssa_users',
  FOLLOW_UPS: 'ssa_follow_ups',
  CONSULTATIONS: 'ssa_consultations',
  NOTES: 'ssa_notes',
  NOTIFICATIONS: 'ssa_notifications',
  ACTIVITY_LOGS: 'ssa_activity_logs',
  SETTINGS: 'ssa_settings',
  CURRENT_USER: 'ssa_current_user',
}
```

---

### `src/data/seedData.ts`

**Purpose:** Initial demo data

**Content:**
- 2 demo users (admin + sales rep)
- 10-15 sample leads with various statuses
- Follow-ups (some overdue, some due today)
- Consultations
- Notes
- Activity logs

**When loaded:**
- On first app launch (no data in storage)
- When "Reset to Demo Data" is clicked
- For testing

**Structure:**
```typescript
export const SEED_USERS: User[] = [...]
export const SEED_LEADS: Lead[] = [...]
export const SEED_FOLLOW_UPS: FollowUp[] = [...]
// etc...

export function loadSeedData(): void {
  saveToStorage(STORAGE_KEYS.USERS, SEED_USERS)
  saveToStorage(STORAGE_KEYS.LEADS, SEED_LEADS)
  // ... load all seed data
}
```

---

## Services

### `apps/web/src/services/activityLogService.ts`

**Purpose:** Activity audit trail

**Key Function:**

#### `logActivity(...)`
```typescript
export function logActivity(
  action: string,
  userId: string,
  details: string,
  leadId?: string,
  metadata?: any
): void {
  const logs = loadFromStorage<ActivityLog[]>(STORAGE_KEYS.ACTIVITY_LOGS, [])
  
  const newLog: ActivityLog = {
    id: generateId(),
    timestamp: new Date(),
    userId,
    action,
    details,
    leadId,
    metadata
  }
  
  logs.push(newLog)
  saveToStorage(STORAGE_KEYS.ACTIVITY_LOGS, logs)
}
```

**Usage throughout app:**
```typescript
// In leadService when creating lead:
logActivity('lead_created', userId, `Created lead: ${lead.name}`, lead.id)

// When status changes:
logActivity(
  'status_changed',
  userId,
  `Changed status from ${oldStatus} to ${newStatus}`,
  leadId,
  { oldStatus, newStatus }
)
```

**Other functions:**
- `getActivityLogs()` - Get all logs
- `getActivityLogsForLead(leadId)` - Get logs for specific lead
- `getActivityLogsForUser(userId)` - Get user's actions
- `clearActivityLogs()` - Clear all logs

---

**(Continue with remaining services...)**

Would you like me to complete the rest of the services, context, and components sections?
