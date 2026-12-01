import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Lead, Priority, LeadStatus, FollowUp } from '@shared/types';
import { SERVICE_OPTIONS } from '../data/seedData';
import {
  Search,
  Filter,
  Phone,
  MessageSquare,
  AlertCircle,
  Clock,
  ShieldAlert,
  Building,
  User,
  Calendar,
  ChevronRight,
  Flame,
  CheckCircle2,
  Plus,
  UserPlus,
  CheckSquare,
  Square,
  X,
  Download,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import {
  buildClientWhatsAppMessage,
  canViewAllLeads,
  checkNoNextStep,
  buildLeadExportRows,
  canImportLeads,
} from '@shared/domain';
import { downloadTable } from '../services/spreadsheetService';
import { OnLeaveBadge, userSelectLabel } from './OnLeaveBadge';
import { PriorityLabel } from './PriorityLabel';
import { ImportLeadsModal } from './ImportLeadsModal';

interface LeadListScreenProps {
  onSelectLead: (leadId: string) => void;
  onOpenQuickAdd: () => void;
  onOpenCompleteModal: (followUp: FollowUp, lead: Lead) => void;
  onOpenScheduleModal: (lead: Lead) => void;
  /** Optional deep-link tab from dashboard drill-down. */
  initialTab?: string;
}

export const LeadListScreen: React.FC<LeadListScreenProps> = ({
  onSelectLead,
  onOpenQuickAdd,
  onOpenCompleteModal,
  onOpenScheduleModal,
  initialTab,
}) => {
  const {
    visibleLeads,
    followUps,
    currentUser,
    users,
    simulatedDate,
    settings,
    isLeadStale,
    bulkReassignLeads,
    logExport,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<string>(initialTab || 'all_open');
  const [filterOwner, setFilterOwner] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterService, setFilterService] = useState<string>('all');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // Bulk reassign state
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkTargetOwnerId, setBulkTargetOwnerId] = useState('');
  const [bulkMoveFollowUps, setBulkMoveFollowUps] = useState(false);
  const [bulkReason, setBulkReason] = useState('');
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSuccessMessage, setBulkSuccessMessage] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const canViewAll = canViewAllLeads(currentUser, settings);
  const effectiveTab = !canViewAll && activeTab === 'all_open' ? 'my_leads' : activeTab;

  const filteredLeads = useMemo(() => {
    return visibleLeads.filter((lead) => {
      // 1. Tab Preset Filters
      const pendingFu = followUps.find((f) => f.leadId === lead.id && f.status === 'Pending');
      const isClosedOrArchivedOrConverted =
        lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted';

      if (effectiveTab === 'all_open') {
        if (isClosedOrArchivedOrConverted) return false;
      } else if (effectiveTab === 'my_leads') {
        if (lead.ownerId !== currentUser.id) return false;
        if (isClosedOrArchivedOrConverted) return false;
      } else if (effectiveTab === 'overdue') {
        if (!pendingFu || pendingFu.dueDate >= simulatedDate) return false;
        if (isClosedOrArchivedOrConverted) return false;
      } else if (effectiveTab === 'hot') {
        if (lead.priority !== 'Hot') return false;
        if (isClosedOrArchivedOrConverted) return false;
      } else if (effectiveTab === 'no_next_step') {
        if (!checkNoNextStep(lead, followUps)) return false;
      } else if (effectiveTab === 'stale') {
        if (!isLeadStale(lead)) return false;
      } else if (effectiveTab === 'archived') {
        if (lead.status !== 'Archived') return false;
      } else if (effectiveTab === 'closed') {
        if (lead.status !== 'Closed') return false;
      } else if (effectiveTab === 'converted') {
        if (lead.status !== 'Converted') return false;
      }

      // 2. Dropdown Filters
      if (filterOwner !== 'all' && lead.ownerId !== filterOwner) return false;
      if (filterPriority !== 'all' && lead.priority !== filterPriority) return false;
      if (filterService !== 'all' && !lead.services.includes(filterService)) return false;

      // 3. Search Query (Name, Contact, Mobile, Last 4 digits, PAN, Email)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesName = lead.companyName.toLowerCase().includes(q);
        const matchesContact = lead.contactPerson.toLowerCase().includes(q);
        const matchesMobile = lead.mobile.includes(q);
        const matchesPan = lead.pan?.toLowerCase().includes(q);
        const matchesEmail = lead.email.toLowerCase().includes(q);
        const matchesCity = lead.city.toLowerCase().includes(q);
        if (!matchesName && !matchesContact && !matchesMobile && !matchesPan && !matchesEmail && !matchesCity) {
          return false;
        }
      }

      return true;
    });
  }, [visibleLeads, followUps, effectiveTab, filterOwner, filterPriority, filterService, searchQuery, currentUser, simulatedDate, isLeadStale]);

  const getPendingFollowUp = (leadId: string) => {
    return followUps.find((f) => f.leadId === leadId && f.status === 'Pending');
  };

  const allFilteredSelected =
    filteredLeads.length > 0 && filteredLeads.every((l) => selectedLeadIds.includes(l.id));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedLeadIds([]);
    } else {
      setSelectedLeadIds(filteredLeads.map((l) => l.id));
    }
  };

  const tabCounts = useMemo(() => {
    const open = (l: Lead) =>
      l.status !== 'Closed' && l.status !== 'Archived' && l.status !== 'Converted';
    return {
      all_open: visibleLeads.filter(open).length,
      my_leads: visibleLeads.filter((l) => l.ownerId === currentUser.id && open(l)).length,
    };
  }, [visibleLeads, currentUser.id]);

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Leads Master</h1>
          <p className="text-xs text-slate-500">
            Track prospects, ensure next steps, and convert enquiries to engagements
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => {
              const rows = buildLeadExportRows(filteredLeads, users, followUps);
              downloadTable('leads.xlsx', 'Leads', rows);
              logExport('leads', Math.max(rows.length - 1, 0));
            }}
          >
            <Download />
            Export
          </Button>
          {canImportLeads(currentUser) && (
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload />
              Import
            </Button>
          )}
          <Button onClick={onOpenQuickAdd}>
            <Plus />
            Quick Add Lead
          </Button>
        </div>
      </div>

      {importOpen && <ImportLeadsModal onClose={() => setImportOpen(false)} />}

      {/* Bulk Action Success Message */}
      {bulkSuccessMessage && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs flex items-center gap-2 shadow-2xs animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{bulkSuccessMessage}</span>
        </div>
      )}

      {/* Preset views ? shadcn Tabs (line variant) */}
      <Tabs
        value={effectiveTab}
        onValueChange={setActiveTab}
        className="gap-3"
      >
        <TabsList
          variant="line"
          className="h-auto w-full flex-wrap justify-start gap-0 overflow-x-auto rounded-none border-b border-border bg-transparent p-0"
        >
          {canViewAll && (
            <TabsTrigger value="all_open" className="px-3 py-2 text-xs">
              All Open Leads
              <Badge variant="secondary" className="ml-1 h-5 min-w-5 px-1.5 text-[10px] font-semibold">
                {tabCounts.all_open}
              </Badge>
            </TabsTrigger>
          )}
          <TabsTrigger value="my_leads" className="px-3 py-2 text-xs">
            My Leads
            <Badge variant="secondary" className="ml-1 h-5 min-w-5 px-1.5 text-[10px] font-semibold">
              {tabCounts.my_leads}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="overdue" className="px-3 py-2 text-xs">
            Overdue Follow-ups
          </TabsTrigger>
          <TabsTrigger value="no_next_step" className="px-3 py-2 text-xs text-destructive data-active:text-destructive">
            No next step
          </TabsTrigger>
          <TabsTrigger value="hot" className="px-3 py-2 text-xs">
            Hot Leads
          </TabsTrigger>
          <TabsTrigger value="stale" className="px-3 py-2 text-xs">
            Stale Leads
          </TabsTrigger>
          <TabsTrigger value="converted" className="px-3 py-2 text-xs">
            Converted Clients
          </TabsTrigger>
          <TabsTrigger value="archived" className="px-3 py-2 text-xs">
            Archived
          </TabsTrigger>
          <TabsTrigger value="closed" className="px-3 py-2 text-xs">
            Closed
          </TabsTrigger>
        </TabsList>

        <TabsContent value={effectiveTab} className="mt-0 space-y-4 outline-none">

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between gap-2.5 flex-wrap">
        {/* Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search company, contact, last 4 digits of phone (e.g. 4821), PAN..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs pl-8 pr-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>

        {/* Dropdowns */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          {/* Owner filter only visible if admin OR consultants allowed to view other leads */}
          {canViewAll && (
            <select
              value={filterOwner}
              onChange={(e) => setFilterOwner(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded bg-white text-slate-700"
            >
              <option value="all">All Owners</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {userSelectLabel(u, simulatedDate)}
                </option>
              ))}
            </select>
          )}

          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded bg-white text-slate-700"
          >
            <option value="all">All Priorities</option>
            <option value="Hot">Hot</option>
            <option value="Warm">Warm</option>
            <option value="Cold">Cold</option>
          </select>

          <select
            value={filterService}
            onChange={(e) => setFilterService(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded bg-white text-slate-700 max-w-[150px] truncate"
          >
            <option value="all">All Services</option>
            {SERVICE_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {currentUser.role === 'admin' && (
      <div className="flex items-center justify-between gap-3 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-xs">
        <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={allFilteredSelected}
            onChange={handleToggleSelectAll}
            className="rounded text-amber-600 focus:ring-amber-500"
          />
          <span>Select all in view ({filteredLeads.length})</span>
        </label>

        {selectedLeadIds.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-semibold">
              {selectedLeadIds.length} lead{selectedLeadIds.length !== 1 ? 's' : ''} selected
            </span>
            <button
              onClick={() => {
                const activeOthers = users.filter((u) => u.active);
                setBulkTargetOwnerId(activeOthers[0]?.id || '');
                setIsBulkModalOpen(true);
              }}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded text-xs transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Bulk Reassign Owner</span>
            </button>
            <button
              onClick={() => setSelectedLeadIds([])}
              className="px-2 py-1 text-slate-500 hover:text-slate-800 text-xs cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>
      )}

      {/* Leads List / Table */}
      {filteredLeads.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center">
          <Building className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-800 text-sm">No leads match your criteria</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Try adjusting your search query, clearing filters, or adding a new lead.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredLeads.map((lead) => {
            const pendingFu = getPendingFollowUp(lead.id);
            const isStale = isLeadStale(lead);
            const isOverdue = pendingFu && pendingFu.dueDate < simulatedDate;
            const isDueToday = pendingFu && pendingFu.dueDate === simulatedDate;
            const owner = users.find((u) => u.id === lead.ownerId);
            const isSelected = selectedLeadIds.includes(lead.id);

            const whatsappMessage = encodeURIComponent(
              buildClientWhatsAppMessage({
                contactPerson: lead.contactPerson,
                consultantShortName: currentUser.shortName,
                serviceHint: lead.services[0],
                purpose: pendingFu?.purpose,
              })
            );

            return (
              <div
                key={lead.id}
                className={`bg-white rounded-xl border p-4 shadow-xs transition hover:shadow-md flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  isSelected
                    ? 'ring-2 ring-amber-500 bg-amber-50/20 border-amber-300'
                    : !pendingFu && lead.status !== 'Closed' && lead.status !== 'Archived' && lead.status !== 'Converted'
                    ? 'border-red-500 bg-red-50/20'
                    : isOverdue
                    ? 'border-rose-300'
                    : 'border-slate-200'
                }`}
              >
                {/* Selection Checkbox */}
                <div className="flex items-start gap-3 flex-1 min-w-[280px]">
                  {currentUser.role === 'admin' && (
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedLeadIds((prev) => [...prev, lead.id]);
                      } else {
                        setSelectedLeadIds((prev) => prev.filter((id) => id !== lead.id));
                      }
                    }}
                    className="mt-1 rounded text-amber-600 focus:ring-amber-500 cursor-pointer shrink-0"
                  />
                  )}

                  {/* Left Block: Company Name, Contact, Services */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <button
                        onClick={() => onSelectLead(lead.id)}
                        className="font-bold text-slate-900 text-sm sm:text-base hover:text-amber-700 text-left transition cursor-pointer"
                      >
                        {lead.companyName}
                      </button>

                      {/* Priority badge */}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          lead.priority === 'Hot'
                            ? 'bg-rose-100 text-rose-700'
                            : lead.priority === 'Warm'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        <PriorityLabel priority={lead.priority} />
                      </span>

                      {/* Status badge */}
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {lead.status}
                      </span>

                      {/* Stale warning */}
                      {isStale && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          Stale lead
                        </span>
                      )}

                      {lead.status === 'Archived' && lead.archiveRevisitDate && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-900">
                          Revisit: {lead.archiveRevisitDate}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                      <span className="text-slate-700 font-medium">{lead.contactPerson}</span>
                      <span>·</span>
                      <span className="font-mono text-slate-600">{lead.mobile}</span>
                      <span>·</span>
                      <span>{lead.city}</span>
                      {lead.pan && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-slate-600">PAN: {lead.pan}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                      {lead.services.map((svc) => (
                        <span
                          key={svc}
                          className="text-[10px] px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200"
                        >
                          {svc}
                        </span>
                      ))}
                      <span className="text-[10px] text-slate-400 ml-1">
                        Source: {lead.source} {lead.referredBy ? `(${lead.referredBy})` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Middle Block: Next Action State */}
                <div className="md:w-72 bg-slate-50 rounded-lg p-2.5 border border-slate-100 text-xs">
                  {pendingFu ? (
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            isOverdue
                              ? 'bg-rose-600 text-white animate-pulse'
                              : isDueToday
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {isOverdue ? 'Overdue' : isDueToday ? 'Due Today' : `Due ${pendingFu.dueDate.slice(5)}`}
                        </span>
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                          Assigned: {users.find((u) => u.id === pendingFu.assignedToId)?.shortName}
                          <OnLeaveBadge user={users.find((u) => u.id === pendingFu.assignedToId)} date={simulatedDate} />
                        </span>
                      </div>
                      <div className="font-semibold text-slate-800 truncate" title={pendingFu.purpose}>
                        {pendingFu.type}: {pendingFu.purpose}
                      </div>
                    </div>
                  ) : lead.status === 'Closed' ? (
                    <div className="text-slate-500">
                      <span className="font-bold text-slate-700">Closed: </span>
                      {lead.closedReason || 'Client not interested'}
                    </div>
                  ) : lead.status === 'Archived' ? (
                    <div className="text-purple-900">
                      <span className="font-bold">Archived until {lead.archiveRevisitDate}: </span>
                      <span className="text-[11px] block text-purple-700 truncate">{lead.archiveReason}</span>
                    </div>
                  ) : lead.status === 'Converted' ? (
                    <div className="text-emerald-800 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Converted Client</span>
                    </div>
                  ) : (
                    /* SAFETY NET BREACH WARNING */
                    <div className="bg-red-100 border border-red-300 rounded p-2 text-red-950 font-bold flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                        <span className="text-[11px]">No next step</span>
                      </div>
                      <button
                        onClick={() => onOpenScheduleModal(lead)}
                        className="text-[10px] px-2 py-0.5 bg-red-600 text-white rounded font-bold hover:bg-red-700 cursor-pointer"
                      >
                        Fix Now
                      </button>
                    </div>
                  )}
                </div>

                {/* Right Block: Owner & Quick Actions */}
                <div className="flex items-center justify-between md:justify-end gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                  <div className="text-left md:text-right mr-2 hidden sm:block">
                    <span className="text-[10px] text-slate-400 block">Owner</span>
                    <div className="flex items-center gap-1 justify-end flex-wrap">
                      <span className="text-xs font-semibold text-slate-800">{owner?.shortName}</span>
                      <OnLeaveBadge user={owner} date={simulatedDate} />
                    </div>
                  </div>

                  {/* Call (sky) — WhatsApp (emerald) — Complete (primary) — Details */}
                  <a
                    href={`tel:+91${lead.mobile}`}
                    className="p-2 rounded-md bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200 transition"
                    title={`Call ${lead.contactPerson}`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>

                  <a
                    href={`https://wa.me/91${lead.mobile}?text=${whatsappMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-md bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition"
                    title="Send WhatsApp Message"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </a>

                  {pendingFu && (
                    <Button
                      size="sm"
                      className="h-8 gap-1 px-2.5 text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700"
                      onClick={() => onOpenCompleteModal(pendingFu, lead)}
                      title="Complete follow-up"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Complete</span>
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 px-3 text-xs font-semibold"
                    onClick={() => onSelectLead(lead.id)}
                  >
                    <span>Details</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </TabsContent>
      </Tabs>

      {/* ------------------------------------------------------------- */}
      {/* BULK REASSIGN MODAL */}
      {/* ------------------------------------------------------------- */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold">Bulk Reassign ({selectedLeadIds.length} Leads)</h3>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!bulkTargetOwnerId) return;
                setBulkError(null);
                const res = await bulkReassignLeads(selectedLeadIds, bulkTargetOwnerId, bulkReason, bulkMoveFollowUps);
                if (!res.success) {
                  setBulkError(res.error || 'Could not reassign those leads.');
                  return;
                }
                setIsBulkModalOpen(false);
                const newOwner = users.find((u) => u.id === bulkTargetOwnerId);
                setBulkSuccessMessage(
                  `${selectedLeadIds.length} leads successfully reassigned to ${newOwner?.name || 'new owner'}.`
                );
                setSelectedLeadIds([]);
                setBulkReason('');
                setTimeout(() => setBulkSuccessMessage(null), 4000);
              }}
              className="p-5 space-y-4 text-xs"
            >
              <p className="text-slate-600">
                Confirm transfer of <strong>{selectedLeadIds.length} selected lead(s)</strong> to the new owner.
              </p>
              {bulkError && (
                <p className="text-rose-700 bg-rose-50 border border-rose-200 rounded p-2">{bulkError}</p>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Choose New Owner <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={bulkTargetOwnerId}
                  onChange={(e) => setBulkTargetOwnerId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white font-medium"
                >
                  <option value="">Select an active user...</option>
                  {users
                    .filter((u) => u.active)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {userSelectLabel(u, simulatedDate, u.role === 'admin' ? ' (Admin)' : ' (Consultant)')}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reason <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                  placeholder="Why are these leads moving?"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none resize-none"
                />
              </div>

              <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkMoveFollowUps}
                    onChange={(e) => setBulkMoveFollowUps(e.target.checked)}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="font-semibold text-slate-800 block">
                      Also transfer pending follow-ups to new owner
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Reassigns existing scheduled next steps to the new consultant.
                    </span>
                  </div>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="px-3.5 py-2 text-slate-600 hover:text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs shadow-xs cursor-pointer"
                >
                  Confirm Reassignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
