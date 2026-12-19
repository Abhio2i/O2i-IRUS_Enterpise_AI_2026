import React, { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  Briefcase, CheckCircle2, Circle, Clock, DollarSign, TrendingUp,
  Plus, User, ShieldCheck, X, Trash2, ExternalLink, RefreshCw
} from 'lucide-react';
import { StrategyNav } from './StrategyNav';
import { setActiveRoute } from '../../store/navigationSlice';
import {
  getStrategyOverview,
  createStrategyActionPlan,
  updateStrategyActionPlan,
  deleteStrategyActionPlan,
} from '../../services/apiClient';

const STATUS_CONFIG = {
  DRAFT: { label: 'DRAFT', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.1)', border: 'rgba(139, 92, 246, 0.3)' },
  APPROVED: { label: 'APPROVED', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.1)', border: 'rgba(99, 102, 241, 0.3)' },
  IN_EXECUTION: { label: 'IN EXECUTION', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.1)', border: 'rgba(6, 182, 212, 0.3)' },
  COMPLETED: { label: 'COMPLETED', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.1)', border: 'rgba(34, 197, 94, 0.3)' },
};

const LINKED_MODULES = [
  { id: 'marketing.leads', label: 'Lead Management' },
  { id: 'marketing.scraper', label: 'Lead Finder (Scraper)' },
  { id: 'marketing.studio', label: 'Email Sender' },
  { id: 'marketing.linkedin', label: 'LinkedIn DM Studio' },
  { id: 'marketing.blogStudio', label: 'Blog Studio' },
  { id: 'marketing.proposals', label: 'Proposals' },
];

const STREAMS = ['ALL', 'Lead Generation', 'Outreach & Sales', 'Content & SEO', 'Proposals & Closing', 'Operations'];

export const ActionPlanPage = () => {
  const dispatch = useDispatch();
  const authUser = useSelector((s) => s.auth.user);

  const [workspaceName, setWorkspaceName] = useState('');
  const [goals, setGoals] = useState([]);
  const [actionPlans, setActionPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedStream, setSelectedStream] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newStepTextByPlan, setNewStepTextByPlan] = useState({});
  const [saving, setSaving] = useState(false);

  const [newPlan, setNewPlan] = useState({
    title: '',
    goalId: '',
    stream: 'Lead Generation',
    priority: 'HIGH',
    leadOwner: '',
    raciR: 'Marketing Ops',
    raciA: 'Growth Lead',
    raciC: 'Sales Team',
    raciI: 'Management',
    budget: '$5,000',
    startDate: new Date().toISOString().slice(0, 10),
    targetDate: '2027-03-31',
    kpi: '20+ Qualified Leads / Week',
    linkedModule: 'marketing.leads',
    step1: 'Run daily prospect outreach & log interactions',
    step2: 'Review pipeline conversion every Friday',
  });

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

  const loadData = async () => {
    setLoading(true);
    try {
      const ov = await getStrategyOverview();
      setWorkspaceName(ov.workspaceName || authUser?.tenantName || '');
      setGoals(Array.isArray(ov.goals) ? ov.goals : []);
      setActionPlans(Array.isArray(ov.actionPlans) ? ov.actionPlans : []);
    } catch (e) {
      showMsg(e.message || 'Could not load action plans', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [authUser?.tenantId]);

  const filteredPlans = selectedStream === 'ALL'
    ? actionPlans
    : actionPlans.filter((p) => p.stream === selectedStream);

  const activeCount = actionPlans.filter((p) => p.status === 'IN_EXECUTION').length;
  const completedStepsTotal = actionPlans.reduce((acc, p) => acc + (p.steps || []).filter((s) => s.done).length, 0);
  const allStepsTotal = actionPlans.reduce((acc, p) => acc + (p.steps || []).length, 0);
  const velocityPct = allStepsTotal === 0 ? 0 : Math.round((completedStepsTotal / allStepsTotal) * 100);

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    if (!newPlan.title.trim()) return;
    setSaving(true);
    try {
      const steps = [];
      if (newPlan.step1.trim()) steps.push({ step: newPlan.step1.trim(), done: false, dueDate: newPlan.targetDate, assignee: newPlan.leadOwner || 'Team' });
      if (newPlan.step2.trim()) steps.push({ step: newPlan.step2.trim(), done: false, dueDate: newPlan.targetDate, assignee: newPlan.leadOwner || 'Team' });

      const created = await createStrategyActionPlan({
        title: newPlan.title.trim(),
        goalId: newPlan.goalId || '',
        stream: newPlan.stream,
        priority: newPlan.priority,
        leadOwner: newPlan.leadOwner.trim() || `${workspaceName || 'Workspace'} Lead`,
        raciR: newPlan.raciR.trim(),
        raciA: newPlan.raciA.trim() || newPlan.leadOwner.trim(),
        raciC: newPlan.raciC.trim(),
        raciI: newPlan.raciI.trim(),
        status: 'IN_EXECUTION',
        startDate: newPlan.startDate,
        targetDate: newPlan.targetDate,
        budget: newPlan.budget.trim(),
        kpi: newPlan.kpi.trim(),
        linkedModule: newPlan.linkedModule,
        steps,
      });
      setActionPlans((prev) => [created, ...prev]);
      setIsModalOpen(false);
      setNewPlan((prev) => ({ ...prev, title: '' }));
      showMsg(`Action plan "${created.title}" created!`);
    } catch (err) {
      showMsg(err.message || 'Could not save action plan', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStep = async (plan, idx) => {
    const nextSteps = (plan.steps || []).map((st, i) => (i === idx ? { ...st, done: !st.done } : st));
    try {
      const updated = await updateStrategyActionPlan(plan.id, { steps: nextSteps });
      setActionPlans((prev) => prev.map((p) => (p.id === plan.id ? updated : p)));
    } catch (err) {
      showMsg(err.message || 'Could not update step', true);
    }
  };

  const handleAddStep = async (plan) => {
    const txt = (newStepTextByPlan[plan.id] || '').trim();
    if (!txt) return;
    const nextSteps = [...(plan.steps || []), { step: txt, done: false, dueDate: plan.targetDate || '', assignee: plan.leadOwner || '' }];
    try {
      const updated = await updateStrategyActionPlan(plan.id, { steps: nextSteps });
      setActionPlans((prev) => prev.map((p) => (p.id === plan.id ? updated : p)));
      setNewStepTextByPlan((prev) => ({ ...prev, [plan.id]: '' }));
    } catch (err) {
      showMsg(err.message || 'Could not add step', true);
    }
  };

  const handleStatusChange = async (planId, nextStatus) => {
    try {
      const updated = await updateStrategyActionPlan(planId, { status: nextStatus });
      setActionPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
    } catch (err) {
      showMsg(err.message || 'Could not update status', true);
    }
  };

  const handleDeletePlan = async (plan) => {
    if (!window.confirm(`Delete action plan "${plan.title}"?`)) return;
    try {
      await deleteStrategyActionPlan(plan.id);
      setActionPlans((prev) => prev.filter((p) => p.id !== plan.id));
      showMsg(`Deleted "${plan.title}".`);
    } catch (err) {
      showMsg(err.message || 'Delete failed', true);
    }
  };

  return (
    <div className="strategy-action-plan-page">
      <StrategyNav workspaceName={workspaceName} />

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div className="page-title-block">
          <div className="page-tag">Marketing · {workspaceName || 'Workspace'} · Tactical Execution</div>
          <h2>Plan of Action</h2>
          <p>Workspace-isolated action plans, RACI owners, linked goals, checklists, and 1-click tool launch.</p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadData} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setIsModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 16px', fontWeight: 600 }}
          >
            <Plus size={16} /> New Action Plan
          </button>
        </div>
      </div>

      {notice && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.28)', color: '#16a34a', fontSize: 12.5, marginBottom: 14 }}>
          {notice}
        </div>
      )}
      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.28)', color: '#dc2626', fontSize: 12.5, marginBottom: 14 }}>
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="stats-grid cols-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-label">Active Plans <CheckCircle2 size={13} /></div>
          <div className="stat-value">{activeCount} / {actionPlans.length}</div>
          <div className="stat-sub">Executing in {workspaceName || 'workspace'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Steps Completed <TrendingUp size={13} /></div>
          <div className="stat-value">{completedStepsTotal} / {allStepsTotal}</div>
          <div className="stat-sub">{velocityPct}% checklist completion</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Linked Goals <Briefcase size={13} /></div>
          <div className="stat-value">{goals.length}</div>
          <div className="stat-sub">Workspace strategic objectives</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">RACI Accountability <ShieldCheck size={13} color="var(--success)" /></div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>Active</div>
          <div className="stat-sub">Isolated tenant governance</div>
        </div>
      </div>

      {/* Filter by Stream */}
      <div className="card" style={{ padding: '12px 16px', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>Workstream:</span>
          {STREAMS.map((str) => (
            <button
              key={str}
              className={`btn btn-xs ${selectedStream === str ? 'btn-solid' : 'btn-ghost'}`}
              style={selectedStream === str ? { background: '#6366f1', color: '#fff', border: 'none' } : undefined}
              onClick={() => setSelectedStream(str)}
            >
              {str}
            </button>
          ))}
        </div>
      </div>

      {/* Action Plans Grid */}
      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>Loading action plans...</div>
      ) : filteredPlans.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          No action plans in this workstream yet. Click <strong>New Action Plan</strong> above to create one!
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(430px, 1fr))', gap: 16 }}>
          {filteredPlans.map((plan) => {
            const st = STATUS_CONFIG[plan.status] || STATUS_CONFIG.IN_EXECUTION;
            const steps = plan.steps || [];
            const doneCount = steps.filter((s) => s.done).length;
            const modMeta = LINKED_MODULES.find((m) => m.id === plan.linkedModule);

            return (
              <div key={plan.id} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12, borderTop: `3px solid ${st.color}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: 'rgba(99,102,241,0.14)', color: '#6366f1' }}>
                        {plan.stream}
                      </span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: 'rgba(234,88,12,0.12)', color: '#ea580c' }}>
                        {plan.priority}
                      </span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: st.bg, color: st.color, border: `1px solid ${st.border}` }}>
                        {st.label}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 4px', fontSize: 15.5, fontWeight: 700 }}>{plan.title}</h3>
                    {plan.goalTitle && (
                      <div style={{ fontSize: 11.5, color: '#2563eb', fontWeight: 600 }}>Goal: {plan.goalTitle}</div>
                    )}
                  </div>

                  <button type="button" className="btn btn-xs btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDeletePlan(plan)}>
                    <Trash2 size={13} />
                  </button>
                </div>

                {/* Meta Row */}
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {plan.leadOwner && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><User size={11} /> {plan.leadOwner}</span>}
                  {(plan.startDate || plan.targetDate) && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Clock size={11} /> {plan.startDate || 'Now'} → {plan.targetDate || 'TBD'}</span>}
                  {plan.budget && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><DollarSign size={11} /> {plan.budget}</span>}
                </div>

                {/* KPI & RACI */}
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-hover)', fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {plan.kpi && <div><strong>Success KPI:</strong> {plan.kpi}</div>}
                  <div style={{ color: 'var(--text-secondary)' }}>
                    <strong>R:</strong> {plan.raciR || '—'} · <strong>A:</strong> {plan.raciA || '—'} · <strong>C:</strong> {plan.raciC || '—'} · <strong>I:</strong> {plan.raciI || '—'}
                  </div>
                </div>

                {/* Steps Checklist */}
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                    Execution Checklist ({doneCount}/{steps.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {steps.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleToggleStep(plan, idx)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 6,
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          cursor: 'pointer',
                          fontSize: 12,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {s.done ? <CheckCircle2 size={14} color="#16a34a" /> : <Circle size={14} color="var(--text-muted)" />}
                          <span style={{ textDecoration: s.done ? 'line-through' : 'none', color: s.done ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                            {s.step}
                          </span>
                        </div>
                        {(s.assignee || s.dueDate) && (
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                            {[s.assignee, s.dueDate].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Quick add step */}
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <input
                      className="input"
                      style={{ height: 28, fontSize: 11.5, flex: 1 }}
                      placeholder="+ Add action step..."
                      value={newStepTextByPlan[plan.id] || ''}
                      onChange={(e) => setNewStepTextByPlan((prev) => ({ ...prev, [plan.id]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddStep(plan); } }}
                    />
                    <button type="button" className="btn btn-xs btn-ghost" onClick={() => handleAddStep(plan)}>Add</button>
                  </div>
                </div>

                {/* Card Footer: Status & Launch Linked Website Tool */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-default)', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    className="input"
                    style={{ height: 28, fontSize: 11.5, width: 145, padding: '2px 8px' }}
                    value={plan.status}
                    onChange={(e) => handleStatusChange(plan.id, e.target.value)}
                  >
                    {Object.keys(STATUS_CONFIG).map((k) => (
                      <option key={k} value={k}>{STATUS_CONFIG[k].label}</option>
                    ))}
                  </select>

                  {modMeta && (
                    <button
                      type="button"
                      className="btn btn-xs btn-solid"
                      style={{ background: '#2563eb', color: '#fff', border: 'none' }}
                      onClick={() => dispatch(setActiveRoute(modMeta.id))}
                    >
                      <ExternalLink size={11} /> Open {modMeta.label}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Action Plan Modal */}
      {isModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 560, padding: 24, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>New Action Plan ({workspaceName})</h3>
              <button className="btn btn-ghost btn-xs" onClick={() => setIsModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreatePlan} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="input" required placeholder="Action Plan Title *" value={newPlan.title} onChange={(e) => setNewPlan({ ...newPlan, title: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <select className="input" value={newPlan.goalId} onChange={(e) => setNewPlan({ ...newPlan, goalId: e.target.value })}>
                  <option value="">Link to Goal (Optional)</option>
                  {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                </select>
                <select className="input" value={newPlan.stream} onChange={(e) => setNewPlan({ ...newPlan, stream: e.target.value })}>
                  {STREAMS.filter((s) => s !== 'ALL').map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <select className="input" value={newPlan.priority} onChange={(e) => setNewPlan({ ...newPlan, priority: e.target.value })}>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
                <input className="input" placeholder="Lead Owner" value={newPlan.leadOwner} onChange={(e) => setNewPlan({ ...newPlan, leadOwner: e.target.value })} />
                <input className="input" placeholder="Budget" value={newPlan.budget} onChange={(e) => setNewPlan({ ...newPlan, budget: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 6 }}>
                <input className="input" placeholder="R (Responsible)" value={newPlan.raciR} onChange={(e) => setNewPlan({ ...newPlan, raciR: e.target.value })} />
                <input className="input" placeholder="A (Accountable)" value={newPlan.raciA} onChange={(e) => setNewPlan({ ...newPlan, raciA: e.target.value })} />
                <input className="input" placeholder="C (Consulted)" value={newPlan.raciC} onChange={(e) => setNewPlan({ ...newPlan, raciC: e.target.value })} />
                <input className="input" placeholder="I (Informed)" value={newPlan.raciI} onChange={(e) => setNewPlan({ ...newPlan, raciI: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input type="date" className="input" value={newPlan.startDate} onChange={(e) => setNewPlan({ ...newPlan, startDate: e.target.value })} />
                <input type="date" className="input" value={newPlan.targetDate} onChange={(e) => setNewPlan({ ...newPlan, targetDate: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 8 }}>
                <input className="input" placeholder="Success KPI" value={newPlan.kpi} onChange={(e) => setNewPlan({ ...newPlan, kpi: e.target.value })} />
                <select className="input" value={newPlan.linkedModule} onChange={(e) => setNewPlan({ ...newPlan, linkedModule: e.target.value })}>
                  {LINKED_MODULES.map((m) => <option key={m.id} value={m.id}>Tool: {m.label}</option>)}
                </select>
              </div>
              <input className="input" placeholder="Initial Step 1" value={newPlan.step1} onChange={(e) => setNewPlan({ ...newPlan, step1: e.target.value })} />
              <input className="input" placeholder="Initial Step 2" value={newPlan.step2} onChange={(e) => setNewPlan({ ...newPlan, step2: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Create Plan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
