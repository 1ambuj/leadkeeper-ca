import 'dotenv/config';
import pg from 'pg';
import nodemailer from 'nodemailer';

const to = process.env.SAMPLE_TO || 'ambuj83032@gmail.com';
const appBase = process.env.CORS_ORIGIN || 'http://localhost:3000';
const leadId = '00000000-0000-4000-8000-000000001001';
const followUpId = '00000000-0000-4000-8000-000000002001';

const completeUrl = `${appBase}/?leadId=${leadId}&followUpId=${followUpId}&action=complete`;
const viewUrl = `${appBase}/?leadId=${leadId}&action=view`;

const subject = 'Gentle nudge: A planned follow-up is still open · Kalyan Electronics Pvt Ltd';
const body = [
  'Namaste Ambuj,',
  '',
  'A planned follow-up is still open.',
  '',
  'Your follow-up with Kalyan Electronics Pvt Ltd was due on 2026-11-28 and is now 2 working days past due. When convenient, please connect with the client and log the outcome so the next step stays clear.',
  '',
  'Opportunity snapshot',
  '• Client / prospect: Kalyan Electronics Pvt Ltd',
  '• Contact: Mr. Rajesh Kalyan',
  '• Mobile: 9820194821',
  '• City: Mumbai',
  '• Priority: Hot',
  '• Stage: Proposal pending',
  '• Service interest: Statutory Audit',
  '',
  'Planned touchpoint',
  '• Channel: Call',
  '• When: 2026-11-28 · 11:00',
  '• Purpose: Follow up on tax audit quotation sent Tuesday',
  '',
  'Quick actions',
  `1. Log today’s outcome (call / WhatsApp / meeting notes): ${completeUrl}`,
  `2. Open the full lead record: ${viewUrl}`,
  '',
  'Tip: You do not need to close the opportunity unless the client has clearly declined. Logging the outcome and setting a next step is enough.',
  '',
  '—',
  'SSA Pre-Sales Tracker',
  'Automated pipeline reminder for your practice — similar to a calendar nudge.',
  'Please do not reply to this email. Client information is confidential.',
].join('\n');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const info = await transporter.sendMail({
  from: process.env.EMAIL_FROM || process.env.SMTP_USER,
  to,
  subject,
  text: body,
});

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query(
  `INSERT INTO email_outbox (to_email, subject, body, status, related_type, related_id, sent_at)
   VALUES ($1,$2,$3,'Sent','sample_reminder',$4,NOW())`,
  [to, subject, body, followUpId]
);
await pool.end();

console.log(JSON.stringify({ ok: true, to, subject, messageId: info.messageId }, null, 2));
console.log('\n--- BODY ---\n');
console.log(body);
