/**
 * Pluggable email delivery.
 * - console: logs only (safe default)
 * - smtp: real mail via SMTP (Gmail / workspace / any SMTP)
 * - resend: real mail via Resend HTTP API
 */

import nodemailer from 'nodemailer';

export type OutboundEmail = {
  to: string;
  subject: string;
  body: string;
};

export type EmailSendResult =
  | { ok: true; providerMessageId?: string }
  | { ok: false; error: string };

export interface EmailProvider {
  readonly name: string;
  send(mail: OutboundEmail): Promise<EmailSendResult>;
}

type MailTransporter = ReturnType<typeof nodemailer.createTransport>;

export class ConsoleEmailProvider implements EmailProvider {
  readonly name = 'console';

  async send(mail: OutboundEmail): Promise<EmailSendResult> {
    console.log(
      `[email:console] to=${mail.to} subject=${JSON.stringify(mail.subject)}`
    );
    return { ok: true, providerMessageId: `console-${Date.now()}` };
  }
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required when EMAIL_PROVIDER sends real mail`);
  }
  return value;
}

export class SmtpEmailProvider implements EmailProvider {
  readonly name = 'smtp';
  private readonly from: string;
  private readonly transporter: MailTransporter;

  constructor() {
    const host = requireEnv('SMTP_HOST');
    const port = Number(process.env.SMTP_PORT || 587);
    const user = requireEnv('SMTP_USER');
    const pass = requireEnv('SMTP_PASS');
    this.from = process.env.EMAIL_FROM?.trim() || user;

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
  }

  async send(mail: OutboundEmail): Promise<EmailSendResult> {
    try {
      const info = await this.transporter.sendMail({
        from: this.from,
        to: mail.to,
        subject: mail.subject,
        text: mail.body,
      });
      return { ok: true, providerMessageId: String(info.messageId || '') };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'SMTP send failed';
      return { ok: false, error: message };
    }
  }
}

export class ResendEmailProvider implements EmailProvider {
  readonly name = 'resend';
  private readonly apiKey: string;
  private readonly from: string;

  constructor() {
    this.apiKey = requireEnv('RESEND_API_KEY');
    this.from = requireEnv('EMAIL_FROM');
  }

  async send(mail: OutboundEmail): Promise<EmailSendResult> {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.from,
          to: [mail.to],
          subject: mail.subject,
          text: mail.body,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          error: payload.message || `Resend HTTP ${res.status}`,
        };
      }
      return { ok: true, providerMessageId: payload.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Resend send failed';
      return { ok: false, error: message };
    }
  }
}

/** Factory — default console; set EMAIL_PROVIDER=smtp|resend for real delivery. */
export function createEmailProvider(
  kind = process.env.EMAIL_PROVIDER || 'console'
): EmailProvider {
  switch ((kind || 'console').toLowerCase()) {
    case 'smtp':
      return new SmtpEmailProvider();
    case 'resend':
      return new ResendEmailProvider();
    case 'console':
      return new ConsoleEmailProvider();
    default:
      console.warn(
        `[email] Unknown EMAIL_PROVIDER="${kind}", falling back to console`
      );
      return new ConsoleEmailProvider();
  }
}

export function getEmailProviderName(): string {
  return (process.env.EMAIL_PROVIDER || 'console').toLowerCase();
}
