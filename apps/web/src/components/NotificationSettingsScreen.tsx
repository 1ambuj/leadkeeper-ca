import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { LOCKED_CHANNEL_NOTE, preferencesOf } from '@shared/domain';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

/** Preference toggles — embedded in Settings (My notifications tab). */
export const NotificationSettingsPanel: React.FC = () => {
  const { currentUser, updateNotificationPreferences } = useApp();
  const saved = preferencesOf(currentUser);
  const [emailDigest, setEmailDigest] = useState(saved.emailDigest);
  const [emailReminders, setEmailReminders] = useState(saved.emailReminders);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const next = preferencesOf(currentUser);
    setEmailDigest(next.emailDigest);
    setEmailReminders(next.emailReminders);
    setMessage('');
  }, [currentUser]);

  const save = async () => {
    await updateNotificationPreferences({ emailDigest, emailReminders });
    setMessage('Notification settings saved.');
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">My notifications</h2>
        <p className="text-sm text-muted-foreground">
          Choose which emails you receive. In-app alerts stay on for everyone.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border bg-card p-4">
        <label className="flex items-start justify-between gap-4">
          <span className="space-y-0.5">
            <Label className="text-sm font-medium">Email the morning digest</Label>
            <span className="block text-xs text-muted-foreground">
              One summary on working days at the firm digest time.
            </span>
          </span>
          <input
            type="checkbox"
            className="mt-1 size-4 accent-foreground"
            checked={emailDigest}
            onChange={(event) => setEmailDigest(event.target.checked)}
          />
        </label>

        <label className="flex items-start justify-between gap-4">
          <span className="space-y-0.5">
            <Label className="text-sm font-medium">Email reminders</Label>
            <span className="block text-xs text-muted-foreground">
              Due-today and meeting reminders (when outside quiet hours).
            </span>
          </span>
          <input
            type="checkbox"
            className="mt-1 size-4 accent-foreground"
            checked={emailReminders}
            onChange={(event) => setEmailReminders(event.target.checked)}
          />
        </label>

        <div className="flex items-start justify-between gap-4 opacity-70">
          <span className="space-y-0.5">
            <Label className="text-sm font-medium">In-app alerts</Label>
            <span className="block text-xs text-muted-foreground">{LOCKED_CHANNEL_NOTE}</span>
          </span>
          <input type="checkbox" className="mt-1 size-4" checked disabled />
        </div>

        <div className="flex items-start justify-between gap-4 opacity-70">
          <span className="space-y-0.5">
            <Label className="text-sm font-medium">Escalation emails</Label>
            <span className="block text-xs text-muted-foreground">
              These always go out, including while other emails are off.
            </span>
          </span>
          <input type="checkbox" className="mt-1 size-4" checked disabled />
        </div>
      </div>

      {message && <p className="text-xs text-emerald-700">{message}</p>}
      <Button size="sm" onClick={save}>
        Save preferences
      </Button>
    </div>
  );
};

/** @deprecated Prefer Settings → My notifications. Kept for deep-link compatibility. */
export const NotificationSettingsScreen: React.FC = () => <NotificationSettingsPanel />;
