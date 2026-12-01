import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Priority, LeadSource, FollowUpType } from '@shared/types';
import { SERVICE_OPTIONS } from '../data/seedData';
import {
  X,
  Plus,
  AlertTriangle,
  Building,
  User,
  Phone,
  Mail,
  Calendar,
  Clock,
  Sparkles,
  ExternalLink,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { canCreateLead, rupeesStringToPaise } from '@shared/domain';
import { NonWorkingDayPrompt } from './NonWorkingDayPrompt';
import { userSelectLabel } from './OnLeaveBadge';
import { PriorityLabel } from './PriorityLabel';

interface QuickAddLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectLead: (leadId: string) => void;
}

export const QuickAddLeadModal: React.FC<QuickAddLeadModalProps> = ({
  isOpen,
  onClose,
  onSelectLead,
}) => {
  const {
    currentUser,
    users,
    leads,
    simulatedDate,
    settings,
    addLead,
    findDuplicates,
  } = useApp();

  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [pan, setPan] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [source, setSource] = useState<LeadSource>('Referral');
  const [referredBy, setReferredBy] = useState('');
  const [services, setServices] = useState<string[]>(['GST Return & Audit']);
  const [priority, setPriority] = useState<Priority>('Hot');
  const [ownerId, setOwnerId] = useState<string>(currentUser.id);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [estimatedFeeRupees, setEstimatedFeeRupees] = useState('');
  const [expectedCloseDate, setExpectedCloseDate] = useState('');
  const [statutoryDeadline, setStatutoryDeadline] = useState('');

  // Mandatory Next Follow-Up State
  const [followUpType, setFollowUpType] = useState<FollowUpType>('Call');
  const [followUpPurpose, setFollowUpPurpose] = useState('Initial consultation call on service requirements');
  const [followUpDate, setFollowUpDate] = useState(() => {
    // Default tomorrow
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [followUpTime, setFollowUpTime] = useState('11:00');
  const [followUpAssigneeId, setFollowUpAssigneeId] = useState(currentUser.id);

  // Duplicate Override state
  const [duplicateReason, setDuplicateReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Quick Date Chips calculation helper
  const getDateFromDays = (days: number) => {
    const d = new Date(simulatedDate);
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  };

  const quickChips = [
    { label: 'Tomorrow', days: 1 },
    { label: '3 Days', days: 3 },
    { label: '1 Week', days: 7 },
    { label: '10 Days', days: 10 },
    { label: '1 Month', days: 30 },
  ];

  // Live duplicate detection
  const duplicates = useMemo(() => {
    if (!mobile && !email && !pan) return [];
    return findDuplicates(mobile, email, pan);
  }, [mobile, email, pan, findDuplicates]);

  if (!isOpen) return null;

  const handleToggleService = (service: string) => {
    if (services.includes(service)) {
      if (services.length > 1) {
        setServices(services.filter((s) => s !== service));
      }
    } else {
      setServices([...services, service]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const validation = canCreateLead({
      companyName,
      contactPerson: contactPerson.trim() || companyName.trim(),
      mobile,
      email,
      pan,
      city,
      followUpDate,
      followUpPurpose,
      duplicateOverrideReason: duplicateReason,
      existingLeads: leads,
    });

    if (!validation.isValid) {
      setErrorMsg(validation.error || 'Validation failed.');
      return;
    }

    let estimatedFeePaise: number | null = null;
    if (estimatedFeeRupees.trim()) {
      const paise = rupeesStringToPaise(estimatedFeeRupees);
      if (paise === null) {
        setErrorMsg('Estimated fee must be a valid rupee amount (e.g. 25000 or 1234.56).');
        return;
      }
      estimatedFeePaise = paise;
    }

    const res = await addLead({
      companyName,
      contactPerson: contactPerson.trim() || companyName.trim(),
      mobile: validation.cleanMobile,
      email: email.trim(),
      pan: pan.trim(),
      city,
      source,
      referredBy: source === 'Referral' ? referredBy : undefined,
      services,
      priority,
      ownerId,
      followUpDate,
      followUpTime,
      followUpType,
      followUpPurpose,
      followUpAssigneeId,
      duplicateOverrideReason: duplicateReason.trim() || undefined,
      estimatedFeePaise,
      expectedCloseDate: expectedCloseDate || null,
      statutoryDeadline: statutoryDeadline || null,
    });

    if (res.success && res.leadId) {
      onClose();
      onSelectLead(res.leadId);
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-amber-500 text-slate-950 flex items-center justify-center font-black text-sm">
              +
            </div>
            <div>
              <h2 className="font-bold text-base leading-tight">Quick Add New Lead</h2>
              <p className="text-[11px] text-slate-400">Target: Under 30 seconds entry for SSA consultants</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 max-h-[80vh] overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-300 text-rose-800 text-xs p-3 rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* DUPLICATE WARNING BANNER */}
          {duplicates.length > 0 && (
            <div className="bg-amber-50 border-2 border-amber-500 rounded-lg p-3 text-amber-950 text-xs">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-bold">Duplicate Warning Detected!</div>
                  <div className="text-[11px] text-amber-800 mt-0.5">
                    Found existing lead: <strong>{duplicates[0].companyName}</strong> (Contact: {duplicates[0].contactPerson}, Mobile: {duplicates[0].mobile}).
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectLead(duplicates[0].id);
                      }}
                      className="inline-flex items-center gap-1 font-bold text-amber-900 underline hover:text-amber-950 cursor-pointer"
                    >
                      <span>Open Existing Lead</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="mt-2 pt-2 border-t border-amber-200">
                    <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                      Override &amp; Create Anyway Reason (Mandatory):
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Separate sister concern / new entity with same promoter"
                      value={duplicateReason}
                      onChange={(e) => setDuplicateReason(e.target.value)}
                      className="w-full text-xs p-1.5 border border-amber-300 rounded bg-white text-slate-900"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 1: Client & Contact Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company / Entity Name *
              </label>
              <div className="relative">
                <Building className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Apex Biotech Pvt Ltd"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Person *
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Mr. Rajesh Singhal"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mobile Number (10 digits) *
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="98XXXXXXXX"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-amber-500 focus:outline-none font-mono"
                />
              </div>
              <span className="text-[10px] text-slate-500">
                {mobile.length === 10 ? '? Valid Indian 10-digit format' : `${mobile.length}/10 digits`}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address (Optional)
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="email"
                  placeholder="contact@company.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PAN (Optional - Format: AAAAA9999A)
              </label>
              <input
                type="text"
                maxLength={10}
                placeholder="ABCDE1234F"
                value={pan}
                onChange={(e) => setPan(e.target.value.toUpperCase())}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md uppercase font-mono focus:ring-1 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                City / Location
              </label>
              <input
                type="text"
                placeholder="Mumbai / Delhi / Bengaluru"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Source & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as LeadSource)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-amber-500 focus:outline-none"
              >
                {settings.leadSources
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
              </select>
              {source === 'Referral' && (
                <input
                  type="text"
                  placeholder="Referred by who?"
                  value={referredBy}
                  onChange={(e) => setReferredBy(e.target.value)}
                  className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded mt-1.5 focus:ring-1 focus:ring-amber-500"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => setPriority('Hot')}
                  className={`py-1.5 text-xs font-bold rounded cursor-pointer transition ${
                    priority === 'Hot'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <PriorityLabel priority="Hot" />
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('Warm')}
                  className={`py-1.5 text-xs font-bold rounded cursor-pointer transition ${
                    priority === 'Warm'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <PriorityLabel priority="Warm" />
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('Cold')}
                  className={`py-1.5 text-xs font-bold rounded cursor-pointer transition ${
                    priority === 'Cold'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <PriorityLabel priority="Cold" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lead Owner</label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                disabled={currentUser.role !== 'admin'}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-amber-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              >
                {users
                  .filter((u) => u.active)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {userSelectLabel(u, simulatedDate, ` (${u.shortName})`)}
                    </option>
                  ))}
              </select>
              {currentUser.role !== 'admin' && (
                <span className="text-[10px] text-slate-400">Owner defaults to you</span>
              )}
            </div>
          </div>

          {/* Services Interested Chips */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Services Required (Select at least 1)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_OPTIONS.map((service) => {
                const isSelected = services.includes(service);
                return (
                  <button
                    key={service}
                    type="button"
                    onClick={() => handleToggleService(service)}
                    className={`text-xs px-2.5 py-1 rounded-md border transition cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 border-amber-400 text-amber-900 font-bold'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {isSelected ? '? ' : '+ '}
                    {service}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional pipeline fields — collapsed by default for speed */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMoreDetails((v) => !v)}
              className="w-full flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 cursor-pointer"
            >
              {showMoreDetails ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              )}
              More details
              <span className="font-normal text-slate-400">(fee, close date, statutory deadline)</span>
            </button>
            {showMoreDetails && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 border-t border-slate-200">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Estimated fee (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 25000 or 1234.56"
                    value={estimatedFeeRupees}
                    onChange={(e) => setEstimatedFeeRupees(e.target.value)}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Expected close date
                  </label>
                  <input
                    type="date"
                    value={expectedCloseDate}
                    onChange={(e) => setExpectedCloseDate(e.target.value)}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Statutory deadline
                  </label>
                  <input
                    type="date"
                    value={statutoryDeadline}
                    onChange={(e) => setStatutoryDeadline(e.target.value)}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* MANDATORY NEXT FOLLOW-UP BLOCK (RULE GR-01) */}
          <div className="bg-amber-50/70 border-2 border-amber-400 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-700" />
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm">
                  Mandatory next follow-up
                </h3>
              </div>
              <span className="text-[10px] bg-amber-200 text-amber-900 font-black px-2 py-0.5 rounded uppercase">
                Required to Save
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              No open lead can be saved without an active follow-up. This ensures no client is ever forgotten!
            </p>

            {/* Quick Pick Date Chips */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Quick Date Picker:
              </label>
              <div className="flex flex-wrap gap-1.5">
                {quickChips.map((chip) => {
                  const targetD = getDateFromDays(chip.days);
                  const isSelected = followUpDate === targetD;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setFollowUpDate(targetD)}
                      className={`text-xs px-2.5 py-1 rounded-md font-medium border transition cursor-pointer ${
                        isSelected
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-100'
                      }`}
                    >
                      {chip.label} ({targetD.slice(5)})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date, Time, Type, Purpose */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Follow-up Date *
                </label>
                <input
                  type="date"
                  required
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Time
                </label>
                <input
                  type="time"
                  value={followUpTime}
                  onChange={(e) => setFollowUpTime(e.target.value)}
                  className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Follow-up Type
                </label>
                <select
                  value={followUpType}
                  onChange={(e) => setFollowUpType(e.target.value as FollowUpType)}
                  className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
                >
                  <option value="Call">Call</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Meeting">Meeting (In Person)</option>
                  <option value="Email">Email</option>
                  <option value="Send proposal">Send Proposal</option>
                  <option value="Collect documents">Collect Documents</option>
                </select>
              </div>
            </div>

            <NonWorkingDayPrompt
              selectedDate={followUpDate}
              workingDays={settings.workingDays}
              holidays={settings.holidays}
              onDateChange={setFollowUpDate}
            />

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Follow-up Purpose / Next Step *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Call to discuss GST turnover and audit requirements"
                value={followUpPurpose}
                onChange={(e) => setFollowUpPurpose(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Assign Follow-up To (Can be another consultant; Lead ownership stays unchanged)
              </label>
              <select
                value={followUpAssigneeId}
                onChange={(e) => setFollowUpAssigneeId(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-amber-500"
              >
                {users
                  .filter((u) => u.active)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {userSelectLabel(
                        u,
                        simulatedDate,
                        ` (${u.shortName})${u.id === ownerId ? ' (Lead Owner)' : ''}`
                      )}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Form Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold rounded-lg text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Save Lead &amp; Schedule Follow-up</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
