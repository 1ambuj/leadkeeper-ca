# SSA Pre-Sales Tracker
> Pre-Sales & Lead Follow-Up Management System for Chartered Accountant (CA) Firms  
> **"No Lead Is Ever Forgotten, and the Right Consultant Is Reminded at the Right Time"**

Designed for **SSA & Associates Chartered Accountants (India)** to replace fragile spreadsheets with a disciplined, rule-enforced pre-sales pipeline.

---

## 🚀 Quick Start

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn

### Installation & Run
```bash
# 1. Install dependencies
npm install

# 2. Start local development server
npm run dev
```
The app will run at `http://localhost:3000`.

To build for production:
```bash
npm run build
npm run preview
```

---

## 🎯 Core Problem Solved

Traditional CA firms track leads, proposals, and advisory inquiries across personal notes, WhatsApp, and Excel. Leads are frequently forgotten when:
1. No next follow-up date was recorded.
2. A follow-up date was set but never seen in a daily agenda.
3. Follow-up reminders were ignored without accountability.
4. A consultant was on leave or left the firm.
5. Inquiries went cold without partner awareness.

---

## 🛡️ Business Rules Enforced in Code

- **Rule GR-01 (Mandatory Next Step):** Every open lead must have exactly one active pending follow-up. Block saving/closing without it. An urgent alert flashes if any lead lacks a next step.
- **Rule GR-02 (Lead Ownership Invariant):** Follow-ups can be assigned to any team member (e.g., Neha assigns a tax call to Rahul), but the lead owner **never** changes.
- **Rule GR-03 (Immutable History):** Completed follow-ups and logged notes cannot be deleted or overwritten. Mistakes are corrected with a new record.
- **Rule GR-04 (Audit Trail):** Every action, status change, and reassignment is written to a firm-wide immutable audit log.
- **Rule GR-05 / GR-06 (Indian Compliance Validation):** Validates 10-digit Indian mobile numbers (`^[6-9]\d{9}$`) and PAN format (`AAAAA9999A`).
- **Rule GR-07 / BR-10 (Mandatory Reasons):** Closing a lead requires a mandatory reason. Archiving requires a mandatory revisit date and reason. Reopening requires a reason and an immediate new follow-up.
- **Snooze Discipline:** A follow-up can only be snoozed 3 times; the 4th postponement requires a mandatory formal justification.
- **Safety Net Auto-Wakeup:** When simulated calendar time reaches an archived lead's revisit date, the system automatically restores the lead to `New` and schedules an action item for the owner.
- **Stale Lead SLAs:** Automatically flags Hot leads untouched > 3 days, Warm leads untouched > 7 days, and Cold leads untouched > 30 days.

---

## 👥 Roles & Multi-User Governance

- **Role Switcher in Header:**
  - **Mr. S. Sharma (Admin / Senior Partner):** Full firm-wide oversight, partner escalations, consultant discipline scorecard, and unassigned leads.
  - **Amit Verma (Tax & Audit Consultant):** Focused view on Amit's assigned follow-ups and leads.
  - **Neha Joshi (Corporate Advisory & ROC Consultant):** Focused view on Neha's assigned follow-ups and leads.
  - **Rahul Mehta (GST & Compliance Consultant):** Focused view on Rahul's assigned follow-ups and leads.

---

## ⏰ Time Simulator & Escalation Engine

The app contains an in-browser time simulation engine (+1 Day, +3 Days, +7 Days, Reset):
1. **Due Today:** Notifications sent to the assigned consultant.
2. **1 Day Overdue:** Reminder sent to the assignee.
3. **3 Days Overdue:** Escalation notification sent to the **Lead Owner**.
4. **7 Days Overdue:** Critical Escalation sent to the **Senior Partner (Mr. Sharma)**.
5. **Rule GR-08:** All reminders stop immediately once a follow-up is completed or cancelled.

---

## 📁 Project Structure

```
├── public/                 # Static public assets (including downloadable project zip)
├── src/
│   ├── types/
│   │   └── index.ts        # TypeScript data contracts: User, Lead, FollowUp, Notification, ActivityLog
│   ├── data/
│   │   └── seedData.ts     # 15 realistic Indian CA leads, services, and initial seed state
│   ├── context/
│   │   └── AppContext.tsx  # Central business rules, reminder engine, and state management
│   ├── components/
│   │   ├── Header.tsx                 # Top bar, role switcher, time simulator, and quick add
│   │   ├── TodayScreen.tsx            # Today's agenda: Overdue, Due Today, This Week
│   │   ├── QuickAddLeadModal.tsx      # <30s fast lead entry with duplicate detection
│   │   ├── CompleteFollowUpModal.tsx  # 6 mandatory outcomes dialog (F07)
│   │   ├── ScheduleFollowUpModal.tsx  # Reschedule dialog with 4th snooze limit enforcement
│   │   ├── LogConsultationModal.tsx   # F05 Client Consultation modal
│   │   ├── CloseArchiveModal.tsx      # F11 Close, Archive, and Reopen modals
│   │   ├── LeadListScreen.tsx         # Search (last 4 digits, PAN), preset filters, and table
│   │   ├── LeadDetailScreen.tsx       # Comprehensive lead profile and unified activity timeline
│   │   ├── AdminDashboard.tsx         # Consultant discipline scorecard & pipeline stages
│   │   ├── AuditLogScreen.tsx         # Firm-wide immutable audit trail (Rule GR-04)
│   │   ├── NotificationsModal.tsx     # In-app notification center
│   │   └── DataModelExplainerModal.tsx# In-app architecture & data model guide
│   ├── App.tsx             # Root application view orchestration
│   ├── index.css           # Tailwind CSS v4 styling
│   └── main.tsx            # React 19 application entry point
├── index.html              # HTML entry point
├── package.json            # Dependencies and scripts
├── tsconfig.json           # TypeScript configuration
└── vite.config.ts          # Vite build configuration
```

---

## 🇮🇳 Realistic Indian Sample Data Included

- **Entity Types:** Private Limited, LLP, Partnership, Sole Proprietorship.
- **Indian CA Services:** Statutory Audit, GST Return & Audit, Income Tax Return (ITR-6/ITR-3), Company Incorporation & MCA, ROC Annual Filing, Section 148A Tax Assessment Notice Response, TDS Compliance, Transfer Pricing Study.
- **Pre-loaded Scenarios:** 1-day overdue, 4-day overdue, 8-day partner-escalated, due today, scheduled this week, safety net breach (lead with no next step), archived lead with revisit date, stale lead, converted client, and closed lead with reason.
