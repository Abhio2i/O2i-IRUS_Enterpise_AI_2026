import React, { useEffect, useState } from 'react';
import {
  X, Users, Plus, KeyRound, ShieldCheck, CheckCircle2,
  AlertCircle, Building2, Copy, Eye, EyeOff, RefreshCw, Edit3, UserPlus
} from 'lucide-react';
import {
  getAdminWorkspaces,
  createAdminOrganization,
  updateAdminOrganization,
  createAdminClientAccount,
  updateAdminClientUser,
} from '../../services/apiClient';

const generateStrongPassword = (prefix = 'O2i') => {
  const clean = (prefix || 'O2i').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'O2i';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${clean}@${rand}26!`;
};

const toSlug = (val) =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const WorkspaceAdminModal = ({
  open,
  onClose,
  onSwitchWorkspace,
  onWorkspacesChanged,
  activeTenantId,
}) => {
  const [tab, setTab] = useState('ORGS'); // 'ORGS' | 'USERS'
  const [workspaces, setWorkspaces] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Create Organization state
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [orgSubtitle, setOrgSubtitle] = useState('');
  const [withInitialUser, setWithInitialUser] = useState(true);
  const [initUserName, setInitUserName] = useState('');
  const [initUserEmail, setInitUserEmail] = useState('');
  const [initUserPass, setInitUserPass] = useState('');
  const [showInitPass, setShowInitPass] = useState(true);
  const [creatingOrg, setCreatingOrg] = useState(false);

  // Edit Organization inline
  const [editingOrgId, setEditingOrgId] = useState('');
  const [editOrgName, setEditOrgName] = useState('');
  const [editOrgSlug, setEditOrgSlug] = useState('');
  const [editOrgSubtitle, setEditOrgSubtitle] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);

  // Create User state
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [filterTenantId, setFilterTenantId] = useState('ALL');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(true);
  const [role, setRole] = useState('MARKETING_CLIENT');
  const [creatingUser, setCreatingUser] = useState(false);

  // Reset password inline
  const [resetUserId, setResetUserId] = useState('');
  const [resetPassword, setResetPassword] = useState('');

  // Latest issued credentials for copy/share with clients
  const [issuedCreds, setIssuedCreds] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');

  const loadData = async () => {
    setLoading(true);
    setErr('');
    try {
      const data = await getAdminWorkspaces();
      const orgList = Array.isArray(data?.workspaces) ? data.workspaces : [];
      setWorkspaces(orgList);
      setUsers(Array.isArray(data?.users) ? data.users : []);
      if (!selectedTenantId && orgList.length > 0) {
        const firstClient = orgList.find((w) => !w.isMaster) || orgList[0];
        setSelectedTenantId(firstClient.id);
      }
    } catch (e) {
      setErr(e.message || 'Could not load organizations & users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setIssuedCreds(null);
      setMsg('');
      setErr('');
      loadData();
    }
  }, [open]);

  if (!open) return null;

  const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const copyCredentials = (creds) => {
    const text = [
      `Organization: ${creds.tenantName}`,
      `Login URL: ${portalOrigin}`,
      `Email ID: ${creds.email}`,
      `Password: ${creds.password}`,
      `Access: ${creds.role}`,
    ].join('\n');
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(creds.email);
      setTimeout(() => setCopiedKey(''), 2500);
    }).catch(() => {});
  };

  const handleOrgNameChange = (val) => {
    setOrgName(val);
    if (!slugEdited) {
      setOrgSlug(toSlug(val));
    }
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (!orgName.trim()) {
      setErr('Organization name is required.');
      return;
    }
    if (withInitialUser) {
      if (!initUserEmail.trim() || initUserPass.length < 8) {
        setErr('Enter initial user email and an 8+ character password (or uncheck "Also create first login").');
        return;
      }
    }
    setCreatingOrg(true);
    try {
      const payload = {
        name: orgName.trim(),
        slug: (orgSlug || toSlug(orgName)).trim() || null,
        brandSubtitle: orgSubtitle.trim() || null,
        initialUserEmail: withInitialUser ? initUserEmail.trim() : null,
        initialUserDisplayName: withInitialUser ? (initUserName.trim() || orgName.trim()) : null,
        initialUserPassword: withInitialUser ? initUserPass : null,
        initialUserRole: 'MARKETING_CLIENT',
      };
      const created = await createAdminOrganization(payload);
      if (created?.initialUser) {
        setIssuedCreds({
          tenantName: created.name,
          email: created.initialUser.email,
          password: initUserPass,
          role: created.initialUser.role,
        });
      }
      setOrgName('');
      setOrgSlug('');
      setSlugEdited(false);
      setOrgSubtitle('');
      setInitUserName('');
      setInitUserEmail('');
      setInitUserPass('');
      setSelectedTenantId(created.id);
      setMsg(`Organization "${created.name}" created cleanly!`);
      await loadData();
      onWorkspacesChanged?.();
    } catch (e2) {
      setErr(e2.message || 'Failed creating organization');
    } finally {
      setCreatingOrg(false);
    }
  };

  const startEditOrg = (w) => {
    setEditingOrgId(w.id);
    setEditOrgName(w.name || '');
    setEditOrgSlug(w.slug || '');
    setEditOrgSubtitle(w.brandSubtitle || '');
    setErr('');
  };

  const handleSaveOrgEdit = async (tenantId) => {
    if (!editOrgName.trim()) {
      setErr('Organization name cannot be empty.');
      return;
    }
    setSavingOrg(true);
    setErr('');
    try {
      const updated = await updateAdminOrganization(tenantId, {
        name: editOrgName.trim(),
        slug: editOrgSlug.trim() || null,
        brandSubtitle: editOrgSubtitle.trim(),
      });
      setEditingOrgId('');
      setMsg(`Updated organization "${updated.name}".`);
      await loadData();
      onWorkspacesChanged?.();
    } catch (e) {
      setErr(e.message || 'Failed updating organization');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (!selectedTenantId) {
      setErr('Select an organization first.');
      return;
    }
    if (!email.trim() || password.length < 8 || !displayName.trim()) {
      setErr('Enter valid display name, email, and 8+ character password.');
      return;
    }
    setCreatingUser(true);
    try {
      const created = await createAdminClientAccount({
        tenantId: selectedTenantId,
        email: email.trim(),
        displayName: displayName.trim(),
        password,
        role,
      });
      setIssuedCreds({
        tenantName: created.tenantName || (workspaces.find((w) => w.id === selectedTenantId)?.name || ''),
        email: created.email,
        password,
        role: created.role,
      });
      setEmail('');
      setDisplayName('');
      setPassword('');
      setMsg(`User login "${created.email}" created & isolated to ${created.tenantName || 'selected org'}!`);
      await loadData();
    } catch (e2) {
      setErr(e2.message || 'Failed creating user');
    } finally {
      setCreatingUser(false);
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

  const handleSavePassword = async (u) => {
    if (resetPassword.length < 8) {
      setErr('Password must be at least 8 characters.');
      return;
    }
    try {
      await updateAdminClientUser(u.id, { newPassword: resetPassword });
      setIssuedCreds({
        tenantName: u.tenantName,
        email: u.email,
        password: resetPassword,
        role: u.role,
      });
      setResetUserId('');
      setResetPassword('');
      setMsg(`Password updated for ${u.email} — copy credentials below to share.`);
    } catch (e) {
      setErr(e.message || 'Password reset failed');
    }
  };

  const openAddUserForOrg = (tenantId) => {
    setSelectedTenantId(tenantId);
    setFilterTenantId(tenantId);
    setTab('USERS');
    setMsg('');
    setErr('');
  };

  const visibleUsers = filterTenantId === 'ALL'
    ? users
    : users.filter((u) => u.tenantId === filterTenantId);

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
          width: '100%', maxWidth: 980, maxHeight: '92vh', display: 'flex',
          flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '15px 22px', borderBottom: '1px solid var(--border-default)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={19} color="#2563eb" />
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>O2i Master · Organizations &amp; User Provisioning</h3>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Create client organizations, provision ID &amp; passwords for clients/users — public self-registration is disabled.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Sub Tabs */}
        <div style={{
          display: 'flex', gap: 6, padding: '0 22px',
          borderBottom: '1px solid var(--border-default)', background: 'var(--bg-hover)',
        }}>
          <button
            type="button"
            onClick={() => { setTab('ORGS'); setErr(''); }}
            style={{
              padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
              color: tab === 'ORGS' ? '#2563eb' : 'var(--text-secondary)',
              borderBottom: tab === 'ORGS' ? '2px solid #2563eb' : '2px solid transparent',
            }}
          >
            <Building2 size={14} /> Organizations ({workspaces.length})
          </button>
          <button
            type="button"
            onClick={() => { setTab('USERS'); setErr(''); }}
            style={{
              padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
              color: tab === 'USERS' ? '#2563eb' : 'var(--text-secondary)',
              borderBottom: tab === 'USERS' ? '2px solid #2563eb' : '2px solid transparent',
            }}
          >
            <Users size={14} /> Client &amp; User Logins ({users.length})
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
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

          {/* Shareable Credentials Card */}
          {issuedCreds && (
            <div className="card" style={{
              padding: 14, border: '1px solid rgba(37,99,235,0.35)',
              background: 'rgba(37,99,235,0.06)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12,
            }}>
              <div style={{ fontSize: 12.5 }}>
                <div style={{ fontWeight: 800, color: '#2563eb', marginBottom: 4 }}>
                  Ready to Share with Client / User ({issuedCreds.tenantName})
                </div>
                <div className="mono" style={{ fontSize: 12, lineHeight: 1.6 }}>
                  URL: <strong>{portalOrigin}</strong> &nbsp;|&nbsp;
                  ID: <strong>{issuedCreds.email}</strong> &nbsp;|&nbsp;
                  Password: <strong>{issuedCreds.password}</strong> &nbsp;|&nbsp;
                  Role: <strong>{issuedCreds.role}</strong>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-solid"
                style={{ background: '#2563eb', color: '#fff', border: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => copyCredentials(issuedCreds)}
              >
                <Copy size={13} /> {copiedKey === issuedCreds.email ? 'Copied!' : 'Copy ID & Password'}
              </button>
            </div>
          )}

          {/* TAB 1: ORGANIZATIONS */}
          {tab === 'ORGS' && (
            <>
              <form onSubmit={handleCreateOrg} className="card" style={{ padding: 16, background: 'var(--bg-hover)' }}>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Plus size={14} /> Create New Client Organization
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Organization Name *</label>
                    <input
                      className="input"
                      placeholder="e.g. O2i-Robotics"
                      value={orgName}
                      onChange={(e) => handleOrgNameChange(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>URL Slug (Blog &amp; Site ID)</label>
                    <input
                      className="input mono"
                      placeholder="e.g. o2i-robotics"
                      value={orgSlug}
                      onChange={(e) => { setSlugEdited(true); setOrgSlug(e.target.value); }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Industry / Brand Subtitle</label>
                    <input
                      className="input"
                      placeholder="e.g. Industrial Robotics AI"
                      value={orgSubtitle}
                      onChange={(e) => setOrgSubtitle(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-default)' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={withInitialUser}
                      onChange={(e) => setWithInitialUser(e.target.checked)}
                    />
                    Also create primary Client Admin Login (ID &amp; Password) right now
                  </label>

                  {withInitialUser && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8, marginTop: 10 }}>
                      <input
                        className="input"
                        placeholder="Client / User Name"
                        value={initUserName}
                        onChange={(e) => setInitUserName(e.target.value)}
                      />
                      <input
                        className="input"
                        type="email"
                        placeholder="Login Email ID (e.g. lead@client.com)"
                        value={initUserEmail}
                        onChange={(e) => setInitUserEmail(e.target.value)}
                      />
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          className="input"
                          type={showInitPass ? 'text' : 'password'}
                          placeholder="Password (8+ chars)"
                          value={initUserPass}
                          onChange={(e) => setInitUserPass(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost"
                          title="Show/Hide Password"
                          onClick={() => setShowInitPass(!showInitPass)}
                        >
                          {showInitPass ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost"
                          title="Auto-Generate Password"
                          onClick={() => setInitUserPass(generateStrongPassword(orgName || 'O2i'))}
                        >
                          <RefreshCw size={13} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="submit"
                    className="btn btn-sm btn-solid"
                    style={{ background: '#2563eb', color: '#fff', border: 'none' }}
                    disabled={creatingOrg}
                  >
                    {creatingOrg ? 'Creating Organization...' : 'Create Organization'}
                  </button>
                </div>
              </form>

              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={14} /> Active Organizations ({workspaces.length})
                </div>
                {loading ? (
                  <div style={{ padding: 20, color: 'var(--text-muted)' }}>Loading organizations...</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {workspaces.map((w) => (
                      <div key={w.id} className="card" style={{ padding: '12px 14px' }}>
                        {editingOrgId === w.id ? (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, alignItems: 'center' }}>
                            <input className="input" value={editOrgName} onChange={(e) => setEditOrgName(e.target.value)} placeholder="Organization Name" />
                            <input className="input mono" value={editOrgSlug} onChange={(e) => setEditOrgSlug(e.target.value)} placeholder="Slug" />
                            <input className="input" value={editOrgSubtitle} onChange={(e) => setEditOrgSubtitle(e.target.value)} placeholder="Subtitle" />
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button type="button" className="btn btn-xs btn-solid" style={{ background: '#16a34a', color: '#fff', border: 'none' }} disabled={savingOrg} onClick={() => handleSaveOrgEdit(w.id)}>
                                Save
                              </button>
                              <button type="button" className="btn btn-xs btn-ghost" onClick={() => setEditingOrgId('')}>
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: 13.5 }}>{w.name}</strong>
                                <span style={{
                                  fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 99,
                                  background: w.isMaster ? 'rgba(37,99,235,0.14)' : 'rgba(124,58,237,0.14)',
                                  color: w.isMaster ? '#2563eb' : '#7c3aed',
                                }}>
                                  {w.isMaster ? 'O2i MASTER' : 'CLIENT ORG'}
                                </span>
                                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                  {w.userCount ?? users.filter((u) => u.tenantId === w.id).length} user(s)
                                </span>
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                                {w.brandSubtitle || 'Workspace'}
                                {w.slug ? ` · Public Blog: /api/public/blogs/site/${w.slug}` : ''}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <button type="button" className="btn btn-xs btn-ghost" onClick={() => startEditOrg(w)}>
                                <Edit3 size={11} /> Edit
                              </button>
                              <button type="button" className="btn btn-xs btn-ghost" onClick={() => openAddUserForOrg(w.id)}>
                                <UserPlus size={11} /> Add User
                              </button>
                              <button
                                type="button"
                                className="btn btn-xs btn-ghost"
                                onClick={() => { onSwitchWorkspace(w.id); onClose(); }}
                                disabled={w.id === activeTenantId}
                              >
                                {w.id === activeTenantId ? 'Viewing Now' : 'Switch Into'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: CLIENT & TEAM USERS */}
          {tab === 'USERS' && (
            <>
              <form onSubmit={handleCreateUser} className="card" style={{ padding: 14, background: 'var(--bg-hover)' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <UserPlus size={14} /> Create User Login (ID &amp; Password) for Organization
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                  <select className="input" value={selectedTenantId} onChange={(e) => setSelectedTenantId(e.target.value)}>
                    {workspaces.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                  <input className="input" placeholder="User / Client Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                  <input className="input" type="email" placeholder="Login Email ID" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      className="input"
                      type={showPass ? 'text' : 'password'}
                      placeholder="Password (8+ chars)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button type="button" className="btn btn-xs btn-ghost" title="Show/Hide" onClick={() => setShowPass(!showPass)}>
                      {showPass ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs btn-ghost"
                      title="Generate Password"
                      onClick={() => {
                        const org = workspaces.find((w) => w.id === selectedTenantId);
                        setPassword(generateStrongPassword(org?.name || 'O2i'));
                      }}
                    >
                      <RefreshCw size={13} />
                    </button>
                  </div>
                  <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="MARKETING_CLIENT">MARKETING_CLIENT (Org Marketing Only)</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN (O2i Master Full Access)</option>
                  </select>
                  <button type="submit" className="btn btn-solid btn-sm" style={{ background: '#2563eb', color: '#fff', border: 'none' }} disabled={creatingUser}>
                    {creatingUser ? 'Creating...' : 'Create ID & Pass'}
                  </button>
                </div>
              </form>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Users size={14} /> Active User Logins ({visibleUsers.length})
                  </div>
                  <select
                    className="input"
                    style={{ width: 240, fontSize: 12, padding: '5px 10px' }}
                    value={filterTenantId}
                    onChange={(e) => setFilterTenantId(e.target.value)}
                  >
                    <option value="ALL">All Organizations ({users.length})</option>
                    {workspaces.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>

                {loading ? (
                  <div style={{ padding: 20, color: 'var(--text-muted)' }}>Loading users...</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {visibleUsers.map((u) => (
                      <div key={u.id} className="card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong>{u.displayName}</strong>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{u.email}</span>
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
                            <Building2 size={11} /> Organization: <strong>{u.tenantName}</strong>
                            {u.tenantSlug ? ` (/api/public/blogs/site/${u.tenantSlug})` : ''}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {resetUserId === u.id ? (
                            <>
                              <input
                                className="input"
                                style={{ width: 155, padding: '4px 8px', fontSize: 11.5 }}
                                type="text"
                                placeholder="New 8+ char pass"
                                value={resetPassword}
                                onChange={(e) => setResetPassword(e.target.value)}
                              />
                              <button
                                type="button"
                                className="btn btn-xs btn-ghost"
                                title="Generate Strong Password"
                                onClick={() => setResetPassword(generateStrongPassword(u.tenantName || 'O2i'))}
                              >
                                <RefreshCw size={11} />
                              </button>
                              <button type="button" className="btn btn-xs btn-solid" style={{ background: '#16a34a', color: '#fff', border: 'none' }} onClick={() => handleSavePassword(u)}>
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
                              <button type="button" className="btn btn-xs btn-ghost" onClick={() => { setResetUserId(u.id); setResetPassword(generateStrongPassword(u.tenantName || 'O2i')); }}>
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
