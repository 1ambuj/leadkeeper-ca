import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Search, Filter, ShieldCheck, Clock, User } from 'lucide-react';
import { formatIST } from '@shared/utils/dateUtils';

interface AuditLogScreenProps {
  onSelectLead: (leadId: string) => void;
}

export const AuditLogScreen: React.FC<AuditLogScreenProps> = ({ onSelectLead }) => {
  const { activityLogs, users } = useApp();

  const [search, setSearch] = useState('');
  const [filterUser, setFilterUser] = useState('all');

  const filteredLogs = useMemo(() => {
    return activityLogs.filter((log) => {
      if (filterUser !== 'all' && log.userId !== filterUser) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesLead = log.leadName.toLowerCase().includes(q);
        const matchesAction = log.action.toLowerCase().includes(q);
        const matchesDetails = log.details.toLowerCase().includes(q);
        const matchesUser = log.userName.toLowerCase().includes(q);
        if (!matchesLead && !matchesAction && !matchesDetails && !matchesUser) return false;
      }
      return true;
    });
  }, [activityLogs, filterUser, search]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600" />
            <span>Firm-Wide Audit Trail (Rule GR-04)</span>
          </h1>
          <p className="text-xs text-slate-500">
            Immutable log of all lead creations, follow-up outcomes, reassignments, and status transitions
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between gap-2.5 flex-wrap text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search audit trail by client, action, or details..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-500 font-medium">Logged By:</span>
          <select
            value={filterUser}
            onChange={(e) => setFilterUser(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded bg-white text-slate-700"
          >
            <option value="all">All Consultants &amp; Admins</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="p-3">Timestamp (IST)</th>
                <th className="p-3">User</th>
                <th className="p-3">Client / Lead</th>
                <th className="p-3">Action</th>
                <th className="p-3">Details &amp; Audit Values</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-normal">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">
                    No audit records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition">
                    <td className="p-3 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                      {formatIST(log.timestamp)}
                    </td>
                    <td className="p-3 font-semibold text-slate-800 whitespace-nowrap">
                      {log.userName}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <button
                        onClick={() => onSelectLead(log.leadId)}
                        className="font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer text-left"
                      >
                        {log.leadName}
                      </button>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3 text-slate-700 max-w-md">
                      <div>{log.details}</div>
                      {log.oldValue && log.newValue && (
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                          Change: <span className="line-through">{log.oldValue}</span> ?{' '}
                          <span className="font-bold text-slate-800">{log.newValue}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
