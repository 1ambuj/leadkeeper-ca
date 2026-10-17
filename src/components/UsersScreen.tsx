import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { User, UserRole } from '../types';
import { isUserOnLeave, formatDateOnlyUTC } from '../utils/dateUtils';
import {
  Users as UsersIcon,
  UserPlus,
  Edit2,
  UserX,
  UserCheck,
  Calendar,
  Shield,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  X,
  Lock,
} from 'lucide-react';

export const UsersScreen: React.FC = () => {
  const {
    currentUser,
    users,
    leads,
    followUps,
    simulatedDate,
    addUser,
    updateUser,
    deactivateUser,
    setUserOnLeave,
    cancelUserLeave,
  } = useApp();

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [leaveModalUser, setLeaveModalUser] = useState<User | null>(null);
  const [deactivateModalUser, setDeactivateModalUser] = useState<User | null>(null);

  // Forms state
  const [userForm, setUserForm] = useState<{
    name: string;
    email: string;
    mobile: string;
    role: UserRole;
    designation: string;
  }>({
    name: '',
    email: '',
    mobile: '',
    role: 'consultant',
    designation: 'Pre-Sales Consultant',
  });

  const [leaveForm, setLeaveForm] = useState<{
    fromDate: string;
    toDate: string;
    backupUserId: string;
  }>({
    fromDate: simulatedDate,
    toDate: simulatedDate,
    backupUserId: '',
  });

  const [reassignTargetUserId, setReassignTargetUserId] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filter active users for backups / reassignment
  const activeUsers = users.filter((u) => u.active);

  // Calculate leads/followups owned by a user
  const getUserWorkload = (userId: string) => {
    const openLeadsCount = leads.filter(
      (l) => l.ownerId === userId && l.status !== 'Closed' && l.status !== 'Archived' && l.status !== 'Converted'
    ).length;
    const pendingFuCount = followUps.filter(
      (f) => f.assignedToId === userId && f.status === 'Pending'
    ).length;
    return { openLeadsCount, pendingFuCount };
  };

  if (currentUser.role !== 'admin') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center max-w-lg mx-auto shadow-xs">
        <Lock className="w-10 h-10 text-amber-500 mx-auto mb-3" />
        <h2 className="text-base font-bold text-slate-800">Admin Access Only</h2>
        <p className="text-xs text-slate-500 mt-1">
          The Users screen is restricted to Partners and Administrators of SSA &amp; Associates.
        </p>
      </div>
    );
  }

  const handleOpenAdd = () => {
    setErrorMessage(null);
    setUserForm({
      name: '',
      email: '',
      mobile: '',
      role: 'consultant',
      designation: 'Pre-Sales Consultant',
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (user: User) => {
    setErrorMessage(null);
    setUserForm({
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      designation: user.designation,
    });
    setEditingUser(user);
  };

  const handleOpenLeave = (user: User) => {
    setErrorMessage(null);
    const otherUsers = activeUsers.filter((u) => u.id !== user.id);
    const defaultBackup = otherUsers[0]?.id || '';
    setLeaveForm({
      fromDate: user.onLeaveFrom || simulatedDate,
      toDate: user.onLeaveTo || simulatedDate,
      backupUserId: user.backupUserId || defaultBackup,
    });
    setLeaveModalUser(user);
  };

  const handleOpenDeactivate = (user: User) => {
    setErrorMessage(null);
    const { openLeadsCount, pendingFuCount } = getUserWorkload(user.id);
    const otherActiveUsers = activeUsers.filter((u) => u.id !== user.id);
    setReassignTargetUserId(otherActiveUsers[0]?.id || '');
    setDeactivateModalUser(user);
  };

  // Submit Add User
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!userForm.name.trim() || !userForm.email.trim() || !userForm.mobile.trim()) {
      setErrorMessage('Name, Email, and Mobile are required fields.');
      return;
    }
    const shortName = userForm.name.trim().split(' ')[0] || userForm.name.trim();

    try {
      await addUser({
        name: userForm.name.trim(),
        shortName,
        email: userForm.email.trim(),
        mobile: userForm.mobile.trim(),
        role: userForm.role,
        designation: userForm.designation.trim() || (userForm.role === 'admin' ? 'Partner / Admin' : 'Consultant'),
        active: true,
      });
      setIsAddModalOpen(false);
      setSuccessMessage(`User "${userForm.name}" created successfully.`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to create user');
    }
  };

  // Submit Edit User
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setErrorMessage(null);

    const shortName = userForm.name.trim().split(' ')[0] || userForm.name.trim();
    const res = await updateUser(editingUser.id, {
      name: userForm.name.trim(),
      shortName,
      email: userForm.email.trim(),
      mobile: userForm.mobile.trim(),
      role: userForm.role,
      designation: userForm.designation.trim(),
    });

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to update user');
      return;
    }

    setEditingUser(null);
    setSuccessMessage(`User "${userForm.name}" updated successfully.`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  // Submit Leave
  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveModalUser) return;
    setErrorMessage(null);

    const res = await setUserOnLeave(
      leaveModalUser.id,
      leaveForm.fromDate,
      leaveForm.toDate,
      leaveForm.backupUserId
    );

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to mark on leave');
      return;
    }

    setLeaveModalUser(null);
    setSuccessMessage(`${leaveModalUser.name} marked on leave with backup coverage.`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  // Submit Deactivate
  const handleDeactivateConfirm = async () => {
    if (!deactivateModalUser) return;
    setErrorMessage(null);

    const { openLeadsCount, pendingFuCount } = getUserWorkload(deactivateModalUser.id);
    const requiresReassign = openLeadsCount > 0 || pendingFuCount > 0;

    if (requiresReassign && !reassignTargetUserId) {
      setErrorMessage('Please choose a replacement owner for existing leads and follow-ups.');
      return;
    }

    const res = await deactivateUser(
      deactivateModalUser.id,
      requiresReassign ? reassignTargetUserId : undefined
    );

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to deactivate user');
      return;
    }

    setDeactivateModalUser(null);
    setSuccessMessage(`User "${deactivateModalUser.name}" deactivated.`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleReactivate = async (user: User) => {
    const res = await updateUser(user.id, { active: true });
    if (res.success) {
      setSuccessMessage(`User "${user.name}" reactivated.`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } else {
      setErrorMessage(res.error || 'Failed to reactivate user');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <UsersIcon className="w-5 h-5 text-amber-500" />
            <span>Users &amp; Staff Directory</span>
          </h1>
          <p className="text-xs text-slate-500">
            Manage consultants, partners, leave schedules, and backup delegation (Rule GR-01 to GR-08)
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold rounded-lg text-xs shadow-xs transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4 stroke-[3]" />
          <span>Add New User</span>
        </button>
      </div>

      {/* Messages */}
      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs flex items-center gap-2 shadow-2xs animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs flex items-center gap-2 shadow-2xs animate-in fade-in">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px] font-semibold">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Role &amp; Title</th>
                <th className="py-3 px-4">Workload</th>
                <th className="py-3 px-4">Status &amp; Leave</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const onLeaveNow = isUserOnLeave(u, simulatedDate);
                const hasLeaveScheduled = u.onLeaveFrom && u.onLeaveTo;
                const backupUser = u.backupUserId ? users.find((x) => x.id === u.backupUserId) : null;
                const { openLeadsCount, pendingFuCount } = getUserWorkload(u.id);

                return (
                  <tr key={u.id} className={`hover:bg-slate-50/70 transition ${!u.active ? 'opacity-60 bg-slate-50/40' : ''}`}>
                    {/* User Profile */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs ${u.avatarColor}`}
                        >
                          {u.shortName ? u.shortName.slice(0, 2).toUpperCase() : u.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>{u.name}</span>
                            {onLeaveNow && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 rounded-full border border-amber-300">
                                On Leave
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">ID: {u.id}</span>
                        </div>
                      </div>
                    </td>

                    {/* Contact */}
                    <td className="py-3.5 px-4 text-slate-600">
                      <div>{u.email}</div>
                      <div className="text-slate-400 text-[11px] font-mono">{u.mobile}</div>
                    </td>

                    {/* Role & Designation */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            <Shield className="w-3 h-3 text-amber-700" />
                            Partner (Admin)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            Consultant
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 text-[11px] mt-0.5">{u.designation}</div>
                    </td>

                    {/* Workload */}
                    <td className="py-3.5 px-4">
                      <div className="text-slate-700 font-medium">
                        {openLeadsCount} open lead{openLeadsCount !== 1 ? 's' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {pendingFuCount} pending follow-up{pendingFuCount !== 1 ? 's' : ''}
                      </div>
                    </td>

                    {/* Status & Leave */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <div>
                          {u.active ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-300">
                              Deactivated
                            </span>
                          )}
                        </div>

                        {hasLeaveScheduled && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200 max-w-xs">
                            <div className="font-semibold flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-amber-600" />
                              <span>{u.onLeaveFrom} to {u.onLeaveTo}</span>
                            </div>
                            {backupUser && (
                              <div className="text-[10px] text-amber-900 mt-0.5">
                                Covering: <strong>{backupUser.name}</strong>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(u)}
                          className="px-2 py-1 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded text-xs font-semibold cursor-pointer transition flex items-center gap-1"
                          title="Edit User"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>

                        {u.active && (
                          <>
                            {onLeaveNow || hasLeaveScheduled ? (
                              <button
                                onClick={() => cancelUserLeave(u.id)}
                                className="px-2 py-1 text-amber-700 hover:text-amber-900 bg-amber-100 hover:bg-amber-200 rounded text-xs font-semibold cursor-pointer transition"
                                title="End Leave"
                              >
                                End Leave
                              </button>
                            ) : (
                              <button
                                onClick={() => handleOpenLeave(u)}
                                className="px-2 py-1 text-amber-800 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 rounded text-xs font-semibold cursor-pointer transition flex items-center gap-1 border border-amber-200"
                                title="Mark on Leave"
                              >
                                <Calendar className="w-3 h-3" />
                                <span>Leave</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleOpenDeactivate(u)}
                              className="px-2 py-1 text-rose-600 hover:text-rose-900 bg-rose-50 hover:bg-rose-100 rounded text-xs font-semibold cursor-pointer transition flex items-center gap-1 border border-rose-200"
                              title="Deactivate User"
                            >
                              <UserX className="w-3 h-3" />
                              <span>Deactivate</span>
                            </button>
                          </>
                        )}

                        {!u.active && (
                          <button
                            onClick={() => handleReactivate(u)}
                            className="px-2 py-1 text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded text-xs font-semibold cursor-pointer transition flex items-center gap-1 border border-emerald-200"
                            title="Reactivate User"
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>Reactivate</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* ADD USER MODAL */}
      {/* ------------------------------------------------------------------- */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold">Add New User</h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vikram Malhotra"
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="vikram@ssaca.in"
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mobile <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="9820011223"
                    value={userForm.mobile}
                    onChange={(e) => setUserForm({ ...userForm, mobile: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                  >
                    <option value="consultant">Consultant</option>
                    <option value="admin">Partner (Admin)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    placeholder="e.g. Senior Tax Consultant"
                    value={userForm.designation}
                    onChange={(e) => setUserForm({ ...userForm, designation: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs shadow-xs cursor-pointer"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* EDIT USER MODAL */}
      {/* ------------------------------------------------------------------- */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold">Edit User Details</h3>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile</label>
                  <input
                    type="tel"
                    required
                    value={userForm.mobile}
                    onChange={(e) => setUserForm({ ...userForm, mobile: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                  >
                    <option value="consultant">Consultant</option>
                    <option value="admin">Partner (Admin)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    value={userForm.designation}
                    onChange={(e) => setUserForm({ ...userForm, designation: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs shadow-xs cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* MARK ON LEAVE MODAL */}
      {/* ------------------------------------------------------------------- */}
      {leaveModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-amber-500 text-slate-950 p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                <h3 className="text-sm font-bold">Mark on Leave: {leaveModalUser.name}</h3>
              </div>
              <button
                onClick={() => setLeaveModalUser(null)}
                className="text-slate-900 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleLeaveSubmit} className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 text-[11px] leading-relaxed">
                While on leave, all follow-up reminders and overdue escalations will be dynamically routed to the selected backup user, clearly labelled <strong>&quot;Covering for {leaveModalUser.shortName || leaveModalUser.name}&quot;</strong>.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    From Date <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveForm.fromDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    To Date <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveForm.toDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Backup User (Coverage) <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={leaveForm.backupUserId}
                  onChange={(e) => setLeaveForm({ ...leaveForm, backupUserId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                >
                  <option value="">Select an active user...</option>
                  {activeUsers
                    .filter((u) => u.id !== leaveModalUser.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role === 'admin' ? 'Partner' : 'Consultant'})
                      </option>
                    ))}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLeaveModalUser(null)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs shadow-xs cursor-pointer"
                >
                  Apply Leave Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* DEACTIVATE & REASSIGNMENT MODAL */}
      {/* ------------------------------------------------------------------- */}
      {deactivateModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-rose-600 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserX className="w-5 h-5" />
                <h3 className="text-sm font-bold">Deactivate User: {deactivateModalUser.name}</h3>
              </div>
              <button
                onClick={() => setDeactivateModalUser(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {(() => {
                const { openLeadsCount, pendingFuCount } = getUserWorkload(deactivateModalUser.id);
                const hasPendingWork = openLeadsCount > 0 || pendingFuCount > 0;

                return (
                  <>
                    {hasPendingWork ? (
                      <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-amber-900 space-y-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <strong className="block font-bold">Mandatory Reassignment Required</strong>
                            <p className="text-[11px] mt-0.5">
                              {deactivateModalUser.name} currently owns{' '}
                              <strong>{openLeadsCount} open lead(s)</strong> and has{' '}
                              <strong>{pendingFuCount} pending follow-up(s)</strong>.
                              Rules mandate all workload must be reassigned before deactivation can proceed.
                            </p>
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1 mt-2">
                            Select Replacement Owner <span className="text-rose-600">*</span>
                          </label>
                          <select
                            value={reassignTargetUserId}
                            onChange={(e) => setReassignTargetUserId(e.target.value)}
                            className="w-full px-3 py-2 border border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white font-medium"
                          >
                            {activeUsers
                              .filter((u) => u.id !== deactivateModalUser.id)
                              .map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name} ({u.role === 'admin' ? 'Partner' : 'Consultant'})
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-600">
                        Are you sure you want to deactivate <strong>{deactivateModalUser.name}</strong>?
                        They do not have any open leads or pending follow-ups.
                      </p>
                    )}

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setDeactivateModalUser(null)}
                        className="px-3.5 py-2 text-slate-600 hover:text-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleDeactivateConfirm}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs shadow-xs cursor-pointer"
                      >
                        {hasPendingWork ? 'Reassign All & Deactivate' : 'Confirm Deactivation'}
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
