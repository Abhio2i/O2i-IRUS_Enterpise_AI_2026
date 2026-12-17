import React, { useState, useEffect, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { setActiveRoute } from '../../store/navigationSlice';
import {
  getChatbotMonitoringStats,
  listChatbotConversations,
  getChatbotConversationDetail,
  listChatbotProductInterests,
  updateChatbotSettings,
} from '../../services/apiClient';
import {
  MessageSquare,
  Users,
  UserCheck,
  Sparkles,
  RefreshCw,
  Search,
  Mail,
  Phone,
  Globe,
  Clock,
  Bot,
  User,
  ShoppingBag,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';

const formatTime = (iso) => {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return String(iso);
  }
};

export const ChatbotMonitorPage = () => {
  const dispatch = useDispatch();

  const [stats, setStats] = useState({
    total_visitors: 0,
    completed_onboarding: 0,
    incomplete_onboarding: 0,
    total_customer_leads: 0,
    active_conversations: 0,
    product_interests: 0,
  });
  const [conversations, setConversations] = useState([]);
  const [convPagination, setConvPagination] = useState({
    current_page: 1,
    per_page: 20,
    total_records: 0,
    total_pages: 1,
    has_next_page: false,
    has_previous_page: false,
  });
  const [products, setProducts] = useState([]);
  const [selectedConvId, setSelectedConvId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [msgPage, setMsgPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [showConnectForm, setShowConnectForm] = useState(false);
  const [chatApiUrl, setChatApiUrl] = useState('');
  const [chatApiToken, setChatApiToken] = useState('');
  const [savingChatCfg, setSavingChatCfg] = useState(false);

  const handleSaveChatbotConfig = async (e) => {
    e.preventDefault();
    setSavingChatCfg(true);
    try {
      await updateChatbotSettings({ chatbotApiUrl: chatApiUrl.trim(), chatbotApiToken: chatApiToken.trim() });
      setShowConnectForm(false);
      setLoading(true);
      await loadDashboard(1);
    } catch (err) {
      setError(err.message || 'Could not save chatbot settings');
    } finally {
      setSavingChatCfg(false);
    }
  };

  const loadDashboard = async (page = convPagination.current_page || 1) => {
    try {
      setError('');
      const [statsRes, convRes, prodRes] = await Promise.all([
        getChatbotMonitoringStats(),
        listChatbotConversations(page, 20),
        listChatbotProductInterests(),
      ]);

      if (statsRes) setStats(statsRes);
      if (convRes && Array.isArray(convRes.conversations)) {
        setConversations(convRes.conversations);
        if (convRes.pagination) setConvPagination(convRes.pagination);
        if (!selectedConvId && convRes.conversations.length > 0) {
          setSelectedConvId(convRes.conversations[0].conversation_id);
        }
      }
      if (prodRes && Array.isArray(prodRes.products)) {
        setProducts(prodRes.products);
      }
    } catch (err) {
      setError(err.message || 'Could not load chatbot monitoring data');
    } finally {
      setLoading(false);
    }
  };

  const loadConversationMessages = async (convId, page = 1) => {
    if (!convId) return;
    setDetailLoading(true);
    try {
      const data = await getChatbotConversationDetail(convId, page, 50);
      setSelectedDetail(data);
    } catch (err) {
      setError(err.message || 'Could not load conversation messages');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard(1);
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadDashboard(convPagination.current_page || 1);
      if (selectedConvId) {
        loadConversationMessages(selectedConvId, msgPage);
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, convPagination.current_page, selectedConvId, msgPage]);

  useEffect(() => {
    if (selectedConvId) {
      loadConversationMessages(selectedConvId, msgPage);
    }
  }, [selectedConvId, msgPage]);

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (statusFilter !== 'ALL' && String(c.status || '').toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const hay = [
        c.customer?.name,
        c.customer?.email,
        c.customer?.phone,
        c.source_website,
        c.last_message,
        c.conversation_id,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [conversations, searchQuery, statusFilter]);

  const handleFollowUpEmail = (detail) => {
    if (!detail?.customer?.email) return;
    const custName = detail.customer.name || 'Customer';
    const recentUserQs = (detail.messages || [])
      .filter((m) => m.role === 'user')
      .slice(-3)
      .map((m) => m.message)
      .join(', ');

    const draft = {
      company: detail.source_website || 'IHP Customer',
      contactName: custName,
      contactEmail: detail.customer.email,
      subject: `Following up on your inquiry${recentUserQs ? ` — ${recentUserQs.slice(0, 50)}` : ''}`,
      campaignName: `Chatbot Lead Follow-Up (${custName})`,
      bodyHtml: `<p>Hi ${custName},</p><p>Thank you for chatting with us on <strong>${detail.source_website || 'our website'}</strong>${recentUserQs ? ` regarding <em>${recentUserQs}</em>` : ''}.</p><p>Let us know if you would like product pricing, bulk order details, or a quick call with our team.</p><p>Best regards,<br/><strong>{{senderName}}</strong></p>`,
      timestamp: Date.now(),
    };
    localStorage.setItem('selectedProposalCampaign', JSON.stringify(draft));
    dispatch(setActiveRoute('marketing.studio'));
  };

  return (
    <div>
      {/* Header */}
      <div
        className="page-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}
      >
        <div className="page-title-block">
          <div className="page-tag">Marketing · Chatbot Intelligence</div>
          <h2>Chatbot Interactions &amp; Visitor Inbox</h2>
          <p>
            Live customer conversations, lead contact capture, onboarding metrics, and product interest analytics from your website chatbot.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className={`btn btn-xs ${autoRefresh ? 'btn-solid' : 'btn-ghost'}`}
            onClick={() => setAutoRefresh((v) => !v)}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px' }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: autoRefresh ? '#22c55e' : 'var(--text-muted)',
              }}
            />
            {autoRefresh ? 'Live Sync ON (15s)' : 'Live Sync Paused'}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setShowConnectForm((v) => !v)}
            style={{ padding: '7px 12px' }}
          >
            Connect Chatbot API
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setLoading(true);
              loadDashboard(convPagination.current_page || 1);
              if (selectedConvId) loadConversationMessages(selectedConvId, msgPage);
            }}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', fontSize: 12.5 }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {showConnectForm && (
        <form onSubmit={handleSaveChatbotConfig} className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input" style={{ flex: 2, minWidth: 220 }} placeholder="Workspace Chatbot Monitoring URL (e.g. https://site.com/chatbot-api/monitoring)" value={chatApiUrl} onChange={(e) => setChatApiUrl(e.target.value)} />
          <input className="input" type="password" style={{ flex: 1, minWidth: 180 }} placeholder="Monitoring Token" value={chatApiToken} onChange={(e) => setChatApiToken(e.target.value)} />
          <button type="submit" className="btn btn-solid btn-sm" style={{ background: '#2563eb', color: '#fff', border: 'none' }} disabled={savingChatCfg}>
            {savingChatCfg ? 'Saving...' : 'Save & Connect'}
          </button>
        </form>
      )}

      {error && (
        <div
          style={{
            padding: '12px 16px',
            marginBottom: 16,
            borderRadius: 8,
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#ef4444',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Stats */}
      <div className="stats-grid cols-4" style={{ marginBottom: 20 }}>
        <div className="stat-card">
          <div className="stat-label">Total Visitors</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{stats.total_visitors ?? 0}</div>
          <div className="stat-desc">
            Onboarding: {stats.completed_onboarding ?? 0} done · {stats.incomplete_onboarding ?? 0} pending
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Active Conversations</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#06b6d4' }}>
            {stats.active_conversations ?? 0}
          </div>
          <div className="stat-desc">Live ongoing chatbot threads</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Customer Leads</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#22c55e' }}>
            {stats.total_customer_leads ?? 0}
          </div>
          <div className="stat-desc">Captured name, email &amp; phone</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Product Interests</div>
          <div className="stat-value" style={{ fontSize: 22, color: '#8b5cf6' }}>
            {stats.product_interests ?? 0}
          </div>
          <div className="stat-desc">{products.length} distinct products requested</div>
        </div>
      </div>

      {/* Main Split View: Conversations List + Full Message Thread */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 400px) 1fr', gap: 18, marginBottom: 20 }}>
        {/* Left: Conversations List */}
        <div className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 680 }}>
          <div style={{ padding: 14, borderBottom: '1px solid var(--border-default)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MessageSquare size={15} color="#06b6d4" /> Conversations ({convPagination.total_records ?? filteredConversations.length})
              </span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-default)',
                  borderRadius: 6,
                  padding: '4px 8px',
                  fontSize: 11.5,
                }}
              >
                <option value="ALL">All Status</option>
                <option value="active">Active</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                borderRadius: 8,
                padding: '6px 10px',
              }}
            >
              <Search size={13} color="var(--text-muted)" />
              <input
                type="text"
                placeholder="Search name, phone, email, message..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 12,
                  width: '100%',
                }}
              />
            </div>
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filteredConversations.length === 0 ? (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
                No chatbot conversations found.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = selectedConvId === conv.conversation_id;
                return (
                  <div
                    key={conv.conversation_id}
                    onClick={() => {
                      setSelectedConvId(conv.conversation_id);
                      setMsgPage(1);
                    }}
                    style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      background: isSelected ? 'rgba(6, 182, 212, 0.1)' : 'transparent',
                      borderLeft: isSelected ? '3px solid #06b6d4' : '3px solid transparent',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>
                        {conv.customer?.name || 'Anonymous Visitor'}
                      </span>
                      <span
                        className={`badge ${conv.status === 'active' ? 'success' : ''}`}
                        style={{ fontSize: 10, textTransform: 'uppercase' }}
                      >
                        {conv.status || 'active'}
                      </span>
                    </div>

                    <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                      {conv.customer?.phone && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Phone size={10} /> {conv.customer.phone}
                        </span>
                      )}
                      {conv.customer?.email && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Mail size={10} /> {conv.customer.email}
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        lineHeight: 1.4,
                      }}
                    >
                      <strong style={{ color: conv.last_message_role === 'user' ? '#06b6d4' : '#8b5cf6' }}>
                        {conv.last_message_role === 'user' ? 'User: ' : 'Bot: '}
                      </strong>
                      {conv.last_message}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)', marginTop: 6 }}>
                      <span>{conv.total_messages ?? 0} msgs</span>
                      <span>{formatTime(conv.last_interaction)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Conversation Pagination */}
          {convPagination.total_pages > 1 && (
            <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border-default)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                disabled={!convPagination.has_previous_page}
                onClick={() => loadDashboard(Math.max(1, convPagination.current_page - 1))}
              >
                <ChevronLeft size={13} /> Prev
              </button>
              <span style={{ color: 'var(--text-muted)' }}>
                Page {convPagination.current_page} / {convPagination.total_pages}
              </span>
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                disabled={!convPagination.has_next_page}
                onClick={() => loadDashboard(convPagination.current_page + 1)}
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Right: Person Details & Complete Chat Transcript */}
        <div className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 680 }}>
          {!selectedDetail ? (
            <div style={{ padding: 50, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {detailLoading ? 'Loading conversation...' : 'Select a conversation on the left to inspect all customer & bot messages.'}
            </div>
          ) : (
            <>
              {/* Customer Profile Header */}
              <div
                style={{
                  padding: '14px 18px',
                  borderBottom: '1px solid var(--border-default)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  background: 'var(--bg-hover)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--text-primary)' }}>
                      {selectedDetail.customer?.name || 'Visitor'}
                    </span>
                    <span className={`badge ${selectedDetail.status === 'active' ? 'success' : ''}`} style={{ fontSize: 10 }}>
                      {selectedDetail.status || 'active'}
                    </span>
                    {selectedDetail.source_website && (
                      <a
                        href={selectedDetail.source_website}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: 11, color: '#06b6d4', display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}
                      >
                        <Globe size={11} /> {selectedDetail.source_website} <ExternalLink size={10} />
                      </a>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 4 }}>
                    {selectedDetail.customer?.email && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Mail size={12} color="#06b6d4" /> {selectedDetail.customer.email}
                      </span>
                    )}
                    {selectedDetail.customer?.phone && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Phone size={12} color="#22c55e" /> {selectedDetail.customer.phone}
                      </span>
                    )}
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      Conv: {String(selectedDetail.conversation_id).slice(0, 14)}...
                    </span>
                  </div>
                </div>

                {selectedDetail.customer?.email && (
                  <button
                    type="button"
                    className="btn btn-xs btn-primary"
                    onClick={() => handleFollowUpEmail(selectedDetail)}
                    style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px' }}
                  >
                    <Mail size={12} /> Follow Up via Email
                  </button>
                )}
              </div>

              {/* Messages Thread */}
              <div style={{ padding: 18, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {detailLoading && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Refreshing messages...</div>
                )}

                {(selectedDetail.messages || []).map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isUser ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <div
                        style={{
                          maxWidth: '82%',
                          padding: '10px 14px',
                          borderRadius: 12,
                          background: isUser ? 'rgba(6, 182, 212, 0.14)' : 'var(--bg-hover)',
                          border: isUser ? '1px solid rgba(6, 182, 212, 0.35)' : '1px solid var(--border-subtle)',
                          fontSize: 12.5,
                          lineHeight: 1.5,
                          color: 'var(--text-primary)',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontSize: 10.5, fontWeight: 700, color: isUser ? '#06b6d4' : '#8b5cf6' }}>
                          {isUser ? <User size={11} /> : <Bot size={11} />}
                          <span>{isUser ? (selectedDetail.customer?.name || 'Customer') : 'Chatbot Assistant'}</span>
                          <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: 6 }}>
                            {formatTime(msg.timestamp)}
                          </span>
                        </div>
                        <div>{msg.message}</div>
                        {Array.isArray(msg.images) && msg.images.length > 0 && (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                            {msg.images.map((imgUrl, idx) => (
                              <img
                                key={idx}
                                src={typeof imgUrl === 'string' ? imgUrl : imgUrl?.url}
                                alt="Chatbot attachment"
                                style={{ maxWidth: 160, borderRadius: 6, border: '1px solid var(--border-default)' }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Message Pagination */}
              {selectedDetail.pagination?.total_pages > 1 && (
                <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border-default)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    disabled={!selectedDetail.pagination.has_previous_page}
                    onClick={() => setMsgPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={13} /> Older
                  </button>
                  <span style={{ color: 'var(--text-muted)' }}>
                    Messages Page {selectedDetail.pagination.current_page} / {selectedDetail.pagination.total_pages} ({selectedDetail.pagination.total_records} total)
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    disabled={!selectedDetail.pagination.has_next_page}
                    onClick={() => setMsgPage((p) => p + 1)}
                  >
                    Newer <ChevronRight size={13} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Product Interests Section */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
            <ShoppingBag size={16} color="#8b5cf6" /> Product Interests Detected by Chatbot
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Total Interest Events: <strong>{stats.product_interests ?? 0}</strong>
          </span>
        </div>

        {products.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0' }}>
            No product interest telemetry recorded yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {products.map((prod, idx) => (
              <div
                key={idx}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-hover)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)' }}>
                  {prod.product_name}
                </div>
                <div style={{ display: 'flex', gap: 10, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  <span>
                    Interests: <strong style={{ color: '#8b5cf6' }}>{prod.interest_count}</strong>
                  </span>
                  <span>
                    Visitors: <strong style={{ color: '#06b6d4' }}>{prod.visitor_count}</strong>
                  </span>
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={10} /> Last: {formatTime(prod.last_interested_at)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
