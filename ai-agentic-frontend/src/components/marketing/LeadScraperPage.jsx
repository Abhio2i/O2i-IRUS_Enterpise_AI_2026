import React, { useEffect, useMemo, useState } from 'react';
import {
  Radar, Search, Download, RefreshCw, Loader2, ExternalLink, CheckCircle2,
  AlertCircle, Trash2, UserPlus, Home, MapPin, DollarSign, Flame, Clock,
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

const buildDefaultDraft = (item) => {
  if (item.outreachDraft && item.outreachDraft.trim()) return item.outreachDraft;
  const rawName = (item.authorName || '').trim();
  const greet = rawName && !rawName.startsWith('u/') && !rawName.includes('.') ? rawName.split('(')[0].trim() : 'there';
  const unit = item.bhkType && item.bhkType !== 'OTHER' ? `${item.bhkType} condo/apartment` : 'Toronto home';
  const action = item.intentType === 'BUY' ? 'buy' : 'rent';
  const area = item.city || 'Toronto';
  const budgetTxt = item.budget ? ` around ${item.budget}` : '';
  return `Hi ${greet}, I saw your post looking to ${action} a ${unit} in ${area}${budgetTxt}. I'm with RE/MAX Toronto and can share matching listings right away — let me know if you'd like details!`;
};

const getPlatformTarget = (item, draftMsg) => {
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
    const redditDmUrl = uname
      ? `https://www.reddit.com/message/compose/?to=${encodeURIComponent(uname)}&subject=${encodeURIComponent(`RE/MAX Toronto · ${item.bhkType || ''} ${item.city || ''}`)}&message=${encodeURIComponent(draftMsg || '')}`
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
  const [config, setConfig] = useState(null);
  const [stats, setStats] = useState({ total: 0, bhk1: 0, bhk2: 0, bhk3: 0, hot: 0, syncedToCrm: 0 });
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
  const [city, setCity] = useState('Toronto, Canada');
  const [selectedBhks, setSelectedBhks] = useState(['1BHK', '2BHK', '3BHK']);
  const [intentType, setIntentType] = useState('ALL');
  const [subreddits, setSubreddits] = useState('TorontoRealEstate,RealEstateCanada,PersonalFinanceCanada,TorontoRenting,askTO,MortgagesCanada');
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

  const syncDraftState = (list) => {
    setDraftsById((prev) => {
      const next = { ...prev };
      list.forEach((it) => {
        if (!next[it.id]) next[it.id] = buildDefaultDraft(it);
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
      if (cfg) {
        setConfig(cfg);
        if (syncConfigFields) {
          setCity(cfg.city || 'Toronto, Canada');
          const arr = (cfg.bhkTypes || '1BHK,2BHK,3BHK').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
          if (arr.length > 0) setSelectedBhks(arr);
          const cfgIntent = cfg.intentType || 'ALL';
          setIntentType(cfgIntent);
          setIntentFilter(cfgIntent);
          setSubreddits(cfg.subreddits || 'TorontoRealEstate,RealEstateCanada,PersonalFinanceCanada,TorontoRenting,askTO,MortgagesCanada');
          setAutoSaveToCrm(cfg.autoSaveToCrm !== false);
          setAutoEnabled(Boolean(cfg.enabled));
        }
      }
      const list = Array.isArray(res?.items) ? res.items : [];
      setStats(res?.stats || { total: 0, bhk1: 0, bhk2: 0, bhk3: 0, hot: 0, syncedToCrm: 0 });
      setItems(list);
      syncDraftState(list);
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
      if (bhkFilter !== 'ALL' && (it.bhkType || '').toUpperCase() !== bhkFilter) return false;
      const itIntent = (it.intentType || '').toUpperCase();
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
      }
      return (b.urgencyScore ?? 0) - (a.urgencyScore ?? 0);
    });
  }, [items, bhkFilter, intentFilter, searchQ, sortBy]);

  const totalPages = Math.max(1, Math.ceil(processedItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(
    () => processedItems.slice((safePage - 1) * pageSize, safePage * pageSize),
    [processedItems, safePage, pageSize]
  );

  const toggleBhkChip = (b) => {
    setSelectedBhks((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  };

  const handleSaveConfig = async () => {
    setSavingCfg(true);
    try {
      const updated = await updateLeadScraperConfig({
        enabled: autoEnabled,
        city: city.trim() || 'Toronto, Canada',
        bhkTypes: selectedBhks.length > 0 ? selectedBhks.join(',') : '1BHK,2BHK,3BHK',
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
        city: city.trim() || 'Toronto, Canada',
        bhkTypes: selectedBhks.length > 0 ? selectedBhks.join(',') : '1BHK,2BHK,3BHK',
        intentType,
        subreddits: subreddits.trim(),
        autoSaveToCrm,
        clearExisting,
      });
      await loadAll(false);
      setPage(1);
      showMsg(res?.summary || 'Toronto lead scan completed.');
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
    const msg = draftsById[item.id] ?? buildDefaultDraft(item);
    const target = getPlatformTarget(item, msg);
    const rawUrl = (target.openUrl || item.sourceUrl || '').trim();
    const safeUrl = rawUrl && !/^https?:\/\//i.test(rawUrl) ? `https://${rawUrl}` : rawUrl;
    if (safeUrl) {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
    await copyTextToClipboard(msg);
    showMsg(safeUrl ? target.toast : 'AI message copied (no post link found).');
  };

  const handleOpenWhatsApp = async (item) => {
    const msg = draftsById[item.id] ?? buildDefaultDraft(item);
    const digits = (item.contactPhone || '').replace(/[^0-9]/g, '');
    const waNum = digits.length === 10 ? `1${digits}` : digits;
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
      a.download = 'toronto-real-estate-leads.csv';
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
          <div className="page-tag">Marketing · Real Estate Intent Scraper (Option A)</div>
          <h2 style={{ margin: '4px 0 6px' }}>Toronto Lead Finder (1BHK / 2BHK / 3BHK)</h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            Pulls live <strong>Buy &amp; Rent</strong> seekers (name, phone/email when shared, BHK &amp; budget) from Reddit, Facebook Groups, RedFlagDeals, UrbanToronto, X &amp; Kijiji — plus 1-click AI draft copy &amp; direct reply.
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
            {scanning ? 'Scanning Toronto...' : 'Scan Toronto Leads Now'}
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
      </div>

      {/* Scraper Config Card */}
      <div className="card" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Home size={15} color="#2563eb" /> Target Configuration (Toronto, GTA)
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
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>City / Metro</label>
            <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Target BHK / Bedrooms</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {BHK_OPTIONS.map((b) => {
                const active = selectedBhks.includes(b);
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => toggleBhkChip(b)}
                    style={{
                      padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                      border: active ? 'none' : '1px solid var(--border-default)',
                      background: active ? '#2563eb' : 'var(--bg-hover)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                    }}
                  >
                    {b}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>Buyer / Renter</label>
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
              <option value="ALL">Buy &amp; Rent</option>
              <option value="RENT">Rent Only</option>
              <option value="BUY">Buy Only</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>Toronto Communities (Reddit)</label>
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
          {['ALL', '1BHK', '2BHK', '3BHK', 'STUDIO'].map((b) => (
            <button
              key={b}
              type="button"
              className={`btn btn-xs ${bhkFilter === b ? 'btn-solid' : 'btn-ghost'}`}
              style={bhkFilter === b ? { background: '#2563eb', color: '#fff', border: 'none' } : undefined}
              onClick={() => { setBhkFilter(b); loadResultsOnly(b, intentFilter, searchQ, sortBy); }}
            >
              {b === 'ALL' ? 'All BHK' : b}
            </button>
          ))}

          <span style={{ width: 1, height: 18, background: 'var(--border-default)', margin: '0 2px' }} />

          {[
            { id: 'ALL', label: `All (${stats.total ?? 0})`, activeBg: '#0f172a' },
            { id: 'BUY', label: `Buy (${stats.buy ?? 0})`, activeBg: '#16a34a' },
            { id: 'RENT', label: `Rent (${stats.rent ?? 0})`, activeBg: '#7c3aed' },
          ].map((opt) => (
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
            style={{ width: 155, padding: '4px 8px', fontSize: 12, height: 30 }}
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); loadResultsOnly(bhkFilter, intentFilter, searchQ, e.target.value); }}
            title="Sort scraped leads"
          >
            <option value="NEWEST">Sort: Newest</option>
            <option value="BUY_FIRST">Sort: Buy First</option>
            <option value="RENT_FIRST">Sort: Rent First</option>
            <option value="HOT_FIRST">Sort: HOT / Urgency</option>
          </select>
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 28, width: 210, fontSize: 12 }}
              placeholder="Filter area, budget, name..."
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
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>Loading Toronto prospects...</div>
      ) : processedItems.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          <Radar size={32} style={{ opacity: 0.45, marginBottom: 8 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>No Matching Prospects</div>
          <div style={{ fontSize: 13 }}>
            {items.length === 0
              ? <>Click <strong>Scan Toronto Leads Now</strong> above to pull live Buy &amp; Rent seekers from Reddit, Facebook, RedFlagDeals, UrbanToronto, X &amp; Kijiji.</>
              : 'No prospects match the active Buy/Rent, BHK, or search filter. Try resetting filters above.'}
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: 14 }}>
            {paginatedItems.map((item) => {
            const currentDraft = draftsById[item.id] ?? buildDefaultDraft(item);
            const target = getPlatformTarget(item, currentDraft);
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
                        href={`mailto:${item.contactEmail}?subject=${encodeURIComponent(`RE/MAX Toronto · ${item.bhkType}`)}&body=${encodeURIComponent(currentDraft)}`}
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
