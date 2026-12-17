import React from 'react';
import { Download, Mail, Sparkles } from 'lucide-react';

const REPORTS = [
  {
    id: 'RPT-D-001',
    title: 'Daily Operations Synthesis Report',
    period: 'Today',
    stats: { ingested: '1,431', autoSettled: '1,289 (90.1%)', exceptions: '142', cycleTime: '4.8 min' },
    narrative: 'Operational throughput remained within upper quartile thresholds throughout the session. Straight-through processing achieved 90.1%, driven by zero OCR dropouts in supplier billing. One bottleneck persisted in Tax ID gateway verification, causing an 18-minute lag in batch #4. Human operators resolved 142 exception flags with zero compliance breaches.',
    generatedAt: '16:00 UTC',
  },
  {
    id: 'RPT-W-042',
    title: 'Weekly Executive Operational Review (W42)',
    period: 'Oct 16 – Oct 22, 2026',
    stats: { ingested: '8,920', autoSettled: '8,154 (91.4%)', exceptions: '766', cycleTime: '4.7 min' },
    narrative: 'Week 42 concluded with a 90.0% reduction in document handling cycle times compared to the pre-automation manual baseline of 48.0 minutes. Estimated enterprise labor savings reached 124 human-hours across logistics hubs. The rule validation layer caught 3 duplicate invoices totaling $64,300, eliminating duplicate cash leakages.',
    generatedAt: 'Oct 22, 18:00 UTC',
  },
];

export const AutomatedReportsPage = () => (
  <div>
    <div className="page-header">
      <div className="page-title-block">
        <div className="page-tag">Operations · Automated Reporting</div>
        <h2>Automated Operational Reports</h2>
        <p>
          Scheduled executive reports computed deterministically from verified operational metrics,
          paired with AI-generated executive commentary.
        </p>
      </div>
      <span className="badge" style={{ flexShrink: 0 }}>Scheduled AI Reporting</span>
    </div>

    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {REPORTS.map((rep) => (
        <div key={rep.id} className="card">
          <div className="card-header">
            <div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{rep.id}</span>
                <span className="badge">Deterministic Metrics</span>
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>{rep.title}</h3>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Period: {rep.period} · Generated: {rep.generatedAt}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-ghost btn-sm"><Mail size={13} /> Email</button>
              <button className="btn btn-solid btn-sm"><Download size={13} /> Export PDF</button>
            </div>
          </div>

          {/* Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
            {[
              { label: 'Total Ingested', value: rep.stats.ingested },
              { label: 'Auto-Settled', value: rep.stats.autoSettled, green: true },
              { label: 'Exceptions', value: rep.stats.exceptions },
              { label: 'Avg Cycle Time', value: rep.stats.cycleTime },
            ].map((m, i) => (
              <div key={i} style={{ padding: '10px 14px', background: 'var(--bg-hover)', border: '1px solid var(--border-default)', borderRadius: 8 }}>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 3 }}>{m.label}</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: m.green ? 'var(--success)' : 'inherit' }}>{m.value}</div>
              </div>
            ))}
          </div>

          {/* AI Narrative */}
          <div style={{ padding: '14px 16px', background: 'var(--bg-hover)', border: '1px solid var(--border-default)', borderLeft: '3px solid var(--accent)', borderRadius: 7, fontSize: 13, lineHeight: 1.6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 12, marginBottom: 6, color: 'var(--text-secondary)' }}>
              <Sparkles size={13} /> AI-Generated Narrative (from deterministic numbers)
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>{rep.narrative}</div>
          </div>
        </div>
      ))}
    </div>
  </div>
);
