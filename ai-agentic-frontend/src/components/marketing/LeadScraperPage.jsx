import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  Radar, Search, Download, RefreshCw, Loader2, ExternalLink, CheckCircle2,
  AlertCircle, Trash2, UserPlus, Home, GraduationCap, MapPin, DollarSign, Flame, Clock,
  Phone, Mail, MessageCircle, Copy, Sparkles, Send
} from 'lucide-react';
import {
  getLeadScraperConfig,
  updateLeadScraperConfig,
  scanLeadScraperNow,
  listScrapedLeads,
  saveScrapedLeadToCrm,
  saveAllScrapedLeadsToCrm,
  generateLeadScraperDraft,
  deleteScrapedLead,
  downloadScrapedLeadsCsv,
  copyTextToClipboard,
} from '../../services/apiClient';
import { PaginationBar } from './PaginationBar';

const BHK_OPTIONS = ['1BHK', '2BHK', '3BHK', 'STUDIO'];
const K12_OPTIONS = [
  { id: 'AR_VR_LAB', label: 'AR/VR Lab' },
  { id: 'STEM_ROBOTICS', label: 'STEM & Robotics' },
  { id: 'VR_CURRICULUM', label: 'VR Course & Kits' },
  { id: 'ATL_NEP_LAB', label: 'ATL / NEP 2020' },
];
const DRONE_OPTIONS = [
  { id: 'SURVEILLANCE_UAV', label: 'Surveillance UAV' },
  { id: 'INDUSTRIAL_INSPECTION', label: 'Industrial Inspection' },
  { id: 'MAPPING_LIDAR', label: 'LiDAR & Mapping' },
  { id: 'AGRI_DRONE', label: 'Agri & Fleet' },
];

const buildDefaultDraft = (item, mode = 'REAL_ESTATE') => {
  if (item.outreachDraft && item.outreachDraft.trim()) return item.outreachDraft;
  const rawName = (item.authorName || '').trim();
  const isK12 = mode === 'K12_AR_VR' || mode === true;
  const isDrone = mode === 'O2I_DRONE';
  const greet = rawName && !rawName.startsWith('u/') && !rawName.includes('.')
    ? rawName.split(/[-|@(]/)[0].trim()
    : (isK12 ? 'Principal / Team' : (isDrone ? 'Operations Team' : 'there'));
  if (isK12) {
    const solMap = {
      AR_VR_LAB: 'Turnkey K-12 AR/VR Classroom Labs',
      STEM_ROBOTICS: 'AI, IoT & App-Based STEM Robotics Labs',
      VR_CURRICULUM: 'Hands-On Virtual Reality Course Junior & DIY STEM Kits',
      ATL_NEP_LAB: 'NEP 2020 & Atal Tinkering (ATL) AR/VR Innovation Labs',
    };
    const sol = solMap[item.bhkType] || 'K-12 AR/VR & STEM Robotics Labs';
    return `Hello ${greet}, at O2i (Oxygen to Innovation — https://o2i.tech/) we help schools deploy ${sol} where students build and learn through immersive 3D/VR, AI & IoT. Happy to share a quick demo & campus rollout plan for ${item.city || 'your school'}!`;
  }
  if (isDrone) {
    const droneSolMap = {
      SURVEILLANCE_UAV: 'Autonomous Surveillance, Perimeter Security & Defense UAV Systems',
      INDUSTRIAL_INSPECTION: 'Autonomous Thermal & Optical Industrial Inspection Drones',
      MAPPING_LIDAR: 'RTK & LiDAR Aerial Mapping / Surveying UAV Systems',
      AGRI_DRONE: 'High-Payload Precision Agriculture & Enterprise Drone Fleets',
    };
    const sol = droneSolMap[item.bhkType] || 'Autonomous Surveillance & Industrial UAV Systems';
    return `Hello ${greet}, at O2i-Drone we deliver ${sol} built for field autonomy, live telemetry, and measurable ROI${item.city ? ` in ${item.city}` : ''}. Happy to share technical specs or arrange a live flight demo!`;
  }
  const unit = item.bhkType && item.bhkType !== 'OTHER' ? `${item.bhkType} condo/apartment` : 'Toronto home';
  const action = item.intentType === 'BUY' ? 'buy' : 'rent';
  const area = item.city || 'Toronto';
  const budgetTxt = item.budget ? ` around ${item.budget}` : '';
  return `Hi ${greet}, I saw your post looking to ${action} a ${unit} in ${area}${budgetTxt}. I'm with RE/MAX Toronto and can share matching listings right away — let me know if you'd like details!`;
};

const getPlatformTarget = (item, draftMsg, mode = 'REAL_ESTATE') => {
  const url = (item.authorProfileUrl || item.sourceUrl || '').trim();
  const lower = `${item.source || ''} ${url}`.toLowerCase();

  if (lower.includes('facebook.com') || lower.includes('fb.com')) {
    return {
      platform: 'Facebook',
      btnLabel: 'Copy AI Msg & Open Facebook ↗',
      color: '#1877f2',
      openUrl: item.authorProfileUrl || item.sourceUrl,
      toast: 'AI message copied! Paste (Ctrl+V) in Facebook message or comment.',
    };
  }
  if (lower.includes('reddit.com') || (item.authorName || '').includes('u/')) {
    const match = (item.authorProfileUrl || item.authorName || '').match(/u\/([A-Za-z0-9_-]+)/);
    const uname = match ? match[1] : '';
    const brandSubj = mode === 'O2I_DRONE' ? 'O2i-Drone' : (mode === 'K12_AR_VR' ? 'O2i K-12 AR/VR' : 'RE/MAX Toronto');
    const redditDmUrl = uname
      ? `https://www.reddit.com/message/compose/?to=${encodeURIComponent(uname)}&subject=${encodeURIComponent(`${brandSubj} · ${item.bhkType || ''} ${item.city || ''}`)}&message=${encodeURIComponent(draftMsg || '')}`
      : (item.sourceUrl || item.authorProfileUrl);
    return {
      platform: 'Reddit',
      btnLabel: uname ? `Copy & Reddit DM (u/${uname}) ↗` : 'Copy Msg & Open Reddit ↗',
      color: '#ff4500',
      openUrl: redditDmUrl,
      toast: uname ? `AI message copied & pre-filled for Reddit DM to u/${uname}!` : 'AI message copied! Paste on Reddit post.',
    };
  }
  if (lower.includes('linkedin.com')) {
    return {
      platform: 'LinkedIn',
      btnLabel: 'Copy AI Msg & Open LinkedIn ↗',
      color: '#0a66c2',
      openUrl: item.authorProfileUrl || item.sourceUrl,
      toast: 'AI message copied! Paste in LinkedIn message or comment.',
    };
  }
  if (lower.includes('redflagdeals.com')) {
    return {
      platform: 'RedFlagDeals',
      btnLabel: 'Copy AI Msg & Open RedFlagDeals ↗',
      color: '#dc2626',
      openUrl: item.sourceUrl || item.authorProfileUrl,
      toast: 'AI message copied! Paste reply on RedFlagDeals thread.',
    };
  }
  if (lower.includes('urbantoronto.ca')) {
    return {
      platform: 'UrbanToronto',
      btnLabel: 'Copy AI Msg & Open UrbanToronto ↗',
      color: '#0f766e',
      openUrl: item.sourceUrl || item.authorProfileUrl,
      toast: 'AI message copied! Paste reply on UrbanToronto forum.',
    };
  }
  if (lower.includes('x.com') || lower.includes('twitter.com')) {
    return {
      platform: 'X / Twitter',
      btnLabel: 'Copy AI Msg & Open X Post ↗',
      color: '#0f172a',
      openUrl: item.sourceUrl || item.authorProfileUrl,
      toast: 'AI message copied! Paste reply or DM on X.',
    };
  }
  if (lower.includes('quora.com')) {
    return {
      platform: 'Quora',
      btnLabel: 'Copy AI Msg & Open Quora ↗',
      color: '#b92b27',
      openUrl: item.sourceUrl || item.authorProfileUrl,
      toast: 'AI message copied! Paste answer/DM on Quora.',
    };
  }
  return {
    platform: item.source || 'Website',
    btnLabel: `Copy AI Msg & Open ${item.source || 'Website'} ↗`,
    color: '#2563eb',
    openUrl: item.sourceUrl || item.authorProfileUrl,
    toast: 'AI message copied! Paste on the opened website.',
  };
};

export const LeadScraperPage = () => {
  const authUser = useSelector((s) => s.auth.user);
  const [config, setConfig] = useState(null);
  const [stats, setStats] = useState({ total: 0, bhk1: 0, bhk2: 0, bhk3: 0, hot: 0, syncedToCrm: 0 });
  const scraperMode = config?.mode || stats?.mode || (
    authUser?.tenantSlug === 'k12-ar-vr' ? 'K12_AR_VR'
      : (authUser?.tenantSlug === 'o2i-drone' ? 'O2I_DRONE' : 'REAL_ESTATE')
  );
  const isK12Mode = scraperMode === 'K12_AR_VR';
  const isDroneMode = scraperMode === 'O2I_DRONE';
  const [items, setItems] = useState([]);
  const [draftsById, setDraftsById] = useState({});
  const [regenId, setRegenId] = useState('');

  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  // Filters, Sorting & Pagination
  const [bhkFilter, setBhkFilter] = useState('ALL');
  const [intentFilter, setIntentFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST');
  const [searchQ, setSearchQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Config draft fields
  const initK12 = authUser?.tenantSlug === 'k12-ar-vr';
  const initDrone = authUser?.tenantSlug === 'o2i-drone';
  const [city, setCity] = useState(initDrone ? 'India & Toronto, Canada' : 'Toronto, Canada');
  const [selectedBhks, setSelectedBhks] = useState(
    initK12
      ? ['AR_VR_LAB', 'STEM_ROBOTICS', 'VR_CURRICULUM', 'ATL_NEP_LAB']
      : (initDrone ? ['SURVEILLANCE_UAV', 'INDUSTRIAL_INSPECTION', 'MAPPING_LIDAR', 'AGRI_DRONE'] : ['1BHK', '2BHK', '3BHK'])
  );
  const [intentType, setIntentType] = useState('ALL');
  const [subreddits, setSubreddits] = useState(
    initK12
      ? 'OntarioTeachers,edtech,k12sysadmin,Teachers,CanadianTeachers'
      : (initDrone ? 'UAV,drones,CommercialDrones,surveying,gis' : 'TorontoRealEstate,RealEstateCanada,PersonalFinanceCanada,TorontoRenting,askTO,MortgagesCanada')
  );
  const [autoSaveToCrm, setAutoSaveToCrm] = useState(true);
  const [autoEnabled, setAutoEnabled] = useState(true);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const showMsg = (msg, isErr = false) => {
    if (isErr) {
      setError(msg);
      setNotice('');
    } else {
      setNotice(msg);
      setError('');
    }
  };

  const syncDraftState = (list, modeArg = scraperMode) => {
    setDraftsById((prev) => {
      const next = { ...prev };
      list.forEach((it) => {
        if (!next[it.id]) next[it.id] = buildDefaultDraft(it, modeArg);
      });
      return next;
    });
  };

  const loadAll = async (syncConfigFields = true) => {
    setLoading(true);
    try {
      const [cfg, res] = await Promise.all([
        getLeadScraperConfig(),
        listScrapedLeads({ bhk: bhkFilter, intent: intentFilter, q: searchQ, sort: sortBy }),
      ]);
      const detectedMode = cfg?.mode || res?.stats?.mode || (
        authUser?.tenantSlug === 'k12-ar-vr' ? 'K12_AR_VR'
          : (authUser?.tenantSlug === 'o2i-drone' ? 'O2I_DRONE' : 'REAL_ESTATE')
      );
      if (cfg) {
        setConfig(cfg);
        if (syncConfigFields) {
          setCity(cfg.city || (detectedMode === 'O2I_DRONE' ? 'India & Toronto, Canada' : 'Toronto, Canada'));
          const fallbackChips = detectedMode === 'K12_AR_VR'
            ? 'AR_VR_LAB,STEM_ROBOTICS,VR_CURRICULUM,ATL_NEP_LAB'
            : (detectedMode === 'O2I_DRONE' ? 'SURVEILLANCE_UAV,INDUSTRIAL_INSPECTION,MAPPING_LIDAR,AGRI_DRONE' : '1BHK,2BHK,3BHK');
          const arr = (cfg.bhkTypes || fallbackChips).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
          if (arr.length > 0) setSelectedBhks(arr);
          const cfgIntent = cfg.intentType || 'ALL';
          setIntentType(cfgIntent);
          setIntentFilter(cfgIntent);
          setSubreddits(cfg.subreddits || (
            detectedMode === 'K12_AR_VR'
              ? 'OntarioTeachers,edtech,k12sysadmin,Teachers,CanadianTeachers'
              : (detectedMode === 'O2I_DRONE' ? 'UAV,drones,CommercialDrones,surveying,gis' : 'TorontoRealEstate,RealEstateCanada,PersonalFinanceCanada,TorontoRenting,askTO,MortgagesCanada')
          ));
          setAutoSaveToCrm(cfg.autoSaveToCrm !== false);
          setAutoEnabled(Boolean(cfg.enabled));
        }
      }
      const list = Array.isArray(res?.items) ? res.items : [];
      setStats(res?.stats || { total: 0, bhk1: 0, bhk2: 0, bhk3: 0, hot: 0, syncedToCrm: 0 });
      setItems(list);
      syncDraftState(list, detectedMode);
    } catch (e) {
      showMsg(e.message || 'Could not load lead finder data', true);
    } finally {
      setLoading(false);
    }
  };

  const loadResultsOnly = async (bhk = bhkFilter, intent = intentFilter, q = searchQ, sort = sortBy) => {
    try {
      const res = await listScrapedLeads({ bhk, intent, q, sort });
      const list = Array.isArray(res?.items) ? res.items : [];
      setStats(res?.stats || stats);
      setItems(list);
      syncDraftState(list);
    } catch (e) {
      showMsg(e.message || 'Failed filtering results', true);
    }
  };

  useEffect(() => {
    loadAll(true);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [bhkFilter, intentFilter, sortBy, searchQ, pageSize]);

  const processedItems = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    const list = items.filter((it) => {
      const itTrack = (it.bhkType || '').toUpperCase();
      const itIntent = (it.intentType || '').toUpperCase();
      if ((isK12Mode || isDroneMode) && (['1BHK', '2BHK', '3BHK', 'STUDIO'].includes(itTrack) || ['BUY', 'RENT', 'INVEST'].includes(itIntent))) {
        return false;
      }
      if (bhkFilter !== 'ALL' && itTrack !== bhkFilter) return false;
      if (intentFilter === 'BUY') {
        if (itIntent !== 'BUY' && itIntent !== 'INVEST') return false;
      } else if (intentFilter !== 'ALL' && itIntent !== intentFilter) {
        return false;
      }
      if (q) {
        const hay = `${it.title || ''} ${it.snippet || ''} ${it.city || ''} ${it.authorName || ''} ${it.budget || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'NEWEST') return list;
    const isBuy = (it) => {
      const t = (it.intentType || '').toUpperCase();
      return t === 'BUY' || t === 'INVEST';
    };
    return [...list].sort((a, b) => {
      if (sortBy === 'BUY_FIRST') {
        const diff = (isBuy(a) ? 0 : 1) - (isBuy(b) ? 0 : 1);
        if (diff !== 0) return diff;
      } else if (sortBy === 'RENT_FIRST') {
        const aRent = (a.intentType || '').toUpperCase() === 'RENT' ? 0 : 1;
        const bRent = (b.intentType || '').toUpperCase() === 'RENT' ? 0 : 1;
        if (aRent !== bRent) return aRent - bRent;
      } else if (sortBy === 'SCHOOL_FIRST') {
        const aSch = (a.intentType || '').toUpperCase() === 'SCHOOL' ? 0 : 1;
        const bSch = (b.intentType || '').toUpperCase() === 'SCHOOL' ? 0 : 1;
        if (aSch !== bSch) return aSch - bSch;
      } else if (sortBy === 'PARTNER_FIRST') {
        const aPart = (a.intentType || '').toUpperCase() === 'PARTNER' ? 0 : 1;
        const bPart = (b.intentType || '').toUpperCase() === 'PARTNER' ? 0 : 1;
        if (aPart !== bPart) return aPart - bPart;
      } else if (sortBy === 'ENTERPRISE_FIRST') {
        const aEnt = (a.intentType || '').toUpperCase() === 'ENTERPRISE' ? 0 : 1;
        const bEnt = (b.intentType || '').toUpperCase() === 'ENTERPRISE' ? 0 : 1;
        if (aEnt !== bEnt) return aEnt - bEnt;
      } else if (sortBy === 'TENDER_FIRST') {
        const aTen = (a.intentType || '').toUpperCase() === 'TENDER' ? 0 : 1;
        const bTen = (b.intentType || '').toUpperCase() === 'TENDER' ? 0 : 1;
        if (aTen !== bTen) return aTen - bTen;
      }
      return (b.urgencyScore ?? 0) - (a.urgencyScore ?? 0);
    });
  }, [items, bhkFilter, intentFilter, searchQ, sortBy, isK12Mode, isDroneMode]);

  const totalPages = Math.max(1, Math.ceil(processedItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(
    () => processedItems.slice((safePage - 1) * pageSize, safePage * pageSize),
    [processedItems, safePage, pageSize]
  );

  const toggleBhkChip = (b) => {
    setSelectedBhks((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  };

  const defaultLocForMode = isDroneMode ? 'India & Toronto, Canada' : 'Toronto, Canada';
  const defaultTracksForMode = isK12Mode
    ? 'AR_VR_LAB,STEM_ROBOTICS,VR_CURRICULUM,ATL_NEP_LAB'
    : (isDroneMode ? 'SURVEILLANCE_UAV,INDUSTRIAL_INSPECTION,MAPPING_LIDAR,AGRI_DRONE' : '1BHK,2BHK,3BHK');

  const handleSaveConfig = async () => {
    setSavingCfg(true);
    try {
      const updated = await updateLeadScraperConfig({
        enabled: autoEnabled,
        city: city.trim() || defaultLocForMode,
        bhkTypes: selectedBhks.length > 0 ? selectedBhks.join(',') : defaultTracksForMode,
        intentType,
        subreddits: subreddits.trim(),
        autoSaveToCrm,
      });
      setConfig(updated);
      showMsg(`Scraper settings saved (${autoEnabled ? 'Auto-Scan every 6h ON' : 'Manual mode'}).`);
    } catch (e) {
      showMsg(e.message || 'Could not save config', true);
    } finally {
      setSavingCfg(false);
    }
  };

  const handleScanNow = async (clearExisting = false) => {
    setScanning(true);
    try {
      const res = await scanLeadScraperNow({
        city: city.trim() || defaultLocForMode,
        bhkTypes: selectedBhks.length > 0 ? selectedBhks.join(',') : defaultTracksForMode,
        intentType,
        subreddits: subreddits.trim(),
        autoSaveToCrm,
        clearExisting,
      });
      await loadAll(false);
      setPage(1);
      showMsg(res?.summary || (isK12Mode ? 'K-12 AR/VR client scan completed.' : (isDroneMode ? 'O2i-Drone UAV client scan completed.' : 'Toronto lead scan completed.')));
    } catch (e) {
      showMsg(e.message || 'Scan failed', true);
    } finally {
      setScanning(false);
    }
  };

  const handleRegenerateDraft = async (item) => {
    setRegenId(item.id);
    try {
      const updated = await generateLeadScraperDraft(item.id, { regenerate: true });
      setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
      if (updated?.outreachDraft) {
        setDraftsById((prev) => ({ ...prev, [item.id]: updated.outreachDraft }));
      }
      showMsg('Fresh AI outreach message generated!');
    } catch (e) {
      showMsg(e.message || 'Could not regenerate AI draft', true);
    } finally {
      setRegenId('');
    }
  };

  const handleCopyAndOpenPlatform = async (item) => {
    const msg = draftsById[item.id] ?? buildDefaultDraft(item, scraperMode);
    const target = getPlatformTarget(item, msg, scraperMode);
    const rawUrl = (target.openUrl || item.sourceUrl || '').trim();
    const safeUrl = rawUrl && !/^https?:\/\//i.test(rawUrl) ? `https://${rawUrl}` : rawUrl;
    if (safeUrl) {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
    await copyTextToClipboard(msg);
    showMsg(safeUrl ? target.toast : 'AI message copied (no post link found).');
  };

  const handleOpenWhatsApp = async (item) => {
    const msg = draftsById[item.id] ?? buildDefaultDraft(item, scraperMode);
    const digits = (item.contactPhone || '').replace(/[^0-9]/g, '');
    const isIndiaLoc = (item.city || city || '').toLowerCase().includes('india');
    const waNum = digits.length === 10 ? `${isIndiaLoc ? '91' : '1'}${digits}` : digits;
    window.open(`https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    await copyTextToClipboard(msg);
  };

  const handleSaveOne = async (id) => {
    try {
      const updated = await saveScrapedLeadToCrm(id);
      setItems((prev) => prev.map((it) => (it.id === id ? updated : it)));
      setStats((s) => ({ ...s, syncedToCrm: (s.syncedToCrm || 0) + 1 }));
      showMsg('Prospect saved into Lead Management!');
    } catch (e) {
      showMsg(e.message || 'Failed saving lead', true);
    }
  };

  const handleSaveAll = async () => {
    setSyncingAll(true);
    try {
      const res = await saveAllScrapedLeadsToCrm();
      await loadResultsOnly();
      showMsg(`Synced ${res?.synced ?? 0} prospect(s) into Lead Management!`);
    } catch (e) {
      showMsg(e.message || 'Sync all failed', true);
    } finally {
      setSyncingAll(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const blob = await downloadScrapedLeadsCsv(bhkFilter, intentFilter);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = isK12Mode ? 'o2i-k12-arvr-clients.csv' : (isDroneMode ? 'o2i-drone-clients.csv' : 'toronto-real-estate-leads.csv');
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      showMsg(e.message || 'CSV export failed', true);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteScrapedLead(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch (e) {
      showMsg(e.message || 'Delete failed', true);
    }
  };

  return (
    <div style={{ padding: '0 4px 40px' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div className="page-tag">
            {isK12Mode
              ? 'O2i - K12 AR VR · EdTech Client Scraper (o2i.tech)'
              : (isDroneMode ? 'O2i-Drone · Autonomous UAV & Drone Client Scraper' : 'Marketing · Real Estate Intent Scraper (Option A)')}
          </div>
          <h2 style={{ margin: '4px 0 6px' }}>
            {isK12Mode
              ? 'O2i K-12 AR/VR & STEM Client Finder'
              : (isDroneMode ? 'O2i-Drone Autonomous UAV & Enterprise Client Finder' : 'Toronto Lead Finder (1BHK / 2BHK / 3BHK)')}
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            {isK12Mode
              ? <>Finds CBSE/ICSE/IB <strong>Schools, Principals &amp; School Chains</strong> looking for <strong>AR/VR Labs, AI &amp; Robotics, DIY IoT Kits &amp; NEP/ATL Labs</strong> (<a href="https://o2i.tech/" target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>o2i.tech</a>) — with email/phone extraction, LinkedIn links &amp; 1-click AI outreach.</>
              : (isDroneMode
                ? <>Discovers enterprise buyers, EPC/infrastructure teams, agriculture fleets &amp; tenders looking for <strong>Surveillance UAVs, Industrial Inspection, LiDAR Mapping &amp; Agri Drones</strong> — with email/phone extraction, LinkedIn profiles &amp; 1-click AI outreach.</>
                : <>Pulls live <strong>Buy &amp; Rent</strong> seekers (name, phone/email when shared, BHK &amp; budget) from Reddit, Facebook Groups, RedFlagDeals, UrbanToronto, X &amp; Kijiji — plus 1-click AI draft copy &amp; direct reply.</>)}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleExportCsv}>
            <Download size={13} /> Export CSV
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleSaveAll} disabled={syncingAll}>
            <UserPlus size={13} /> {syncingAll ? 'Syncing...' : 'Sync All to Leads'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleScanNow(true)} disabled={scanning} title="Clear old leads & re-fetch fresh enriched leads">
            <RefreshCw size={13} /> Clear &amp; Fresh Scan
          </button>
          <button
            type="button"
            className="btn btn-solid btn-sm"
            style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', border: 'none' }}
            onClick={() => handleScanNow(false)}
            disabled={scanning}
          >
            {scanning ? <Loader2 size={13} className="spin" /> : <Radar size={13} />}
            {scanning
              ? (isK12Mode ? 'Scanning Schools & EdTech...' : (isDroneMode ? 'Scanning UAV & Drone Buyers...' : 'Scanning Toronto...'))
              : (isK12Mode ? 'Scan K12 Clients Now' : (isDroneMode ? 'Scan Drone Clients Now' : 'Scan Toronto Leads Now'))}
          </button>
        </div>
      </div>

      {notice && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.28)', color: '#16a34a', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={14} /> {notice}
        </div>
      )}
      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.28)', color: '#dc2626', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={14} /> {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="stats-grid cols-4" style={{ marginBottom: 16 }}>
        {isK12Mode ? (
          <>
            <div className="stat-card">
              <div className="stat-label">Total K-12 Client Leads</div>
              <div className="stat-value">{stats.total ?? 0}</div>
              <div className="stat-desc">Schools: {stats.schools ?? 0} · Partners/RFPs: {stats.partners ?? 0} · {stats.syncedToCrm ?? 0} in Leads</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">AR/VR Classroom Labs</div>
              <div className="stat-value" style={{ color: '#2563eb' }}>{stats.arVrLab ?? 0}</div>
              <div className="stat-desc">Virtual &amp; Augmented Reality school labs</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">STEM &amp; Robotics Labs</div>
              <div className="stat-value" style={{ color: '#7c3aed' }}>{stats.stemRobotics ?? 0}</div>
              <div className="stat-desc">AI, IoT &amp; app-based robotics labs</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">VR Course / ATL &amp; HOT</div>
              <div className="stat-value" style={{ color: '#ea580c' }}>{(stats.vrCurriculum ?? 0) + (stats.atlNep ?? 0)} / {stats.hot ?? 0} HOT</div>
              <div className="stat-desc">VR Junior kits, ATL/NEP 2020 &amp; tenders</div>
            </div>
          </>
        ) : isDroneMode ? (
          <>
            <div className="stat-card">
              <div className="stat-label">Total Drone Prospects</div>
              <div className="stat-value">{stats.total ?? 0}</div>
              <div className="stat-desc">Buyers: {stats.enterpriseBuyers ?? 0} · Tenders/RFPs: {stats.tenders ?? 0} · {stats.syncedToCrm ?? 0} in Leads</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Surveillance &amp; Defense UAV</div>
              <div className="stat-value" style={{ color: '#2563eb' }}>{stats.surveillanceUav ?? 0}</div>
              <div className="stat-desc">Autonomous perimeter &amp; tactical UAVs</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Inspection &amp; LiDAR</div>
              <div className="stat-value" style={{ color: '#7c3aed' }}>{(stats.industrialInspection ?? 0) + (stats.mappingLidar ?? 0)}</div>
              <div className="stat-desc">Industrial inspection ({stats.industrialInspection ?? 0}) &amp; LiDAR ({stats.mappingLidar ?? 0})</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Agri Fleet &amp; HOT Leads</div>
              <div className="stat-value" style={{ color: '#ea580c' }}>{stats.agriDrone ?? 0} / {stats.hot ?? 0} HOT</div>
              <div className="stat-desc">Precision agri &amp; high-urgency buyers</div>
            </div>
          </>
        ) : (
          <>
            <div className="stat-card">
              <div className="stat-label">Total Toronto Seekers</div>
              <div className="stat-value">{stats.total ?? 0}</div>
              <div className="stat-desc">Buy: {stats.buy ?? 0} · Rent: {stats.rent ?? 0} · {stats.syncedToCrm ?? 0} in Leads</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">1BHK / 1BR Seekers</div>
              <div className="stat-value" style={{ color: '#2563eb' }}>{stats.bhk1 ?? 0}</div>
              <div className="stat-desc">1-Bedroom apartments &amp; condos</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">2BHK / 2BR Seekers</div>
              <div className="stat-value" style={{ color: '#7c3aed' }}>{stats.bhk2 ?? 0}</div>
              <div className="stat-desc">2-Bedroom condos &amp; suites</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">3BHK+ &amp; High Urgency</div>
              <div className="stat-value" style={{ color: '#ea580c' }}>{stats.bhk3 ?? 0} / {stats.hot ?? 0} HOT</div>
              <div className="stat-desc">Family units &amp; urgent movers</div>
            </div>
          </>
        )}
      </div>

      {/* Scraper Config Card */}
      <div className="card" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
            {isK12Mode ? <GraduationCap size={16} color="#2563eb" /> : (isDroneMode ? <Radar size={16} color="#2563eb" /> : <Home size={15} color="#2563eb" />)}
            {isK12Mode
              ? 'K-12 AR/VR & STEM Target Configuration (o2i.tech)'
              : (isDroneMode ? 'O2i-Drone UAV & Enterprise Target Configuration' : 'Target Configuration (Toronto, GTA)')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 700, color: autoEnabled ? '#16a34a' : 'var(--text-secondary)' }}>
              <input type="checkbox" checked={autoEnabled} onChange={(e) => setAutoEnabled(e.target.checked)} />
              Auto-Scan Every 6h ({autoEnabled ? 'ON' : 'OFF'})
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600 }}>
              <input type="checkbox" checked={autoSaveToCrm} onChange={(e) => setAutoSaveToCrm(e.target.checked)} />
              Auto-Save into Lead Management
            </label>
            <button type="button" className="btn btn-xs btn-ghost" onClick={handleSaveConfig} disabled={savingCfg}>
              {savingCfg ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.6fr 0.9fr 1.8fr', gap: 10, alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>{(isK12Mode || isDroneMode) ? 'Target Region / Cities' : 'City / Metro'}</label>
            <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
              {isK12Mode ? 'O2i Solution Tracks' : (isDroneMode ? 'Drone Solution Tracks' : 'Target BHK / Bedrooms')}
            </label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(isK12Mode ? K12_OPTIONS : (isDroneMode ? DRONE_OPTIONS : BHK_OPTIONS.map((b) => ({ id: b, label: b })))).map((opt) => {
                const active = selectedBhks.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleBhkChip(opt.id)}
                    style={{
                      padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                      border: active ? 'none' : '1px solid var(--border-default)',
                      background: active ? '#2563eb' : 'var(--bg-hover)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>{(isK12Mode || isDroneMode) ? 'Client Segment' : 'Buyer / Renter'}</label>
            <select
              className="input"
              value={intentType}
              onChange={(e) => {
                const next = e.target.value;
                setIntentType(next);
                setIntentFilter(next);
                loadResultsOnly(bhkFilter, next, searchQ, sortBy);
              }}
            >
              {isK12Mode ? (
                <>
                  <option value="ALL">Schools &amp; Partners</option>
                  <option value="SCHOOL">Schools / Principals Only</option>
                  <option value="PARTNER">Chains / Tenders Only</option>
                </>
              ) : isDroneMode ? (
                <>
                  <option value="ALL">Buyers &amp; Tenders</option>
                  <option value="ENTERPRISE">Enterprise Buyers Only</option>
                  <option value="TENDER">Tenders / RFPs Only</option>
                </>
              ) : (
                <>
                  <option value="ALL">Buy &amp; Rent</option>
                  <option value="RENT">Rent Only</option>
                  <option value="BUY">Buy Only</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
              {isK12Mode ? 'EdTech Communities (Reddit)' : (isDroneMode ? 'UAV & Drone Communities (Reddit)' : 'Toronto Communities (Reddit)')}
            </label>
            <input className="input" value={subreddits} onChange={(e) => setSubreddits(e.target.value)} />
          </div>
        </div>

        {config?.lastRunSummary && (
          <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={12} /> Last scan: {config.lastRunSummary}
          </div>
        )}
      </div>

      {/* Filter & Sort Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {(isK12Mode
            ? [{ id: 'ALL', label: 'All Solutions' }, ...K12_OPTIONS]
            : (isDroneMode
              ? [{ id: 'ALL', label: 'All UAV Tracks' }, ...DRONE_OPTIONS]
              : ['ALL', '1BHK', '2BHK', '3BHK', 'STUDIO'].map((b) => ({ id: b, label: b === 'ALL' ? 'All BHK' : b })))
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              className={`btn btn-xs ${bhkFilter === b.id ? 'btn-solid' : 'btn-ghost'}`}
              style={bhkFilter === b.id ? { background: '#2563eb', color: '#fff', border: 'none' } : undefined}
              onClick={() => { setBhkFilter(b.id); loadResultsOnly(b.id, intentFilter, searchQ, sortBy); }}
            >
              {b.label}
            </button>
          ))}

          <span style={{ width: 1, height: 18, background: 'var(--border-default)', margin: '0 2px' }} />

          {(isK12Mode
            ? [
                { id: 'ALL', label: `All (${stats.total ?? 0})`, activeBg: '#0f172a' },
                { id: 'SCHOOL', label: `Schools (${stats.schools ?? 0})`, activeBg: '#16a34a' },
                { id: 'PARTNER', label: `Chains / Tenders (${stats.partners ?? 0})`, activeBg: '#7c3aed' },
              ]
            : isDroneMode
            ? [
                { id: 'ALL', label: `All (${stats.total ?? 0})`, activeBg: '#0f172a' },
                { id: 'ENTERPRISE', label: `Enterprise Buyers (${stats.enterpriseBuyers ?? 0})`, activeBg: '#16a34a' },
                { id: 'TENDER', label: `Tenders / RFPs (${stats.tenders ?? 0})`, activeBg: '#7c3aed' },
              ]
            : [
                { id: 'ALL', label: `All (${stats.total ?? 0})`, activeBg: '#0f172a' },
                { id: 'BUY', label: `Buy (${stats.buy ?? 0})`, activeBg: '#16a34a' },
                { id: 'RENT', label: `Rent (${stats.rent ?? 0})`, activeBg: '#7c3aed' },
              ]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`btn btn-xs ${intentFilter === opt.id ? 'btn-solid' : 'btn-ghost'}`}
              style={intentFilter === opt.id ? { background: opt.activeBg, color: '#fff', border: 'none' } : undefined}
              onClick={() => { setIntentFilter(opt.id); loadResultsOnly(bhkFilter, opt.id, searchQ, sortBy); }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="input"
            style={{ width: 165, padding: '4px 8px', fontSize: 12, height: 30 }}
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); loadResultsOnly(bhkFilter, intentFilter, searchQ, e.target.value); }}
            title="Sort scraped leads"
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
            <option value="HOT_FIRST">Sort: HOT / Urgency</option>
          </select>
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 28, width: 210, fontSize: 12 }}
              placeholder={isK12Mode ? 'Filter school, city, lab...' : (isDroneMode ? 'Filter drone track, company, region...' : 'Filter area, budget, name...')}
              value={searchQ}
              onChange={(e) => { setSearchQ(e.target.value); loadResultsOnly(bhkFilter, intentFilter, e.target.value, sortBy); }}
            />
          </div>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => loadAll(false)}>
            <RefreshCw size={12} />
          </button>
        </div>
      </div>

      {/* Results List */}
      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          {isK12Mode ? 'Loading K-12 AR/VR client prospects...' : (isDroneMode ? 'Loading O2i-Drone UAV prospects...' : 'Loading Toronto prospects...')}
        </div>
      ) : processedItems.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          <Radar size={32} style={{ opacity: 0.45, marginBottom: 8 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>No Matching Prospects</div>
          <div style={{ fontSize: 13 }}>
            {items.length === 0
              ? (isK12Mode
                ? <>Click <strong>Scan K12 Clients Now</strong> above to discover CBSE/ICSE/IB schools, principals &amp; tenders matching <strong>o2i.tech</strong> AR/VR &amp; STEM Labs.</>
                : (isDroneMode
                  ? <>Click <strong>Scan Drone Clients Now</strong> above to discover enterprise UAV buyers, LiDAR survey leads, inspection companies &amp; drone tenders.</>
                  : <>Click <strong>Scan Toronto Leads Now</strong> above to pull live Buy &amp; Rent seekers from Reddit, Facebook, RedFlagDeals, UrbanToronto, X &amp; Kijiji.</>))
              : 'No prospects match the active filters. Try resetting filters above.'}
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: 14 }}>
            {paginatedItems.map((item) => {
            const currentDraft = draftsById[item.id] ?? buildDefaultDraft(item, scraperMode);
            const target = getPlatformTarget(item, currentDraft, scraperMode);
            return (
              <div key={item.id} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10, borderTop: `3px solid ${item.status === 'HOT' ? '#ea580c' : target.color}` }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 99, background: 'rgba(37,99,235,0.12)', color: '#2563eb' }}>
                        {item.bhkType}
                      </span>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 99,
                          background: item.intentType === 'BUY' ? 'rgba(22,163,74,0.14)' : 'rgba(124,58,237,0.12)',
                          color: item.intentType === 'BUY' ? '#15803d' : '#7c3aed',
                        }}
                      >
                        {item.intentType}
                      </span>
                      {item.status === 'HOT' && (
                        <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 99, background: 'rgba(234,88,12,0.14)', color: '#ea580c', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Flame size={10} /> HOT ({item.urgencyScore})
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: target.color }}>{item.source}</span>
                  </div>

                  {/* Prospect Identity + Contact Pills */}
                  <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 3 }}>
                    {item.authorName || 'Toronto Seeker'}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    {item.title}
                  </div>
                  <p style={{ margin: '0 0 8px', fontSize: 12, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                    {item.snippet}
                  </p>

                  {/* Location, Budget, Phone, Email */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 11.5, marginBottom: 10 }}>
                    <span style={{ padding: '3px 8px', borderRadius: 6, background: 'var(--bg-hover)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={11} /> {item.city || 'Toronto'}
                    </span>
                    {item.budget && (
                      <span style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(34,197,94,0.1)', color: '#16a34a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <DollarSign size={11} /> {item.budget}
                      </span>
                    )}
                    {item.contactPhone ? (
                      <a href={`tel:${item.contactPhone}`} style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(37,99,235,0.12)', color: '#2563eb', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Phone size={11} /> {item.contactPhone}
                      </a>
                    ) : (
                      <span style={{ padding: '3px 8px', borderRadius: 6, background: 'var(--bg-hover)', color: 'var(--text-muted)', fontSize: 11 }}>
                        No phone in post · Direct {target.platform} ID ready
                      </span>
                    )}
                    {item.contactEmail && (
                      <a
                        href={`mailto:${item.contactEmail}?subject=${encodeURIComponent(isK12Mode ? `O2i K12 AR/VR & STEM Lab Proposal · ${item.bhkType}` : (isDroneMode ? `O2i-Drone Autonomous UAV Solutions · ${item.bhkType}` : `RE/MAX Toronto · ${item.bhkType}`))}&body=${encodeURIComponent(currentDraft)}`}
                        style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(124,58,237,0.12)', color: '#7c3aed', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <Mail size={11} /> {item.contactEmail}
                      </a>
                    )}
                  </div>

                  {/* Editable AI Outreach Draft Box */}
                  <div style={{ background: 'var(--bg-hover)', padding: 10, borderRadius: 8, border: '1px solid var(--border-default)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Sparkles size={11} color="#7c3aed" /> AI Outreach Draft (Auto-Copied on Click)
                      </span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost"
                          onClick={async () => { await copyTextToClipboard(currentDraft); showMsg('AI draft copied!'); }}
                          title="Copy draft text"
                        >
                          <Copy size={10} /> Copy
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost"
                          onClick={() => handleRegenerateDraft(item)}
                          disabled={regenId === item.id}
                          title="Regenerate with Groq AI"
                        >
                          {regenId === item.id ? <Loader2 size={10} className="spin" /> : <Sparkles size={10} />} AI Rewrite
                        </button>
                      </div>
                    </div>
                    <textarea
                      className="input"
                      rows={3}
                      style={{ fontSize: 12, lineHeight: 1.45, width: '100%' }}
                      value={currentDraft}
                      onChange={(e) => setDraftsById((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    />
                  </div>
                </div>

                {/* Card Footer: 1-Click Copy & Open Facebook/Reddit/Website + WhatsApp + Save Lead */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-default)', gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-xs btn-solid"
                      style={{ background: target.color, color: '#fff', border: 'none' }}
                      onClick={() => handleCopyAndOpenPlatform(item)}
                    >
                      <Send size={11} /> {target.btnLabel}
                    </button>

                    {item.contactPhone && (
                      <button
                        type="button"
                        className="btn btn-xs btn-solid"
                        style={{ background: '#16a34a', color: '#fff', border: 'none' }}
                        onClick={() => handleOpenWhatsApp(item)}
                      >
                        <MessageCircle size={11} /> WhatsApp
                      </button>
                    )}

                    {item.sourceUrl && (
                      <a className="btn btn-xs btn-ghost" href={item.sourceUrl} target="_blank" rel="noreferrer" title="Open original post">
                        <ExternalLink size={11} /> Post
                      </a>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {item.savedToCrm ? (
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <CheckCircle2 size={12} /> In Leads
                      </span>
                    ) : (
                      <button type="button" className="btn btn-xs btn-ghost" onClick={() => handleSaveOne(item.id)}>
                        <UserPlus size={11} /> Add Lead
                      </button>
                    )}
                    <button type="button" className="btn btn-xs btn-ghost" style={{ color: '#dc2626', padding: 4 }} onClick={() => handleDelete(item.id)}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
          <PaginationBar
            page={safePage}
            pageSize={pageSize}
            totalItems={processedItems.length}
            onPageChange={setPage}
            onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
            pageSizeOptions={[12, 24, 48]}
            itemLabel="prospects"
          />
        </>
      )}
    </div>
  );
};
