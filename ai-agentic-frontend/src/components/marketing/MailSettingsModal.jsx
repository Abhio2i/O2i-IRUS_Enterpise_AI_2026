import React, { useEffect, useState } from 'react';
import { X, Server, CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { getMailSettings, updateMailSettings, testMailSettings } from '../../services/apiClient';

export const MailSettingsModal = ({ open, onClose, onSaved }) => {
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
  });
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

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
        }));
      })
      .catch((e) => setErr(e.message || 'Could not load mail settings'))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const updated = await updateMailSettings(form);
      setMeta(updated || {});
      setMsg(
        updated?.dedicatedSender
          ? `Saved! Outgoing emails now send via ${updated.effectiveFromEmail}.`
          : `Saved! Using platform default sender (${updated?.effectiveFromEmail || 'fallback'}) with your custom From Name/Reply-To.`
      );
      onSaved?.(updated);
    } catch (e2) {
      setErr(e2.message || 'Save failed');
    } finally {
      setSaving(false);
    }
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
      setMsg(`Test email delivered from ${res.from} (${res.dedicated ? 'Workspace SMTP' : 'Platform Default'}).`);
    } catch (e) {
      setErr(e.message || 'Test send failed');
    } finally {
      setTesting(false);
    }
  };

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
        style={{ width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', background: 'var(--bg-elevated)', padding: 22 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Server size={18} color="#2563eb" />
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>Workspace Email Server (SMTP &amp; IMAP)</h3>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Active Sender: <strong>{meta.effectiveFromEmail || 'Platform Default'}</strong> ({meta.dedicatedSender ? 'Custom Workspace SMTP' : 'Shared Fallback'})
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}><X size={16} /></button>
        </div>

        {msg && <div style={{ padding: '9px 12px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', color: '#16a34a', fontSize: 12, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle2 size={14} /> {msg}</div>}
        {err && <div style={{ padding: '9px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', color: '#dc2626', fontSize: 12, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}><AlertCircle size={14} /> {err}</div>}

        {loading ? (
          <div style={{ padding: 24, color: 'var(--text-muted)' }}>Loading settings...</div>
        ) : (
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>From Display Name</label>
                <input className="input" value={form.fromName} onChange={(e) => setForm({ ...form, fromName: e.target.value })} placeholder="e.g. Remax Deals" />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>From Email (optional for custom SMTP)</label>
                <input className="input" value={form.fromEmail} onChange={(e) => setForm({ ...form, fromEmail: e.target.value })} placeholder="e.g. sales@client.com" />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>Reply-To Email</label>
                <input className="input" value={form.replyToEmail} onChange={(e) => setForm({ ...form, replyToEmail: e.target.value })} placeholder="replies@client.com" />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>SMTP Host (blank = use platform default)</label>
                <input className="input" value={form.smtpHost} onChange={(e) => setForm({ ...form, smtpHost: e.target.value })} placeholder="smtp.gmail.com" />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>SMTP Port</label>
                <input className="input" type="number" value={form.smtpPort} onChange={(e) => setForm({ ...form, smtpPort: Number(e.target.value) })} />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>SMTP Username</label>
                <input className="input" value={form.smtpUsername} onChange={(e) => setForm({ ...form, smtpUsername: e.target.value })} placeholder="user@domain.com" />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>
                  SMTP Password {meta.hasSmtpPassword ? '(saved — leave blank to keep)' : ''}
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
                  IMAP Inbox Sync (for isolated client replies — optional override)
                  {meta.imapConfigured ? <span style={{ marginLeft: 8, color: '#16a34a', fontWeight: 600 }}>● Active</span> : null}
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <input type="checkbox" checked={form.imapEnabled} onChange={(e) => setForm({ ...form, imapEnabled: e.target.checked })} /> Enable IMAP Sync
                </label>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 1fr 1fr', gap: 8 }}>
                <input className="input" placeholder="IMAP Host (blank=SMTP)" value={form.imapHost} onChange={(e) => setForm({ ...form, imapHost: e.target.value })} />
                <input className="input" type="number" placeholder="993" value={form.imapPort} onChange={(e) => setForm({ ...form, imapPort: Number(e.target.value) })} />
                <input className="input" placeholder="IMAP Username" value={form.imapUsername} onChange={(e) => setForm({ ...form, imapUsername: e.target.value })} />
                <input className="input" type="password" placeholder={meta.hasImapPassword ? 'Saved (keep)' : 'IMAP Password'} value={form.imapPassword} onChange={(e) => setForm({ ...form, imapPassword: e.target.value })} />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 8 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input className="input" style={{ width: 190, fontSize: 12 }} placeholder="Test recipient email" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleSendTest} disabled={testing}>
                  <Send size={12} /> {testing ? 'Sending...' : 'Send Test'}
                </button>
              </div>
              <button type="submit" className="btn btn-solid btn-sm" style={{ background: '#2563eb', color: '#fff', border: 'none' }} disabled={saving}>
                {saving ? 'Saving...' : 'Save Mail Settings'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
