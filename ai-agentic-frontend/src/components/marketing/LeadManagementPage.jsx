import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import {
  Users, Bell, TrendingUp, Phone, Mail, Share2, Globe, Calendar,
  MessageSquare, Clock, AlertCircle, Flame, Thermometer, Snowflake,
  Plus, Search, Tag, Layers, Edit3, Trash2, X, CheckCircle, RefreshCw,
  LayoutList, Kanban, UserCheck, Building2, Upload, Download,
  Send, Sparkles, ExternalLink, Copy
} from 'lucide-react';
import {
  listLeads,
  createLead,
  updateLead,
  deleteLead,
  addLeadInteractionApi,
  listLeadCategories,
  createLeadCategory,
  deleteLeadCategory,
  listLeadChannels,
  createLeadChannel,
  deleteLeadChannel,
  importLeadsCsv,
  generateLinkedInLeadDraft,
  copyTextToClipboard,
} from '../../services/apiClient';
import { PaginationBar } from './PaginationBar';

const PIPELINE_STAGES = [
  { id: 'INITIAL_CONTACT', label: 'Initial Contact', color: '#6366f1' },
  { id: 'QUALIFICATION', label: 'Qualification', color: '#8b5cf6' },
  { id: 'DEMO_SCHEDULED', label: 'Demo Scheduled', color: '#f59e0b' },
  { id: 'PROPOSAL_SENT', label: 'Proposal Sent', color: '#06b6d4' },
  { id: 'NEGOTIATION', label: 'Negotiation', color: '#f97316' },
  { id: 'WON', label: 'Won', color: '#22c55e' },
  { id: 'LOST', label: 'Lost', color: '#64748b' },
];

const STATUS_CONFIG = {
  HOT: { icon: Flame, color: '#ef4444', bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.3)', label: 'HOT' },
  WARM: { icon: Thermometer, color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', label: 'WARM' },
  COLD: { icon: Snowflake, color: '#6366f1', bg: 'rgba(99,102,241,0.1)', border: 'rgba(99,102,241,0.3)', label: 'COLD' },
};

const COLOR_SWATCHES = ['#2563EB', '#7C3AED', '#0D9488', '#DC2626', '#D97706', '#059669', '#DB2777', '#4F46E5'];

const INTERACTION_ICONS = {
  Email: Mail,
  Call: Phone,
  WhatsApp: MessageSquare,
  LinkedIn: Share2,
  Meeting: Users,
  Note: Globe,
};

const getLeadIntent = (lead, mode = 'REAL_ESTATE') => {
  const txt = `${lead?.designation || ''} ${lead?.interest || ''}`.toUpperCase();
  if (mode === 'K12_AR_VR' || mode === true) {
    if (txt.includes('PARTNER') || txt.includes('CHAIN') || txt.includes('RFP') || txt.includes('TENDER')) return 'PARTNER';
    if (txt.includes('SCHOOL') || txt.includes('PRINCIPAL') || txt.includes('AR_VR') || txt.includes('STEM')) return 'SCHOOL';
    return '';
  }
  if (mode === 'O2I_DRONE') {
    if (txt.includes('TENDER') || txt.includes('RFP') || txt.includes('PROCUREMENT') || txt.includes('PARTNER')) return 'TENDER';
    if (txt.includes('ENTERPRISE') || txt.includes('SURVEILLANCE') || txt.includes('INSPECTION') || txt.includes('LIDAR') || txt.includes('AGRI') || txt.includes('UAV') || txt.includes('DRONE')) return 'ENTERPRISE';
    return '';
  }
  if (/\b(BUY|BUYER|INVEST)\b/.test(txt) || txt.includes('BUY SEEKER')) return 'BUY';
  if (/\b(RENT|RENTER|RENTAL|LEASE)\b/.test(txt) || txt.includes('RENT SEEKER')) return 'RENT';
  const fallback = `${lead?.notes || ''} ${lead?.categoryName || ''}`.toUpperCase();
  if (fallback.includes('BUY SEEKER') || fallback.includes('TO BUY')) return 'BUY';
  if (fallback.includes('RENT SEEKER') || fallback.includes('TO RENT')) return 'RENT';
  return '';
};

const EMPTY_FORM = {
  name: '',
  company: '',
  designation: '',
  email: '',
  phone: '',
  linkedinUrl: '',
  categoryId: '',
  interest: '',
  referenceChannelId: '',
  referrerName: '',
  status: 'WARM',
  pipeline: 'INITIAL_CONTACT',
  score: 70,
  value: '',
  nextFollowUp: '',
  assignedTo: '',
  notes: '',
};

export const LeadManagementPage = () => {
  const authUser = useSelector((s) => s.auth.user);
  const scraperMode = authUser?.tenantSlug === 'k12-ar-vr'
    ? 'K12_AR_VR'
    : (authUser?.tenantSlug === 'o2i-drone' ? 'O2I_DRONE' : 'REAL_ESTATE');
  const isK12Mode = scraperMode === 'K12_AR_VR';
  const isDroneMode = scraperMode === 'O2I_DRONE';
  const [leads, setLeads] = useState([]);
  const [categories, setCategories] = useState([]);
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [noticeErr, setNoticeErr] = useState('');

  // Filters & View
  const [viewMode, setViewMode] = useState('TABLE'); // 'TABLE' | 'KANBAN'
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterChannel, setFilterChannel] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterIntent, setFilterIntent] = useState('ALL'); // 'ALL' | 'BUY' | 'RENT'
  const [sortBy, setSortBy] = useState('NEWEST'); // 'NEWEST' | 'BUY_FIRST' | 'RENT_FIRST' | 'HOT_FIRST' | 'SCORE_DESC'
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Detail & Notifications
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [logType, setLogType] = useState('Call');
  const [logNote, setLogNote] = useState('');
  const [loggingNote, setLoggingNote] = useState(false);

  // Quick LinkedIn DM Drawer Helper
  const [liDraft, setLiDraft] = useState(null);
  const [liStep, setLiStep] = useState('dmMessage');
  const [generatingLiDraft, setGeneratingLiDraft] = useState(false);

  // Add/Edit Lead Modal
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [editingLeadId, setEditingLeadId] = useState(null);
  const [leadForm, setLeadForm] = useState(EMPTY_FORM);
  const [savingLead, setSavingLead] = useState(false);
  const [inlineNewCat, setInlineNewCat] = useState('');
  const [showInlineCat, setShowInlineCat] = useState(false);
  const [inlineNewChan, setInlineNewChan] = useState('');
  const [showInlineChan, setShowInlineChan] = useState(false);

  // Manage Categories & Channels Modal
  const [isTaxModalOpen, setIsTaxModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#2563EB');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newChanName, setNewChanName] = useState('');
  const [newChanColor, setNewChanColor] = useState('#7C3AED');
  const [newChanDesc, setNewChanDesc] = useState('');
  const [savingTax, setSavingTax] = useState(false);

  // Bulk CSV Import Modal
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvDefaultCatId, setCsvDefaultCatId] = useState('');
  const [csvDefaultChanId, setCsvDefaultChanId] = useState('');
  const [csvDefaultStatus, setCsvDefaultStatus] = useState('WARM');
  const [csvDefaultPipeline, setCsvDefaultPipeline] = useState('INITIAL_CONTACT');
  const [csvDefaultAssignedTo, setCsvDefaultAssignedTo] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const csvInputRef = useRef(null);

  const showToast = (msg, isError = false) => {
    if (isError) {
      setNoticeErr(msg);
      setTimeout(() => setNoticeErr(''), 4500);
    } else {
      setNotice(msg);
      setTimeout(() => setNotice(''), 4000);
    }
  };

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [cats, chans, leadRows] = await Promise.all([
        listLeadCategories(),
        listLeadChannels(),
        listLeads(),
      ]);
      setCategories(Array.isArray(cats) ? cats : []);
      setChannels(Array.isArray(chans) ? chans : []);
      setLeads(Array.isArray(leadRows) ? leadRows : []);
    } catch (err) {
      showToast(err.message || 'Could not load lead data', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const categoryMap = useMemo(() => {
    const m = {};
    categories.forEach(c => { m[c.id] = c; });
    return m;
  }, [categories]);

  const channelMap = useMemo(() => {
    const m = {};
    channels.forEach(c => { m[c.id] = c; });
    return m;
  }, [channels]);

  const buyCount = useMemo(() => leads.filter(l => getLeadIntent(l, scraperMode) === 'BUY').length, [leads, scraperMode]);
  const rentCount = useMemo(() => leads.filter(l => getLeadIntent(l, scraperMode) === 'RENT').length, [leads, scraperMode]);
  const schoolCount = useMemo(() => leads.filter(l => getLeadIntent(l, scraperMode) === 'SCHOOL').length, [leads, scraperMode]);
  const partnerCount = useMemo(() => leads.filter(l => getLeadIntent(l, scraperMode) === 'PARTNER').length, [leads, scraperMode]);
  const enterpriseCount = useMemo(() => leads.filter(l => getLeadIntent(l, scraperMode) === 'ENTERPRISE').length, [leads, scraperMode]);
  const tenderCount = useMemo(() => leads.filter(l => getLeadIntent(l, scraperMode) === 'TENDER').length, [leads, scraperMode]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = leads.filter(l => {
      if (filterStatus !== 'ALL' && l.status !== filterStatus) return false;
      if (filterIntent !== 'ALL' && getLeadIntent(l, scraperMode) !== filterIntent) return false;
      if (filterCategory !== 'ALL' && l.categoryId !== filterCategory && l.categoryName !== filterCategory) return false;
      if (filterChannel !== 'ALL' && l.referenceChannelId !== filterChannel && l.referenceChannelName !== filterChannel) return false;
      if (q) {
        const hay = [
          l.name, l.company, l.designation, l.email, l.phone,
          l.categoryName, l.interest, l.referenceChannelName, l.referrerName, l.assignedTo, l.notes,
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'NEWEST') return list;

    const statusRank = { HOT: 0, WARM: 1, COLD: 2 };
    const intentRankBuy = { BUY: 0, RENT: 1, '': 2 };
    const intentRankRent = { RENT: 0, BUY: 1, '': 2 };
    const intentRankSchool = { SCHOOL: 0, PARTNER: 1, '': 2 };
    const intentRankPartner = { PARTNER: 0, SCHOOL: 1, '': 2 };
    const intentRankEnterprise = { ENTERPRISE: 0, TENDER: 1, '': 2 };
    const intentRankTender = { TENDER: 0, ENTERPRISE: 1, '': 2 };

    return [...list].sort((a, b) => {
      if (sortBy === 'BUY_FIRST') {
        const diff = (intentRankBuy[getLeadIntent(a, scraperMode)] ?? 2) - (intentRankBuy[getLeadIntent(b, scraperMode)] ?? 2);
        if (diff !== 0) return diff;
      } else if (sortBy === 'RENT_FIRST') {
        const diff = (intentRankRent[getLeadIntent(a, scraperMode)] ?? 2) - (intentRankRent[getLeadIntent(b, scraperMode)] ?? 2);
        if (diff !== 0) return diff;
      } else if (sortBy === 'SCHOOL_FIRST') {
        const diff = (intentRankSchool[getLeadIntent(a, scraperMode)] ?? 2) - (intentRankSchool[getLeadIntent(b, scraperMode)] ?? 2);
        if (diff !== 0) return diff;
      } else if (sortBy === 'PARTNER_FIRST') {
        const diff = (intentRankPartner[getLeadIntent(a, scraperMode)] ?? 2) - (intentRankPartner[getLeadIntent(b, scraperMode)] ?? 2);
        if (diff !== 0) return diff;
      } else if (sortBy === 'ENTERPRISE_FIRST') {
        const diff = (intentRankEnterprise[getLeadIntent(a, scraperMode)] ?? 2) - (intentRankEnterprise[getLeadIntent(b, scraperMode)] ?? 2);
        if (diff !== 0) return diff;
      } else if (sortBy === 'TENDER_FIRST') {
        const diff = (intentRankTender[getLeadIntent(a, scraperMode)] ?? 2) - (intentRankTender[getLeadIntent(b, scraperMode)] ?? 2);
        if (diff !== 0) return diff;
      } else if (sortBy === 'HOT_FIRST') {
        const sDiff = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
        if (sDiff !== 0) return sDiff;
      }
      return (b.score ?? 0) - (a.score ?? 0);
    });
  }, [leads, filterStatus, filterIntent, filterCategory, filterChannel, searchQuery, sortBy, scraperMode]);

  useEffect(() => {
    setPage(1);
  }, [filterStatus, filterIntent, filterCategory, filterChannel, searchQuery, sortBy, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLeads = useMemo(
    () => filteredLeads.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredLeads, safePage, pageSize]
  );

  const selectedLead = useMemo(
    () => leads.find(l => l.id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  const dueLeads = useMemo(() => leads.filter(l => l.notificationDue), [leads]);

  const pipelineKanban = useMemo(
    () => PIPELINE_STAGES.map(stage => ({
      ...stage,
      leads: filteredLeads.filter(l => l.pipeline === stage.id),
    })),
    [filteredLeads]
  );

  // Open Add/Edit Modal
  const openCreateLead = () => {
    setEditingLeadId(null);
    setLeadForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id || '',
      referenceChannelId: channels[0]?.id || '',
    });
    setShowInlineCat(false);
    setShowInlineChan(false);
    setIsLeadModalOpen(true);
  };

  const openEditLead = (lead) => {
    setEditingLeadId(lead.id);
    setLeadForm({
      name: lead.name || '',
      company: lead.company || '',
      designation: lead.designation || '',
      email: lead.email || '',
      phone: lead.phone || '',
      linkedinUrl: lead.linkedinUrl || '',
      categoryId: lead.categoryId || '',
      interest: lead.interest || '',
      referenceChannelId: lead.referenceChannelId || '',
      referrerName: lead.referrerName || '',
      status: lead.status || 'WARM',
      pipeline: lead.pipeline || 'INITIAL_CONTACT',
      score: lead.score ?? 70,
      value: lead.value || '',
      nextFollowUp: lead.nextFollowUp || '',
      assignedTo: lead.assignedTo || '',
      notes: lead.notes || '',
    });
    setShowInlineCat(false);
    setShowInlineChan(false);
    setIsLeadModalOpen(true);
  };

  const handleSaveLead = async (e) => {
    e.preventDefault();
    if (!leadForm.name.trim()) {
      showToast('Lead name is required.', true);
      return;
    }
    setSavingLead(true);
    try {
      const cat = categoryMap[leadForm.categoryId];
      const chan = channelMap[leadForm.referenceChannelId];
      const payload = {
        ...leadForm,
        name: leadForm.name.trim(),
        categoryName: cat ? cat.name : '',
        referenceChannelName: chan ? chan.name : '',
        score: Number(leadForm.score) || 60,
      };
      if (editingLeadId) {
        const updated = await updateLead(editingLeadId, payload);
        setLeads(prev => prev.map(l => (l.id === editingLeadId ? updated : l)));
        showToast(`Updated lead "${updated.name}".`);
      } else {
        const created = await createLead(payload);
        setLeads(prev => [created, ...prev]);
        setSelectedLeadId(created.id);
        showToast(`Added lead "${created.name}".`);
      }
      setIsLeadModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Could not save lead', true);
    } finally {
      setSavingLead(false);
    }
  };

  const handleQuickUpdateLead = async (leadId, patch) => {
    try {
      const updated = await updateLead(leadId, patch);
      setLeads(prev => prev.map(l => (l.id === leadId ? updated : l)));
    } catch (err) {
      showToast(err.message || 'Failed to update lead', true);
    }
  };

  const handleDeleteLead = async (lead) => {
    if (!window.confirm(`Delete lead "${lead.name}"?`)) return;
    try {
      await deleteLead(lead.id);
      setLeads(prev => prev.filter(l => l.id !== lead.id));
      if (selectedLeadId === lead.id) setSelectedLeadId(null);
      showToast(`Deleted lead "${lead.name}".`);
    } catch (err) {
      showToast(err.message || 'Failed to delete lead', true);
    }
  };

  const handleLogInteraction = async () => {
    if (!logNote.trim() || !selectedLeadId) return;
    setLoggingNote(true);
    try {
      const added = await addLeadInteractionApi(selectedLeadId, { type: logType, note: logNote.trim() });
      setLeads(prev => prev.map(l => (
        l.id === selectedLeadId
          ? { ...l, interactions: [added, ...(l.interactions || [])] }
          : l
      )));
      setLogNote('');
      showToast('Interaction logged.');
    } catch (err) {
      showToast(err.message || 'Failed to log interaction', true);
    } finally {
      setLoggingNote(false);
    }
  };

  // Create Category (from Manager Modal or Inline inside Lead Form)
  const handleCreateCategory = async (name, color = '#2563EB', description = '', selectInForm = false) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSavingTax(true);
    try {
      const created = await createLeadCategory({ name: trimmed, color, description });
      setCategories(prev => [...prev, created]);
      if (selectInForm) {
        setLeadForm(prev => ({ ...prev, categoryId: created.id }));
        setInlineNewCat('');
        setShowInlineCat(false);
      } else {
        setNewCatName('');
        setNewCatDesc('');
      }
      showToast(`Category "${created.name}" created.`);
    } catch (err) {
      showToast(err.message || 'Could not create category', true);
    } finally {
      setSavingTax(false);
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"? Existing leads keep their history.`)) return;
    try {
      await deleteLeadCategory(cat.id);
      setCategories(prev => prev.filter(c => c.id !== cat.id));
      if (filterCategory === cat.id) setFilterCategory('ALL');
      showToast(`Deleted category "${cat.name}".`);
    } catch (err) {
      showToast(err.message || 'Could not delete category', true);
    }
  };

  // Create Reference Channel
  const handleCreateChannel = async (name, color = '#7C3AED', description = '', selectInForm = false) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSavingTax(true);
    try {
      const created = await createLeadChannel({ name: trimmed, color, description });
      setChannels(prev => [...prev, created]);
      if (selectInForm) {
        setLeadForm(prev => ({ ...prev, referenceChannelId: created.id }));
        setInlineNewChan('');
        setShowInlineChan(false);
      } else {
        setNewChanName('');
        setNewChanDesc('');
      }
      showToast(`Reference channel "${created.name}" created.`);
    } catch (err) {
      showToast(err.message || 'Could not create reference channel', true);
    } finally {
      setSavingTax(false);
    }
  };

  const handleDeleteChannel = async (chan) => {
    if (!window.confirm(`Delete reference channel "${chan.name}"?`)) return;
    try {
      await deleteLeadChannel(chan.id);
      setChannels(prev => prev.filter(c => c.id !== chan.id));
      if (filterChannel === chan.id) setFilterChannel('ALL');
      showToast(`Deleted reference channel "${chan.name}".`);
    } catch (err) {
      showToast(err.message || 'Could not delete channel', true);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'Name,Company,Designation,Email,Phone,LinkedIn URL,Interest,Reference Channel,Referrer,Status,Pipeline,Deal Value,Follow-Up Date,Assigned To,Notes',
      'Dr. Rajesh Sharma,Apollo Emergency Care,Director,rajesh@apollo.example,+91 9811100001,https://www.linkedin.com/in/rajesh-sharma,Mobile ICU Command Van,Medical,Dr. Mehta,HOT,DEMO_SCHEDULED,"₹45,00,000",2026-12-20,Sales Team,Mobile ICU command unit requirement',
      'Anil Kapoor,Apex Defense Training,Head of Ops,anil@apex.example,+91 9811100002,https://www.linkedin.com/in/anil-kapoor,Tactical Driving Simulator,Affiliate Marketing (References),Partner Rahul,WARM,QUALIFICATION,"₹18,00,000",2026-12-22,Hemant,Looking for driver & tactical simulator',
      'Priya Nair,SkyGrid Infrastructure,VP Surveys,priya@skygrid.example,+91 9811100003,https://www.linkedin.com/in/priya-nair,Surveillance UAV Fleet,Online Marketing,LinkedIn Ad,HOT,PROPOSAL_SENT,"₹12,50,000",2026-12-18,Sales Team,Inspection drone fleet inquiry',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leads_import_template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleImportCsvSubmit = async (e) => {
    e.preventDefault();
    if (!csvDefaultCatId) {
      showToast('Please select a Target Category first.', true);
      return;
    }
    if (!csvFile) {
      showToast('Please select a CSV file to import.', true);
      return;
    }
    setImportingCsv(true);
    try {
      const res = await importLeadsCsv({
        file: csvFile,
        defaultCategoryId: csvDefaultCatId,
        defaultReferenceChannelId: csvDefaultChanId || undefined,
        defaultStatus: csvDefaultStatus,
        defaultPipeline: csvDefaultPipeline,
        defaultAssignedTo: csvDefaultAssignedTo.trim() || undefined,
      });
      await fetchAll();
      const targetCatName = categoryMap[csvDefaultCatId]?.name || 'selected category';
      setFilterCategory(csvDefaultCatId);
      setIsCsvModalOpen(false);
      setCsvFile(null);
      if (csvInputRef.current) csvInputRef.current.value = '';
      showToast(
        `Imported ${res.importedCount || 0} leads into "${targetCatName}"${res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''}.`
      );
    } catch (err) {
      showToast(err.message || 'CSV import failed', true);
    } finally {
      setImportingCsv(false);
    }
  };

  return (
    <div>
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="page-title-block">
          <div className="page-tag">Marketing · Lead Intelligence</div>
          <h2>Lead Management</h2>
          <p>
            Manage leads across product categories and reference channels, track pipeline stages, and log every follow-up.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-solid btn-sm"
            style={{ background: 'var(--brand-primary, #2563eb)', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={openCreateLead}
          >
            <Plus size={14} /> Add Lead
          </button>
          <button
            className="btn btn-ghost btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6, borderColor: 'rgba(13, 148, 136, 0.4)', color: '#0d9488' }}
            onClick={() => {
              setCsvFile(null);
              setCsvDefaultCatId(filterCategory !== 'ALL' ? filterCategory : (categories[0]?.id || ''));
              setCsvDefaultChanId(filterChannel !== 'ALL' ? filterChannel : '');
              setIsCsvModalOpen(true);
            }}
          >
            <Upload size={13} /> Import CSV
          </button>
          <button
            className="btn btn-ghost btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => setIsTaxModalOpen(true)}
          >
            <Tag size={13} /> Categories &amp; Channels
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={fetchAll}
            disabled={loading}
            title="Refresh"
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setShowNotifPanel(v => !v)}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Bell size={13} />
            Follow-Ups
            {dueLeads.length > 0 && (
              <span style={{ background: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 10 }}>
                {dueLeads.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {notice && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', color: '#16a34a', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle size={14} /> {notice}
        </div>
      )}
      {noticeErr && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#dc2626', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={14} /> {noticeErr}
        </div>
      )}

      {/* KPI Cards */}
      <div className="stats-grid cols-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-label">Total Leads</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{leads.length}</div>
          <div className="stat-desc">{filteredLeads.length} matching current filter</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{ color: '#ef4444' }}>HOT Leads</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#ef4444' }}>{leads.filter(l => l.status === 'HOT').length}</div>
          <div className="stat-desc">High-priority deals</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{ color: '#f59e0b' }}>Follow-Ups Due</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#f59e0b' }}>{dueLeads.length}</div>
          <div className="stat-desc">Scheduled today or overdue</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{ color: '#22c55e' }}>Won Deals</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#22c55e' }}>{leads.filter(l => l.pipeline === 'WON').length}</div>
          <div className="stat-desc">{categories.length} categories · {channels.length} channels</div>
        </div>
      </div>

      {/* Category & Reference Channel Filter Strip */}
      <div className="card" style={{ padding: '14px 16px', marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Categories Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 92 }}>
            <Layers size={12} /> Category:
          </span>
          <button
            className={`btn btn-xs ${filterCategory === 'ALL' ? 'btn-solid' : 'btn-ghost'}`}
            style={{ borderRadius: 14, padding: '4px 10px' }}
            onClick={() => setFilterCategory('ALL')}
          >
            All Categories ({leads.length})
          </button>
          {categories.map(cat => {
            const count = leads.filter(l => l.categoryId === cat.id || l.categoryName === cat.name).length;
            const active = filterCategory === cat.id;
            return (
              <button
                key={cat.id}
                className="btn btn-xs"
                style={{
                  borderRadius: 14,
                  padding: '4px 10px',
                  background: active ? cat.color : `${cat.color}14`,
                  color: active ? '#fff' : cat.color,
                  border: `1px solid ${cat.color}40`,
                  fontWeight: 600,
                }}
                onClick={() => setFilterCategory(active ? 'ALL' : cat.id)}
              >
                {cat.name} ({count})
              </button>
            );
          })}
          <button
            className="btn btn-xs btn-ghost"
            style={{ borderRadius: 14, color: 'var(--brand-primary, #2563eb)', border: '1px dashed var(--border-default)' }}
            onClick={() => setIsTaxModalOpen(true)}
          >
            + Add Category
          </button>
          {filterCategory !== 'ALL' && (
            <button
              className="btn btn-xs btn-solid"
              style={{ borderRadius: 14, background: '#0d9488', color: '#fff', marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              onClick={() => {
                setCsvFile(null);
                setCsvDefaultCatId(filterCategory);
                setCsvDefaultChanId(filterChannel !== 'ALL' ? filterChannel : '');
                setIsCsvModalOpen(true);
              }}
            >
              <Upload size={11} /> Upload CSV into {categoryMap[filterCategory]?.name || 'Category'}
            </button>
          )}
        </div>

        {/* Reference Channel + Search + Status + View Toggle Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 92 }}>
              <Share2 size={12} /> Reference:
            </span>
            <button
              className={`btn btn-xs ${filterChannel === 'ALL' ? 'btn-solid' : 'btn-ghost'}`}
              style={{ borderRadius: 14, padding: '4px 10px' }}
              onClick={() => setFilterChannel('ALL')}
            >
              All Channels
            </button>
            {channels.map(ch => {
              const count = leads.filter(l => l.referenceChannelId === ch.id || l.referenceChannelName === ch.name).length;
              const active = filterChannel === ch.id;
              return (
                <button
                  key={ch.id}
                  className="btn btn-xs"
                  style={{
                    borderRadius: 14,
                    padding: '4px 10px',
                    background: active ? ch.color : `${ch.color}14`,
                    color: active ? '#fff' : ch.color,
                    border: `1px solid ${ch.color}40`,
                    fontWeight: 600,
                  }}
                  onClick={() => setFilterChannel(active ? 'ALL' : ch.id)}
                >
                  {ch.name} ({count})
                </button>
              );
            })}
            <button
              className="btn btn-xs btn-ghost"
              style={{ borderRadius: 14, color: '#7c3aed', border: '1px dashed var(--border-default)' }}
              onClick={() => setIsTaxModalOpen(true)}
            >
              + Add Channel
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                className="input"
                style={{ paddingLeft: 28, height: 30, fontSize: 12, width: 200 }}
                placeholder="Search lead, company, referrer..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 4 }}>
              {(isK12Mode
                ? [
                    { id: 'ALL', label: 'All Segments', bg: '#0f172a' },
                    { id: 'SCHOOL', label: `Schools (${schoolCount})`, bg: '#16a34a' },
                    { id: 'PARTNER', label: `Chains / RFPs (${partnerCount})`, bg: '#7c3aed' },
                  ]
                : isDroneMode
                ? [
                    { id: 'ALL', label: 'All Segments', bg: '#0f172a' },
                    { id: 'ENTERPRISE', label: `Buyers (${enterpriseCount})`, bg: '#16a34a' },
                    { id: 'TENDER', label: `Tenders / RFPs (${tenderCount})`, bg: '#7c3aed' },
                  ]
                : [
                    { id: 'ALL', label: 'All Intent', bg: '#0f172a' },
                    { id: 'BUY', label: `Buy (${buyCount})`, bg: '#16a34a' },
                    { id: 'RENT', label: `Rent (${rentCount})`, bg: '#7c3aed' },
                  ]
              ).map(opt => (
                <button
                  key={opt.id}
                  className={`btn btn-xs ${filterIntent === opt.id ? 'btn-solid' : 'btn-ghost'}`}
                  style={filterIntent === opt.id ? { background: opt.bg, color: '#fff', border: 'none' } : undefined}
                  onClick={() => setFilterIntent(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              className="input"
              style={{ height: 30, fontSize: 12, padding: '2px 8px', width: 155 }}
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              title="Sort leads"
            >
              <option value="NEWEST">Sort: Newest</option>
              {isK12Mode ? (
                <>
                  <option value="SCHOOL_FIRST">Sort: Schools First</option>
                  <option value="PARTNER_FIRST">Sort: Chains / RFPs First</option>
                </>
              ) : isDroneMode ? (
                <>
                  <option value="ENTERPRISE_FIRST">Sort: Buyers First</option>
                  <option value="TENDER_FIRST">Sort: Tenders / RFPs First</option>
                </>
              ) : (
                <>
                  <option value="BUY_FIRST">Sort: Buy First</option>
                  <option value="RENT_FIRST">Sort: Rent First</option>
                </>
              )}
              <option value="HOT_FIRST">Sort: HOT First</option>
              <option value="SCORE_DESC">Sort: Score High-Low</option>
            </select>

            <div style={{ display: 'flex', gap: 4 }}>
              {['ALL', 'HOT', 'WARM', 'COLD'].map(s => (
                <button
                  key={s}
                  className={`btn btn-xs ${filterStatus === s ? 'btn-solid' : 'btn-ghost'}`}
                  onClick={() => setFilterStatus(s)}
                >
                  {s}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', background: 'var(--bg-hover)', borderRadius: 6, padding: 2, border: '1px solid var(--border-subtle)' }}>
              <button
                className={`btn btn-xs ${viewMode === 'TABLE' ? 'btn-solid' : 'btn-ghost'}`}
                onClick={() => setViewMode('TABLE')}
                title="Table View"
              >
                <LayoutList size={12} /> Table
              </button>
              <button
                className={`btn btn-xs ${viewMode === 'KANBAN' ? 'btn-solid' : 'btn-ghost'}`}
                onClick={() => setViewMode('KANBAN')}
                title="Pipeline Board"
              >
                <Kanban size={12} /> Pipeline
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content: Table/Kanban (full-width; detail opens in fixed viewport drawer) */}
      <div style={{ display: 'block' }}>
        {viewMode === 'TABLE' ? (
          <div className="card" style={{ padding: 0 }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title"><Users size={14} /> Leads Directory</div>
              <span className="badge">{filteredLeads.length} showing</span>
            </div>

            {loading ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>Loading leads...</div>
            ) : filteredLeads.length === 0 ? (
              <div style={{ padding: 44, textAlign: 'center' }}>
                <Users size={30} color="var(--text-muted)" style={{ margin: '0 auto 10px' }} />
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>No Leads Found</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 14 }}>
                  {leads.length === 0
                    ? 'Click "Add Lead" to create your first lead and organize it by category and reference channel.'
                    : 'Try clearing your category, channel, or search filters.'}
                </div>
                {leads.length === 0 && (
                  <button className="btn btn-solid btn-sm" style={{ background: 'var(--brand-primary, #2563eb)', color: '#fff' }} onClick={openCreateLead}>
                    <Plus size={13} /> Add First Lead
                  </button>
                )}
              </div>
            ) : (
              <>
              <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Lead / Organization</th>
                      <th>Category</th>
                      <th>Interest</th>
                      <th>Reference Channel</th>
                      <th>Status</th>
                      <th>Pipeline Stage</th>
                      <th>Value</th>
                      <th>Follow-Up</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedLeads.map(lead => {
                      const sc = STATUS_CONFIG[lead.status] || STATUS_CONFIG.WARM;
                      const catObj = categoryMap[lead.categoryId];
                      const chanObj = channelMap[lead.referenceChannelId];
                      const catColor = catObj?.color || '#2563EB';
                      const chanColor = chanObj?.color || '#7C3AED';
                      const isSelected = selectedLeadId === lead.id;

                      return (
                        <tr
                          key={lead.id}
                          onClick={() => setSelectedLeadId(isSelected ? null : lead.id)}
                          style={{
                            cursor: 'pointer',
                            background: isSelected ? 'rgba(37, 99, 235, 0.06)' : undefined,
                          }}
                        >
                          <td>
                            <div style={{ fontWeight: 700, fontSize: 13 }}>{lead.name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {lead.company || '—'}{lead.designation ? ` · ${lead.designation}` : ''}
                            </div>
                          </td>
                          <td>
                            {lead.categoryName ? (
                              <span style={{
                                fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 12,
                                background: `${catColor}18`, color: catColor, border: `1px solid ${catColor}35`,
                                display: 'inline-block', whiteSpace: 'nowrap'
                              }}>
                                {lead.categoryName}
                              </span>
                            ) : <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>—</span>}
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              {getLeadIntent(lead, scraperMode) && (
                                <span style={{
                                  fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 10,
                                  background: ['BUY', 'SCHOOL', 'ENTERPRISE'].includes(getLeadIntent(lead, scraperMode)) ? 'rgba(22,163,74,0.14)' : 'rgba(124,58,237,0.12)',
                                  color: ['BUY', 'SCHOOL', 'ENTERPRISE'].includes(getLeadIntent(lead, scraperMode)) ? '#15803d' : '#7c3aed',
                                }}>
                                  {getLeadIntent(lead, scraperMode)}
                                </span>
                              )}
                              {lead.interest ? (
                                <span style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 500 }}>
                                  {lead.interest}
                                </span>
                              ) : (!getLeadIntent(lead, scraperMode) && <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>—</span>)}
                            </div>
                          </td>
                          <td>
                            {lead.referenceChannelName ? (
                              <div>
                                <span style={{
                                  fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 12,
                                  background: `${chanColor}18`, color: chanColor, border: `1px solid ${chanColor}35`,
                                  display: 'inline-block', whiteSpace: 'nowrap'
                                }}>
                                  {lead.referenceChannelName}
                                </span>
                                {lead.referrerName && (
                                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                                    Ref: {lead.referrerName}
                                  </div>
                                )}
                              </div>
                            ) : <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>—</span>}
                          </td>
                          <td>
                            <span style={{ fontSize: 10, fontWeight: 700, background: sc.bg, color: sc.color, border: `1px solid ${sc.border}`, borderRadius: 6, padding: '2px 7px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <sc.icon size={9} /> {sc.label}
                            </span>
                          </td>
                          <td onClick={e => e.stopPropagation()}>
                            <select
                              className="input"
                              style={{ padding: '4px 8px', fontSize: 11.5, height: 28, minWidth: 130 }}
                              value={lead.pipeline}
                              onChange={e => handleQuickUpdateLead(lead.id, { pipeline: e.target.value })}
                            >
                              {PIPELINE_STAGES.map(st => (
                                <option key={st.id} value={st.id}>{st.label}</option>
                              ))}
                            </select>
                          </td>
                          <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12, fontWeight: 600 }}>
                            {lead.value || '—'}
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5 }}>
                              {lead.notificationDue && <AlertCircle size={11} color="#f59e0b" />}
                              <span style={{ color: lead.notificationDue ? '#f59e0b' : 'var(--text-secondary)' }}>
                                {lead.nextFollowUp || '—'}
                              </span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                            <button className="btn btn-ghost btn-xs" onClick={() => openEditLead(lead)} title="Edit Lead">
                              <Edit3 size={12} />
                            </button>
                            <button className="btn btn-ghost btn-xs" style={{ color: '#dc2626' }} onClick={() => handleDeleteLead(lead)} title="Delete Lead">
                              <Trash2 size={12} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={safePage}
                pageSize={pageSize}
                totalItems={filteredLeads.length}
                onPageChange={setPage}
                onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
                pageSizeOptions={[15, 25, 50, 100]}
                itemLabel="leads"
              />
            </>
            )}
          </div>
        ) : (
          /* Kanban Pipeline Board */
          <div className="card">
            <div className="card-header">
              <div className="card-title"><TrendingUp size={14} /> Pipeline Board</div>
              <span className="badge">{filteredLeads.length} leads</span>
            </div>
            <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 8 }}>
              {pipelineKanban.map(stage => (
                <div key={stage.id} style={{ minWidth: 210, flex: '0 0 210px', background: 'var(--bg-hover)', borderRadius: 10, padding: 10, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4, color: stage.color, marginBottom: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>{stage.label}</span>
                    <span style={{ background: stage.color + '20', color: stage.color, borderRadius: 10, padding: '1px 7px', fontSize: 10 }}>
                      {stage.leads.length}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {stage.leads.map(lead => {
                      const sc = STATUS_CONFIG[lead.status] || STATUS_CONFIG.WARM;
                      const catColor = categoryMap[lead.categoryId]?.color || '#2563EB';
                      const chanColor = channelMap[lead.referenceChannelId]?.color || '#7C3AED';
                      return (
                        <div
                          key={lead.id}
                          onClick={() => setSelectedLeadId(lead.id)}
                          style={{
                            background: 'var(--bg-elevated)',
                            border: `1px solid ${selectedLeadId === lead.id ? stage.color : 'var(--border-default)'}`,
                            borderRadius: 8, padding: '10px 12px', cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 2 }}>{lead.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>{lead.company || 'No company'}</div>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
                            {getLeadIntent(lead, scraperMode) && (
                              <span style={{
                                fontSize: 9.5, fontWeight: 800, padding: '1px 6px', borderRadius: 10,
                                background: ['BUY', 'SCHOOL', 'ENTERPRISE'].includes(getLeadIntent(lead, scraperMode)) ? 'rgba(22,163,74,0.14)' : 'rgba(124,58,237,0.12)',
                                color: ['BUY', 'SCHOOL', 'ENTERPRISE'].includes(getLeadIntent(lead, scraperMode)) ? '#15803d' : '#7c3aed',
                              }}>
                                {getLeadIntent(lead, scraperMode)}
                              </span>
                            )}
                            {lead.categoryName && (
                              <span style={{ fontSize: 9.5, fontWeight: 600, padding: '1px 6px', borderRadius: 10, background: `${catColor}18`, color: catColor }}>
                                {lead.categoryName}
                              </span>
                            )}
                            {lead.interest && (
                              <span style={{ fontSize: 9.5, fontWeight: 600, padding: '1px 6px', borderRadius: 10, background: 'rgba(14,165,233,0.12)', color: '#0284c7' }}>
                                {lead.interest}
                              </span>
                            )}
                            {lead.referenceChannelName && (
                              <span style={{ fontSize: 9.5, fontWeight: 600, padding: '1px 6px', borderRadius: 10, background: `${chanColor}18`, color: chanColor }}>
                                {lead.referenceChannelName}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 9.5, fontWeight: 700, background: sc.bg, color: sc.color, border: `1px solid ${sc.border}`, borderRadius: 6, padding: '1px 5px' }}>
                              {sc.label}
                            </span>
                            <span style={{ fontSize: 11, fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-secondary)' }}>
                              {lead.value || ''}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {stage.leads.length === 0 && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: '14px 6px' }}>
                        No leads
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Lead Detail Drawer (fixed to viewport so clicking any scrolled row shows contact immediately) */}
        {selectedLead && (
          <div
            style={{
              position: 'fixed',
              top: 'calc(var(--header-height, 56px) + 12px)',
              right: 20,
              bottom: 16,
              width: 420,
              maxWidth: 'calc(100vw - 32px)',
              overflowY: 'auto',
              zIndex: 450,
              background: 'var(--bg-base)',
              border: '1px solid var(--border-default)',
              borderRadius: 12,
              padding: 14,
              boxShadow: 'var(--shadow-modal, 0 20px 48px rgba(0,0,0,0.38))',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 2 }}>{selectedLead.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Building2 size={12} />
                    {selectedLead.company || 'Independent'}{selectedLead.designation ? ` · ${selectedLead.designation}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button className="btn btn-ghost btn-xs" onClick={() => openEditLead(selectedLead)} title="Edit Lead">
                    <Edit3 size={12} />
                  </button>
                  <button className="btn btn-ghost btn-xs" style={{ color: '#dc2626' }} onClick={() => handleDeleteLead(selectedLead)} title="Delete Lead">
                    <Trash2 size={12} />
                  </button>
                  <button className="btn btn-ghost btn-xs" onClick={() => setSelectedLeadId(null)}>
                    <X size={13} />
                  </button>
                </div>
              </div>

              {/* Category & Reference Channel Badges */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                {selectedLead.categoryName && (
                  <span className="badge" style={{ fontSize: 11, background: `${categoryMap[selectedLead.categoryId]?.color || '#2563EB'}18`, color: categoryMap[selectedLead.categoryId]?.color || '#2563EB' }}>
                    Category: {selectedLead.categoryName}
                  </span>
                )}
                {selectedLead.interest && (
                  <span className="badge" style={{ fontSize: 11, background: 'rgba(14,165,233,0.12)', color: '#0284c7' }}>
                    Interest: {selectedLead.interest}
                  </span>
                )}
                {selectedLead.referenceChannelName && (
                  <span className="badge" style={{ fontSize: 11, background: `${channelMap[selectedLead.referenceChannelId]?.color || '#7C3AED'}18`, color: channelMap[selectedLead.referenceChannelId]?.color || '#7C3AED' }}>
                    Channel: {selectedLead.referenceChannelName}
                  </span>
                )}
              </div>

              {selectedLead.referrerName && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <UserCheck size={12} color="#d97706" />
                  <span><strong>Reference Partner:</strong> {selectedLead.referrerName}</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12, fontSize: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', minWidth: 0, wordBreak: 'break-all' }}>
                  <Mail size={11} style={{ flexShrink: 0 }} />
                  {selectedLead.email ? (
                    <a href={`mailto:${selectedLead.email}`} style={{ color: 'inherit', textDecoration: 'underline' }}>
                      {selectedLead.email}
                    </a>
                  ) : 'No email'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', minWidth: 0 }}>
                  <Phone size={11} style={{ flexShrink: 0 }} />
                  {selectedLead.phone ? (
                    <a href={`tel:${selectedLead.phone}`} style={{ color: 'inherit', textDecoration: 'underline' }}>
                      {selectedLead.phone}
                    </a>
                  ) : 'No phone'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
                  <Calendar size={11} style={{ flexShrink: 0 }} /> Follow-up: {selectedLead.nextFollowUp || 'Not set'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
                  <Users size={11} style={{ flexShrink: 0 }} /> Owner: {selectedLead.assignedTo || 'Unassigned'}
                </div>
              </div>

              {/* Quick LinkedIn DM Launch Bar */}
              <div style={{ padding: '9px 11px', borderRadius: 8, background: 'rgba(10,102,194,0.06)', border: '1px solid rgba(10,102,194,0.22)', marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 11.5, color: '#0a66c2', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Send size={12} /> LinkedIn Outreach
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      style={{ color: '#0a66c2', fontSize: 11 }}
                      onClick={() => {
                        const raw = (selectedLead.linkedinUrl || '').trim();
                        const url = raw
                          ? (raw.startsWith('http') ? raw : `https://${raw}`)
                          : `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${selectedLead.name} ${selectedLead.company || ''}`.trim())}`;
                        window.open(url, '_blank', 'noopener,noreferrer');
                      }}
                    >
                      <ExternalLink size={11} /> {selectedLead.linkedinUrl ? 'Open Profile' : 'Find on LinkedIn'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-solid btn-xs"
                      style={{ background: '#0a66c2', color: '#fff', fontSize: 11 }}
                      disabled={generatingLiDraft}
                      onClick={async () => {
                        setGeneratingLiDraft(true);
                        try {
                          const draft = await generateLinkedInLeadDraft(selectedLead.id);
                          setLiDraft(draft);
                          setLiStep('dmMessage');
                        } catch (err) {
                          showToast(err.message || 'Could not generate LinkedIn draft', true);
                        } finally {
                          setGeneratingLiDraft(false);
                        }
                      }}
                    >
                      <Sparkles size={11} /> {generatingLiDraft ? 'Drafting...' : 'AI LinkedIn DM'}
                    </button>
                  </div>
                </div>

                {liDraft && liDraft.leadId === selectedLead.id && (
                  <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {[
                        { k: 'connectionNote', l: 'Connect Note' },
                        { k: 'dmMessage', l: 'DM #1' },
                        { k: 'followUpMessage', l: 'Follow-Up' },
                      ].map(t => (
                        <button
                          key={t.k}
                          type="button"
                          className={`btn btn-xs ${liStep === t.k ? 'btn-solid' : 'btn-ghost'}`}
                          style={{ fontSize: 10.5 }}
                          onClick={() => setLiStep(t.k)}
                        >
                          {t.l}
                        </button>
                      ))}
                    </div>
                    <textarea
                      className="input"
                      style={{ minHeight: 74, fontSize: 11.5 }}
                      value={liDraft[liStep] || ''}
                      onChange={e => setLiDraft(p => ({ ...p, [liStep]: e.target.value }))}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-solid btn-xs"
                        style={{ background: '#0a66c2', color: '#fff', fontSize: 11 }}
                        onClick={async () => {
                          const txt = liDraft[liStep] || '';
                          const copied = await copyTextToClipboard(txt);
                          const raw = (selectedLead.linkedinUrl || '').trim();
                          const url = raw
                            ? (raw.startsWith('http') ? raw : `https://${raw}`)
                            : `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${selectedLead.name} ${selectedLead.company || ''}`.trim())}`;
                          window.open(url, '_blank', 'noopener,noreferrer');
                          showToast(
                            copied
                              ? 'DM copied! Paste (Ctrl+V) & send on LinkedIn, then click Log DM Sent.'
                              : 'LinkedIn opened — copy the text above manually, send, then click Log DM Sent.',
                            !copied
                          );
                        }}
                      >
                        <Copy size={11} /> Copy & Open
                      </button>
                      <button
                        type="button"
                        className="btn btn-solid btn-xs"
                        style={{ background: '#0d9488', color: '#fff', fontSize: 11 }}
                        onClick={async () => {
                          const txt = (liDraft[liStep] || '').trim();
                          if (!txt) return;
                          const added = await addLeadInteractionApi(selectedLead.id, {
                            type: 'LinkedIn',
                            note: `[LinkedIn ${liStep}] ${txt.slice(0, 260)}`,
                          });
                          setLeads(prev => prev.map(l => (
                            l.id === selectedLead.id
                              ? { ...l, interactions: [added, ...(l.interactions || [])] }
                              : l
                          )));
                          setLiDraft(null);
                          showToast('LinkedIn DM logged to Interaction History!');
                        }}
                      >
                        <CheckCircle size={11} /> Log DM Sent
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {selectedLead.notes && (
                <div style={{ padding: '10px 12px', background: 'var(--bg-hover)', borderRadius: 7, fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.5, border: '1px solid var(--border-subtle)' }}>
                  {selectedLead.notes}
                </div>
              )}

              {/* Quick Status & Pipeline Controls */}
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                {['HOT', 'WARM', 'COLD'].map(s => {
                  const sc = STATUS_CONFIG[s];
                  return (
                    <button
                      key={s}
                      className="btn btn-xs"
                      style={{ background: selectedLead.status === s ? sc.bg : 'transparent', color: sc.color, border: `1px solid ${sc.border}`, fontWeight: 700 }}
                      onClick={() => handleQuickUpdateLead(selectedLead.id, { status: s })}
                    >
                      <sc.icon size={9} /> {s}
                    </button>
                  );
                })}
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Pipeline Stage</label>
                <select
                  className="input"
                  style={{ fontSize: 12 }}
                  value={selectedLead.pipeline}
                  onChange={e => handleQuickUpdateLead(selectedLead.id, { pipeline: e.target.value })}
                >
                  {PIPELINE_STAGES.map(st => (
                    <option key={st.id} value={st.id}>{st.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Log Interaction */}
            <div className="card">
              <div className="card-header"><div className="card-title"><MessageSquare size={14} /> Log Interaction</div></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {['Call', 'Email', 'Meeting', 'WhatsApp', 'LinkedIn', 'Note'].map(t => (
                    <button key={t} className={`btn btn-xs ${logType === t ? 'btn-solid' : 'btn-ghost'}`} onClick={() => setLogType(t)}>
                      {t}
                    </button>
                  ))}
                </div>
                <textarea
                  className="input"
                  style={{ minHeight: 68, resize: 'vertical', fontSize: 12, lineHeight: 1.5 }}
                  placeholder={`Summary of ${logType.toLowerCase()} discussion...`}
                  value={logNote}
                  onChange={e => setLogNote(e.target.value)}
                />
                <button className="btn btn-solid btn-sm" onClick={handleLogInteraction} disabled={!logNote.trim() || loggingNote}>
                  <Plus size={12} /> {loggingNote ? 'Saving...' : 'Log Interaction'}
                </button>
              </div>
            </div>

            {/* Interaction History */}
            <div className="card">
              <div className="card-header"><div className="card-title"><Clock size={14} /> Interaction History</div></div>
              {(selectedLead.interactions || []).length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No interactions logged yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(selectedLead.interactions || []).map((int, i) => {
                    const Icon = INTERACTION_ICONS[int.type] || MessageSquare;
                    return (
                      <div key={int.id || i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                        <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--bg-active)', border: '1px solid var(--border-default)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Icon size={12} color="var(--text-secondary)" />
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 2 }}>
                            {int.type} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>by {int.by}</span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>{int.note}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{int.date}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Follow-Ups Notification Panel */}
      {showNotifPanel && (
        <div style={{
          position: 'fixed', top: 64, right: 20, width: 360, background: 'var(--bg-elevated)',
          border: '1px solid var(--border-default)', borderRadius: 12, boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
          zIndex: 300, maxHeight: '75vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bell size={14} /> Follow-Ups Due ({dueLeads.length})
            </div>
            <button className="btn btn-ghost btn-xs" onClick={() => setShowNotifPanel(false)}><X size={14} /></button>
          </div>
          <div style={{ overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {dueLeads.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>All follow-ups are up to date.</div>
            ) : dueLeads.map(l => (
              <div
                key={l.id}
                onClick={() => { setSelectedLeadId(l.id); setShowNotifPanel(false); }}
                style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
              >
                <div style={{ fontWeight: 700, fontSize: 12.5 }}>{l.name} — {l.company || 'Lead'}</div>
                <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 3 }}>
                  Follow-up date: {l.nextFollowUp} · {l.categoryName || 'General'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD / EDIT LEAD MODAL */}
      {isLeadModalOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
          onClick={() => !savingLead && setIsLeadModalOpen(false)}
        >
          <div
            style={{ background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-default)', maxWidth: 640, width: '100%', padding: 24, boxShadow: '0 24px 48px rgba(0,0,0,0.28)', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                {editingLeadId ? 'Edit Lead' : 'Add New Lead'}
              </h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setIsLeadModalOpen(false)}><X size={16} /></button>
            </div>

            <form onSubmit={handleSaveLead} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="form-label">Lead Name *</label>
                  <input className="input" required placeholder="e.g. Rajesh Kumar" value={leadForm.name} onChange={e => setLeadForm(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Organization / Company</label>
                  <input className="input" placeholder="e.g. Apollo Hospitals / State Police" value={leadForm.company} onChange={e => setLeadForm(p => ({ ...p, company: e.target.value }))} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Designation / Role</label>
                  <input className="input" placeholder="e.g. Director" value={leadForm.designation} onChange={e => setLeadForm(p => ({ ...p, designation: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Email</label>
                  <input type="email" className="input" placeholder="name@company.com" value={leadForm.email} onChange={e => setLeadForm(p => ({ ...p, email: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Phone</label>
                  <input className="input" placeholder="+91 98..." value={leadForm.phone} onChange={e => setLeadForm(p => ({ ...p, phone: e.target.value }))} />
                </div>
              </div>

              <div>
                <label className="form-label">LinkedIn Profile URL (Optional)</label>
                <input
                  className="input"
                  placeholder="https://www.linkedin.com/in/username"
                  value={leadForm.linkedinUrl}
                  onChange={e => setLeadForm(p => ({ ...p, linkedinUrl: e.target.value }))}
                />
              </div>

              {/* Category & Reference Channel with Inline Quick Create */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, padding: 12, borderRadius: 8, background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <label className="form-label" style={{ margin: 0 }}>Product Category</label>
                    <button type="button" className="btn btn-ghost btn-xs" style={{ color: '#2563eb', fontSize: 11 }} onClick={() => setShowInlineCat(v => !v)}>
                      {showInlineCat ? 'Cancel' : '+ New Category'}
                    </button>
                  </div>
                  <select className="input" value={leadForm.categoryId} onChange={e => setLeadForm(p => ({ ...p, categoryId: e.target.value }))}>
                    <option value="">-- Select Category --</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {showInlineCat && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <input className="input" style={{ fontSize: 12 }} placeholder="New category name..." value={inlineNewCat} onChange={e => setInlineNewCat(e.target.value)} />
                      <button type="button" className="btn btn-solid btn-xs" disabled={!inlineNewCat.trim() || savingTax} onClick={() => handleCreateCategory(inlineNewCat, '#2563EB', '', true)}>
                        Add
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <label className="form-label" style={{ margin: 0 }}>Reference Channel</label>
                    <button type="button" className="btn btn-ghost btn-xs" style={{ color: '#7c3aed', fontSize: 11 }} onClick={() => setShowInlineChan(v => !v)}>
                      {showInlineChan ? 'Cancel' : '+ New Channel'}
                    </button>
                  </div>
                  <select className="input" value={leadForm.referenceChannelId} onChange={e => setLeadForm(p => ({ ...p, referenceChannelId: e.target.value }))}>
                    <option value="">-- Select Channel --</option>
                    {channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {showInlineChan && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <input className="input" style={{ fontSize: 12 }} placeholder="New channel name..." value={inlineNewChan} onChange={e => setInlineNewChan(e.target.value)} />
                      <button type="button" className="btn btn-solid btn-xs" disabled={!inlineNewChan.trim() || savingTax} onClick={() => handleCreateChannel(inlineNewChan, '#7C3AED', '', true)}>
                        Add
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="form-label">Interest / Specific Product</label>
                  <input
                    className="input"
                    placeholder="e.g. Mobile ICU Command Van, Thermal UAV, Driving Simulator"
                    value={leadForm.interest}
                    onChange={e => setLeadForm(p => ({ ...p, interest: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Reference Partner / Details (Optional)</label>
                  <input
                    className="input"
                    placeholder="e.g. Referred by Dr. Verma / Affiliate Partner Name / LinkedIn Campaign"
                    value={leadForm.referrerName}
                    onChange={e => setLeadForm(p => ({ ...p, referrerName: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Lead Priority</label>
                  <select className="input" value={leadForm.status} onChange={e => setLeadForm(p => ({ ...p, status: e.target.value }))}>
                    <option value="HOT">HOT</option>
                    <option value="WARM">WARM</option>
                    <option value="COLD">COLD</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Pipeline Stage</label>
                  <select className="input" value={leadForm.pipeline} onChange={e => setLeadForm(p => ({ ...p, pipeline: e.target.value }))}>
                    {PIPELINE_STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Deal Value</label>
                  <input className="input" placeholder="e.g. ₹25,00,000 or $50K" value={leadForm.value} onChange={e => setLeadForm(p => ({ ...p, value: e.target.value }))} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="form-label">Next Follow-Up Date</label>
                  <input type="date" className="input" value={leadForm.nextFollowUp} onChange={e => setLeadForm(p => ({ ...p, nextFollowUp: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Assigned To</label>
                  <input className="input" placeholder="e.g. Sales Team / Hemant" value={leadForm.assignedTo} onChange={e => setLeadForm(p => ({ ...p, assignedTo: e.target.value }))} />
                </div>
              </div>

              <div>
                <label className="form-label">Notes &amp; Requirement Summary</label>
                <textarea className="input" rows={2} placeholder="Key requirements, vehicle/drone/simulator specs, next action..." value={leadForm.notes} onChange={e => setLeadForm(p => ({ ...p, notes: e.target.value }))} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsLeadModalOpen(false)} disabled={savingLead}>Cancel</button>
                <button type="submit" className="btn btn-solid btn-sm" style={{ background: 'var(--brand-primary, #2563eb)', color: '#fff' }} disabled={savingLead}>
                  {savingLead ? 'Saving...' : (editingLeadId ? 'Update Lead' : 'Create Lead')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MANAGE CATEGORIES & REFERENCE CHANNELS MODAL */}
      {isTaxModalOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
          onClick={() => setIsTaxModalOpen(false)}
        >
          <div
            style={{ background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-default)', maxWidth: 820, width: '100%', padding: 24, boxShadow: '0 24px 48px rgba(0,0,0,0.28)', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Manage Categories &amp; Reference Channels</h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Create custom product categories and lead reference channels directly from the UI.
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setIsTaxModalOpen(false)}><X size={16} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
              {/* Product Categories Column */}
              <div style={{ padding: 16, borderRadius: 10, background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Layers size={14} color="#2563eb" /> Product / Solution Categories
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                  <input
                    className="input"
                    placeholder="e.g. Command Center Vehicles, Drones, Robotics"
                    value={newCatName}
                    onChange={e => setNewCatName(e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Short description (optional)"
                    value={newCatDesc}
                    onChange={e => setNewCatDesc(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {COLOR_SWATCHES.map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewCatColor(c)}
                          style={{
                            width: 18, height: 18, borderRadius: '50%', background: c, border: newCatColor === c ? '2px solid #fff' : 'none',
                            outline: newCatColor === c ? `2px solid ${c}` : 'none', cursor: 'pointer',
                          }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn btn-solid btn-xs"
                      style={{ background: '#2563eb', color: '#fff' }}
                      disabled={!newCatName.trim() || savingTax}
                      onClick={() => handleCreateCategory(newCatName, newCatColor, newCatDesc, false)}
                    >
                      <Plus size={12} /> Add Category
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {categories.map(cat => {
                    const count = leads.filter(l => l.categoryId === cat.id || l.categoryName === cat.name).length;
                    return (
                      <div key={cat.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 7, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span style={{ width: 10, height: 10, borderRadius: '50%', background: cat.color, flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{cat.name}</div>
                            {cat.description && <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{cat.description}</div>}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="badge" style={{ fontSize: 10 }}>{count}</span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            style={{ color: '#0d9488', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            title={`Upload CSV leads into ${cat.name}`}
                            onClick={() => {
                              setIsTaxModalOpen(false);
                              setCsvFile(null);
                              setCsvDefaultCatId(cat.id);
                              setIsCsvModalOpen(true);
                            }}
                          >
                            <Upload size={11} /> CSV
                          </button>
                          <button className="btn btn-ghost btn-xs" style={{ color: '#dc2626' }} onClick={() => handleDeleteCategory(cat)}>
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Reference Channels Column */}
              <div style={{ padding: 16, borderRadius: 10, background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Share2 size={14} color="#7c3aed" /> Reference Channels
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                  <input
                    className="input"
                    placeholder="e.g. Medical, Affiliate Marketing, Online Marketing"
                    value={newChanName}
                    onChange={e => setNewChanName(e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Short description (optional)"
                    value={newChanDesc}
                    onChange={e => setNewChanDesc(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {COLOR_SWATCHES.map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewChanColor(c)}
                          style={{
                            width: 18, height: 18, borderRadius: '50%', background: c, border: newChanColor === c ? '2px solid #fff' : 'none',
                            outline: newChanColor === c ? `2px solid ${c}` : 'none', cursor: 'pointer',
                          }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn btn-solid btn-xs"
                      style={{ background: '#7c3aed', color: '#fff' }}
                      disabled={!newChanName.trim() || savingTax}
                      onClick={() => handleCreateChannel(newChanName, newChanColor, newChanDesc, false)}
                    >
                      <Plus size={12} /> Add Channel
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {channels.map(ch => {
                    const count = leads.filter(l => l.referenceChannelId === ch.id || l.referenceChannelName === ch.name).length;
                    return (
                      <div key={ch.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 7, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span style={{ width: 10, height: 10, borderRadius: '50%', background: ch.color, flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{ch.name}</div>
                            {ch.description && <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{ch.description}</div>}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="badge" style={{ fontSize: 10 }}>{count}</span>
                          <button className="btn btn-ghost btn-xs" style={{ color: '#dc2626' }} onClick={() => handleDeleteChannel(ch)}>
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BULK IMPORT LEADS CSV MODAL */}
      {isCsvModalOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
          onClick={() => !importingCsv && setIsCsvModalOpen(false)}
        >
          <div
            style={{ background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-default)', maxWidth: 560, width: '100%', padding: 24, boxShadow: '0 24px 48px rgba(0,0,0,0.28)', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Upload size={17} color="#0d9488" /> Import Leads in Bulk (CSV)
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Select the Category where all leads from this CSV file will be added. Create your category first if needed.
                </div>
              </div>
              {!importingCsv && (
                <button className="btn btn-ghost btn-sm" onClick={() => setIsCsvModalOpen(false)}><X size={16} /></button>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', borderRadius: 8, background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', marginBottom: 14, fontSize: 11.5 }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Supports: <strong>Name, Company, Email, Phone, LinkedIn URL, Interest, Reference Channel, Referrer, Status, Stage, Value, Notes</strong>
              </span>
              <button type="button" className="btn btn-ghost btn-xs" style={{ color: '#2563eb', flexShrink: 0 }} onClick={handleDownloadSampleCsv}>
                <Download size={12} /> Sample CSV
              </button>
            </div>

            <form onSubmit={handleImportCsvSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <label className="form-label" style={{ margin: 0 }}>Target Category *</label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      style={{ color: '#2563eb', fontSize: 11 }}
                      onClick={() => {
                        setIsCsvModalOpen(false);
                        setIsTaxModalOpen(true);
                      }}
                    >
                      + Create Category
                    </button>
                  </div>
                  <select className="input" value={csvDefaultCatId} onChange={e => setCsvDefaultCatId(e.target.value)} required>
                    <option value="">-- Select Category --</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Reference Channel (Optional)</label>
                  <select className="input" value={csvDefaultChanId} onChange={e => setCsvDefaultChanId(e.target.value)}>
                    <option value="">-- Match Existing / None --</option>
                    {channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div
                style={{
                  padding: '22px 16px', borderRadius: 8, border: '2px dashed var(--border-default)',
                  background: 'var(--bg-hover)', textAlign: 'center', cursor: 'pointer',
                }}
                onClick={() => csvInputRef.current?.click()}
              >
                <Upload size={22} color="#0d9488" style={{ margin: '0 auto 6px' }} />
                {csvFile ? (
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{csvFile.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{(csvFile.size / 1024).toFixed(1)} KB</div>
                  </div>
                ) : (
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Click to choose a <strong>.csv</strong> or <strong>.tsv</strong> leads file
                  </div>
                )}
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,.tsv,.txt"
                  style={{ display: 'none' }}
                  onChange={e => setCsvFile(e.target.files?.[0] || null)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Default Priority</label>
                  <select className="input" value={csvDefaultStatus} onChange={e => setCsvDefaultStatus(e.target.value)}>
                    <option value="WARM">WARM</option>
                    <option value="HOT">HOT</option>
                    <option value="COLD">COLD</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Default Stage</label>
                  <select className="input" value={csvDefaultPipeline} onChange={e => setCsvDefaultPipeline(e.target.value)}>
                    {PIPELINE_STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Default Owner</label>
                  <input className="input" placeholder="e.g. Sales Team" value={csvDefaultAssignedTo} onChange={e => setCsvDefaultAssignedTo(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsCsvModalOpen(false)} disabled={importingCsv}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-solid btn-sm"
                  style={{ background: '#0d9488', color: '#fff' }}
                  disabled={importingCsv || !csvFile || !csvDefaultCatId}
                >
                  {importingCsv ? 'Importing Leads...' : 'Import Into Selected Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
