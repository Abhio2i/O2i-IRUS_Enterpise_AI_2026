import React, { useEffect, useState } from 'react';
import {
  Radar, Search, Download, RefreshCw, Loader2, ExternalLink, CheckCircle2,
  AlertCircle, Trash2, UserPlus, Home, MapPin, DollarSign, Flame, Clock
} from 'lucide-react';
import {
  getLeadScraperConfig,
  updateLeadScraperConfig,
  scanLeadScraperNow,
  listScrapedLeads,
  saveScrapedLeadToCrm,
  saveAllScrapedLeadsToCrm,
  deleteScrapedLead,
  downloadScrapedLeadsCsv,
} from '../../services/apiClient';

const BHK_OPTIONS = ['1BHK', '2BHK', '3BHK', 'STUDIO'];

export const LeadScraperPage = () => {
  const [config, setConfig] = useState(null);
  const [stats, setStats] = useState({ total: 0, bhk1: 0, bhk2: 0, bhk3: 0, hot: 0, syncedToCrm: 0 });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  // Filters
  const [bhkFilter, setBhkFilter] = useState('ALL');
  const [intentFilter, setIntentFilter] = useState('ALL');
  const [searchQ, setSearchQ] = useState('');

  // Config draft fields
  const [city, setCity] = useState('Toronto, Canada');
  const [selectedBhks, setSelectedBhks] = useState(['1BHK', '2BHK', '3BHK']);
  const [intentType, setIntentType] = useState('ALL');
  const [subreddits, setSubreddits] = useState('TorontoRenting,torontorealestate,TorontoHousing,askTO');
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

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfg, res] = await Promise.all([
        getLeadScraperConfig(),
        listScrapedLeads({ bhk: bhkFilter, intent: intentFilter, q: searchQ }),
      ]);
      if (cfg) {
        setConfig(cfg);
        setCity(cfg.city || 'Toronto, Canada');
        const arr = (cfg.bhkTypes || '1BHK,2BHK,3BHK').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
        if (arr.length > 0) setSelectedBhks(arr);
        setIntentType(cfg.intentType || 'ALL');
        setSubreddits(cfg.subreddits || 'TorontoRenting,torontorealestate,TorontoHousing,askTO');
        setAutoSaveToCrm(cfg.autoSaveToCrm !== false);
        setAutoEnabled(Boolean(cfg.enabled));
      }
      setStats(res?.stats || { total: 0, bhk1: 0, bhk2: 0, bhk3: 0, hot: 0, syncedToCrm: 0 });
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (e) {
      showMsg(e.message || 'Could not load lead finder data', true);
    } finally {
      setLoading(false);
    }
  };

  const loadResultsOnly = async (bhk = bhkFilter, intent = intentFilter, q = searchQ) => {
    try {
      const res = await listScrapedLeads({ bhk, intent, q });
      setStats(res?.stats || stats);
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (e) {
      showMsg(e.message || 'Failed filtering results', true);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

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

  const handleScanNow = async () => {
    setScanning(true);
    try {
      const res = await scanLeadScraperNow({
        city: city.trim() || 'Toronto, Canada',
        bhkTypes: selectedBhks.length > 0 ? selectedBhks.join(',') : '1BHK,2BHK,3BHK',
        intentType,
        subreddits: subreddits.trim(),
        autoSaveToCrm,
      });
      await loadAll();
      showMsg(res?.summary || 'Toronto lead scan completed.');
    } catch (e) {
      showMsg(e.message || 'Scan failed', true);
    } finally {
      setScanning(false);
    }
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
            Finds Toronto (Canada) buyers &amp; renters actively searching for 1BHK/1BR, 2BHK/2BR, and 3BHK condos/apartments via Reddit + Google/SerpAPI + Groq AI classification.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleExportCsv}>
            <Download size={13} /> Export CSV
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleSaveAll} disabled={syncingAll}>
            <UserPlus size={13} /> {syncingAll ? 'Syncing...' : 'Sync All to Leads'}
          </button>
          <button
            type="button"
            className="btn btn-solid btn-sm"
            style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', border: 'none' }}
            onClick={handleScanNow}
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
          <div className="stat-desc">{stats.syncedToCrm ?? 0} saved in Lead Management</div>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12 }}>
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
            <select className="input" value={intentType} onChange={(e) => setIntentType(e.target.value)}>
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

      {/* Filter Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['ALL', '1BHK', '2BHK', '3BHK', 'STUDIO'].map((b) => (
            <button
              key={b}
              type="button"
              className={`btn btn-xs ${bhkFilter === b ? 'btn-solid' : 'btn-ghost'}`}
              style={bhkFilter === b ? { background: '#2563eb', color: '#fff', border: 'none' } : undefined}
              onClick={() => { setBhkFilter(b); loadResultsOnly(b, intentFilter, searchQ); }}
            >
              {b === 'ALL' ? 'All BHK' : b}
            </button>
          ))}
          <select
            className="input"
            style={{ width: 120, padding: '4px 8px', fontSize: 12 }}
            value={intentFilter}
            onChange={(e) => { setIntentFilter(e.target.value); loadResultsOnly(bhkFilter, e.target.value, searchQ); }}
          >
            <option value="ALL">All Intent</option>
            <option value="RENT">Rent</option>
            <option value="BUY">Buy</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 28, width: 230, fontSize: 12 }}
              placeholder="Filter area, budget, user..."
              value={searchQ}
              onChange={(e) => { setSearchQ(e.target.value); loadResultsOnly(bhkFilter, intentFilter, e.target.value); }}
            />
          </div>
          <button type="button" className="btn btn-xs btn-ghost" onClick={loadAll}>
            <RefreshCw size={12} />
          </button>
        </div>
      </div>

      {/* Results List */}
      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>Loading Toronto prospects...</div>
      ) : items.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          <Radar size={32} style={{ opacity: 0.45, marginBottom: 8 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>No Scraped Prospects Yet</div>
          <div style={{ fontSize: 13 }}>
            Click <strong>Scan Toronto Leads Now</strong> above to pull live 1BHK / 2BHK / 3BHK seekers from Toronto communities and save them to Lead Management.
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 14 }}>
          {items.map((item) => (
            <div key={item.id} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10, borderTop: `3px solid ${item.status === 'HOT' ? '#ea580c' : '#2563eb'}` }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 99, background: 'rgba(37,99,235,0.12)', color: '#2563eb' }}>
                      {item.bhkType}
                    </span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: 'rgba(124,58,237,0.12)', color: '#7c3aed' }}>
                      {item.intentType}
                    </span>
                    {item.status === 'HOT' && (
                      <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 99, background: 'rgba(234,88,12,0.14)', color: '#ea580c', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <Flame size={10} /> HOT ({item.urgencyScore})
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.source}</span>
                </div>

                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                  {item.authorName || 'Toronto Seeker'} · <span style={{ fontWeight: 500, fontSize: 12, color: 'var(--text-secondary)' }}>{item.title}</span>
                </div>

                <p style={{ margin: '6px 0 10px', fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                  {item.snippet}
                </p>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--text-muted)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={11} /> {item.city || 'Toronto'}
                  </span>
                  {item.budget && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#16a34a', fontWeight: 700 }}>
                      <DollarSign size={11} /> {item.budget}
                    </span>
                  )}
                  {item.contactEmail && <span>{item.contactEmail}</span>}
                  {item.contactPhone && <span>{item.contactPhone}</span>}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-default)', gap: 6 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {item.savedToCrm ? (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <CheckCircle2 size={12} /> In Lead Management
                    </span>
                  ) : (
                    <button type="button" className="btn btn-xs btn-solid" style={{ background: '#2563eb', color: '#fff', border: 'none' }} onClick={() => handleSaveOne(item.id)}>
                      <UserPlus size={11} /> Save to Leads
                    </button>
                  )}
                  {item.sourceUrl && (
                    <a className="btn btn-xs btn-ghost" href={item.sourceUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={11} /> Post
                    </a>
                  )}
                </div>

                <button type="button" className="btn btn-xs btn-ghost" style={{ color: '#dc2626', padding: 4 }} onClick={() => handleDelete(item.id)}>
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
