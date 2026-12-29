import React, { useEffect, useState } from 'react';
import {
  X, Server, Bot, Sparkles, Search, FileCode2,
  CheckCircle2, AlertCircle, Send, SlidersHorizontal
} from 'lucide-react';
import { getMailSettings, updateMailSettings, testMailSettings } from '../../services/apiClient';

const ENV_KEY_MAP = {
  SMTP_HOST: 'smtpHost',
  SMTP_PORT: 'smtpPort',
  SMTP_USERNAME: 'smtpUsername',
  SMTP_PASSWORD: 'smtpPassword',
  SMTP_SSL: 'smtpSsl',
  SMTP_STARTTLS: 'smtpStarttls',
  SMTP_FROM: 'fromEmail',
  FROM_NAME: 'fromName',
  REPLY_TO_EMAIL: 'replyToEmail',
  IMAP_HOST: 'imapHost',
  IMAP_PORT: 'imapPort',
  IMAP_USERNAME: 'imapUsername',
  IMAP_PASSWORD: 'imapPassword',
  CHATBOT_MONITORING_URL: 'chatbotApiUrl',
  CHATBOT_MONITORING_TOKEN: 'chatbotApiToken',
  GROQ_API_KEY: 'groqApiKey',
  GROQ_MODEL: 'groqModel',
  GEMINI_API_KEY: 'geminiApiKey',
  SERPAPI_API_KEY: 'serpApiKey',
  SERPAPI_GL: 'serpApiGl',
  SERPAPI_HL: 'serpApiHl',
  TRACKING_BASE_URL: 'publicBaseUrl',
};

export const WorkspaceEnvModal = ({ open, onClose, initialTab = 'EMAIL', workspaceLabel = '' }) => {
  const [tab, setTab] = useState(initialTab);
  const [form, setForm] = useState({
    smtpHost: '',
    smtpPort: 465,
    smtpUsername: '',
    smtpPassword: '',
    smtpSsl: true,
    smtpStarttls: false,
    fromEmail: '',
    fromName: '',
    replyToEmail: '',
    imapHost: '',
    imapPort: 993,
    imapUsername: '',
    imapPassword: '',
    imapEnabled: true,
    chatbotApiUrl: '',
    chatbotApiToken: '',
    groqApiKey: '',
    groqModel: 'openai/gpt-oss-120b',
    geminiApiKey: '',
    serpApiKey: '',
    serpApiGl: 'us',
    serpApiHl: 'en',
    publicBaseUrl: '',
  });
  const [meta, setMeta] = useState({});
  const [rawEnvText, setRawEnvText] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) setTab(initialTab || 'EMAIL');
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setMsg('');
    setErr('');
    getMailSettings()
      .then((res) => {
        setMeta(res || {});
        setForm((prev) => ({
          ...prev,
          smtpHost: res?.smtpHost || '',
          smtpPort: res?.smtpPort || 465,
          smtpUsername: res?.smtpUsername || '',
          smtpPassword: '',
          smtpSsl: res?.smtpSsl !== false,
          smtpStarttls: Boolean(res?.smtpStarttls),
          fromEmail: res?.fromEmail || '',
          fromName: res?.fromName || '',
          replyToEmail: res?.replyToEmail || '',
          imapHost: res?.imapHost || '',
          imapPort: res?.imapPort || 993,
          imapUsername: res?.imapUsername || '',
          imapPassword: '',
          imapEnabled: res?.imapEnabled !== false,
          chatbotApiUrl: res?.chatbotApiUrl || '',
          chatbotApiToken: '',
          groqApiKey: '',
          groqModel: res?.groqModel || 'openai/gpt-oss-120b',
          geminiApiKey: '',
          serpApiKey: '',
          serpApiGl: res?.serpApiGl || 'us',
          serpApiHl: res?.serpApiHl || 'en',
          publicBaseUrl: res?.publicBaseUrl || '',
        }));
      })
      .catch((e) => setErr(e.message || 'Could not load workspace environment settings'))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const handleSave = async (e) => {
    e?.preventDefault?.();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const updated = await updateMailSettings(form);
      setMeta(updated || {});
      setMsg('Workspace environment settings saved cleanly!');
    } catch (e2) {
      setErr(e2.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleParseEnv = () => {
    if (!rawEnvText.trim()) return;
    const patch = {};
    let matched = 0;
    rawEnvText.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const idx = trimmed.indexOf('=');
      if (idx <= 0) return;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      const field = ENV_KEY_MAP[key];
      if (!field) return;
      matched++;
      if (field === 'smtpPort' || field === 'imapPort') {
        const num = Number(val);
        if (!Number.isNaN(num) && num > 0) patch[field] = num;
      } else if (field === 'smtpSsl' || field === 'smtpStarttls') {
        patch[field] = val.toLowerCase() === 'true';
      } else {
        patch[field] = val;
      }
    });
    if (matched === 0) {
      setErr('No recognized env keys found (e.g. SMTP_HOST, GROQ_API_KEY, CHATBOT_MONITORING_URL, SERPAPI_API_KEY).');
      return;
    }
    setForm((prev) => ({ ...prev, ...patch }));
    setMsg(`Parsed ${matched} environment variable(s) into the form — click "Save Env Settings" to apply!`);
    setErr('');
  };

  const handleSendTest = async () => {
    if (!testTo.trim()) {
      setErr('Enter a test email recipient first.');
      return;
    }
    setTesting(true);
    setMsg('');
    setErr('');
    try {
      const res = await testMailSettings(testTo.trim());
      setMsg(`Test email sent via ${res.from} (${res.dedicated ? 'Custom Workspace SMTP' : 'Platform Default'}).`);
    } catch (e) {
      setErr(e.message || 'Test send failed');
    } finally {
      setTesting(false);
    }
  };

  const tabs = [
    { id: 'EMAIL', label: 'Email (SMTP/IMAP)', icon: Server },
    { id: 'CHATBOT', label: 'Chatbot API', icon: Bot },
    { id: 'AI', label: 'AI Keys (Groq/Gemini)', icon: Sparkles },
    { id: 'SEO', label: 'SEO & URL', icon: Search },
    { id: 'RAW', label: 'Paste .env', icon: FileCode2 },
  ];

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1200,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{
          width: '100%', maxWidth: 780, maxHeight: '90vh', display: 'flex',
          flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div style={{
          padding: '15px 22px', borderBottom: '1px solid var(--border-default)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <SlidersHorizontal size={18} color="#2563eb" />
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>
                Workspace Environment Settings (.env UI){workspaceLabel ? ` · ${workspaceLabel}` : ''}
              </h3>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Configure SMTP, IMAP, Chatbot API, Groq, Gemini &amp; SerpAPI keys directly from UI per organization.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}><X size={16} /></button>
        </div>

        {/* Tabs Bar */}
        <div style={{ display: 'flex', gap: 4, padding: '0 20px', borderBottom: '1px solid var(--border-default)', background: 'var(--bg-hover)', overflowX: 'auto' }}>
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  padding: '10px 12px', background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
                  color: active ? '#2563eb' : 'var(--text-secondary)',
                  borderBottom: active ? '2px solid #2563eb' : '2px solid transparent',
                  whiteSpace: 'nowrap',
                }}
              >
                <Icon size={13} /> {t.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSave} style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {msg && <div style={{ padding: '9px 12px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', color: '#16a34a', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle2 size={14} /> {msg}</div>}
          {err && <div style={{ padding: '9px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', color: '#dc2626', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}><AlertCircle size={14} /> {err}</div>}

          {loading ? (
            <div style={{ padding: 24, color: 'var(--text-muted)' }}>Loading workspace environment...</div>
          ) : (
            <>
              {tab === 'EMAIL' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Active Sender: <strong>{meta.effectiveFromEmail || 'Platform Default'}</strong> ({meta.dedicatedSender ? 'Custom Workspace SMTP' : 'Shared Fallback'})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>From Display Name</label>
                      <input className="input" value={form.fromName} onChange={(e) => setForm({ ...form, fromName: e.target.value })} placeholder="e.g. Remax Real Estate" />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>SMTP_FROM Email</label>
                      <input className="input" value={form.fromEmail} onChange={(e) => setForm({ ...form, fromEmail: e.target.value })} placeholder="sales@client.com" />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>Reply-To Email</label>
                      <input className="input" value={form.replyToEmail} onChange={(e) => setForm({ ...form, replyToEmail: e.target.value })} placeholder="replies@client.com" />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>SMTP_HOST</label>
                      <input className="input" value={form.smtpHost} onChange={(e) => setForm({ ...form, smtpHost: e.target.value })} placeholder="smtp.gmail.com" />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>SMTP_PORT</label>
                      <input className="input" type="number" value={form.smtpPort} onChange={(e) => setForm({ ...form, smtpPort: Number(e.target.value) })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>SMTP_USERNAME</label>
                      <input className="input" value={form.smtpUsername} onChange={(e) => setForm({ ...form, smtpUsername: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>
                        SMTP_PASSWORD {meta.hasSmtpPassword ? '(saved — blank to keep)' : ''}
                      </label>
                      <input className="input" type="password" value={form.smtpPassword} onChange={(e) => setForm({ ...form, smtpPassword: e.target.value })} placeholder="App password" />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingTop: 18, fontSize: 12 }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <input type="checkbox" checked={form.smtpSsl} onChange={(e) => setForm({ ...form, smtpSsl: e.target.checked })} /> SSL (465)
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <input type="checkbox" checked={form.smtpStarttls} onChange={(e) => setForm({ ...form, smtpStarttls: e.target.checked })} /> STARTTLS (587)
                      </label>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid var(--border-default)', paddingTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 700 }}>
                        IMAP Reply Inbox (blank = reuse SMTP host/credentials)
                        {meta.imapConfigured ? <span style={{ marginLeft: 8, color: '#16a34a', fontWeight: 600 }}>● Active</span> : null}
                      </div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                        <input type="checkbox" checked={form.imapEnabled} onChange={(e) => setForm({ ...form, imapEnabled: e.target.checked })} /> Enable IMAP Sync
                      </label>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px 1fr 1fr', gap: 8 }}>
                      <input className="input" placeholder="IMAP Host" value={form.imapHost} onChange={(e) => setForm({ ...form, imapHost: e.target.value })} />
                      <input className="input" type="number" placeholder="993" value={form.imapPort} onChange={(e) => setForm({ ...form, imapPort: Number(e.target.value) })} />
                      <input className="input" placeholder="IMAP Username" value={form.imapUsername} onChange={(e) => setForm({ ...form, imapUsername: e.target.value })} />
                      <input className="input" type="password" placeholder={meta.hasImapPassword ? 'Saved (keep)' : 'IMAP Password'} value={form.imapPassword} onChange={(e) => setForm({ ...form, imapPassword: e.target.value })} />
                    </div>
                  </div>
                </div>
              )}

              {tab === 'CHATBOT' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Status: <strong>{meta.chatbotConfigured ? 'Connected' : 'Not Configured for this Workspace'}</strong>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>CHATBOT_MONITORING_URL</label>
                    <input className="input" value={form.chatbotApiUrl} onChange={(e) => setForm({ ...form, chatbotApiUrl: e.target.value })} placeholder="https://your-site.com/chatbot-api/monitoring" />
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>
                      CHATBOT_MONITORING_TOKEN {meta.hasChatbotToken ? '(saved — blank to keep)' : ''}
                    </label>
                    <input className="input" type="password" value={form.chatbotApiToken} onChange={(e) => setForm({ ...form, chatbotApiToken: e.target.value })} placeholder="Paste monitoring bearer token" />
                  </div>
                </div>
              )}

              {tab === 'AI' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Optional per-org AI keys (leave blank to inherit server default `.env` keys).
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>
                      GROQ_API_KEY {meta.hasGroqApiKey ? '(custom workspace key saved — blank to keep)' : '(using server fallback if set)'}
                    </label>
                    <input className="input" type="password" value={form.groqApiKey} onChange={(e) => setForm({ ...form, groqApiKey: e.target.value })} placeholder="gsk_..." />
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>GROQ_MODEL</label>
                    <input className="input" value={form.groqModel} onChange={(e) => setForm({ ...form, groqModel: e.target.value })} placeholder="openai/gpt-oss-120b" />
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>
                      GEMINI_API_KEY {meta.hasGeminiApiKey ? '(custom workspace key saved — blank to keep)' : ''}
                    </label>
                    <input className="input" type="password" value={form.geminiApiKey} onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })} placeholder="AIza... or AQ...." />
                  </div>
                </div>
              )}

              {tab === 'SEO' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>
                      SERPAPI_API_KEY {meta.hasSerpApiKey ? '(custom workspace key saved — blank to keep)' : '(live Google rank checker)'}
                    </label>
                    <input className="input" type="password" value={form.serpApiKey} onChange={(e) => setForm({ ...form, serpApiKey: e.target.value })} placeholder="SerpApi private key" />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>SERPAPI_GL (Country code)</label>
                      <input className="input" value={form.serpApiGl} onChange={(e) => setForm({ ...form, serpApiGl: e.target.value })} placeholder="us or in" />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 600 }}>SERPAPI_HL (Language code)</label>
                      <input className="input" value={form.serpApiHl} onChange={(e) => setForm({ ...form, serpApiHl: e.target.value })} placeholder="en" />
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>TRACKING_BASE_URL / Public Website Base URL</label>
                    <input className="input" value={form.publicBaseUrl} onChange={(e) => setForm({ ...form, publicBaseUrl: e.target.value })} placeholder="http://86.48.20.60:9095" />
                  </div>
                </div>
              )}

              {tab === 'RAW' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Paste standard <code>KEY=VALUE</code> lines from your <code>.env</code> file (`SMTP_*`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `SERPAPI_API_KEY`, `CHATBOT_MONITORING_*`), click <strong>Parse .env &amp; Fill</strong>, then click <strong>Save Env Settings</strong>:
                  </div>
                  <textarea
                    className="input mono"
                    rows={10}
                    style={{ fontSize: 12 }}
                    placeholder={"SMTP_HOST=smtp.gmail.com\nSMTP_PORT=465\nSMTP_USERNAME=sales@client.com\nSMTP_PASSWORD=your_app_pass\nGROQ_API_KEY=gsk_...\nCHATBOT_MONITORING_URL=https://...\nCHATBOT_MONITORING_TOKEN=..."}
                    value={rawEnvText}
                    onChange={(e) => setRawEnvText(e.target.value)}
                  />
                  <div>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={handleParseEnv}>
                      Parse .env &amp; Auto-Fill Tabs
                    </button>
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border-default)' }}>
                {tab === 'EMAIL' ? (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input className="input" style={{ width: 190, fontSize: 12 }} placeholder="Test recipient email" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
                    <button type="button" className="btn btn-ghost btn-sm" onClick={handleSendTest} disabled={testing}>
                      <Send size={12} /> {testing ? 'Sending...' : 'Send Test'}
                    </button>
                  </div>
                ) : <div />}

                <button type="submit" className="btn btn-solid btn-sm" style={{ background: '#2563eb', color: '#fff', border: 'none' }} disabled={saving}>
                  {saving ? 'Saving...' : 'Save Env Settings'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
