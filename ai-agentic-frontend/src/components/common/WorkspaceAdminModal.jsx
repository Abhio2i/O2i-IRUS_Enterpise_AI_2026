import React, { useEffect, useState } from 'react';
import { X, Users, Plus, KeyRound, ShieldCheck, CheckCircle2, AlertCircle, Building2 } from 'lucide-react';
import {
  getAdminWorkspaces,
  createAdminClientAccount,
  updateAdminClientUser,
} from '../../services/apiClient';

export const WorkspaceAdminModal = ({ open, onClose, onSwitchWorkspace, activeTenantId }) => {
  const [workspaces, setWorkspaces] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // New user form
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('MARKETING_CLIENT');
  const [creating, setCreating] = useState(false);

  // Reset password inline
  const [resetUserId, setResetUserId] = useState('');
  const [resetPassword, setResetPassword] = useState('');

  const loadData = async () => {
    setLoading(true);
    setErr('');
    try {
      const data = await getAdminWorkspaces();
      setWorkspaces(Array.isArray(data?.workspaces) ? data.workspaces : []);
      setUsers(Array.isArray(data?.users) ? data.users : []);
      if (!selectedTenantId && data?.workspaces?.length > 0) {
        setSelectedTenantId(data.workspaces[0].id);
      }
    } catch (e) {
      setErr(e.message || 'Could not load client accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadData();
  }, [open]);

  if (!open) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (!email.trim() || password.length < 8 || !displayName.trim()) {
      setErr('Enter valid email, name, and 8+ character password.');
      return;
    }
    setCreating(true);
    try {
      await createAdminClientAccount({
        tenantId: selectedTenantId === '__NEW__' ? null : selectedTenantId,
        newWorkspaceName: selectedTenantId === '__NEW__' ? newWorkspaceName.trim() : null,
        email: email.trim(),
        displayName: displayName.trim(),
        password,
        role,
      });
      setEmail('');
      setDisplayName('');
      setPassword('');
      setNewWorkspaceName('');
      setMsg('Client login created! Data for this workspace is strictly isolated.');
      await loadData();
    } catch (e2) {
      setErr(e2.message || 'Failed creating user');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleEnabled = async (u) => {
    try {
      await updateAdminClientUser(u.id, { enabled: !u.enabled });
      setMsg(`${u.email} ${!u.enabled ? 'enabled' : 'disabled'}.`);
      await loadData();
    } catch (e) {
      setErr(e.message || 'Update failed');
    }
  };

  const handleSavePassword = async (userId) => {
    if (resetPassword.length < 8) {
      setErr('Password must be at least 8 characters.');
      return;
    }
    try {
      await updateAdminClientUser(userId, { newPassword: resetPassword });
      setResetUserId('');
      setResetPassword('');
      setMsg('Password updated successfully.');
    } catch (e) {
      setErr(e.message || 'Password reset failed');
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
        style={{
          width: '100%', maxWidth: 940, maxHeight: '90vh', display: 'flex',
          flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{
          padding: '16px 22px', borderBottom: '1px solid var(--border-default)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={18} color="#2563eb" />
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>Super Admin · Client Workspaces &amp; Logins</h3>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Each client sees ONLY Marketing &amp; ONLY their own isolated workspace data.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {msg && (
            <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', color: '#16a34a', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} /> {msg}
            </div>
          )}
          {err && (
            <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', color: '#dc2626', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={14} /> {err}
            </div>
          )}

          {/* Create New Login */}
          <form onSubmit={handleCreate} className="card" style={{ padding: 14, background: 'var(--bg-hover)' }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Plus size={14} /> Add Client / Admin Login
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
              <select className="input" value={selectedTenantId} onChange={(e) => setSelectedTenantId(e.target.value)}>
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
                <option value="__NEW__">+ Create New Client Workspace...</option>
              </select>
              {selectedTenantId === '__NEW__' && (
                <input className="input" placeholder="New Workspace Name" value={newWorkspaceName} onChange={(e) => setNewWorkspaceName(e.target.value)} />
              )}
              <input className="input" placeholder="Display Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              <input className="input" type="email" placeholder="Login Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="input" type="password" placeholder="Password (8+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
              <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="MARKETING_CLIENT">MARKETING_CLIENT (Marketing Only)</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN (Full Access)</option>
              </select>
              <button type="submit" className="btn btn-solid btn-sm" style={{ background: '#2563eb', color: '#fff', border: 'none' }} disabled={creating}>
                {creating ? 'Creating...' : 'Create Login'}
              </button>
            </div>
          </form>

          {/* Users Table */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Users size={14} /> Active Accounts ({users.length})
            </div>
            {loading ? (
              <div style={{ padding: 20, color: 'var(--text-muted)' }}>Loading...</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {users.map((u) => (
                  <div key={u.id} className="card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong>{u.displayName}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{u.email}</span>
                        <span style={{
                          fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 99,
                          background: u.role === 'SUPER_ADMIN' ? 'rgba(37,99,235,0.14)' : 'rgba(124,58,237,0.14)',
                          color: u.role === 'SUPER_ADMIN' ? '#2563eb' : '#7c3aed',
                        }}>
                          {u.role}
                        </span>
                        {!u.enabled && (
                          <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 99, background: 'rgba(239,68,68,0.14)', color: '#dc2626' }}>
                            DISABLED
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Building2 size={11} /> Workspace: <strong>{u.tenantName}</strong>
                        {u.tenantSlug ? ` (/api/public/blogs/site/${u.tenantSlug})` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {resetUserId === u.id ? (
                        <>
                          <input
                            className="input"
                            style={{ width: 150, padding: '4px 8px', fontSize: 11.5 }}
                            type="password"
                            placeholder="New 8+ char pass"
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                          />
                          <button type="button" className="btn btn-xs btn-solid" style={{ background: '#16a34a', color: '#fff', border: 'none' }} onClick={() => handleSavePassword(u.id)}>
                            Save
                          </button>
                          <button type="button" className="btn btn-xs btn-ghost" onClick={() => { setResetUserId(''); setResetPassword(''); }}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost"
                            onClick={() => { onSwitchWorkspace(u.tenantId); onClose(); }}
                            disabled={u.tenantId === activeTenantId}
                          >
                            {u.tenantId === activeTenantId ? 'Viewing Now' : 'View Workspace'}
                          </button>
                          <button type="button" className="btn btn-xs btn-ghost" onClick={() => { setResetUserId(u.id); setResetPassword(''); }}>
                            <KeyRound size={11} /> Reset Pass
                          </button>
                          <button type="button" className="btn btn-xs btn-ghost" style={{ color: u.enabled ? '#dc2626' : '#16a34a' }} onClick={() => handleToggleEnabled(u)}>
                            {u.enabled ? 'Disable' : 'Enable'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
