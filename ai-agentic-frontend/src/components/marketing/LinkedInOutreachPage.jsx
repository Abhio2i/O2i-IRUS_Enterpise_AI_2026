import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Send, Sparkles, CheckCircle, AlertCircle,
  Trash2, Settings, MessageSquare, ShieldCheck, Zap, RefreshCw, X,
  SkipForward, Flame, Save, Clock, Upload, Download, Play, Pause, RotateCcw, Globe
} from 'lucide-react';
import {
  BACKEND_URL,
  getAccessToken,
  getLinkedInOverview,
  listLeadCategories,
  importLeadsCsv,
  saveLinkedInAccount,
  deleteLinkedInAccount,
  createLinkedInCampaign,
  deleteLinkedInCampaign,
  listLinkedInCampaignMessages,
  updateLinkedInMessage,
  skipLinkedInMessage,
  startLinkedInAutoCampaign,
  pauseLinkedInAutoCampaign,
  retryLinkedInFailedMessages,
  requeueLinkedInCampaign,
} from '../../services/apiClient';

const STEPS = [
  { id: 'CONNECTION', label: 'Connection Note', hint: 'Max 300 chars' },
  { id: 'DM_1', label: 'DM #1 (Pitch)', hint: 'First direct message' },
  { id: 'FOLLOW_UP', label: 'Follow-Up #2', hint: 'Day +4 bump' },
];

const MSG_STATUS_STYLE = {
  QUEUED:  { bg: 'rgba(99,102,241,0.12)', color: '#6366f1', label: 'QUEUED' },
  SENT:    { bg: 'rgba(13,148,136,0.12)', color: '#0d9488', label: 'AUTO SENT' },
  REPLIED: { bg: 'rgba(34,197,94,0.14)', color: '#16a34a', label: 'REPLIED' },
  SKIPPED: { bg: 'rgba(100,116,139,0.14)', color: '#64748b', label: 'SKIPPED' },
  FAILED:  { bg: 'rgba(239,68,68,0.12)', color: '#dc2626', label: 'FAILED' },
};

const SENTIMENT_STYLE = {
  MEETING_REQUESTED: { bg: 'rgba(34,197,94,0.15)', color: '#15803d', label: 'Meeting Requested · HOT' },
  INTERESTED:        { bg: 'rgba(239,68,68,0.12)', color: '#dc2626', label: 'Interested · HOT' },
  NOT_INTERESTED:    { bg: 'rgba(100,116,139,0.15)', color: '#475569', label: 'Not Interested' },
  NEUTRAL:           { bg: 'rgba(245,158,11,0.15)', color: '#b45309', label: 'Neutral Reply' },
};

export const LinkedInOutreachPage = () => {
  const [accounts, setAccounts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [notice, setNotice] = useState('');
  const [noticeErr, setNoticeErr] = useState('');

  // Chrome Extension Bridge State
  const [extConnected, setExtConnected] = useState(false);
  const [extVersion, setExtVersion] = useState('');
  const [extRunning, setExtRunning] = useState(false);
  const [extStatus, setExtStatus] = useState('');
  const [syncingReplies, setSyncingReplies] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  // Inline edits per messageId
  const [draftEdits, setDraftEdits] = useState({});
  const [busyMsgId, setBusyMsgId] = useState(null);
  const [startingAuto, setStartingAuto] = useState(false);

  // Accounts & Safety Modal
  const [isAccModalOpen, setIsAccModalOpen] = useState(false);
  const [accForm, setAccForm] = useState({
    id: '',
    accountName: '',
    profileUrl: '',
    mode: 'CHROME_EXTENSION',
    dailyDmLimit: 25,
    dailyConnectLimit: 15,
  });
  const [savingAcc, setSavingAcc] = useState(false);

  // Upload CSV -> Create Campaign Modal
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const csvInputRef = useRef(null);
  const [csvCampForm, setCsvCampForm] = useState({
    name: '',
    categoryId: '',
    valueProposition: 'O2i Enterprise AI & turnkey mission-ready Command Vehicles, Simulators & Drone systems tailored to their operations',
    ctaText: 'Would you be open to a brief 10-minute intro call this week?',
    useAi: true,
    startAutoImmediately: true,
  });
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvModalError, setCsvModalError] = useState('');

  const showToast = (msg, isError = false) => {
    if (isError) {
      setNoticeErr(msg);
      setNotice('');
    } else {
      setNotice(msg);
      setNoticeErr('');
      setTimeout(() => setNotice(''), 6000);
    }
  };

  const formatApiErr = (err, fallback) => {
    const msg = err?.message || fallback;
    if (msg.includes('404') || msg.toLowerCase().includes('resource not found') || msg.toLowerCase().includes('no static resource')) {
      return `${msg} — Please deploy the latest backend app.jar & restart ai-agentic.service on the VPS.`;
    }
    return msg;
  };

  const pingExtension = () => {
    window.postMessage({ type: 'O2I_EXT_PING', backendUrl: BACKEND_URL }, '*');
  };

  useEffect(() => {
    const onMessage = (event) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') return;
      const d = event.data;
      if (d.type === 'O2I_EXT_PONG' || d.type === 'O2I_EXT_STATUS') {
        setExtConnected(true);
        if (d.version) setExtVersion(d.version);
        setExtRunning(Boolean(d.running));
        if (d.lastStatus) setExtStatus(d.lastStatus);
      } else if (d.type === 'O2I_EXT_REPLIES_DONE') {
        setSyncingReplies(false);
        if (d.ok) {
          showToast(d.summary || `Synced ${d.syncedCount || 0} new LinkedIn replies.`);
          loadAll(selectedCampaignId, true);
        } else {
          showToast(d.error || 'Could not sync LinkedIn replies.', true);
        }
      }
    };
    window.addEventListener('message', onMessage);
    pingExtension();
    const timer = setInterval(pingExtension, 5000);
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(timer);
    };
  }, [selectedCampaignId]);

  const loadAll = async (preserveCampaignId = null, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ov, cats] = await Promise.all([
        getLinkedInOverview(),
        listLeadCategories(),
      ]);
      const accs = ov.accounts || [];
      setAccounts(accs);
      if (accs[0]) {
        setAccForm({
          id: accs[0].id || '',
          accountName: accs[0].accountName || '',
          profileUrl: accs[0].profileUrl || '',
          mode: 'CHROME_EXTENSION',
          dailyDmLimit: accs[0].dailyDmLimit ?? 25,
          dailyConnectLimit: accs[0].dailyConnectLimit ?? 15,
        });
      }
      const camps = ov.campaigns || [];
      setCampaigns(camps);
      setCategories(cats || []);

      const targetCampId = preserveCampaignId || selectedCampaignId || camps[0]?.id || null;
      setSelectedCampaignId(targetCampId);
      if (targetCampId) {
        await loadCampaignMessages(targetCampId, silent);
      } else {
        setMessages([]);
      }
    } catch (err) {
      if (!silent) showToast(formatApiErr(err, 'Failed to load LinkedIn outreach workspace'), true);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const loadCampaignMessages = async (campId, silent = false) => {
    if (!campId) return;
    if (!silent) setLoadingMsgs(true);
    try {
      const list = await listLinkedInCampaignMessages(campId);
      setMessages(list || []);
      setDraftEdits(prev => {
        const next = { ...prev };
        (list || []).forEach(m => {
          if (!next[m.id] || m.status !== 'QUEUED') {
            next[m.id] = {
              linkedinUrl: m.linkedinUrl || '',
              connectionNote: m.connectionNote || '',
              dmMessage: m.dmMessage || '',
              followUpMessage: m.followUpMessage || '',
              activeStep: m.activeStep || 'DM_1',
            };
          }
        });
        return next;
      });
    } catch (err) {
      if (!silent) showToast(err.message || 'Failed to load campaign messages', true);
    } finally {
      if (!silent) setLoadingMsgs(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedCampaign = useMemo(
    () => campaigns.find(c => c.id === selectedCampaignId) || null,
    [campaigns, selectedCampaignId]
  );

  // Live poll while campaign is AUTO_RUNNING so Sent / Replied / Failed updates automatically on screen
  useEffect(() => {
    if (selectedCampaign?.status !== 'AUTO_RUNNING' && !extRunning) return;
    const iv = setInterval(() => {
      loadAll(selectedCampaignId, true);
    }, 10000);
    return () => clearInterval(iv);
  }, [selectedCampaign?.status, extRunning, selectedCampaignId]);

  const primaryAccount = accounts[0] || null;

  const filteredMessages = useMemo(() => {
    if (statusFilter === 'ALL') return messages;
    return messages.filter(m => m.status === statusFilter);
  }, [messages, statusFilter]);

  const kpis = useMemo(() => {
    const queued = messages.filter(m => m.status === 'QUEUED').length;
    const sentToday = accounts.reduce((sum, a) => sum + (a.sentToday || 0), 0);
    const dailyCap = accounts.reduce((sum, a) => sum + (a.dailyDmLimit || 25), 0) || 25;
    const totalReplies = campaigns.reduce((sum, c) => sum + (c.repliedCount || 0), 0);
    return { campaigns: campaigns.length, queued, sentToday, dailyCap, totalReplies };
  }, [campaigns, messages, accounts]);

  const getEdit = (m) => draftEdits[m.id] || {
    linkedinUrl: m.linkedinUrl || '',
    connectionNote: m.connectionNote || '',
    dmMessage: m.dmMessage || '',
    followUpMessage: m.followUpMessage || '',
    activeStep: m.activeStep || 'DM_1',
  };

  const setEditField = (id, field, val) => {
    setDraftEdits(prev => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: val },
    }));
  };

  const stepText = (edit) => {
    if (edit.activeStep === 'CONNECTION') return edit.connectionNote || '';
    if (edit.activeStep === 'FOLLOW_UP') return edit.followUpMessage || '';
    return edit.dmMessage || '';
  };

  const handleSaveMessageEdit = async (msg) => {
    const edit = getEdit(msg);
    setBusyMsgId(msg.id);
    try {
      const updated = await updateLinkedInMessage(msg.id, edit);
      setMessages(prev => prev.map(x => (x.id === msg.id ? updated : x)));
      showToast(`Saved draft for ${msg.leadName}.`);
    } catch (err) {
      showToast(err.message || 'Failed to save draft', true);
    } finally {
      setBusyMsgId(null);
    }
  };

  const handleSkip = async (msg) => {
    setBusyMsgId(msg.id);
    try {
      const updated = await skipLinkedInMessage(msg.id);
      setMessages(prev => prev.map(x => (x.id === msg.id ? updated : x)));
    } catch (err) {
      showToast(err.message || 'Failed to skip message', true);
    } finally {
      setBusyMsgId(null);
    }
  };

  const triggerExtensionStart = (campId) => {
    window.postMessage({
      type: 'O2I_EXT_START_AUTO',
      token: getAccessToken(),
      backendUrl: BACKEND_URL,
      campaignId: campId,
    }, '*');
  };

  const handleStartAutoCampaign = async (campId) => {
    if (!campId) return;
    if (!extConnected) {
      setShowSetupGuide(true);
      showToast('Install & enable the O2i Chrome Extension first (click "Download Extension" above), then click Start Auto Campaign.', true);
      return;
    }
    setStartingAuto(true);
    try {
      await startLinkedInAutoCampaign(campId);
      triggerExtensionStart(campId);
      await loadAll(campId, true);
      showToast('Auto Campaign started! Chrome Extension is sending LinkedIn DMs automatically in the background (45–90s safe delay).');
    } catch (err) {
      showToast(formatApiErr(err, 'Could not start auto campaign'), true);
    } finally {
      setStartingAuto(false);
    }
  };

  const handlePauseAutoCampaign = async (campId) => {
    if (!campId) return;
    setStartingAuto(true);
    try {
      await pauseLinkedInAutoCampaign(campId);
      window.postMessage({ type: 'O2I_EXT_PAUSE_AUTO' }, '*');
      await loadAll(campId, true);
      showToast('Auto Campaign paused.');
    } catch (err) {
      showToast(formatApiErr(err, 'Could not pause campaign'), true);
    } finally {
      setStartingAuto(false);
    }
  };

  const handleRetryFailed = async (campId) => {
    if (!campId) return;
    setStartingAuto(true);
    try {
      const res = await retryLinkedInFailedMessages(campId);
      if (extConnected && selectedCampaign?.status === 'AUTO_RUNNING') {
        triggerExtensionStart(campId);
      }
      await loadAll(campId, true);
      showToast(`Re-queued ${res?.retriedCount || 0} failed leads.`);
    } catch (err) {
      showToast(formatApiErr(err, 'Failed to retry'), true);
    } finally {
      setStartingAuto(false);
    }
  };

  const handleRequeueAndAuto = async (campId, step = 'DM_1') => {
    if (!campId) return;
    if (!extConnected) {
      setShowSetupGuide(true);
      showToast('Install & enable the O2i Chrome Extension first, then click Re-Queue & Auto Send.', true);
      return;
    }
    setStartingAuto(true);
    try {
      await requeueLinkedInCampaign(campId, step);
      await startLinkedInAutoCampaign(campId);
      triggerExtensionStart(campId);
      await loadAll(campId, true);
      showToast(`Re-queued leads (${step}) and started Auto-Sending via Chrome Extension!`);
    } catch (err) {
      showToast(formatApiErr(err, 'Could not re-queue campaign'), true);
    } finally {
      setStartingAuto(false);
    }
  };

  const handleSyncRepliesNow = () => {
    if (!extConnected) {
      setShowSetupGuide(true);
      showToast('Install the O2i Chrome Extension first so it can scan your LinkedIn inbox automatically.', true);
      return;
    }
    setSyncingReplies(true);
    window.postMessage({
      type: 'O2I_EXT_SYNC_REPLIES',
      token: getAccessToken(),
      backendUrl: BACKEND_URL,
    }, '*');
    setTimeout(() => setSyncingReplies(false), 20000);
  };

  const handleDeleteCampaign = async (camp) => {
    if (!window.confirm(`Delete LinkedIn campaign "${camp.name}"?`)) return;
    try {
      if (camp.status === 'AUTO_RUNNING') {
        window.postMessage({ type: 'O2I_EXT_PAUSE_AUTO' }, '*');
      }
      await deleteLinkedInCampaign(camp.id);
      const remaining = campaigns.filter(c => c.id !== camp.id);
      setCampaigns(remaining);
      const nextId = selectedCampaignId === camp.id ? (remaining[0]?.id || null) : selectedCampaignId;
      setSelectedCampaignId(nextId);
      if (nextId) await loadCampaignMessages(nextId);
      else setMessages([]);
      showToast(`Deleted campaign "${camp.name}".`);
    } catch (err) {
      showToast(err.message || 'Failed to delete campaign', true);
    }
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setSavingAcc(true);
    try {
      await saveLinkedInAccount({
        ...accForm,
        mode: 'CHROME_EXTENSION',
        dailyDmLimit: Number(accForm.dailyDmLimit) || 25,
        dailyConnectLimit: Number(accForm.dailyConnectLimit) || 15,
      });
      setIsAccModalOpen(false);
      await loadAll(selectedCampaignId);
      showToast('Daily LinkedIn safety limits saved.');
    } catch (err) {
      showToast(err.message || 'Failed to save account', true);
    } finally {
      setSavingAcc(false);
    }
  };

  const handleDownloadLinkedInSampleCsv = () => {
    const sample = [
      'Name,Company,Designation,LinkedIn URL,Interest,Status',
      'Dr. Rajesh Sharma,Apollo Emergency Care,Director,https://www.linkedin.com/in/rajesh-sharma,Mobile ICU Command Van,HOT',
      'Anil Kapoor,Apex Defense Training,Head of Ops,https://www.linkedin.com/in/anil-kapoor,Tactical Driving Simulator,WARM',
      'Priya Nair,SkyGrid Infrastructure,VP Surveys,https://www.linkedin.com/in/priya-nair,Surveillance UAV Fleet,HOT',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'linkedin_dm_leads_template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleCsvCampaignSubmit = async (e) => {
    e.preventDefault();
    setCsvModalError('');
    if (!csvFile) {
      setCsvModalError('Please select a CSV file to upload.');
      return;
    }
    setUploadingCsv(true);
    try {
      const imported = await importLeadsCsv({
        file: csvFile,
        defaultCategoryId: csvCampForm.categoryId || undefined,
        defaultStatus: 'WARM',
        defaultPipeline: 'INITIAL_CONTACT',
      });
      const leadIds = (imported?.leads || []).map(l => l.id).filter(Boolean);
      if (leadIds.length === 0) {
        throw new Error('No valid leads found in the CSV (requires Name, Company, Email, or Phone).');
      }
      const campName = csvCampForm.name.trim() || csvFile.name.replace(/\.(csv|tsv|txt)$/i, '');
      const res = await createLinkedInCampaign({
        name: campName,
        categoryId: csvCampForm.categoryId || null,
        leadIds,
        accountId: primaryAccount?.id || null,
        dispatchMode: 'CHROME_EXTENSION',
        valueProposition: csvCampForm.valueProposition,
        ctaText: csvCampForm.ctaText,
        useAi: csvCampForm.useAi,
      });
      const newCampId = res?.campaign?.id;
      setIsCsvModalOpen(false);
      setCsvModalError('');
      setCsvFile(null);
      if (csvInputRef.current) csvInputRef.current.value = '';
      setCsvCampForm(p => ({ ...p, name: '' }));

      if (csvCampForm.startAutoImmediately && extConnected && newCampId) {
        await startLinkedInAutoCampaign(newCampId);
        triggerExtensionStart(newCampId);
        showToast(`Uploaded ${leadIds.length} leads & started Auto-Sending LinkedIn DMs!`);
      } else {
        showToast(`Imported ${leadIds.length} leads & drafted AI DMs! Click "Start Auto Campaign" once the extension is connected.`);
      }
      await loadAll(newCampId);
    } catch (err) {
      const friendly = formatApiErr(err, 'CSV upload failed');
      setCsvModalError(friendly);
      showToast(friendly, true);
    } finally {
      setUploadingCsv(false);
    }
  };

  const hasQueued = messages.some(m => m.status === 'QUEUED');
  const hasFailed = messages.some(m => m.status === 'FAILED');

  return (
    <div>
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="page-title-block">
          <div className="page-tag">Marketing · Free Automated LinkedIn DM Studio</div>
          <h2>LinkedIn Auto-Sender & Reply Sync</h2>
          <p>
            Upload a CSV of leads → Groq AI writes personalized Connection Notes & DMs → Chrome Extension sends them automatically and syncs replies straight into Lead Management.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-solid btn-sm"
            style={{ background: '#0a66c2', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => {
              setCsvModalError('');
              setCsvFile(null);
              if (csvInputRef.current) csvInputRef.current.value = '';
              setIsCsvModalOpen(true);
            }}
          >
            <Upload size={14} /> Upload CSV
          </button>
          <button
            className="btn btn-ghost btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6, borderColor: 'rgba(13,148,136,0.4)', color: '#0d9488' }}
            disabled={syncingReplies}
            onClick={handleSyncRepliesNow}
          >
            <RefreshCw size={13} className={syncingReplies ? 'spin' : ''} /> {syncingReplies ? 'Syncing Inbox...' : 'Sync Replies Now'}
          </button>
          <a
            href="/o2i-linkedin-extension.zip"
            download="o2i-linkedin-extension.zip"
            className="btn btn-ghost btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
          >
            <Download size={14} /> Download Extension (.zip)
          </a>
          <button
            className="btn btn-ghost btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => setIsAccModalOpen(true)}
          >
            <Settings size={14} /> Safety Limits
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => loadAll(selectedCampaignId)}>
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Extension Connection Bar */}
      <div className="card" style={{ padding: '12px 16px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700,
            padding: '4px 10px', borderRadius: 20,
            background: extConnected ? 'rgba(34,197,94,0.12)' : 'rgba(245,158,11,0.14)',
            color: extConnected ? '#16a34a' : '#d97706',
            border: `1px solid ${extConnected ? 'rgba(34,197,94,0.3)' : 'rgba(245,158,11,0.35)'}`,
          }}>
            <Globe size={13} />
            {extConnected
              ? (extRunning
                  ? `Auto-Running (v${extVersion || '1.0.0'}) · ${extStatus || 'Sending DMs...'}`
                  : `Chrome Extension v${extVersion || '1.0.0'} Connected · ${extStatus || 'Ready'}`)
              : 'Chrome Extension Not Detected'}
          </span>
          {extConnected && extVersion !== '1.0.8' && (
            <span style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 700 }}>
              Old extension loaded (v{extVersion || '1.0.0'}) — download &amp; reload v1.0.8 zip!
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setShowSetupGuide(v => !v)}
          >
            {showSetupGuide ? 'Hide Setup Guide' : '1-Minute Extension Setup'}
          </button>
        </div>
        {primaryAccount && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Daily Safety Cap: <strong>{primaryAccount.sentToday}/{primaryAccount.dailyDmLimit}</strong> DMs sent today · Human Delay: <strong>45–90s</strong>
          </div>
        )}
      </div>

      {showSetupGuide && (
        <div className="card" style={{ padding: 16, marginBottom: 16, background: 'var(--bg-hover)', border: '1px solid rgba(10,102,194,0.35)' }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6, color: '#0a66c2' }}>
            1-Time Chrome Extension Setup (₹0 Cost, Uses Your Logged-In LinkedIn):
          </div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-secondary)' }}>
            <li>Click <strong>Download Extension (.zip)</strong> above and extract the zip into a folder (e.g. <code>linkedin-auto-extension</code>).</li>
            <li>In Chrome, open <code>chrome://extensions</code> → turn ON <strong>Developer mode</strong> (top-right).</li>
            <li>Click <strong>Load unpacked</strong> → select that extracted folder.</li>
            <li>Make sure you are logged into <strong>linkedin.com</strong> in Chrome, then refresh this tab — status turns green (<strong>Chrome Extension Connected</strong>) automatically!</li>
          </ol>
        </div>
      )}

      {notice && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', color: '#16a34a', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle size={14} /> {notice}
        </div>
      )}
      {noticeErr && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#dc2626', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={14} style={{ flexShrink: 0 }} /> {noticeErr}
          </span>
          <button type="button" className="btn btn-ghost btn-xs" style={{ color: '#dc2626' }} onClick={() => setNoticeErr('')}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="stats-grid cols-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-label">DM Campaigns</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{kpis.campaigns}</div>
          <div className="stat-desc">Created from CSV uploads</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{ color: '#6366f1' }}>Queued for Auto-Send</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#6366f1' }}>{kpis.queued}</div>
          <div className="stat-desc">Handled automatically by extension</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{ color: '#0d9488' }}>Sent Today / Cap</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#0d9488' }}>{kpis.sentToday} / {kpis.dailyCap}</div>
          <div className="stat-desc">Safe daily throttle</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{ color: '#22c55e' }}>Replies Synced</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#22c55e' }}>{kpis.totalReplies}</div>
          <div className="stat-desc">Auto-synced every 10 min + CRM HOT</div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: '310px 1fr', gap: 18, alignItems: 'start' }}>
        {/* Left: Campaigns List */}
        <div className="card" style={{ padding: 0 }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="card-title"><Send size={14} /> Campaigns</div>
            <span className="badge">{campaigns.length}</span>
          </div>
          {loading ? (
            <div style={{ padding: 24, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>Loading campaigns...</div>
          ) : campaigns.length === 0 ? (
            <div style={{ padding: 26, textAlign: 'center' }}>
              <Sparkles size={26} color="#0a66c2" style={{ margin: '0 auto 8px' }} />
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>No LinkedIn Campaigns Yet</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
                Upload a CSV file of leads — AI writes personalized DMs and the extension sends them automatically.
              </div>
              <button
                className="btn btn-solid btn-xs"
                style={{ background: '#0a66c2', color: '#fff' }}
                onClick={() => {
                  setCsvModalError('');
                  setCsvFile(null);
                  if (csvInputRef.current) csvInputRef.current.value = '';
                  setIsCsvModalOpen(true);
                }}
              >
                <Upload size={12} /> Upload CSV
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10 }}>
              {campaigns.map(c => {
                const active = c.id === selectedCampaignId;
                const isRunning = c.status === 'AUTO_RUNNING';
                return (
                  <div
                    key={c.id}
                    onClick={() => { setSelectedCampaignId(c.id); loadCampaignMessages(c.id); }}
                    style={{
                      padding: '11px 12px',
                      borderRadius: 9,
                      cursor: 'pointer',
                      border: `1px solid ${active ? '#0a66c2' : 'var(--border-subtle)'}`,
                      background: active ? 'rgba(10,102,194,0.08)' : 'var(--bg-hover)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{c.name}</div>
                      <button
                        className="btn btn-ghost btn-xs"
                        style={{ color: '#dc2626', padding: 2 }}
                        onClick={e => { e.stopPropagation(); handleDeleteCampaign(c); }}
                        title="Delete campaign"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                    <div style={{ fontSize: 11, color: isRunning ? '#16a34a' : 'var(--text-muted)', fontWeight: isRunning ? 700 : 400, marginTop: 3 }}>
                      {c.categoryName || 'General'} · {c.status}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, fontSize: 11 }}>
                      <span className="badge">{c.totalItems} leads</span>
                      <span className="badge" style={{ color: '#0d9488' }}>{c.sentCount} sent</span>
                      <span className="badge" style={{ color: '#16a34a' }}>{c.repliedCount} replied</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Automated Queue & Replies */}
        <div className="card" style={{ padding: 0 }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="card-title"><MessageSquare size={14} /> {selectedCampaign ? selectedCampaign.name : 'Auto-Send Queue'}</div>
              {selectedCampaign?.valueProposition && (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Pitch: {selectedCampaign.valueProposition}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {selectedCampaign && selectedCampaign.status === 'AUTO_RUNNING' ? (
                <button
                  type="button"
                  className="btn btn-solid btn-xs"
                  style={{ background: '#d97706', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  disabled={startingAuto}
                  onClick={() => handlePauseAutoCampaign(selectedCampaign.id)}
                >
                  <Pause size={12} /> Pause Auto
                </button>
              ) : selectedCampaign && hasQueued ? (
                <button
                  type="button"
                  className="btn btn-solid btn-xs"
                  style={{ background: '#16a34a', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  disabled={startingAuto}
                  onClick={() => handleStartAutoCampaign(selectedCampaign.id)}
                >
                  <Play size={12} /> {startingAuto ? 'Starting...' : 'Start Auto Campaign'}
                </button>
              ) : selectedCampaign && messages.length > 0 && (
                <>
                  <button
                    type="button"
                    className="btn btn-solid btn-xs"
                    style={{ background: '#0a66c2', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    disabled={startingAuto}
                    onClick={() => handleRequeueAndAuto(selectedCampaign.id, 'DM_1')}
                    title="Re-queue all leads in this campaign and send DM #1 automatically"
                  >
                    <Play size={12} /> Re-Queue & Auto Send DM #1
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{ color: '#0d9488', borderColor: 'rgba(13,148,136,0.35)' }}
                    disabled={startingAuto}
                    onClick={() => handleRequeueAndAuto(selectedCampaign.id, 'FOLLOW_UP')}
                    title="Automatically send Follow-Up #2 to all leads in this campaign"
                  >
                    <Send size={11} /> Auto Send Follow-Up #2
                  </button>
                </>
              )}

              {selectedCampaign && hasFailed && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  style={{ color: '#dc2626' }}
                  disabled={startingAuto}
                  onClick={() => handleRetryFailed(selectedCampaign.id)}
                >
                  <RotateCcw size={11} /> Retry Failed
                </button>
              )}

              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {['ALL', 'QUEUED', 'SENT', 'REPLIED', 'FAILED', 'SKIPPED'].map(st => (
                  <button
                    key={st}
                    className={`btn btn-xs ${statusFilter === st ? 'btn-solid' : 'btn-ghost'}`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {selectedCampaign?.status === 'AUTO_RUNNING' && (
            <div style={{ padding: '10px 18px', background: 'rgba(22,163,74,0.08)', borderBottom: '1px solid rgba(22,163,74,0.2)', fontSize: 12, color: '#15803d', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Zap size={13} />
              <span>
                <strong>Auto-Runner Active:</strong> Keep Chrome open — extension automatically sends each queued DM/Connection request in a background tab with 45–90s human delay.
              </span>
            </div>
          )}

          {!selectedCampaign ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              Upload a CSV file or select a campaign to start automated LinkedIn outreach.
            </div>
          ) : loadingMsgs ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>Loading outreach queue...</div>
          ) : filteredMessages.length === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No messages match the "{statusFilter}" filter.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 16 }}>
              {filteredMessages.map(msg => {
                const edit = getEdit(msg);
                const st = MSG_STATUS_STYLE[msg.status] || MSG_STATUS_STYLE.QUEUED;
                const sentStyle = msg.replySentiment ? (SENTIMENT_STYLE[msg.replySentiment] || SENTIMENT_STYLE.NEUTRAL) : null;
                const activeBody = stepText(edit);
                const isBusy = busyMsgId === msg.id;

                return (
                  <div
                    key={msg.id}
                    style={{
                      padding: 16,
                      borderRadius: 10,
                      background: 'var(--bg-hover)',
                      border: '1px solid var(--border-default)',
                    }}
                  >
                    {/* Prospect Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: 14.5 }}>{msg.leadName}</span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 12, background: st.bg, color: st.color }}>
                            {st.label}
                          </span>
                          {msg.interest && (
                            <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 8px', borderRadius: 12, background: 'rgba(14,165,233,0.12)', color: '#0284c7' }}>
                              {msg.interest}
                            </span>
                          )}
                          {sentStyle && (
                            <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 12, background: sentStyle.bg, color: sentStyle.color }}>
                              <Flame size={10} style={{ display: 'inline', marginRight: 3 }} />{sentStyle.label}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          {msg.company || 'Independent'}{msg.designation ? ` · ${msg.designation}` : ''}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: '1 1 260px', maxWidth: 380 }}>
                        <input
                          className="input"
                          style={{ fontSize: 11.5, padding: '5px 8px' }}
                          placeholder="LinkedIn URL (optional — auto-searched if blank)"
                          value={edit.linkedinUrl}
                          onChange={e => setEditField(msg.id, 'linkedinUrl', e.target.value)}
                        />
                        <button
                          className="btn btn-ghost btn-xs"
                          disabled={isBusy}
                          onClick={() => handleSaveMessageEdit(msg)}
                          title="Save edits"
                        >
                          <Save size={12} /> Save
                        </button>
                      </div>
                    </div>

                    {/* Step Tabs */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {STEPS.map(s => (
                          <button
                            key={s.id}
                            type="button"
                            className={`btn btn-xs ${edit.activeStep === s.id ? 'btn-solid' : 'btn-ghost'}`}
                            onClick={() => setEditField(msg.id, 'activeStep', s.id)}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                      <span style={{ fontSize: 11, color: edit.activeStep === 'CONNECTION' && activeBody.length > 300 ? '#dc2626' : 'var(--text-muted)' }}>
                        {activeBody.length} chars {edit.activeStep === 'CONNECTION' ? '(limit 300)' : ''}
                      </span>
                    </div>

                    {/* Editable Message Area */}
                    <textarea
                      className="input"
                      style={{ minHeight: 86, fontSize: 12.5, lineHeight: 1.55, marginBottom: 8 }}
                      value={activeBody}
                      onChange={e => {
                        const field = edit.activeStep === 'CONNECTION'
                          ? 'connectionNote'
                          : edit.activeStep === 'FOLLOW_UP'
                            ? 'followUpMessage'
                            : 'dmMessage';
                        setEditField(msg.id, field, e.target.value);
                      }}
                    />

                    {msg.errorMessage && (
                      <div style={{ fontSize: 11.5, color: '#dc2626', marginBottom: 8 }}>
                        Note: {msg.errorMessage}
                      </div>
                    )}

                    {msg.replyText && (
                      <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', marginBottom: 8, fontSize: 12 }}>
                        <div style={{ fontWeight: 700, color: '#15803d', marginBottom: 3 }}>Synced LinkedIn Reply:</div>
                        <div style={{ color: 'var(--text-primary)' }}>{msg.replyText}</div>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                      <span>
                        {msg.status === 'QUEUED'
                          ? 'Queued — extension sends DM (or Connection Note if not connected) automatically.'
                          : msg.sentAt
                            ? `Sent ${msg.sentAt.slice(0, 16).replace('T', ' ')}`
                            : ''}
                      </span>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {msg.status === 'QUEUED' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            style={{ color: 'var(--text-muted)' }}
                            disabled={isBusy}
                            onClick={() => handleSkip(msg)}
                          >
                            <SkipForward size={11} /> Skip
                          </button>
                        )}
                        {msg.sentAt && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Clock size={10} /> {msg.sentAt.slice(0, 10)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* SAFETY LIMITS MODAL */}
      {isAccModalOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
          onClick={() => !savingAcc && setIsAccModalOpen(false)}
        >
          <div
            style={{ background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-default)', maxWidth: 480, width: '100%', padding: 24, boxShadow: '0 24px 48px rgba(0,0,0,0.28)' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={17} color="#0d9488" /> LinkedIn Daily Safety Guardrails
              </h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setIsAccModalOpen(false)}><X size={16} /></button>
            </div>

            <form onSubmit={handleSaveAccount} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="form-label">Sender Display Name</label>
                <input className="input" required value={accForm.accountName} onChange={e => setAccForm(p => ({ ...p, accountName: e.target.value }))} />
              </div>
              <div>
                <label className="form-label">Your LinkedIn Profile URL (Optional)</label>
                <input className="input" placeholder="https://www.linkedin.com/in/your-profile" value={accForm.profileUrl} onChange={e => setAccForm(p => ({ ...p, profileUrl: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Daily DM Safety Limit</label>
                  <input type="number" min={1} max={150} className="input" value={accForm.dailyDmLimit} onChange={e => setAccForm(p => ({ ...p, dailyDmLimit: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Daily Connection Limit</label>
                  <input type="number" min={1} max={100} className="input" value={accForm.dailyConnectLimit} onChange={e => setAccForm(p => ({ ...p, dailyConnectLimit: e.target.value }))} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                {accounts.length > 1 && accForm.id ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{ color: '#dc2626' }}
                    onClick={async () => {
                      await deleteLinkedInAccount(accForm.id);
                      setIsAccModalOpen(false);
                      loadAll(selectedCampaignId);
                    }}
                  >
                    Delete Account
                  </button>
                ) : <span />}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsAccModalOpen(false)}>Cancel</button>
                  <button type="submit" className="btn btn-solid btn-sm" style={{ background: '#0a66c2', color: '#fff' }} disabled={savingAcc}>
                    {savingAcc ? 'Saving...' : 'Save Limits'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPLOAD CSV -> AUTO LINKEDIN DM CAMPAIGN MODAL */}
      {isCsvModalOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
          onClick={() => !uploadingCsv && setIsCsvModalOpen(false)}
        >
          <div
            style={{ background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-default)', maxWidth: 560, width: '100%', padding: 24, boxShadow: '0 24px 48px rgba(0,0,0,0.28)', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Upload size={17} color="#0a66c2" /> Upload CSV & Auto-Send LinkedIn DMs
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Leads save into Lead Management, Groq AI drafts messages, and the Chrome Extension dispatches them automatically.
                </div>
              </div>
              {!uploadingCsv && <button className="btn btn-ghost btn-sm" onClick={() => setIsCsvModalOpen(false)}><X size={16} /></button>}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', borderRadius: 8, background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', marginBottom: 14, fontSize: 11.5 }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Columns: <strong>Name, Company, Designation, LinkedIn URL, Interest, Status</strong>
              </span>
              <button type="button" className="btn btn-ghost btn-xs" style={{ color: '#2563eb', flexShrink: 0 }} onClick={handleDownloadLinkedInSampleCsv}>
                <Download size={12} /> Sample CSV
              </button>
            </div>

            {csvModalError && (
              <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#dc2626', fontSize: 12, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={14} style={{ flexShrink: 0 }} /> {csvModalError}
              </div>
            )}

            <form onSubmit={handleCsvCampaignSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Campaign Name (Optional)</label>
                  <input
                    className="input"
                    placeholder="Auto-named from CSV file if blank"
                    value={csvCampForm.name}
                    onChange={e => setCsvCampForm(p => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Save Leads Into Category</label>
                  <select className="input" value={csvCampForm.categoryId} onChange={e => setCsvCampForm(p => ({ ...p, categoryId: e.target.value }))}>
                    <option value="">-- Optional / No Category --</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div
                style={{
                  padding: '20px 16px', borderRadius: 8, border: '2px dashed var(--border-default)',
                  background: 'var(--bg-hover)', textAlign: 'center', cursor: 'pointer',
                }}
                onClick={() => csvInputRef.current?.click()}
              >
                <Upload size={22} color="#0a66c2" style={{ margin: '0 auto 6px' }} />
                {csvFile ? (
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{csvFile.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{(csvFile.size / 1024).toFixed(1)} KB</div>
                  </div>
                ) : (
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Click to select your <strong>.csv</strong> or <strong>.tsv</strong> file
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

              <div>
                <label className="form-label">Value Proposition / Pitch</label>
                <textarea
                  className="input"
                  style={{ minHeight: 62 }}
                  value={csvCampForm.valueProposition}
                  onChange={e => setCsvCampForm(p => ({ ...p, valueProposition: e.target.value }))}
                />
              </div>

              <div>
                <label className="form-label">Call to Action (CTA)</label>
                <input
                  className="input"
                  value={csvCampForm.ctaText}
                  onChange={e => setCsvCampForm(p => ({ ...p, ctaText: e.target.value }))}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={csvCampForm.useAi}
                  onChange={e => setCsvCampForm(p => ({ ...p, useAi: e.target.checked }))}
                />
                <span>Personalize each CSV lead with Groq AI</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={csvCampForm.startAutoImmediately}
                  onChange={e => setCsvCampForm(p => ({ ...p, startAutoImmediately: e.target.checked }))}
                />
                <span>Start Auto-Sending immediately after upload (if Chrome Extension is connected)</span>
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-ghost btn-sm" disabled={uploadingCsv} onClick={() => setIsCsvModalOpen(false)}>Cancel</button>
                <button
                  type="submit"
                  className="btn btn-solid btn-sm"
                  style={{ background: '#0a66c2', color: '#fff' }}
                  disabled={uploadingCsv || !csvFile}
                >
                  {uploadingCsv ? 'Uploading & Starting Auto...' : 'Upload CSV & Start Auto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
