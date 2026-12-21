import React, { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  Target, TrendingUp, CheckCircle2, Plus, ChevronDown, ChevronUp,
  User, DollarSign, Calendar, Layers, Sparkles, X, Trash2, RefreshCw, Loader2, Zap, Edit3
} from 'lucide-react';
import { StrategyNav } from './StrategyNav';
import { setActiveRoute } from '../../store/navigationSlice';
import {
  getStrategyOverview,
  createStrategyGoal,
  updateStrategyGoal,
  deleteStrategyGoal,
  addStrategyTarget,
  updateStrategyTarget,
  deleteStrategyTarget,
  generateStrategyWithAi,
} from '../../services/apiClient';

const STATUS_CONFIG = {
  ON_TRACK: { label: 'ON TRACK', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.1)', border: 'rgba(34, 197, 94, 0.3)' },
  AHEAD: { label: 'AHEAD OF SCHEDULE', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.1)', border: 'rgba(6, 182, 212, 0.3)' },
  AT_RISK: { label: 'AT RISK', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)', border: 'rgba(245, 158, 11, 0.3)' },
  DELAYED: { label: 'DELAYED', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)', border: 'rgba(239, 68, 68, 0.3)' },
  COMPLETED: { label: 'COMPLETED', color: '#16a34a', bg: 'rgba(22, 163, 74, 0.14)', border: 'rgba(22, 163, 74, 0.35)' },
};

const METRIC_SOURCES = [
  { value: 'MANUAL', label: 'Manual Check-In' },
  { value: 'AUTO_CRM_TOTAL_LEADS', label: 'Auto: Total CRM Leads' },
  { value: 'AUTO_CRM_HOT_LEADS', label: 'Auto: HOT Leads in CRM' },
  { value: 'AUTO_CRM_WON_DEALS', label: 'Auto: Deals WON in CRM' },
  { value: 'AUTO_CRM_BUY_LEADS', label: 'Auto: BUY Leads in CRM' },
  { value: 'AUTO_CRM_RENT_LEADS', label: 'Auto: RENT Leads in CRM' },
  { value: 'AUTO_SCRAPED_BUY', label: 'Auto: Scraped BUY Leads' },
  { value: 'AUTO_SCRAPED_RENT', label: 'Auto: Scraped RENT Leads' },
  { value: 'AUTO_BLOGS_PUBLISHED', label: 'Auto: Published SEO Blogs' },
];

const PILLARS = ['Revenue & Sales', 'Lead Generation', 'Outreach & Conversions', 'Brand & Content', 'Operations'];

export const GoalsPage = () => {
  const dispatch = useDispatch();
  const authUser = useSelector((s) => s.auth.user);

  const [workspaceName, setWorkspaceName] = useState('');
  const [goals, setGoals] = useState([]);
  const [actionPlans, setActionPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  const [expandedGoalId, setExpandedGoalId] = useState(null);
  const [selectedPillar, setSelectedPillar] = useState('ALL');
  const [aiObjective, setAiObjective] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);

  // Create Goal Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [newGoal, setNewGoal] = useState({
    title: '',
    pillar: 'Revenue & Sales',
    description: '',
    ownerName: '',
    startDate: new Date().toISOString().slice(0, 10),
    targetDate: '2027-03-31',
    budget: '$10,000',
    priority: 'HIGH',
    targetMetricName: 'Qualified Leads',
    targetValue: 50,
    targetUnit: 'Leads',
    targetSource: 'AUTO_CRM_TOTAL_LEADS',
    targetDeadline: 'Q1 2027',
  });

  // Add Target Modal
  const [targetModalGoalId, setTargetModalGoalId] = useState(null);
  const [newTarget, setNewTarget] = useState({
    metricName: '',
    targetValue: 25,
    currentValue: 0,
    unit: 'Leads',
    metricSource: 'MANUAL',
    deadline: 'Q1 2027',
  });

  // Manual target inline edit
  const [editingTargetId, setEditingTargetId] = useState(null);
  const [manualValueDraft, setManualValueDraft] = useState('');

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
      const gList = Array.isArray(ov.goals) ? ov.goals : [];
      setGoals(gList);
      setActionPlans(Array.isArray(ov.actionPlans) ? ov.actionPlans : []);
      if (gList.length > 0 && !expandedGoalId) {
        setExpandedGoalId(gList[0].id);
      }
    } catch (e) {
      showMsg(e.message || 'Could not load workspace goals', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [authUser?.tenantId]);

  const pillars = ['ALL', ...new Set(goals.map((g) => g.pillar).filter(Boolean))];
  const filteredGoals = selectedPillar === 'ALL'
    ? goals
    : goals.filter((g) => g.pillar === selectedPillar);

  const avgProgress = goals.length === 0
    ? 0
    : Math.round(goals.reduce((acc, g) => acc + (g.overallProgress || 0), 0) / goals.length);
  const onTrackCount = goals.filter((g) => ['ON_TRACK', 'AHEAD', 'COMPLETED'].includes(g.status)).length;
  const totalTargets = goals.reduce((acc, g) => acc + (g.targets?.length || 0), 0);

  const handleGenerateAi = async (e) => {
    e.preventDefault();
    if (!aiObjective.trim()) return;
    setGeneratingAi(true);
    try {
      const ov = await generateStrategyWithAi(aiObjective.trim());
      setGoals(Array.isArray(ov.goals) ? ov.goals : []);
      setActionPlans(Array.isArray(ov.actionPlans) ? ov.actionPlans : []);
      if (ov.goals?.[0]?.id) setExpandedGoalId(ov.goals[0].id);
      setAiObjective('');
      showMsg('AI created Goal, live Targets, and linked Plan of Action for this workspace!');
    } catch (err) {
      showMsg(err.message || 'AI generation failed', true);
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleCreateGoal = async (e) => {
    e.preventDefault();
    if (!newGoal.title.trim()) return;
    setSavingGoal(true);
    try {
      const payload = {
        title: newGoal.title.trim(),
        pillar: newGoal.pillar,
        description: newGoal.description.trim(),
        ownerName: newGoal.ownerName.trim() || `${workspaceName || 'Workspace'} Lead`,
        startDate: newGoal.startDate,
        targetDate: newGoal.targetDate,
        budget: newGoal.budget.trim(),
        priority: newGoal.priority,
        status: 'ON_TRACK',
        targets: newGoal.targetMetricName.trim()
          ? [{
              metricName: newGoal.targetMetricName.trim(),
              targetValue: Number(newGoal.targetValue) || 50,
              currentValue: 0,
              unit: newGoal.targetUnit.trim() || 'Count',
              metricSource: newGoal.targetSource,
              deadline: newGoal.targetDeadline,
            }]
          : [],
      };
      const created = await createStrategyGoal(payload);
      setGoals((prev) => [created, ...prev]);
      setExpandedGoalId(created.id);
      setIsModalOpen(false);
      setNewGoal((prev) => ({ ...prev, title: '', description: '' }));
      showMsg(`Goal "${created.title}" saved!`);
    } catch (err) {
      showMsg(err.message || 'Could not create goal', true);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleGoalStatusChange = async (goalId, nextStatus) => {
    try {
      const updated = await updateStrategyGoal(goalId, { status: nextStatus });
      setGoals((prev) => prev.map((g) => (g.id === goalId ? updated : g)));
    } catch (err) {
      showMsg(err.message || 'Status update failed', true);
    }
  };

  const handleDeleteGoal = async (goal) => {
    if (!window.confirm(`Delete goal "${goal.title}" and its targets?`)) return;
    try {
      await deleteStrategyGoal(goal.id);
      setGoals((prev) => prev.filter((g) => g.id !== goal.id));
      showMsg(`Deleted goal "${goal.title}".`);
    } catch (err) {
      showMsg(err.message || 'Delete failed', true);
    }
  };

  const handleAddTarget = async (e) => {
    e.preventDefault();
    if (!targetModalGoalId || !newTarget.metricName.trim()) return;
    try {
      await addStrategyTarget(targetModalGoalId, {
        metricName: newTarget.metricName.trim(),
        targetValue: Number(newTarget.targetValue) || 25,
        currentValue: Number(newTarget.currentValue) || 0,
        unit: newTarget.unit.trim() || 'Count',
        metricSource: newTarget.metricSource,
        deadline: newTarget.deadline,
      });
      await loadData();
      setTargetModalGoalId(null);
      setNewTarget({ metricName: '', targetValue: 25, currentValue: 0, unit: 'Leads', metricSource: 'MANUAL', deadline: 'Q1 2027' });
      showMsg('Target added to goal.');
    } catch (err) {
      showMsg(err.message || 'Could not add target', true);
    }
  };

  const handleSaveManualValue = async (target) => {
    try {
      await updateStrategyTarget(target.id, { currentValue: Number(manualValueDraft) || 0 });
      await loadData();
      setEditingTargetId(null);
      showMsg(`Updated "${target.metricName}" progress.`);
    } catch (err) {
      showMsg(err.message || 'Could not update target', true);
    }
  };

  const handleDeleteTarget = async (targetId) => {
    try {
      await deleteStrategyTarget(targetId);
      await loadData();
    } catch (err) {
      showMsg(err.message || 'Could not delete target', true);
    }
  };

  const actionPlanRoute = authUser?.role === 'MARKETING_CLIENT' ? 'marketing.actionPlan' : 'strategy.actionPlan';

  return (
    <div className="strategy-goals-page">
      <StrategyNav workspaceName={workspaceName} />

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div className="page-title-block">
          <div className="page-tag">Marketing · {workspaceName || 'Workspace'} · Goals &amp; Live Targets</div>
          <h2>Goals &amp; Measurable Targets</h2>
          <p>Isolated workspace objectives with auto-synced CRM, Lead Scraper, and Blog progress metrics.</p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadData} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Sync Live Metrics
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setIsModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 16px', fontWeight: 600 }}
          >
            <Plus size={16} /> Define Goal
          </button>
        </div>
      </div>

      {/* AI Goal + Target + Action Plan Generator */}
      <form
        onSubmit={handleGenerateAi}
        className="card"
        style={{
          padding: '14px 18px',
          marginBottom: 18,
          background: 'linear-gradient(135deg, rgba(99,102,241,0.08), rgba(37,99,235,0.06))',
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#6366f1' }}>
          <Sparkles size={15} /> AI Goal + Plan Builder:
        </div>
        <textarea
          className="input"
          rows={2}
          style={{ flex: 1, minWidth: 260, fontSize: 13, resize: 'vertical' }}
          placeholder={`Describe your target or paste brief for ${workspaceName || 'this workspace'} (e.g. "Sell 52 homes in Brampton over a 52-week campaign")...`}
          value={aiObjective}
          onChange={(e) => setAiObjective(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-solid btn-sm"
          disabled={generatingAi || !aiObjective.trim()}
          style={{ background: 'linear-gradient(135deg, #6366f1, #2563eb)', color: '#fff', border: 'none' }}
        >
          {generatingAi ? <Loader2 size={13} className="spin" /> : <Zap size={13} />}
          {generatingAi ? 'Generating...' : 'Generate Goal + Targets + Plan'}
        </button>
      </form>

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
          <div className="stat-label">Workspace Goals <Target size={13} /></div>
          <div className="stat-value">{goals.length}</div>
          <div className="stat-sub" style={{ color: 'var(--success)' }}>{onTrackCount} On-Track / Completed</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overall Completion <TrendingUp size={13} /></div>
          <div className="stat-value">{avgProgress}%</div>
          <div className="stat-sub">Live average across targets</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Tracked Targets <Layers size={13} /></div>
          <div className="stat-value">{totalTargets}</div>
          <div className="stat-sub">Auto-synced &amp; manual metrics</div>
        </div>
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => dispatch(setActiveRoute(actionPlanRoute))}>
          <div className="stat-label">Linked Action Plans <CheckCircle2 size={13} /></div>
          <div className="stat-value">{actionPlans.length}</div>
          <div className="stat-sub" style={{ color: '#2563eb' }}>Open Plan of Action →</div>
        </div>
      </div>

      {/* Filter by Pillar */}
      <div className="card" style={{ padding: '12px 16px', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>Filter Pillar:</span>
          {pillars.map((pil) => (
            <button
              key={pil}
              className={`btn btn-xs ${selectedPillar === pil ? 'btn-solid' : 'btn-ghost'}`}
              style={selectedPillar === pil ? { background: '#6366f1', color: '#fff', border: 'none' } : undefined}
              onClick={() => setSelectedPillar(pil)}
            >
              {pil}
            </button>
          ))}
        </div>
      </div>

      {/* Goals Accordion */}
      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>Loading workspace goals...</div>
      ) : filteredGoals.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          No goals yet for <strong>{workspaceName}</strong>. Click <strong>Define Goal</strong> or use the <strong>AI Goal + Plan Builder</strong> above!
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {filteredGoals.map((goal) => {
            const isExpanded = expandedGoalId === goal.id;
            const statusCfg = STATUS_CONFIG[goal.status] || STATUS_CONFIG.ON_TRACK;
            const targets = goal.targets || [];

            return (
              <div
                key={goal.id}
                className="card"
                style={{
                  padding: '20px',
                  border: isExpanded ? '1px solid #6366f1' : '1px solid var(--border-default)',
                }}
              >
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, cursor: 'pointer', flexWrap: 'wrap' }}
                  onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                >
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: 'rgba(99,102,241,0.14)', color: '#6366f1' }}>
                        {goal.pillar}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                        {goal.priority}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: statusCfg.bg, color: statusCfg.color, border: `1px solid ${statusCfg.border}` }}>
                        {statusCfg.label}
                      </span>
                    </div>

                    <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 700 }}>{goal.title}</h3>
                    {goal.description && (
                      <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)' }}>{goal.description}</p>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-muted)' }}>
                      {goal.ownerName && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><User size={12} /> {goal.ownerName}</span>}
                      {(goal.startDate || goal.targetDate) && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={12} /> {goal.startDate || 'Now'} → {goal.targetDate || 'TBD'}
                        </span>
                      )}
                      {goal.budget && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><DollarSign size={12} /> {goal.budget}</span>}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ width: 150 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <span style={{ color: 'var(--text-muted)' }}>Progress</span>
                        <span style={{ fontWeight: 800, color: statusCfg.color }}>{goal.overallProgress}%</span>
                      </div>
                      <div style={{ width: '100%', height: 7, background: 'var(--bg-hover)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ width: `${goal.overallProgress}%`, height: '100%', background: statusCfg.color }} />
                      </div>
                    </div>
                    {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                </div>

                {isExpanded && (
                  <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Target size={14} color="#6366f1" /> Targets &amp; Key Results ({targets.length})
                      </span>

                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <select
                          className="input"
                          style={{ height: 28, fontSize: 11.5, padding: '2px 8px', width: 140 }}
                          value={goal.status}
                          onChange={(e) => handleGoalStatusChange(goal.id, e.target.value)}
                        >
                          {Object.keys(STATUS_CONFIG).map((st) => (
                            <option key={st} value={st}>{STATUS_CONFIG[st].label}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-xs btn-solid"
                          style={{ background: '#2563eb', color: '#fff', border: 'none' }}
                          onClick={() => setTargetModalGoalId(goal.id)}
                        >
                          <Plus size={12} /> Add Target
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost"
                          style={{ color: '#dc2626' }}
                          onClick={() => handleDeleteGoal(goal)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {targets.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0' }}>
                        No targets added yet. Click <strong>+ Add Target</strong> to attach measurable KPIs.
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                        {targets.map((tgt) => {
                          const isEditing = editingTargetId === tgt.id;
                          const barColor = tgt.progress >= 100 ? '#16a34a' : (tgt.progress >= 50 ? '#2563eb' : '#f59e0b');
                          return (
                            <div
                              key={tgt.id}
                              style={{
                                padding: 14,
                                borderRadius: 10,
                                background: 'var(--bg-hover)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                                <span style={{ fontSize: 13, fontWeight: 700 }}>{tgt.metricName}</span>
                                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                  <span
                                    style={{
                                      fontSize: 9.5,
                                      fontWeight: 800,
                                      padding: '2px 6px',
                                      borderRadius: 4,
                                      background: tgt.isAutoSynced ? 'rgba(22,163,74,0.14)' : 'rgba(99,102,241,0.14)',
                                      color: tgt.isAutoSynced ? '#16a34a' : '#6366f1',
                                    }}
                                  >
                                    {tgt.isAutoSynced ? 'AUTO LIVE' : 'MANUAL'}
                                  </span>
                                  <button type="button" className="btn btn-xs btn-ghost" style={{ color: '#dc2626', padding: 2 }} onClick={() => handleDeleteTarget(tgt.id)}>
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                                <span>
                                  <strong>{tgt.currentValue}</strong> / {tgt.targetValue} {tgt.unit}
                                </span>
                                <span style={{ fontWeight: 800, color: barColor }}>{tgt.progress}%</span>
                              </div>

                              <div style={{ width: '100%', height: 6, background: 'var(--bg-surface)', borderRadius: 99, overflow: 'hidden' }}>
                                <div style={{ width: `${tgt.progress}%`, height: '100%', background: barColor }} />
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                                <span>{tgt.deadline || 'Active'}</span>
                                {!tgt.isAutoSynced && (
                                  isEditing ? (
                                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                      <input
                                        type="number"
                                        className="input"
                                        style={{ width: 68, height: 24, fontSize: 11, padding: '2px 6px' }}
                                        value={manualValueDraft}
                                        onChange={(e) => setManualValueDraft(e.target.value)}
                                      />
                                      <button type="button" className="btn btn-xs btn-solid" style={{ background: '#16a34a', color: '#fff', border: 'none' }} onClick={() => handleSaveManualValue(tgt)}>
                                        Save
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost"
                                      onClick={() => { setEditingTargetId(tgt.id); setManualValueDraft(String(tgt.currentValue ?? 0)); }}
                                    >
                                      <Edit3 size={10} /> Update Value
                                    </button>
                                  )
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Goal Modal */}
      {isModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 560, padding: 24, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>Define Goal ({workspaceName})</h3>
              <button className="btn btn-ghost btn-xs" onClick={() => setIsModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateGoal} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>Goal Title *</label>
                <input className="input" required value={newGoal.title} onChange={(e) => setNewGoal({ ...newGoal, title: e.target.value })} placeholder="e.g. Close 10 Toronto Home Buyer Deals in Q1" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600 }}>Pillar</label>
                  <select className="input" value={newGoal.pillar} onChange={(e) => setNewGoal({ ...newGoal, pillar: e.target.value })}>
                    {PILLARS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600 }}>Priority</label>
                  <select className="input" value={newGoal.priority} onChange={(e) => setNewGoal({ ...newGoal, priority: e.target.value })}>
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600 }}>Owner</label>
                  <input className="input" value={newGoal.ownerName} onChange={(e) => setNewGoal({ ...newGoal, ownerName: e.target.value })} placeholder="e.g. Growth Team" />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600 }}>Budget</label>
                  <input className="input" value={newGoal.budget} onChange={(e) => setNewGoal({ ...newGoal, budget: e.target.value })} placeholder="$10,000 / ₹5,00,000" />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600 }}>Start Date</label>
                  <input type="date" className="input" value={newGoal.startDate} onChange={(e) => setNewGoal({ ...newGoal, startDate: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600 }}>Target Date</label>
                  <input type="date" className="input" value={newGoal.targetDate} onChange={(e) => setNewGoal({ ...newGoal, targetDate: e.target.value })} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>Description</label>
                <textarea className="input" rows={2} value={newGoal.description} onChange={(e) => setNewGoal({ ...newGoal, description: e.target.value })} />
              </div>

              <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-hover)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700 }}>First Measurable Target</div>
                <input className="input" value={newGoal.targetMetricName} onChange={(e) => setNewGoal({ ...newGoal, targetMetricName: e.target.value })} placeholder="Target Metric Name" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr', gap: 8 }}>
                  <input type="number" className="input" value={newGoal.targetValue} onChange={(e) => setNewGoal({ ...newGoal, targetValue: e.target.value })} placeholder="Target #" />
                  <input className="input" value={newGoal.targetUnit} onChange={(e) => setNewGoal({ ...newGoal, targetUnit: e.target.value })} placeholder="Unit" />
                  <select className="input" value={newGoal.targetSource} onChange={(e) => setNewGoal({ ...newGoal, targetSource: e.target.value })}>
                    {METRIC_SOURCES.map((ms) => <option key={ms.value} value={ms.value}>{ms.label}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingGoal}>{savingGoal ? 'Saving...' : 'Create Goal'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Target Modal */}
      {targetModalGoalId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 460, padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Add Target Metric</h3>
              <button className="btn btn-ghost btn-xs" onClick={() => setTargetModalGoalId(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddTarget} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="input" required placeholder="Metric Name (e.g. Qualified BUY Leads)" value={newTarget.metricName} onChange={(e) => setNewTarget({ ...newTarget, metricName: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input type="number" className="input" required placeholder="Target Value" value={newTarget.targetValue} onChange={(e) => setNewTarget({ ...newTarget, targetValue: e.target.value })} />
                <input className="input" required placeholder="Unit (Leads/Deals/Blogs)" value={newTarget.unit} onChange={(e) => setNewTarget({ ...newTarget, unit: e.target.value })} />
              </div>
              <select className="input" value={newTarget.metricSource} onChange={(e) => setNewTarget({ ...newTarget, metricSource: e.target.value })}>
                {METRIC_SOURCES.map((ms) => <option key={ms.value} value={ms.value}>{ms.label}</option>)}
              </select>
              {newTarget.metricSource === 'MANUAL' && (
                <input type="number" className="input" placeholder="Initial Current Value" value={newTarget.currentValue} onChange={(e) => setNewTarget({ ...newTarget, currentValue: e.target.value })} />
              )}
              <input className="input" placeholder="Period / Deadline (e.g. Q1 2027)" value={newTarget.deadline} onChange={(e) => setNewTarget({ ...newTarget, deadline: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setTargetModalGoalId(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Add Target</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
