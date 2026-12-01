/**
 * Dev seed: same users, leads, and follow-ups as src/data/seedData.ts, with stable UUIDs.
 * Refuses to run when NODE_ENV=production.
 */
import dotenv from 'dotenv';
import { pool } from './pool';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_CLOSED_REASONS,
  DEFAULT_HOLIDAYS,
  DEFAULT_LEAD_SOURCES,
} from '@shared/config/appConfig';
import { hashPassword } from '../lib/password';

dotenv.config();

/** Dev-only default password for all seeded users (override with SEED_USER_PASSWORD). */
const SEED_PASSWORD = process.env.SEED_USER_PASSWORD || 'Welcome@SSA1';

/** Stable UUID namespace for seed ids (u1 → …0001, lead-1 → …1001, fu-1 → …2001). */
const SEED_IDS = {
  users: {
    u1: '00000000-0000-4000-8000-000000000001',
    u2: '00000000-0000-4000-8000-000000000002',
    u3: '00000000-0000-4000-8000-000000000003',
    u4: '00000000-0000-4000-8000-000000000004',
    u5: '00000000-0000-4000-8000-000000000005',
  },
  leads: {
    'lead-1': '00000000-0000-4000-8000-000000001001',
    'lead-2': '00000000-0000-4000-8000-000000001002',
    'lead-3': '00000000-0000-4000-8000-000000001003',
    'lead-4': '00000000-0000-4000-8000-000000001004',
    'lead-5': '00000000-0000-4000-8000-000000001005',
    'lead-6': '00000000-0000-4000-8000-000000001006',
    'lead-7': '00000000-0000-4000-8000-000000001007',
    'lead-8': '00000000-0000-4000-8000-000000001008',
    'lead-9': '00000000-0000-4000-8000-000000001009',
    'lead-10': '00000000-0000-4000-8000-000000001010',
    'lead-11': '00000000-0000-4000-8000-000000001011',
    'lead-12': '00000000-0000-4000-8000-000000001012',
    'lead-13': '00000000-0000-4000-8000-000000001013',
    'lead-14': '00000000-0000-4000-8000-000000001014',
    'lead-15': '00000000-0000-4000-8000-000000001015',
  },
  followUps: {
    'fu-1': '00000000-0000-4000-8000-000000002001',
    'fu-2': '00000000-0000-4000-8000-000000002002',
    'fu-3': '00000000-0000-4000-8000-000000002003',
    'fu-4': '00000000-0000-4000-8000-000000002004',
    'fu-5': '00000000-0000-4000-8000-000000002005',
    'fu-6': '00000000-0000-4000-8000-000000002006',
    'fu-7': '00000000-0000-4000-8000-000000002007',
    'fu-8': '00000000-0000-4000-8000-000000002008',
    'fu-9': '00000000-0000-4000-8000-000000002009',
    'fu-10': '00000000-0000-4000-8000-000000002010',
    'fu-11': '00000000-0000-4000-8000-000000002011',
    'fu-hist-1': '00000000-0000-4000-8000-000000002101',
    'fu-hist-2': '00000000-0000-4000-8000-000000002102',
    'fu-hist-3': '00000000-0000-4000-8000-000000002103',
  },
} as const;

type UserKey = keyof typeof SEED_IDS.users;
type LeadKey = keyof typeof SEED_IDS.leads;
type FuKey = keyof typeof SEED_IDS.followUps;

const USERS: Array<{
  key: UserKey;
  name: string;
  shortName: string;
  email: string;
  mobile: string;
  role: 'admin' | 'consultant';
  designation: string;
  active: boolean;
  avatarColor: string;
  onLeaveFrom?: string;
  onLeaveTo?: string;
  backupKey?: UserKey;
}> = [
  {
    key: 'u1',
    name: 'Mr. S. Sharma',
    shortName: 'Mr. Sharma',
    email: 'sharma.partner@ssaca.in',
    mobile: '9811122334',
    role: 'admin',
    designation: 'Senior Partner / Admin',
    active: true,
    avatarColor: 'bg-slate-800 text-amber-300',
  },
  {
    key: 'u2',
    name: 'Amit Verma',
    shortName: 'Amit',
    email: 'amit.verma@ssaca.in',
    mobile: '9820145678',
    role: 'consultant',
    designation: 'Tax & Audit Consultant',
    active: true,
    avatarColor: 'bg-blue-600 text-white',
  },
  {
    key: 'u3',
    name: 'Neha Joshi',
    shortName: 'Neha',
    email: 'neha.joshi@ssaca.in',
    mobile: '9876512340',
    role: 'consultant',
    designation: 'Corporate Advisory & ROC',
    active: true,
    avatarColor: 'bg-emerald-600 text-white',
  },
  {
    key: 'u4',
    name: 'Rahul Mehta',
    shortName: 'Rahul',
    email: 'rahul.mehta@ssaca.in',
    mobile: '9712398765',
    role: 'consultant',
    designation: 'GST & Compliance Consultant',
    active: true,
    avatarColor: 'bg-purple-600 text-white',
    onLeaveFrom: '2026-10-08',
    onLeaveTo: '2026-10-16',
    backupKey: 'u2',
  },
  {
    key: 'u5',
    name: 'Priya Shah',
    shortName: 'Priya',
    email: 'priya.shah@ssaca.in',
    mobile: '9812345670',
    role: 'consultant',
    designation: 'Audit Associate',
    active: false,
    avatarColor: 'bg-slate-500 text-white',
  },
];

const LEADS: Array<{
  key: LeadKey;
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  pan?: string;
  city: string;
  source: string;
  referredBy?: string;
  services: string[];
  priority: string;
  status: string;
  owner: UserKey;
  createdBy: UserKey;
  createdAt: string;
  lastActivityAt: string;
  consecutiveNoAnswers: number;
  closedReason?: string;
  closedNote?: string;
  archiveRevisitDate?: string;
  archiveReason?: string;
  estimatedFeePaise?: number;
  expectedCloseDate?: string;
  statutoryDeadline?: string;
}> = [
  {
    key: 'lead-1',
    companyName: 'Kalyan Electronics Pvt Ltd',
    contactPerson: 'Mr. Rajesh Kalyan',
    mobile: '9820194821',
    email: 'rajesh@kalyanelec.in',
    pan: 'AABCK1234D',
    city: 'Mumbai',
    source: 'Referral',
    referredBy: 'CA Singhania (Pune)',
    services: ['Statutory Audit', 'GST Return & Audit'],
    priority: 'Hot',
    status: 'Proposal pending',
    owner: 'u2',
    createdBy: 'u2',
    createdAt: '2026-10-02T10:00:00.000Z',
    lastActivityAt: '2026-10-08T15:30:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 3_50_000_00,
    expectedCloseDate: '2026-11-15',
  },
  {
    key: 'lead-2',
    companyName: 'Gupta & Sons Logistics',
    contactPerson: 'Mr. Dinesh Gupta',
    mobile: '9811234567',
    email: 'dinesh@guptalogistics.com',
    pan: 'ABCPG4321E',
    city: 'Delhi NCR',
    source: 'Website',
    services: ['GST Return & Audit', 'TDS & Payroll Compliance'],
    priority: 'Hot',
    status: 'Consultation',
    owner: 'u2',
    createdBy: 'u2',
    createdAt: '2026-09-28T09:30:00.000Z',
    lastActivityAt: '2026-10-01T11:00:00.000Z',
    consecutiveNoAnswers: 1,
    estimatedFeePaise: 1_80_000_00,
    expectedCloseDate: '2026-10-30',
    statutoryDeadline: 'SEED_DEADLINE_3D',
  },
  {
    key: 'lead-3',
    companyName: 'Zenith Biotech LLP',
    contactPerson: 'Dr. Sunita Deshmukh',
    mobile: '9822098765',
    email: 'sunita@zenithbiotech.in',
    pan: 'AAAFZ9876M',
    city: 'Pune',
    source: 'Walk-in',
    services: ['Company Incorporation & MCA', 'Statutory Audit'],
    priority: 'Hot',
    status: 'New',
    owner: 'u3',
    createdBy: 'u3',
    createdAt: '2026-10-08T14:00:00.000Z',
    lastActivityAt: '2026-10-08T14:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 2_25_000_00,
    expectedCloseDate: '2026-11-30',
  },
  {
    key: 'lead-4',
    companyName: 'ChaiPoint Retail Franchise',
    contactPerson: 'Karan Ahuja',
    mobile: '9988776655',
    email: 'karan@chaipointretail.in',
    pan: 'AABCC5566K',
    city: 'Bengaluru',
    source: 'Call',
    services: ['ROC Annual Filing', 'GST Return & Audit'],
    priority: 'Warm',
    status: 'Proposal sent',
    owner: 'u3',
    createdBy: 'u3',
    createdAt: '2026-09-25T11:00:00.000Z',
    lastActivityAt: '2026-10-07T16:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 95_000_00,
    expectedCloseDate: '2026-11-10',
  },
  {
    key: 'lead-5',
    companyName: 'Sharma Textiles Surat',
    contactPerson: 'Vikram Sharma',
    mobile: '9723456789',
    email: 'vikram@sharmatextiles.net',
    pan: 'AASPS1122L',
    city: 'Surat',
    source: 'Referral',
    referredBy: 'D.K. Parekh (Surat Chamber)',
    services: ['Tax Assessment Notice', 'Statutory Audit'],
    priority: 'Hot',
    status: 'Consultation',
    owner: 'u4',
    createdBy: 'u4',
    createdAt: '2026-09-29T10:15:00.000Z',
    lastActivityAt: '2026-09-30T10:15:00.000Z',
    consecutiveNoAnswers: 2,
    estimatedFeePaise: 4_00_000_00,
    expectedCloseDate: '2026-10-25',
    statutoryDeadline: 'SEED_DEADLINE_6D',
  },
  {
    key: 'lead-6',
    companyName: 'Aarav Tech Cloud Labs',
    contactPerson: 'Pooja Iyer',
    mobile: '9845012399',
    email: 'pooja@aaravtechlabs.io',
    pan: 'AAGCA9988R',
    city: 'Hyderabad',
    source: 'Website',
    services: ['Transfer Pricing Study', 'Income Tax Return (ITR-6)'],
    priority: 'Warm',
    status: 'Contract pending',
    owner: 'u4',
    createdBy: 'u4',
    createdAt: '2026-09-20T12:00:00.000Z',
    lastActivityAt: '2026-10-08T10:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 5_50_000_00,
    expectedCloseDate: '2026-11-05',
  },
  {
    key: 'lead-7',
    companyName: 'Mehta Agro Chemicals Ltd',
    contactPerson: 'Harshvardhan Mehta',
    mobile: '9825123456',
    email: 'harsh@mehtaagro.com',
    pan: 'AABCM9012P',
    city: 'Ahmedabad',
    source: 'Referral',
    referredBy: 'Mr. Sharma (Direct Client)',
    services: ['Statutory Audit', 'Internal Audit & SOP'],
    priority: 'Hot',
    status: 'Consultation',
    owner: 'u1',
    createdBy: 'u1',
    createdAt: '2026-10-05T09:00:00.000Z',
    lastActivityAt: '2026-10-09T08:30:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 7_50_000_00,
    expectedCloseDate: '2026-12-15',
  },
  {
    key: 'lead-8',
    companyName: 'Sparkle Jewels & Diamond Mart',
    contactPerson: 'Suresh Zaveri',
    mobile: '9820088771',
    email: 'suresh@sparklediamonds.co.in',
    pan: 'AAECZ4433T',
    city: 'Mumbai',
    source: 'Walk-in',
    services: ['Income Tax Return (ITR-3)', 'Tax Assessment Notice'],
    priority: 'Warm',
    status: 'New',
    owner: 'u2',
    createdBy: 'u2',
    createdAt: '2026-10-07T15:00:00.000Z',
    lastActivityAt: '2026-10-07T15:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 45_000_00,
    expectedCloseDate: '2026-11-20',
  },
  {
    key: 'lead-9',
    companyName: 'Nav Durga Rice Mills',
    contactPerson: 'Subhash Aggarwal',
    mobile: '9810011223',
    email: 'subhash@navdurgarice.in',
    pan: 'AABCN7766Q',
    city: 'Karnal',
    source: 'Manual',
    services: ['Statutory Audit', 'GST Return & Audit'],
    priority: 'Hot',
    status: 'Consultation',
    owner: 'u2',
    createdBy: 'u2',
    createdAt: '2026-09-18T10:00:00.000Z',
    lastActivityAt: '2026-10-03T11:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 2_80_000_00,
    expectedCloseDate: '2026-11-01',
  },
  {
    key: 'lead-10',
    companyName: 'Vedic Pure Organics LLP',
    contactPerson: 'Ananya Roy',
    mobile: '9830044556',
    email: 'ananya@vedicpure.in',
    pan: 'AAAFV8899N',
    city: 'Kolkata',
    source: 'Website',
    services: ['ROC Annual Filing', 'GST Return & Audit'],
    priority: 'Warm',
    status: 'Archived',
    owner: 'u3',
    createdBy: 'u3',
    createdAt: '2026-08-15T11:00:00.000Z',
    lastActivityAt: '2026-09-10T11:00:00.000Z',
    consecutiveNoAnswers: 0,
    archiveRevisitDate: '2026-10-10',
    archiveReason: 'Client requested to re-engage after Q2 board meeting in October.',
    estimatedFeePaise: 1_20_000_00,
    expectedCloseDate: '2026-10-20',
  },
  {
    key: 'lead-11',
    companyName: 'Apex Precision Castings',
    contactPerson: 'Nitin Kulkarni',
    mobile: '9860012345',
    email: 'nitin@apexcastings.co.in',
    pan: 'AABCA4455F',
    city: 'Kolhapur',
    source: 'Other',
    services: ['Statutory Audit'],
    priority: 'Cold',
    status: 'New',
    owner: 'u4',
    createdBy: 'u4',
    createdAt: '2026-08-25T10:00:00.000Z',
    lastActivityAt: '2026-08-28T12:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 6_00_000_00,
    expectedCloseDate: '2026-12-01',
  },
  {
    key: 'lead-12',
    companyName: 'CloudMatrix IT Solutions',
    contactPerson: 'Deepak Nambiar',
    mobile: '9847055443',
    email: 'deepak@cloudmatrix.io',
    pan: 'AAACC1290K',
    city: 'Kochi',
    source: 'Website',
    services: ['Company Incorporation & MCA', 'TDS & Payroll Compliance'],
    priority: 'Warm',
    status: 'Proposal pending',
    owner: 'u3',
    createdBy: 'u3',
    createdAt: '2026-10-04T12:00:00.000Z',
    lastActivityAt: '2026-10-08T16:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 1_50_000_00,
    expectedCloseDate: '2026-11-25',
  },
  {
    key: 'lead-13',
    companyName: 'Royal Heritage Exports',
    contactPerson: 'Mahavir Singh',
    mobile: '9829033221',
    email: 'mahavir@royalheritageexports.com',
    pan: 'AABCR8877P',
    city: 'Jaipur',
    source: 'Referral',
    referredBy: 'Chamber of Commerce Jaipur',
    services: ['Statutory Audit', 'GST Return & Audit', 'ROC Annual Filing'],
    priority: 'Hot',
    status: 'Converted',
    owner: 'u2',
    createdBy: 'u2',
    createdAt: '2026-09-01T10:00:00.000Z',
    lastActivityAt: '2026-10-05T14:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 9_00_000_00,
    expectedCloseDate: '2026-10-05',
  },
  {
    key: 'lead-14',
    companyName: 'Speedline Couriers & Cargo',
    contactPerson: 'Manoj Tiwari',
    mobile: '9818822334',
    email: 'manoj@speedlinecargo.in',
    pan: 'AABCS6655Z',
    city: 'Noida',
    source: 'Call',
    services: ['GST Return & Audit'],
    priority: 'Cold',
    status: 'Closed',
    owner: 'u4',
    createdBy: 'u4',
    createdAt: '2026-09-10T10:00:00.000Z',
    lastActivityAt: '2026-09-22T11:00:00.000Z',
    consecutiveNoAnswers: 0,
    closedReason: 'Price',
    closedNote:
      'Client expected retainer at ₹2,500/month which is below firm minimum of ₹6,000.',
    estimatedFeePaise: 30_000_00,
    expectedCloseDate: '2026-09-30',
  },
  {
    key: 'lead-15',
    companyName: 'BlueSky Renewable Energy',
    contactPerson: 'Tanvi Saxena',
    mobile: '9871144778',
    email: 'tanvi@blueskyrenewable.in',
    pan: 'AABCB3344M',
    city: 'Gurugram',
    source: 'Referral',
    referredBy: 'Mr. S. Sharma',
    services: ['Company Incorporation & MCA', 'Statutory Audit'],
    priority: 'Hot',
    status: 'Proposal sent',
    owner: 'u1',
    createdBy: 'u1',
    createdAt: '2026-10-03T11:00:00.000Z',
    lastActivityAt: '2026-10-09T09:00:00.000Z',
    consecutiveNoAnswers: 0,
    estimatedFeePaise: 4_75_000_00,
    expectedCloseDate: '2026-11-18',
  },
];

const FOLLOW_UPS: Array<{
  key: FuKey;
  lead: LeadKey;
  dueDate: string;
  dueTime?: string;
  type: string;
  purpose: string;
  assignedTo: UserKey;
  createdBy: UserKey;
  createdAt: string;
  status: string;
  outcome?: string;
  outcomeNote?: string;
  completedAt?: string;
  completedBy?: UserKey;
  snoozeCount: number;
}> = [
  {
    key: 'fu-1',
    lead: 'lead-5',
    dueDate: '2026-10-01',
    dueTime: '11:30',
    type: 'Call',
    purpose: 'Urgent follow-up on IT Notice 148A response draft and documents',
    assignedTo: 'u4',
    createdBy: 'u4',
    createdAt: '2026-09-29T10:15:00.000Z',
    status: 'Pending',
    snoozeCount: 1,
  },
  {
    key: 'fu-2',
    lead: 'lead-2',
    dueDate: '2026-10-05',
    dueTime: '15:00',
    type: 'Call',
    purpose: 'Collect previous 3 years audited balance sheets for GST reconciliation',
    assignedTo: 'u4',
    createdBy: 'u2',
    createdAt: '2026-10-01T11:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-3',
    lead: 'lead-4',
    dueDate: '2026-10-08',
    dueTime: '14:30',
    type: 'WhatsApp',
    purpose: 'Follow up on proposal feedback sent on Tuesday (Quote: ₹45,000/yr)',
    assignedTo: 'u3',
    createdBy: 'u3',
    createdAt: '2026-10-05T12:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-4',
    lead: 'lead-1',
    dueDate: '2026-10-09',
    dueTime: '11:00',
    type: 'Meeting',
    purpose: 'Present statutory audit scope & finalize proposal engagement terms',
    assignedTo: 'u2',
    createdBy: 'u2',
    createdAt: '2026-10-06T10:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-5',
    lead: 'lead-3',
    dueDate: '2026-10-09',
    dueTime: '16:00',
    type: 'Call',
    purpose: 'Initial consultation call to understand LLP vs Private Limited structure',
    assignedTo: 'u3',
    createdBy: 'u3',
    createdAt: '2026-10-08T14:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-6',
    lead: 'lead-7',
    dueDate: '2026-10-09',
    dueTime: '17:00',
    type: 'Meeting',
    purpose: 'High-level meeting with Managing Director on multi-plant internal audit',
    assignedTo: 'u1',
    createdBy: 'u1',
    createdAt: '2026-10-05T09:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-7',
    lead: 'lead-8',
    dueDate: '2026-10-10',
    dueTime: '12:00',
    type: 'Call',
    purpose: 'Review notices received for AY 2023-24 scrutiny under 143(2)',
    assignedTo: 'u2',
    createdBy: 'u2',
    createdAt: '2026-10-07T15:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-8',
    lead: 'lead-6',
    dueDate: '2026-10-12',
    dueTime: '11:00',
    type: 'Collect documents',
    purpose: 'Collect signed engagement letter and transfer pricing master file data',
    assignedTo: 'u4',
    createdBy: 'u4',
    createdAt: '2026-10-08T10:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-9',
    lead: 'lead-12',
    dueDate: '2026-10-13',
    dueTime: '15:30',
    type: 'Send proposal',
    purpose: 'Send formal MCA incorporation + 1st year compliance combo proposal',
    assignedTo: 'u3',
    createdBy: 'u3',
    createdAt: '2026-10-08T16:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-10',
    lead: 'lead-15',
    dueDate: '2026-10-14',
    dueTime: '16:00',
    type: 'Call',
    purpose: 'Follow up on proposal sent for fast-track solar project SPV incorporation',
    assignedTo: 'u1',
    createdBy: 'u1',
    createdAt: '2026-10-08T10:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-11',
    lead: 'lead-11',
    dueDate: '2026-08-30',
    dueTime: '11:00',
    type: 'Call',
    purpose: 'Check if factory expansion audit requirement is finalised',
    assignedTo: 'u4',
    createdBy: 'u4',
    createdAt: '2026-08-25T10:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  },
  {
    key: 'fu-hist-1',
    lead: 'lead-1',
    dueDate: '2026-10-04',
    dueTime: '11:00',
    type: 'Call',
    purpose: 'Initial introduction call and service interest discussion',
    assignedTo: 'u2',
    createdBy: 'u2',
    createdAt: '2026-10-02T10:00:00.000Z',
    status: 'Done',
    outcome: 'Spoke, interested',
    outcomeNote:
      'Spoke with Mr. Rajesh. Current turnover is ₹8.5 Cr. Needs Statutory Audit and monthly GST filing. Very receptive.',
    completedAt: '2026-10-04T11:45:00.000Z',
    completedBy: 'u2',
    snoozeCount: 0,
  },
  {
    key: 'fu-hist-2',
    lead: 'lead-2',
    dueDate: '2026-10-01',
    dueTime: '11:00',
    type: 'Call',
    purpose: 'Intro call with accounts manager',
    assignedTo: 'u2',
    createdBy: 'u2',
    createdAt: '2026-09-28T09:30:00.000Z',
    status: 'Done',
    outcome: 'Asked to call later',
    outcomeNote: 'Accounts manager was in a dispatch meeting. Requested call back in 4 days.',
    completedAt: '2026-10-01T11:10:00.000Z',
    completedBy: 'u2',
    snoozeCount: 0,
  },
  {
    key: 'fu-hist-3',
    lead: 'lead-13',
    dueDate: '2026-09-20',
    dueTime: '15:00',
    type: 'Meeting',
    purpose: 'Contract review meeting at firm office',
    assignedTo: 'u2',
    createdBy: 'u2',
    createdAt: '2026-09-15T10:00:00.000Z',
    status: 'Done',
    outcome: 'Wants a proposal',
    outcomeNote: 'Finalised audit fee ₹1,20,000 + GST. Client accepted in principle.',
    completedAt: '2026-09-20T16:00:00.000Z',
    completedBy: 'u2',
    snoozeCount: 0,
  },
];

async function seedLookups(client: import('pg').PoolClient): Promise<void> {
  for (const [i, s] of DEFAULT_LEAD_SOURCES.entries()) {
    await client.query(
      `INSERT INTO lead_sources (id, name, active, sort_order)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, active = EXCLUDED.active, sort_order = EXCLUDED.sort_order`,
      [s.id, s.name, s.active, i + 1]
    );
  }
  for (const [i, r] of DEFAULT_CLOSED_REASONS.entries()) {
    await client.query(
      `INSERT INTO closed_reasons (id, name, active, sort_order)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, active = EXCLUDED.active, sort_order = EXCLUDED.sort_order`,
      [r.id, r.name, r.active, i + 1]
    );
  }
  for (const h of DEFAULT_HOLIDAYS) {
    await client.query(
      `INSERT INTO holidays (date, name) VALUES ($1, $2)
       ON CONFLICT (date) DO UPDATE SET name = EXCLUDED.name`,
      [h.date, h.name]
    );
  }
  await client.query(
    `INSERT INTO settings (id, data) VALUES (1, $1::jsonb)
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [JSON.stringify(DEFAULT_APP_SETTINGS)]
  );
}

async function seed(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run seed when NODE_ENV=production');
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO firms (id, name, short_name, active)
       VALUES ('00000000-0000-4000-8000-0000000000f1', 'SSA Chartered Accountants', 'SSA', TRUE)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         short_name = EXCLUDED.short_name,
         active = TRUE`
    );

    await seedLookups(client);

    const passwordHash = await hashPassword(SEED_PASSWORD);

    for (const u of USERS) {
      await client.query(
        `INSERT INTO users (
           id, name, short_name, email, mobile, role, designation, active, avatar_color,
           on_leave_from, on_leave_to, email_digest_enabled, email_reminders_enabled, password_hash
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE,TRUE,$12)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           short_name = EXCLUDED.short_name,
           email = EXCLUDED.email,
           mobile = EXCLUDED.mobile,
           role = EXCLUDED.role,
           designation = EXCLUDED.designation,
           active = EXCLUDED.active,
           avatar_color = EXCLUDED.avatar_color,
           on_leave_from = EXCLUDED.on_leave_from,
           on_leave_to = EXCLUDED.on_leave_to,
           password_hash = EXCLUDED.password_hash,
           failed_login_count = 0,
           locked_until = NULL,
           updated_at = NOW()`,
        [
          SEED_IDS.users[u.key],
          u.name,
          u.shortName,
          u.email,
          u.mobile,
          u.role,
          u.designation,
          u.active,
          u.avatarColor,
          u.onLeaveFrom ?? null,
          u.onLeaveTo ?? null,
          passwordHash,
        ]
      );
    }

    // Inactive seeded users must not keep live sessions.
    await client.query(
      `UPDATE sessions SET revoked_at = NOW()
       WHERE revoked_at IS NULL
         AND user_id IN (SELECT id FROM users WHERE active = FALSE)`
    );

    for (const u of USERS) {
      if (!u.backupKey) continue;
      await client.query(`UPDATE users SET backup_user_id = $1 WHERE id = $2`, [
        SEED_IDS.users[u.backupKey],
        SEED_IDS.users[u.key],
      ]);
    }

    const ymdPlusDays = (days: number): string => {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    };
    const resolveStatutory = (raw?: string): string | null => {
      if (!raw) return null;
      if (raw === 'SEED_DEADLINE_3D') return ymdPlusDays(3);
      if (raw === 'SEED_DEADLINE_6D') return ymdPlusDays(6);
      return raw;
    };

    for (const l of LEADS) {
      await client.query(
        `INSERT INTO leads (
           id, company_name, contact_person, mobile, email, pan, city, source, referred_by,
           services, priority, status, owner_id, created_by_id, created_at, last_activity_at,
           consecutive_no_answers, closed_reason, closed_note, archive_revisit_date, archive_reason,
           estimated_fee_paise, expected_close_date, statutory_deadline
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24
         )
         ON CONFLICT (id) DO UPDATE SET
           company_name = EXCLUDED.company_name,
           contact_person = EXCLUDED.contact_person,
           mobile = EXCLUDED.mobile,
           email = EXCLUDED.email,
           pan = EXCLUDED.pan,
           city = EXCLUDED.city,
           source = EXCLUDED.source,
           referred_by = EXCLUDED.referred_by,
           services = EXCLUDED.services,
           priority = EXCLUDED.priority,
           status = EXCLUDED.status,
           owner_id = EXCLUDED.owner_id,
           last_activity_at = EXCLUDED.last_activity_at,
           consecutive_no_answers = EXCLUDED.consecutive_no_answers,
           closed_reason = EXCLUDED.closed_reason,
           closed_note = EXCLUDED.closed_note,
           archive_revisit_date = EXCLUDED.archive_revisit_date,
           archive_reason = EXCLUDED.archive_reason,
           estimated_fee_paise = EXCLUDED.estimated_fee_paise,
           expected_close_date = EXCLUDED.expected_close_date,
           statutory_deadline = EXCLUDED.statutory_deadline`,
        [
          SEED_IDS.leads[l.key],
          l.companyName,
          l.contactPerson,
          l.mobile,
          l.email,
          l.pan ?? null,
          l.city,
          l.source,
          l.referredBy ?? null,
          l.services,
          l.priority,
          l.status,
          SEED_IDS.users[l.owner],
          SEED_IDS.users[l.createdBy],
          l.createdAt,
          l.lastActivityAt,
          l.consecutiveNoAnswers,
          l.closedReason ?? null,
          l.closedNote ?? null,
          l.archiveRevisitDate ?? null,
          l.archiveReason ?? null,
          l.estimatedFeePaise ?? null,
          l.expectedCloseDate ?? null,
          resolveStatutory(l.statutoryDeadline),
        ]
      );
    }

    // Rich stage history for converted / closed / active pipeline (last ~3 months).
    // Append-only table: stable ids + ON CONFLICT DO NOTHING for idempotent re-seed.
    type HistRow = {
      id: string;
      lead: LeadKey;
      from: string | null;
      to: string;
      at: string;
      by: UserKey;
    };
    const STAGE_HISTORY: HistRow[] = [
      {
        id: '00000000-0000-4000-8000-000000004001',
        lead: 'lead-13',
        from: null,
        to: 'New',
        at: '2026-09-01T10:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-000000004002',
        lead: 'lead-13',
        from: 'New',
        to: 'Consultation',
        at: '2026-09-08T11:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-000000004003',
        lead: 'lead-13',
        from: 'Consultation',
        to: 'Proposal pending',
        at: '2026-09-18T12:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-000000004004',
        lead: 'lead-13',
        from: 'Proposal pending',
        to: 'Proposal sent',
        at: '2026-09-25T09:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-000000004005',
        lead: 'lead-13',
        from: 'Proposal sent',
        to: 'Contract pending',
        at: '2026-09-30T10:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-000000004006',
        lead: 'lead-13',
        from: 'Contract pending',
        to: 'Converted',
        at: '2026-10-05T14:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-000000004007',
        lead: 'lead-14',
        from: null,
        to: 'New',
        at: '2026-09-10T10:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-000000004008',
        lead: 'lead-14',
        from: 'New',
        to: 'Consultation',
        at: '2026-09-12T11:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-000000004009',
        lead: 'lead-14',
        from: 'Consultation',
        to: 'Proposal sent',
        at: '2026-09-18T10:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-00000000400a',
        lead: 'lead-14',
        from: 'Proposal sent',
        to: 'Closed',
        at: '2026-09-22T11:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-00000000400b',
        lead: 'lead-1',
        from: null,
        to: 'New',
        at: '2026-10-02T10:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-00000000400c',
        lead: 'lead-1',
        from: 'New',
        to: 'Consultation',
        at: '2026-10-04T12:00:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-00000000400d',
        lead: 'lead-1',
        from: 'Consultation',
        to: 'Proposal pending',
        at: '2026-10-08T15:30:00.000Z',
        by: 'u2',
      },
      {
        id: '00000000-0000-4000-8000-00000000400e',
        lead: 'lead-6',
        from: null,
        to: 'New',
        at: '2026-09-20T12:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-00000000400f',
        lead: 'lead-6',
        from: 'New',
        to: 'Consultation',
        at: '2026-09-25T10:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-000000004010',
        lead: 'lead-6',
        from: 'Consultation',
        to: 'Proposal sent',
        at: '2026-10-01T11:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-000000004011',
        lead: 'lead-6',
        from: 'Proposal sent',
        to: 'Contract pending',
        at: '2026-10-08T10:00:00.000Z',
        by: 'u4',
      },
      {
        id: '00000000-0000-4000-8000-000000004012',
        lead: 'lead-10',
        from: null,
        to: 'New',
        at: '2026-08-15T11:00:00.000Z',
        by: 'u3',
      },
      {
        id: '00000000-0000-4000-8000-000000004013',
        lead: 'lead-10',
        from: 'New',
        to: 'Consultation',
        at: '2026-08-28T10:00:00.000Z',
        by: 'u3',
      },
      {
        id: '00000000-0000-4000-8000-000000004014',
        lead: 'lead-10',
        from: 'Consultation',
        to: 'Archived',
        at: '2026-09-10T11:00:00.000Z',
        by: 'u3',
      },
    ];
    for (const h of STAGE_HISTORY) {
      await client.query(
        `INSERT INTO lead_stage_history (id, lead_id, from_status, to_status, changed_by, changed_at, backfilled)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE)
         ON CONFLICT (id) DO NOTHING`,
        [
          h.id,
          SEED_IDS.leads[h.lead],
          h.from,
          h.to,
          SEED_IDS.users[h.by],
          h.at,
        ]
      );
    }

    for (const f of FOLLOW_UPS) {
      await client.query(
        `INSERT INTO follow_ups (
           id, lead_id, due_date, due_time, type, purpose, assigned_to_id, created_by_id,
           created_at, status, outcome, outcome_note, completed_at, completed_by_id, snooze_count
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15
         )
         ON CONFLICT (id) DO UPDATE SET
           due_date = EXCLUDED.due_date,
           due_time = EXCLUDED.due_time,
           type = EXCLUDED.type,
           purpose = EXCLUDED.purpose,
           assigned_to_id = EXCLUDED.assigned_to_id,
           status = EXCLUDED.status,
           outcome = EXCLUDED.outcome,
           outcome_note = EXCLUDED.outcome_note,
           completed_at = EXCLUDED.completed_at,
           completed_by_id = EXCLUDED.completed_by_id,
           snooze_count = EXCLUDED.snooze_count`,
        [
          SEED_IDS.followUps[f.key],
          SEED_IDS.leads[f.lead],
          f.dueDate,
          f.dueTime ?? null,
          f.type,
          f.purpose,
          SEED_IDS.users[f.assignedTo],
          SEED_IDS.users[f.createdBy],
          f.createdAt,
          f.status,
          f.outcome ?? null,
          f.outcomeNote ?? null,
          f.completedAt ?? null,
          f.completedBy ? SEED_IDS.users[f.completedBy] : null,
          f.snoozeCount,
        ]
      );
    }

    // Services & prices (default firm from migration 015)
    const DEFAULT_FIRM_ID = '00000000-0000-4000-8000-0000000000f1';
    const SEED_SERVICES: Array<{
      id: string;
      name: string;
      family: string;
      billingType: string;
      unit: string;
      gst: number;
      prices: Array<{ id: string; standard: number; minimum: number; from: string }>;
    }> = [
      {
        id: '00000000-0000-4000-8000-000000003001',
        name: 'GST Return',
        family: 'Recurring',
        billingType: 'Monthly',
        unit: 'Return',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003101',
            standard: 280_000,
            minimum: 220_000,
            from: '2025-04-01',
          },
          {
            id: '00000000-0000-4000-8000-000000003102',
            standard: 300_000,
            minimum: 250_000,
            from: '2026-04-01',
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000003002',
        name: 'ITR',
        family: 'Annual',
        billingType: 'Yearly',
        unit: 'Return',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003103',
            standard: 500_000,
            minimum: 400_000,
            from: '2026-04-01',
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000003003',
        name: 'Tax Audit',
        family: 'Annual',
        billingType: 'Yearly',
        unit: 'Engagement',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003104',
            standard: 2_500_000,
            minimum: 2_000_000,
            from: '2026-04-01',
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000003004',
        name: 'Statutory Audit',
        family: 'Annual',
        billingType: 'Yearly',
        unit: 'Engagement',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003105',
            standard: 9_000_000,
            minimum: 7_500_000,
            from: '2026-04-01',
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000003005',
        name: 'Company Incorporation',
        family: 'One-time',
        billingType: 'One-time',
        unit: 'Job',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003106',
            standard: 1_500_000,
            minimum: 1_200_000,
            from: '2026-04-01',
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000003006',
        name: 'ROC Filing',
        family: 'Annual',
        billingType: 'Yearly',
        unit: 'Filing',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003107',
            standard: 800_000,
            minimum: 650_000,
            from: '2026-04-01',
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000003007',
        name: 'Bookkeeping',
        family: 'Recurring',
        billingType: 'Monthly',
        unit: 'Month',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003108',
            standard: 1_200_000,
            minimum: 1_000_000,
            from: '2026-04-01',
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000003008',
        name: 'Payroll',
        family: 'Recurring',
        billingType: 'Monthly',
        unit: 'Month',
        gst: 18,
        prices: [
          {
            id: '00000000-0000-4000-8000-000000003109',
            standard: 750_000,
            minimum: 600_000,
            from: '2026-04-01',
          },
        ],
      },
    ];

    for (const svc of SEED_SERVICES) {
      await client.query(
        `INSERT INTO services (
           id, firm_id, name, family, billing_type, unit, gst_rate_percent, requires_acceptance_check, active
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,TRUE)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           family = EXCLUDED.family,
           billing_type = EXCLUDED.billing_type,
           unit = EXCLUDED.unit,
           gst_rate_percent = EXCLUDED.gst_rate_percent,
           active = EXCLUDED.active`,
        [svc.id, DEFAULT_FIRM_ID, svc.name, svc.family, svc.billingType, svc.unit, svc.gst]
      );
      for (const price of svc.prices) {
        await client.query(
          `INSERT INTO service_prices (
             id, firm_id, service_id, standard_paise, minimum_paise, effective_from, created_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (service_id, effective_from) DO NOTHING`,
          [
            price.id,
            DEFAULT_FIRM_ID,
            svc.id,
            price.standard,
            price.minimum,
            price.from,
            SEED_IDS.users.u1,
          ]
        );
      }
    }

    // Monthly targets: this month + last month (firm + active consultants).
    const monthFirst = (offsetMonths: number): string => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() + offsetMonths);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    };
    const thisMonth = monthFirst(0);
    const lastMonth = monthFirst(-1);
    const targetMonths = [
      {
        month: thisMonth,
        firm: { leads: 18, won: 4, value: 25_00_000_00 },
        consultants: {
          u2: { leads: 7, won: 2, value: 12_00_000_00 },
          u3: { leads: 5, won: 1, value: 6_50_000_00 },
          u4: { leads: 6, won: 1, value: 6_50_000_00 },
        },
      },
      {
        month: lastMonth,
        firm: { leads: 15, won: 3, value: 18_00_000_00 },
        consultants: {
          u2: { leads: 6, won: 1, value: 8_00_000_00 },
          u3: { leads: 4, won: 1, value: 5_00_000_00 },
          u4: { leads: 5, won: 1, value: 5_00_000_00 },
        },
      },
    ] as const;

    for (const tm of targetMonths) {
      await client.query(
        `INSERT INTO targets (
           firm_id, scope, user_id, month,
           target_new_leads, target_won_count, target_won_value_paise
         ) VALUES ($1,'firm',NULL,$2::date,$3,$4,$5)
         ON CONFLICT (firm_id, month) WHERE scope = 'firm'
         DO UPDATE SET
           target_new_leads = EXCLUDED.target_new_leads,
           target_won_count = EXCLUDED.target_won_count,
           target_won_value_paise = EXCLUDED.target_won_value_paise,
           updated_at = NOW()`,
        [DEFAULT_FIRM_ID, tm.month, tm.firm.leads, tm.firm.won, tm.firm.value]
      );
      for (const [userKey, vals] of Object.entries(tm.consultants)) {
        await client.query(
          `INSERT INTO targets (
             firm_id, scope, user_id, month,
             target_new_leads, target_won_count, target_won_value_paise
           ) VALUES ($1,'consultant',$2,$3::date,$4,$5,$6)
           ON CONFLICT (firm_id, user_id, month) WHERE scope = 'consultant'
           DO UPDATE SET
             target_new_leads = EXCLUDED.target_new_leads,
             target_won_count = EXCLUDED.target_won_count,
             target_won_value_paise = EXCLUDED.target_won_value_paise,
             updated_at = NOW()`,
          [
            DEFAULT_FIRM_ID,
            SEED_IDS.users[userKey as UserKey],
            tm.month,
            vals.leads,
            vals.won,
            vals.value,
          ]
        );
      }
    }

    await client.query('COMMIT');
    console.log(
      `Seed complete: ${USERS.length} users, ${LEADS.length} leads, ${FOLLOW_UPS.length} follow-ups, ${SEED_SERVICES.length} services, targets for ${thisMonth} & ${lastMonth}.`
    );
    console.log(`Dev login password for all seeded users: ${SEED_PASSWORD}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
