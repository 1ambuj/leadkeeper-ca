import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Notification } from '@shared/types';
import {
  X,
  Bell,
  CheckCircle,
  AlertTriangle,
  Clock,
  ShieldAlert,
  Calendar,
  ExternalLink,
  CheckCheck,
} from 'lucide-react';
import { formatIST } from '@shared/utils/dateUtils';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectLead: (leadId: string) => void;
  onOpenToday?: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  onSelectLead,
  onOpenToday,
}) => {
  const {
    notifications,
    currentUser,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearNotification,
    settings,
  } = useApp();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  if (!isOpen) return null;

  // Filter notifications for the current user (admin sees all notifications or their own)
  const userNotifications = notifications.filter((n) => {
    if (currentUser.role === 'admin') return true;
    return n.userId === currentUser.id;
  });

  const displayedNotifications = userNotifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    return true;
  });

  const unreadCount = userNotifications.filter((n) => !n.read).length;

  const handleNotificationClick = (n: Notification) => {
    markNotificationAsRead(n.id);
    if (n.type === 'morning_digest' || n.leadId === 'today') {
      onOpenToday?.();
    } else {
      onSelectLead(n.leadId);
    }
    onClose();
  };

  const getSeverityIcon = (type: Notification['type']) => {
    switch (type) {
      case 'overdue_7d_admin':
      case 'no_next_step':
        return <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />;
      case 'overdue_3d_owner':
      case 'overdue_1d':
      case 'revisit_reached':
      case 'stale_lead':
        return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />;
      default:
        return <Clock className="w-4 h-4 text-blue-600 shrink-0" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-bold text-base leading-tight">Notifications &amp; Reminders</h2>
              <p className="text-[11px] text-slate-400">
                {unreadCount} unread reminder{unreadCount === 1 ? '' : 's'} for {currentUser.shortName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                filter === 'all'
                  ? 'bg-white shadow-2xs font-bold text-slate-900 border border-slate-200'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              All ({userNotifications.length})
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                filter === 'unread'
                  ? 'bg-white shadow-2xs font-bold text-slate-900 border border-slate-200'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllNotificationsAsRead}
              className="text-amber-700 hover:text-amber-900 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all as read</span>
            </button>
          )}
        </div>

        {/* Notifications list */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100 p-2">
          {displayedNotifications.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-60" />
              <p className="font-semibold text-slate-700">All caught up!</p>
              <p className="text-slate-400 mt-0.5">No notifications matching your filter.</p>
            </div>
          ) : (
            displayedNotifications.map((notif) => (
              <div
                key={notif.id}
                className={`p-3 rounded-lg transition flex items-start gap-3 cursor-pointer ${
                  !notif.read ? 'bg-amber-50/40 hover:bg-amber-50' : 'hover:bg-slate-50'
                }`}
                onClick={() => handleNotificationClick(notif)}
              >
                <div className="mt-0.5">{getSeverityIcon(notif.type)}</div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span
                      className={`text-xs font-bold truncate flex items-center gap-1.5 ${
                        notif.severity === 'urgent'
                          ? 'text-rose-900'
                          : notif.severity === 'warning'
                          ? 'text-amber-950'
                          : 'text-slate-900'
                      }`}
                    >
                      <span>{notif.title}</span>
                      {notif.title.includes('Covering for') && (
                        <span className="text-[9px] bg-amber-200 text-amber-950 px-1.5 py-0.2 rounded font-bold">
                          Covering
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {formatIST(notif.createdAt, { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                    {notif.message}
                  </p>

                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-amber-800 flex items-center gap-1">
                      <span>View lead: {notif.leadName}</span>
                      <ExternalLink className="w-3 h-3" />
                    </span>

                    {!notif.read && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 text-center">
          <p className="text-[11px] text-slate-500">
            Escalation rules: daily reminder to assignee · {settings.escalationDays.ownerEscalationDays}d overdue to lead owner · {settings.escalationDays.adminEscalationDays}d overdue to administrators and partners
          </p>
        </div>
      </div>
    </div>
  );
};
