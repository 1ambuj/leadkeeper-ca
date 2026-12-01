import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { EmailOutboxRecord, EmailStatus } from '@shared/types';

const STATUSES: Array<EmailStatus | 'all'> = ['all', 'Queued', 'Sent', 'Failed'];

export const EmailOutboxScreen: React.FC = () => {
  const { emailOutbox, users, currentUser } = useApp();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<EmailStatus | 'all'>('all');
  const [userId, setUserId] = useState('all');
  const [selected, setSelected] = useState<EmailOutboxRecord | null>(null);

  const rows = useMemo(() => {
    const text = query.trim().toLowerCase();
    return emailOutbox.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      if (userId !== 'all' && row.userId !== userId) return false;
      if (!text) return true;
      return `${row.to} ${row.subject} ${row.body}`.toLowerCase().includes(text);
    });
  }, [emailOutbox, query, status, userId]);

  if (currentUser.role !== 'admin') {
    return <p className="text-sm text-slate-600">Only an Admin can open the email outbox.</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Email outbox</h1>
        <p className="text-xs text-slate-500">Queued messages only. This screen does not send, edit, or delete them.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search to, subject, or body"
          className="min-w-56 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
        />
        <select value={status} onChange={(event) => setStatus(event.target.value as EmailStatus | 'all')} className="rounded-md border border-slate-200 px-2 py-1.5 text-xs">
          {STATUSES.map((item) => <option key={item} value={item}>{item === 'all' ? 'All statuses' : item}</option>)}
        </select>
        <select value={userId} onChange={(event) => setUserId(event.target.value)} className="rounded-md border border-slate-200 px-2 py-1.5 text-xs">
          <option value="all">All users</option>
          {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
        </select>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="overflow-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="px-2 py-2">When</th>
                <th className="px-2 py-2">To</th>
                <th className="px-2 py-2">Subject</th>
                <th className="px-2 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelected(row)}
                  className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                >
                  <td className="px-2 py-2">{row.createdAt.slice(0, 16).replace('T', ' ')}</td>
                  <td className="px-2 py-2">{row.to}</td>
                  <td className="px-2 py-2">{row.subject}</td>
                  <td className="px-2 py-2">{row.status}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={4} className="px-2 py-6 text-center text-slate-500">No emails match.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
          {selected ? (
            <div className="space-y-2">
              <p><span className="font-semibold">To:</span> {selected.to}</p>
              <p><span className="font-semibold">Subject:</span> {selected.subject}</p>
              <p><span className="font-semibold">Status:</span> {selected.status}</p>
              <p><span className="font-semibold">Linked record:</span> {selected.relatedType} · {selected.relatedId}</p>
              <pre className="whitespace-pre-wrap rounded-md bg-slate-50 p-2">{selected.body}</pre>
            </div>
          ) : (
            <p className="text-slate-500">Select a row to read it.</p>
          )}
        </div>
      </div>
    </div>
  );
};
