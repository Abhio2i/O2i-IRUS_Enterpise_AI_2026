import React, { useState, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Search, Clock, Calendar, ArrowLeft, ArrowRight, ExternalLink, Share2,
  Copy, MessageCircle, Rss, Globe, RefreshCw, Sparkles, BookOpen
} from 'lucide-react';
import {
  BACKEND_URL,
  listTenantPublishedBlogs,
  getPublicBlogBySlug,
  copyTextToClipboard,
} from '../../services/apiClient';
import { setActiveRoute } from '../../store/navigationSlice';

const formatDate = (iso) => {
  if (!iso) return 'Recently published';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const parseTags = (raw) => {
  if (!raw) return [];
  return raw.split(',').map((t) => t.trim()).filter(Boolean);
};

const resolveBlogCoverSrc = (post) => {
  if (!post?.coverImageUrl || !post?.slug) return '';
  const v = post.updatedAt || Date.now();
  return `${BACKEND_URL}/api/public/blogs/${encodeURIComponent(post.slug)}/cover?v=${encodeURIComponent(v)}`;
};

const normalizeHtmlCoverSrc = (html, post) => {
  if (!html) return '';
  const freshSrc = resolveBlogCoverSrc(post);
  if (!freshSrc) return html;
  return html.replace(
    /(<img\b[^>]*\bsrc\s*=\s*["'])[^"']*\/api\/public\/blogs\/[^"']*\/cover(?:\?[^"']*)?(["'])/gi,
    `$1${freshSrc}$2`
  );
};

export const BlogsPortalPage = () => {
  const dispatch = useDispatch();
  const authUser = useSelector((s) => s.auth.user);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('ALL');

  // Full Editorial Reader State
  const [activeArticle, setActiveArticle] = useState(null);
  const [loadingArticle, setLoadingArticle] = useState(false);
  const [copyToast, setCopyToast] = useState('');

  const loadBlogs = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await listTenantPublishedBlogs();
      setPosts(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'Could not load published website blogs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBlogs();
  }, []);

  const allTags = useMemo(() => {
    const counts = new Map();
    posts.forEach((p) => {
      parseTags(p.tags).forEach((t) => {
        const key = t.trim();
        counts.set(key, (counts.get(key) || 0) + 1);
      });
    });
    return Array.from(counts.keys()).slice(0, 14);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      const tags = parseTags(p.tags).map((t) => t.toLowerCase());
      const tagMatch = selectedTag === 'ALL' || tags.includes(selectedTag.toLowerCase());
      const hay = `${p.title || ''} ${p.excerpt || ''} ${p.tags || ''}`.toLowerCase();
      const qMatch = !q || hay.includes(q);
      return tagMatch && qMatch;
    });
  }, [posts, search, selectedTag]);

  const openArticle = async (summaryPost) => {
    setLoadingArticle(true);
    setActiveArticle({ ...summaryPost, htmlContent: '' });
    try {
      const full = await getPublicBlogBySlug(summaryPost.slug);
      setActiveArticle(full);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message || 'Failed to open article');
      setActiveArticle(null);
    } finally {
      setLoadingArticle(false);
    }
  };

  const handleCopyUrl = async (url) => {
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopyToast('Link copied!');
      setTimeout(() => setCopyToast(''), 2000);
    }
  };

  const brandSlug = authUser?.tenantSlug || '';
  const portalUrl = brandSlug ? `${BACKEND_URL}/api/public/blogs/site/${encodeURIComponent(brandSlug)}` : `${BACKEND_URL}/api/public/blogs/portal`;
  const rssUrl = brandSlug ? `${BACKEND_URL}/api/public/blogs/site/${encodeURIComponent(brandSlug)}/rss.xml` : `${BACKEND_URL}/api/public/blogs/rss.xml`;

  // =========================================================================
  // Full Article Magazine Reader View
  // =========================================================================
  if (activeArticle) {
    const articleTags = parseTags(activeArticle.tags);
    const moreArticles = posts.filter((p) => p.slug !== activeArticle.slug).slice(0, 3);
    const liveUrl = activeArticle.publicUrl || `${BACKEND_URL}/api/public/blogs/${activeArticle.slug}/view`;

    return (
      <div style={{ maxWidth: 880, margin: '0 auto', padding: '4px 12px 56px' }}>
        {/* Sticky Article Sub-Bar */}
        <div
          className="card"
          style={{
            padding: '10px 16px', marginBottom: 22, display: 'flex',
            justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setActiveArticle(null)}
            style={{ fontWeight: 700 }}
          >
            <ArrowLeft size={14} /> All Website Blogs
          </button>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {copyToast && (
              <span style={{ fontSize: 12, color: '#16a34a', fontWeight: 700 }}>{copyToast}</span>
            )}
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleCopyUrl(liveUrl)}>
              <Copy size={12} /> Copy Public URL
            </button>
            <a
              className="btn btn-ghost btn-xs"
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(liveUrl)}`}
              target="_blank"
              rel="noreferrer"
            >
              <Share2 size={12} color="#0a66c2" /> LinkedIn
            </a>
            <a
              className="btn btn-ghost btn-xs"
              href={`https://wa.me/?text=${encodeURIComponent(`${activeArticle.title}\n${liveUrl}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={12} color="#16a34a" /> WhatsApp
            </a>
            <a
              className="btn btn-solid btn-xs"
              style={{ background: '#2563eb', color: '#fff', border: 'none' }}
              href={liveUrl}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={12} /> Open Java Page
            </a>
          </div>
        </div>

        {/* Article Paper Container */}
        <article className="card" style={{ padding: '36px 40px', borderRadius: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <span style={{
              fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase',
              padding: '3px 10px', borderRadius: 99, background: 'rgba(37,99,235,0.12)', color: '#2563eb',
            }}>
              O2i Insights &amp; Editorial
            </span>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Calendar size={12} /> {formatDate(activeArticle.publishedAt)}
            </span>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={12} /> {activeArticle.readMinutes || 3} min read
            </span>
          </div>

          <h1 style={{ margin: '0 0 14px', fontSize: 'clamp(26px, 3.2vw, 36px)', lineHeight: 1.2, letterSpacing: '-0.02em' }}>
            {activeArticle.title}
          </h1>

          {activeArticle.metaDescription && (
            <p style={{
              margin: '0 0 24px', fontSize: 16.5, lineHeight: 1.6,
              color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-default)', paddingBottom: 20,
            }}>
              {activeArticle.metaDescription}
            </p>
          )}

          {loadingArticle ? (
            <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
              Loading full article...
            </div>
          ) : (
            <>
              {resolveBlogCoverSrc(activeArticle) && !(activeArticle.htmlContent || '').includes('/cover') && (
                <img
                  src={resolveBlogCoverSrc(activeArticle)}
                  alt={activeArticle.title}
                  style={{ width: '100%', maxHeight: 420, objectFit: 'cover', borderRadius: 14, marginBottom: 24, display: 'block' }}
                />
              )}
              <div
                className="blog-article-prose"
                style={{ fontSize: 15.5, lineHeight: 1.82, color: 'var(--text-primary)' }}
                dangerouslySetInnerHTML={{ __html: normalizeHtmlCoverSrc(activeArticle.htmlContent, activeArticle) }}
              />
            </>
          )}

          {articleTags.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 32, paddingTop: 20, borderTop: '1px solid var(--border-default)' }}>
              {articleTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => { setSelectedTag(tag); setActiveArticle(null); }}
                  style={{
                    fontSize: 12, padding: '4px 11px', borderRadius: 8, cursor: 'pointer',
                    background: 'var(--bg-hover)', color: 'var(--text-secondary)',
                    border: '1px solid var(--border-default)', fontWeight: 600,
                  }}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </article>

        {/* Related Articles */}
        {moreArticles.length > 0 && (
          <div style={{ marginTop: 30 }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 16, fontWeight: 700 }}>More Articles</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              {moreArticles.map((rel) => (
                <div
                  key={rel.slug}
                  className="card"
                  onClick={() => openArticle(rel)}
                  style={{ padding: 16, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8 }}
                >
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {formatDate(rel.publishedAt)} · {rel.readMinutes || 2} min read
                  </div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.35 }}>{rel.title}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // Clean Website Blog Index View
  // =========================================================================
  const featuredPost = filteredPosts.length > 0 ? filteredPosts[0] : null;
  const gridPosts = filteredPosts.length > 1 ? filteredPosts.slice(1) : [];

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 6px 48px' }}>
      {/* Clean Editorial Header */}
      <div
        className="card"
        style={{
          padding: '26px 28px', marginBottom: 20, borderRadius: 16,
          background: 'linear-gradient(135deg, rgba(37,99,235,0.08), rgba(124,58,237,0.06))',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16,
        }}
      >
        <div>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 800,
            textTransform: 'uppercase', letterSpacing: '.06em', color: '#2563eb', marginBottom: 6,
          }}>
            <BookOpen size={13} /> O2i Enterprise Insights · Java Web Blog
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: 26, letterSpacing: '-0.02em' }}>Website Blogs</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 620 }}>
            Live, SEO-optimized articles published directly on your Java backend portal — ready for website visitors, search engines, and RSS readers.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 32, width: 220, borderRadius: 999, fontSize: 12.5 }}
              placeholder="Search articles..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadBlogs} title="Refresh articles">
            <RefreshCw size={13} />
          </button>
          <a className="btn btn-ghost btn-sm" href={rssUrl} target="_blank" rel="noreferrer">
            <Rss size={13} /> RSS
          </a>
          <a
            className="btn btn-solid btn-sm"
            style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', border: 'none' }}
            href={portalUrl}
            target="_blank"
            rel="noreferrer"
          >
            <Globe size={13} /> Open Public Java Blog Site ↗
          </a>
        </div>
      </div>

      {/* Category / Tag Pills */}
      {allTags.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 22 }}>
          <button
            type="button"
            onClick={() => setSelectedTag('ALL')}
            style={{
              padding: '6px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
              border: selectedTag === 'ALL' ? 'none' : '1px solid var(--border-default)',
              background: selectedTag === 'ALL' ? 'linear-gradient(135deg, #2563eb, #7c3aed)' : 'var(--bg-elevated)',
              color: selectedTag === 'ALL' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            All Articles ({posts.length})
          </button>
          {allTags.map((tag) => {
            const active = selectedTag.toLowerCase() === tag.toLowerCase();
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                style={{
                  padding: '6px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                  border: active ? 'none' : '1px solid var(--border-default)',
                  background: active ? 'linear-gradient(135deg, #2563eb, #7c3aed)' : 'var(--bg-elevated)',
                  color: active ? '#fff' : 'var(--text-secondary)',
                }}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="card" style={{ padding: 14, color: '#dc2626', marginBottom: 16 }}>{error}</div>
      )}

      {loading ? (
        <div className="card" style={{ padding: 56, textAlign: 'center', color: 'var(--text-muted)' }}>
          Loading published website blogs...
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="card" style={{ padding: 56, textAlign: 'center' }}>
          <BookOpen size={34} style={{ opacity: 0.4, marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 8px' }}>
            {posts.length === 0 ? 'No Published Website Blogs Yet' : 'No Matching Articles'}
          </h3>
          <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {posts.length === 0
              ? 'Publish an article in Blog Studio and it will automatically appear here and on your Java Public Blog Website.'
              : 'Try a different search keyword or reset the tag filter.'}
          </p>
          {posts.length === 0 ? (
            <button
              type="button"
              className="btn btn-solid btn-sm"
              style={{ background: '#2563eb', color: '#fff', border: 'none' }}
              onClick={() => dispatch(setActiveRoute('marketing.blogStudio'))}
            >
              <Sparkles size={13} /> Open Blog Studio
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => { setSearch(''); setSelectedTag('ALL'); }}
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Featured Hero Article */}
          {featuredPost && (
            <article
              className="card"
              onClick={() => openArticle(featuredPost)}
              style={{
                padding: '28px 32px', marginBottom: 22, borderRadius: 16, cursor: 'pointer',
                borderTop: '4px solid #2563eb', transition: 'transform 0.16s ease',
              }}
            >
              {resolveBlogCoverSrc(featuredPost) && (
                <img
                  src={resolveBlogCoverSrc(featuredPost)}
                  alt={featuredPost.title}
                  style={{ width: '100%', maxHeight: 340, objectFit: 'cover', borderRadius: 12, marginBottom: 18, display: 'block', border: '1px solid var(--border-default)' }}
                />
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12, fontSize: 12, color: 'var(--text-muted)' }}>
                <span style={{
                  fontSize: 10.5, fontWeight: 800, padding: '3px 10px', borderRadius: 99,
                  background: 'rgba(37,99,235,0.12)', color: '#2563eb', letterSpacing: '.04em', textTransform: 'uppercase',
                }}>
                  Featured Article
                </span>
                <span>{formatDate(featuredPost.publishedAt)}</span>
                <span>·</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} /> {featuredPost.readMinutes || 3} min read
                </span>
              </div>

              <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(21px, 2.5vw, 28px)', lineHeight: 1.25 }}>
                {featuredPost.title}
              </h2>
              <p style={{ margin: '0 0 20px', fontSize: 14.5, lineHeight: 1.65, color: 'var(--text-secondary)', maxWidth: 860 }}>
                {featuredPost.excerpt || featuredPost.metaDescription}
              </p>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {parseTags(featuredPost.tags).slice(0, 5).map((t) => (
                    <span key={t} style={{
                      fontSize: 11.5, padding: '3px 9px', borderRadius: 6,
                      background: 'var(--bg-hover)', color: 'var(--text-secondary)', border: '1px solid var(--border-default)',
                    }}>
                      #{t}
                    </span>
                  ))}
                </div>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px',
                  borderRadius: 10, background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
                  color: '#fff', fontSize: 13, fontWeight: 700,
                }}>
                  Read Full Article <ArrowRight size={14} />
                </span>
              </div>
            </article>
          )}

          {/* Editorial Grid */}
          {gridPosts.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 18 }}>
              {gridPosts.map((p) => (
                <article
                  key={p.slug}
                  className="card"
                  onClick={() => openArticle(p)}
                  style={{
                    padding: 22, borderRadius: 15, cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14,
                  }}
                >
                  <div>
                    {resolveBlogCoverSrc(p) && (
                      <img
                        src={resolveBlogCoverSrc(p)}
                        alt={p.title}
                        style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 10, marginBottom: 12, display: 'block', border: '1px solid var(--border-default)' }}
                      />
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 }}>
                      <span>{formatDate(p.publishedAt)}</span>
                      <span style={{
                        padding: '2px 8px', borderRadius: 99, background: 'var(--bg-hover)',
                        fontSize: 11, fontWeight: 600,
                      }}>
                        {p.readMinutes || 3} min read
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 9px', fontSize: 17, fontWeight: 700, lineHeight: 1.35, color: 'var(--text-primary)' }}>
                      {p.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                      {p.excerpt || p.metaDescription}
                    </p>
                  </div>

                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    paddingTop: 12, borderTop: '1px solid var(--border-default)', gap: 8,
                  }}>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {parseTags(p.tags).slice(0, 3).map((t) => (
                        <span key={t} style={{
                          fontSize: 10.5, padding: '2px 7px', borderRadius: 6,
                          background: 'var(--bg-hover)', color: 'var(--text-muted)', border: '1px solid var(--border-default)',
                        }}>
                          #{t}
                        </span>
                      ))}
                    </div>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: '#2563eb', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      Read <ArrowRight size={12} />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
