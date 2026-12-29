import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import {
  Sparkles, Globe, Share2, Send, CheckCircle, AlertCircle, Loader2, Trash2,
  Copy, ExternalLink, RefreshCw, Zap, FileText, MessageCircle, CalendarClock,
  Rss, Eye, Edit3, X, Plus, Download, Bot, Image, Upload
} from 'lucide-react';
import {
  BACKEND_URL,
  getAccessToken,
  getBlogOverview,
  listBlogPosts,
  generateBlogPost,
  updateBlogPost,
  publishBlogPost,
  regenerateBlogImage,
  uploadBlogCoverImage,
  queueBlogSocialPost,
  generateBlogSocialCopy,
  deleteBlogPost,
  getBlogSettings,
  updateBlogSettings,
  runBlogAutoPilotNow,
  copyTextToClipboard,
} from '../../services/apiClient';

const STATUS_BADGE = {
  PUBLISHED: { bg: 'rgba(34,197,94,0.12)', color: '#16a34a', border: 'rgba(34,197,94,0.3)', label: 'LIVE' },
  PARTIAL:   { bg: 'rgba(34,197,94,0.12)', color: '#16a34a', border: 'rgba(34,197,94,0.3)', label: 'LIVE' },
  SCHEDULED: { bg: 'rgba(99,102,241,0.12)', color: '#6366f1', border: 'rgba(99,102,241,0.3)', label: 'SCHEDULED' },
  DRAFT:     { bg: 'rgba(148,163,184,0.14)', color: '#64748b', border: 'rgba(148,163,184,0.3)', label: 'DRAFT' },
  FAILED:    { bg: 'rgba(239,68,68,0.12)', color: '#dc2626', border: 'rgba(239,68,68,0.3)', label: 'FAILED' },
};

const stripHtml = (html) => {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
};

const resolveBlogCoverSrc = (post, nonce = '') => {
  if (!post?.coverImageUrl || !post?.slug) return '';
  const stamp = nonce || post.updatedAt || Date.now();
  return `${BACKEND_URL}/api/public/blogs/${encodeURIComponent(post.slug)}/cover?v=${encodeURIComponent(stamp)}`;
};

const normalizeHtmlCoverSrc = (html, post, nonce = '') => {
  if (!html) return '';
  const freshSrc = resolveBlogCoverSrc(post, nonce);
  if (!freshSrc) return html;
  return html.replace(
    /(<img\b[^>]*\bsrc\s*=\s*["'])[^"']*\/api\/public\/blogs\/[^"']*\/cover(?:\?[^"']*)?(["'])/gi,
    `$1${freshSrc}$2`
  );
};

export const BlogStudioPage = () => {
  const authUser = useSelector((s) => s.auth.user);
  const [overview, setOverview] = useState(null);
  const [posts, setPosts] = useState([]);
  const [settings, setSettings] = useState(null);

  // Quick AI Blog Generator bar
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState('EXECUTIVE');
  const [autoSocialQueue, setAutoSocialQueue] = useState(true);
  const [redditSubreddit, setRedditSubreddit] = useState('');
  const [customCreateFile, setCustomCreateFile] = useState(null);
  const createFileInputRef = useRef(null);
  const modalFileInputRef = useRef(null);
  const [generating, setGenerating] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);
  const [savingAuto, setSavingAuto] = useState(false);
  const [postingSocialId, setPostingSocialId] = useState('');

  // Chrome Extension Bridge State
  const [extConnected, setExtConnected] = useState(false);
  const [extVersion, setExtVersion] = useState('');
  const [extBlogStatus, setExtBlogStatus] = useState('');
  const [runningExtPoster, setRunningExtPoster] = useState(false);

  // Reader / Editor modal
  const [activePost, setActivePost] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [draftEdit, setDraftEdit] = useState(null);
  const [savingPost, setSavingPost] = useState(false);
  const [regenImgId, setRegenImgId] = useState('');
  const [uploadingImgId, setUploadingImgId] = useState('');
  const [generatingSocial, setGeneratingSocial] = useState(false);
  const [copyingImg, setCopyingImg] = useState(false);
  const [customImgPrompt, setCustomImgPrompt] = useState('');
  const [imageNonce, setImageNonce] = useState(() => Date.now());
  const [socialTab, setSocialTab] = useState('ARTICLE'); // 'ARTICLE' | 'LINKEDIN' | 'REDDIT' | 'WHATSAPP'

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
    try {
      const [ov, list, cfg] = await Promise.all([
        getBlogOverview(),
        listBlogPosts(),
        getBlogSettings(),
      ]);
      setOverview(ov);
      setPosts(Array.isArray(list) ? list : []);
      setSettings(cfg);
      if (cfg?.redditSubreddit && !redditSubreddit) {
        setRedditSubreddit(cfg.redditSubreddit);
      }
    } catch (err) {
      showMsg(err.message || 'Failed to load blogs', true);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const onMsg = (e) => {
      if (e.source !== window || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'O2I_EXT_PONG') {
        setExtConnected(true);
        setExtVersion(e.data.version || '');
        if (e.data.lastBlogStatus) setExtBlogStatus(e.data.lastBlogStatus);
      } else if (e.data.type === 'O2I_EXT_BLOGS_DONE') {
        setRunningExtPoster(false);
        loadAll();
        if (e.data.ok) {
          showMsg(e.data.message || 'Chrome Extension finished checking blog social posts.');
        } else if (e.data.error) {
          showMsg(e.data.error, true);
        }
      }
    };
    window.addEventListener('message', onMsg);
    const ping = () => window.postMessage({ type: 'O2I_EXT_PING', backendUrl: BACKEND_URL, token: getAccessToken() }, '*');
    ping();
    const timer = setInterval(ping, 6000);
    return () => {
      window.removeEventListener('message', onMsg);
      clearInterval(timer);
    };
  }, []);

  const triggerExtensionBlogPoster = () => {
    setRunningExtPoster(true);
    window.postMessage({ type: 'O2I_EXT_POST_BLOGS', backendUrl: BACKEND_URL, token: getAccessToken() }, '*');
    setTimeout(() => setRunningExtPoster(false), 18000);
  };

  const openPost = (post, startInEdit = false) => {
    setActivePost(post);
    setEditMode(startInEdit);
    setSocialTab('ARTICLE');
    setCustomImgPrompt(post.coverImagePrompt || '');
    setDraftEdit({
      title: post.title || '',
      metaDescription: post.metaDescription || '',
      tags: post.tags || '',
      htmlContent: post.htmlContent || '',
      linkedinCopy: post.linkedinCopy || '',
      redditTitle: post.redditTitle || '',
      redditCopy: post.redditCopy || '',
      whatsappCopy: post.whatsappCopy || '',
      targetChannels: ['WEBSITE'],
    });
  };

  const handleGenerateBlog = async (publishNow = true) => {
    setGenerating(true);
    try {
      const channels = autoSocialQueue ? ['WEBSITE', 'LINKEDIN', 'REDDIT'] : ['WEBSITE'];
      if (redditSubreddit.trim()) {
        await updateBlogSettings({ redditSubreddit: redditSubreddit.trim().replace(/^\/?r\//i, '') }).catch(() => {});
      }
      const hasCustomFile = Boolean(customCreateFile);
      let created = await generateBlogPost({
        topic: topic.trim() || null,
        tone,
        targetChannels: channels,
        publishNow: hasCustomFile ? false : publishNow,
        generateImage: !hasCustomFile,
      });
      if (hasCustomFile && created?.id) {
        created = await uploadBlogCoverImage(created.id, customCreateFile, `Custom cover for ${created.title}`);
        if (publishNow) {
          created = await publishBlogPost(created.id, { channels });
        }
      }
      setTopic('');
      setCustomCreateFile(null);
      if (createFileInputRef.current) createFileInputRef.current.value = '';
      setImageNonce(Date.now());
      await loadAll();
      openPost(created, false);
      if (publishNow && autoSocialQueue && extConnected) {
        triggerExtensionBlogPoster();
        showMsg(`Blog "${created.title}" live with ${hasCustomFile ? 'your custom cover image' : 'written-content AI cover'} & Extension started posting!`);
      } else {
        showMsg(
          publishNow
            ? `Blog "${created.title}" generated (${hasCustomFile ? 'your custom image' : 'AI cover matching blog text'}) & queued!`
            : `Blog draft "${created.title}" created!`
        );
      }
    } catch (err) {
      showMsg(err.message || 'Could not generate blog', true);
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleAutoPilot = async (enabled, freqHours = null) => {
    if (!settings) return;
    setSavingAuto(true);
    try {
      const updated = await updateBlogSettings({
        autoPilotEnabled: enabled,
        frequencyHours: freqHours || settings.frequencyHours || 24,
        autoPublish: true,
        targetChannels: ['WEBSITE', 'LINKEDIN', 'REDDIT'],
        redditSubreddit: redditSubreddit.trim().replace(/^\/?r\//i, ''),
      });
      setSettings(updated);
      const ov = await getBlogOverview();
      setOverview(ov);
      showMsg(
        enabled
          ? `Auto-Blog ON: Fresh SEO blog every ${updated.frequencyHours}h + queued for LinkedIn & Reddit extension!`
          : 'Auto-Blog schedule paused.'
      );
    } catch (err) {
      showMsg(err.message || 'Could not update auto-blog schedule', true);
    } finally {
      setSavingAuto(false);
    }
  };

  const handleQueueSocialAutoPost = async (post, channels = ['LINKEDIN', 'REDDIT'], e = null) => {
    e?.stopPropagation?.();
    setPostingSocialId(post.id);
    try {
      if (activePost?.id === post.id && draftEdit) {
        await updateBlogPost(post.id, draftEdit);
      }
      const updated = await queueBlogSocialPost(post.id, {
        channels,
        redditSubreddit: redditSubreddit.trim().replace(/^\/?r\//i, '') || undefined,
      });
      setPosts(prev => prev.map(p => (p.id === updated.id ? updated : p)));
      if (activePost?.id === updated.id) setActivePost(updated);
      const ov = await getBlogOverview();
      setOverview(ov);
      if (extConnected && (extVersion === '1.0.9' || extVersion === '1.0.8')) {
        triggerExtensionBlogPoster();
        showMsg(`Queued "${updated.title}" — Chrome Extension is posting to ${channels.join(' & ')} now!`);
      } else if (extConnected) {
        showMsg('Queued! Update Chrome Extension to v1.0.9 (Download Zip) to auto-post with cover image on LinkedIn & Reddit.', true);
      } else {
        showMsg('Queued! Download & load Chrome Extension v1.0.9 so Chrome auto-posts to LinkedIn & Reddit.', true);
      }
    } catch (err) {
      showMsg(err.message || 'Could not queue blog auto-post', true);
    } finally {
      setPostingSocialId('');
    }
  };

  const handleRunAutoNow = async () => {
    setRunningAuto(true);
    try {
      const res = await runBlogAutoPilotNow();
      await loadAll();
      if (res?.createdPost) {
        openPost(res.createdPost, false);
        showMsg(`Auto-created blog "${res.createdPost.title}" and added to Blogs!`);
      }
    } catch (err) {
      showMsg(err.message || 'Auto-create failed', true);
    } finally {
      setRunningAuto(false);
    }
  };

  const handleRegenerateImage = async (post, promptOverride = null) => {
    if (!post?.id) return;
    setRegenImgId(post.id);
    try {
      const currentTitle = activePost?.id === post.id && draftEdit ? draftEdit.title : post.title;
      const currentMeta = activePost?.id === post.id && draftEdit ? draftEdit.metaDescription : post.metaDescription;
      const currentTags = activePost?.id === post.id && draftEdit ? draftEdit.tags : post.tags;
      const currentHtml = activePost?.id === post.id && draftEdit ? draftEdit.htmlContent : post.htmlContent;
      const usePrompt = typeof promptOverride === 'string' && promptOverride.trim()
        ? promptOverride.trim()
        : (customImgPrompt.trim() && customImgPrompt.trim() !== (post.coverImagePrompt || '').trim() ? customImgPrompt.trim() : null);

      const updated = await regenerateBlogImage(post.id, {
        title: currentTitle,
        metaDescription: currentMeta,
        tags: currentTags,
        htmlContent: currentHtml,
        prompt: usePrompt,
      });
      const freshNonce = Date.now();
      setImageNonce(freshNonce);
      setPosts(prev => prev.map(p => (p.id === updated.id ? updated : p)));
      if (activePost?.id === updated.id) {
        setActivePost(updated);
        setCustomImgPrompt(updated.coverImagePrompt || '');
        setDraftEdit(prev => prev ? {
          ...prev,
          title: updated.title || prev.title,
          metaDescription: updated.metaDescription || prev.metaDescription,
          tags: updated.tags || prev.tags,
          htmlContent: updated.htmlContent || prev.htmlContent,
        } : prev);
      }
      showMsg(`New cover image generated from written blog & updated!`);
    } catch (err) {
      showMsg(err.message || 'Could not regenerate image', true);
    } finally {
      setRegenImgId('');
    }
  };

  const handleUploadCustomImage = async (post, file) => {
    if (!post?.id || !file) return;
    setUploadingImgId(post.id);
    try {
      if (activePost?.id === post.id && draftEdit) {
        await updateBlogPost(post.id, draftEdit);
      }
      const updated = await uploadBlogCoverImage(post.id, file, `Custom cover: ${file.name}`);
      const freshNonce = Date.now();
      setImageNonce(freshNonce);
      setPosts(prev => prev.map(p => (p.id === updated.id ? updated : p)));
      if (activePost?.id === updated.id) {
        setActivePost(updated);
        setCustomImgPrompt(updated.coverImagePrompt || '');
        setDraftEdit(prev => prev ? { ...prev, htmlContent: updated.htmlContent || prev.htmlContent } : prev);
      }
      showMsg(`Custom image "${file.name}" uploaded & set as blog cover!`);
    } catch (err) {
      showMsg(err.message || 'Failed to upload custom image', true);
    } finally {
      setUploadingImgId('');
      if (modalFileInputRef.current) modalFileInputRef.current.value = '';
    }
  };

  const handleSavePost = async () => {
    if (!activePost || !draftEdit) return;
    setSavingPost(true);
    try {
      const updated = await updateBlogPost(activePost.id, draftEdit);
      setPosts(prev => prev.map(p => p.id === updated.id ? updated : p));
      setActivePost(updated);
      setEditMode(false);
      showMsg('Blog updated.');
    } catch (err) {
      showMsg(err.message || 'Could not save blog', true);
    } finally {
      setSavingPost(false);
    }
  };

  const handlePublishDraft = async (post) => {
    try {
      const pub = await publishBlogPost(post.id, { channels: ['WEBSITE'] });
      await loadAll();
      if (activePost?.id === pub.id) setActivePost(pub);
      showMsg(`"${pub.title}" is now LIVE in Blogs!`);
    } catch (err) {
      showMsg(err.message || 'Publish failed', true);
    }
  };

  const handleDelete = async (id, e) => {
    e?.stopPropagation?.();
    try {
      await deleteBlogPost(id);
      setPosts(prev => prev.filter(p => p.id !== id));
      if (activePost?.id === id) setActivePost(null);
      const ov = await getBlogOverview();
      setOverview(ov);
      showMsg('Blog deleted.');
    } catch (err) {
      showMsg(err.message || 'Delete failed', true);
    }
  };

  const handleCopy = async (text, label) => {
    const ok = await copyTextToClipboard(text);
    showMsg(ok ? `${label} copied!` : 'Copy failed.', !ok);
  };

  const handleGenerateSocialFromBlog = async () => {
    if (!activePost?.id || !draftEdit) return;
    setGeneratingSocial(true);
    try {
      const updated = await generateBlogSocialCopy(activePost.id, {
        title: draftEdit.title,
        metaDescription: draftEdit.metaDescription,
        tags: draftEdit.tags,
        htmlContent: draftEdit.htmlContent,
      });
      setPosts(prev => prev.map(p => p.id === updated.id ? updated : p));
      setActivePost(updated);
      setDraftEdit(prev => prev ? {
        ...prev,
        linkedinCopy: updated.linkedinCopy || '',
        redditTitle: updated.redditTitle || '',
        redditCopy: updated.redditCopy || '',
        whatsappCopy: updated.whatsappCopy || '',
      } : prev);
      showMsg('LinkedIn, Reddit & WhatsApp posts written directly from this blog!');
    } catch (err) {
      showMsg(err.message || 'Could not generate social posts from blog', true);
    } finally {
      setGeneratingSocial(false);
    }
  };

  const coverUrlToPngBlob = async (coverSrc) => {
    const res = await fetch(coverSrc, { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not load cover image');
    const rawBlob = await res.blob();
    if (rawBlob.type === 'image/png') return rawBlob;
    const objUrl = URL.createObjectURL(rawBlob);
    try {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = objUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1200;
      canvas.height = img.naturalHeight || 630;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob) throw new Error('PNG conversion failed');
      return pngBlob;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  };

  const handleCopyCoverImage = async (post) => {
    const src = resolveBlogCoverSrc(post, imageNonce);
    if (!src) return;
    setCopyingImg(true);
    try {
      if (!window.ClipboardItem || !navigator.clipboard?.write) {
        throw new Error('Clipboard image copy is not supported in this browser; use Download Image instead.');
      }
      const pngBlob = await coverUrlToPngBlob(src);
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': pngBlob })]);
      showMsg('Cover image copied! Now press Ctrl+V inside LinkedIn / WhatsApp / Reddit to attach it.');
    } catch (err) {
      showMsg(err.message || 'Could not copy cover image; click Download Image to attach it.', true);
    } finally {
      setCopyingImg(false);
    }
  };

  const handleDownloadCoverImage = async (post) => {
    const src = resolveBlogCoverSrc(post, imageNonce);
    if (!src) return;
    try {
      const pngBlob = await coverUrlToPngBlob(src);
      const a = document.createElement('a');
      const dlUrl = URL.createObjectURL(pngBlob);
      a.href = dlUrl;
      a.download = `${post.slug || 'blog'}-cover.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      showMsg('Cover image downloaded as PNG!');
    } catch {
      window.open(src, '_blank', 'noopener');
    }
  };

  const appendBlogUrl = (baseText, publicUrl) => {
    const cleanText = (baseText || '').trim();
    const url = (publicUrl || '').trim();
    if (!url || cleanText.includes(url)) return cleanText;
    return cleanText ? `${cleanText}\n\nRead full article: ${url}` : url;
  };

  const shareLinkedIn = async (post, copyText) => {
    const text = appendBlogUrl(copyText || post.linkedinCopy || post.title, post.publicUrl);
    await copyTextToClipboard(text);
    showMsg('LinkedIn post + article link copied! Click "Copy Image" if you want to paste the photo directly too.');
    window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  const shareReddit = async (post, rTitle, rBody) => {
    const title = (rTitle || post.redditTitle || post.title || '').trim();
    const body = appendBlogUrl(rBody || post.redditCopy || stripHtml(post.htmlContent), post.publicUrl);
    await copyTextToClipboard(`${title}\n\n${body}`);
    window.open(`https://www.reddit.com/submit?title=${encodeURIComponent(title)}&text=${encodeURIComponent(body)}`, '_blank', 'noopener');
  };

  const shareWhatsApp = (post, waText) => {
    const msg = appendBlogUrl(waText || post.whatsappCopy || post.title, post.publicUrl);
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  };

  const brandSlug = authUser?.tenantSlug || '';
  const rssUrl = brandSlug ? `${BACKEND_URL}/api/public/blogs/site/${encodeURIComponent(brandSlug)}/rss.xml` : `${BACKEND_URL}/api/public/blogs/rss.xml`;
  const portalUrl = brandSlug ? `${BACKEND_URL}/api/public/blogs/site/${encodeURIComponent(brandSlug)}` : `${BACKEND_URL}/api/public/blogs/portal`;
  const publicApiUrl = brandSlug ? `${BACKEND_URL}/api/public/blogs?brand=${encodeURIComponent(brandSlug)}` : `${BACKEND_URL}/api/public/blogs`;

  return (
    <div style={{ padding: '0 4px 36px' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
        <div>
          <div className="page-tag">Marketing · AI Blog Studio &amp; Auto-Poster</div>
          <h2 style={{ margin: '4px 0 6px' }}>Blog Studio</h2>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
            Generate SEO articles with Groq AI, schedule Auto-Pilot publishing to your Java Website Blogs, and auto-post to LinkedIn &amp; Reddit via Chrome Extension.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn btn-ghost btn-sm" onClick={loadAll}>
            <RefreshCw size={13} /> Refresh
          </button>
          <a className="btn btn-ghost btn-sm" href={portalUrl} target="_blank" rel="noreferrer" title="Open live Java Public Website Blogs">
            <Globe size={13} /> Website Blogs ↗
          </a>
          <a className="btn btn-ghost btn-sm" href={rssUrl} target="_blank" rel="noreferrer" title="Public RSS Feed">
            <Rss size={13} /> RSS Feed
          </a>
          <a
            className="btn btn-ghost btn-sm"
            href="/o2i-linkedin-extension.zip"
            download="o2i-linkedin-extension.zip"
            title="Download Chrome Extension v1.0.9 for LinkedIn & Reddit auto-posting with cover image"
          >
            <Download size={13} /> Extension v1.0.9 (.zip)
          </a>
          <button
            className="btn btn-solid btn-sm"
            style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', border: 'none' }}
            onClick={handleRunAutoNow}
            disabled={runningAuto}
          >
            {runningAuto ? <Loader2 size={13} className="spin" /> : <Zap size={13} />}
            {runningAuto ? 'Creating Auto-Blog...' : 'Auto-Create 1 Blog Now'}
          </button>
        </div>
      </div>

      {/* Chrome Extension Auto-Poster Status Strip */}
      <div
        className="card"
        style={{
          padding: '10px 14px', marginBottom: 14, display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
          background: extConnected && (extVersion === '1.0.9' || extVersion === '1.0.8') ? 'rgba(34,197,94,0.08)' : 'rgba(245,158,11,0.08)',
          borderColor: extConnected && (extVersion === '1.0.9' || extVersion === '1.0.8') ? 'rgba(34,197,94,0.28)' : 'rgba(245,158,11,0.28)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, flexWrap: 'wrap' }}>
          <Bot size={15} color={extConnected && (extVersion === '1.0.9' || extVersion === '1.0.8') ? '#16a34a' : '#d97706'} />
          <strong>
            {extConnected
              ? `Chrome Extension v${extVersion || '1.0.0'} Connected`
              : 'Chrome Extension Not Detected'}
          </strong>
          {extConnected && extVersion !== '1.0.9' && (
            <span style={{ color: '#d97706', fontWeight: 700 }}>
              — Reload Extension v1.0.9 zip to attach blog cover images automatically on LinkedIn!
            </span>
          )}
          {extConnected && extVersion === '1.0.9' && (
            <span style={{ color: 'var(--text-secondary)' }}>
              · Auto-posts queued blogs with cover images on your logged-in LinkedIn &amp; Reddit tabs every 2 min
              {extBlogStatus ? ` · ${extBlogStatus}` : ''}
            </span>
          )}
          {!extConnected && (
            <span style={{ color: 'var(--text-secondary)' }}>
              — Download Extension v1.0.9 zip &amp; load in chrome://extensions for $0 LinkedIn + Reddit auto-posting
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {(overview?.extensionQueuedCount ?? 0) > 0 && (
            <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: 'rgba(124,58,237,0.14)', color: '#7c3aed' }}>
              {overview.extensionQueuedCount} queued for LI/Reddit
            </span>
          )}
          {extConnected && (
            <button
              type="button"
              className="btn btn-xs btn-solid"
              style={{ background: '#7c3aed', color: '#fff', border: 'none' }}
              onClick={triggerExtensionBlogPoster}
              disabled={runningExtPoster}
            >
              {runningExtPoster ? <Loader2 size={11} className="spin" /> : <Send size={11} />}
              {runningExtPoster ? 'Posting...' : 'Run Extension Poster Now'}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.28)', color: '#16a34a', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle size={14} /> {notice}
        </div>
      )}
      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.28)', color: '#dc2626', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={14} /> {error}
        </div>
      )}

      {/* Top Controls: Auto-Schedule Toggle + Manual Quick Create */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 14, marginBottom: 20 }}>
        {/* Create New Blog Card */}
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
            <Sparkles size={15} color="#7c3aed" /> Create New Blog with Free Groq AI
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              placeholder="Enter blog topic — or leave blank to auto-pick from SEO Keywords & Chatbot insights..."
              value={topic}
              onChange={e => setTopic(e.target.value)}
            />
            <select className="input" style={{ width: 135 }} value={tone} onChange={e => setTone(e.target.value)}>
              <option value="EXECUTIVE">Executive</option>
              <option value="TECHNICAL">Technical</option>
              <option value="PERSUASIVE">Persuasive</option>
            </select>
            <button
              className="btn btn-solid btn-sm"
              style={{ background: '#2563eb', color: '#fff', border: 'none' }}
              onClick={() => handleGenerateBlog(true)}
              disabled={generating}
            >
              {generating ? <Loader2 size={13} className="spin" /> : <Plus size={13} />}
              {generating ? 'Writing Blog...' : 'Generate & Publish'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 10, fontSize: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={autoSocialQueue}
                onChange={e => setAutoSocialQueue(e.target.checked)}
              />
              Auto-post to LinkedIn &amp; Reddit via Chrome Extension ($0)
            </label>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: 'var(--text-muted)' }}>Reddit r/:</span>
              <input
                className="input"
                style={{ width: 150, padding: '4px 8px', fontSize: 11.5 }}
                placeholder="blank = your profile"
                value={redditSubreddit}
                onChange={e => setRedditSubreddit(e.target.value)}
              />
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input
                ref={createFileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={e => setCustomCreateFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => createFileInputRef.current?.click()}
                title="Optional: Upload your own cover image instead of AI generating one"
              >
                <Upload size={11} /> {customCreateFile ? customCreateFile.name : 'Upload My Cover Image (Optional)'}
              </button>
              {customCreateFile && (
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  style={{ color: '#dc2626', padding: '2px 5px' }}
                  onClick={() => {
                    setCustomCreateFile(null);
                    if (createFileInputRef.current) createFileInputRef.current.value = '';
                  }}
                  title="Remove custom image (use AI cover matching blog)"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Simple Automatic Schedule Card (Zero external tokens needed) */}
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
              <CalendarClock size={15} color="#16a34a" /> Auto-Blog Schedule
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700, color: settings?.autoPilotEnabled ? '#16a34a' : 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={Boolean(settings?.autoPilotEnabled)}
                disabled={savingAuto || !settings}
                onChange={e => handleToggleAutoPilot(e.target.checked)}
              />
              {settings?.autoPilotEnabled ? 'AUTO ON' : 'AUTO OFF'}
            </label>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
            <select
              className="input"
              style={{ fontSize: 12, flex: 1 }}
              value={settings?.frequencyHours || 24}
              disabled={savingAuto || !settings}
              onChange={e => handleToggleAutoPilot(Boolean(settings?.autoPilotEnabled), Number(e.target.value))}
            >
              <option value={6}>Auto-add 1 blog every 6 hours</option>
              <option value={12}>Auto-add 1 blog every 12 hours</option>
              <option value={24}>Auto-add 1 blog Daily (24h)</option>
              <option value={72}>Auto-add 1 blog every 3 days</option>
              <option value={168}>Auto-add 1 blog Weekly</option>
            </select>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
              {overview?.publishedCount ?? 0} live · {overview?.draftCount ?? 0} drafts
            </span>
          </div>
        </div>
      </div>

      {/* Blogs Grid Feed */}
      {posts.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          <FileText size={32} style={{ opacity: 0.45, marginBottom: 10 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>No Blogs Yet</div>
          <div style={{ fontSize: 13 }}>
            Click <strong>Generate &amp; Publish</strong> above (or turn on <strong>AUTO ON</strong>) to automatically write and add blogs into this Marketing Blogs hub.
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
          {posts.map(p => {
            const st = STATUS_BADGE[p.status] || STATUS_BADGE.DRAFT;
            const excerpt = p.metaDescription || stripHtml(p.htmlContent).slice(0, 150);
            const tagList = (p.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 4);
            return (
              <div
                key={p.id}
                className="card"
                onClick={() => openPost(p, false)}
                style={{
                  padding: 18, cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12,
                  borderTop: `3px solid ${st.color}`, transition: 'transform 0.15s ease',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{
                        fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99,
                        background: st.bg, color: st.color, border: `1px solid ${st.border}`,
                      }}>
                        {st.label}
                      </span>
                      {p.autoGenerated && (
                        <span style={{ fontSize: 9.5, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: 'rgba(124,58,237,0.14)', color: '#7c3aed' }}>
                          AUTO
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {(p.publishedAt || p.createdAt || '').slice(0, 10)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        style={{ color: '#dc2626', padding: 3 }}
                        onClick={(e) => handleDelete(p.id, e)}
                        title="Delete blog"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <h3 style={{ margin: '0 0 8px', fontSize: 15.5, fontWeight: 700, lineHeight: 1.35, color: 'var(--text-primary)' }}>
                    {p.title}
                  </h3>
                  {resolveBlogCoverSrc(p, imageNonce) && (
                    <img
                      key={`${p.id}-${p.updatedAt || imageNonce}`}
                      src={resolveBlogCoverSrc(p, imageNonce)}
                      alt={p.title}
                      style={{ width: '100%', height: 155, objectFit: 'cover', borderRadius: 10, marginBottom: 10, display: 'block', border: '1px solid var(--border-default)' }}
                    />
                  )}
                  <p style={{ margin: '0 0 12px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
                    {excerpt}{excerpt.length >= 145 ? '...' : ''}
                  </p>

                  {tagList.length > 0 && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {tagList.map(t => (
                        <span key={t} style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 6, background: 'var(--bg-hover)', color: 'var(--text-muted)', border: '1px solid var(--border-default)' }}>
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-default)', gap: 6, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-xs btn-solid" style={{ background: '#2563eb', color: '#fff', border: 'none' }} onClick={() => openPost(p, false)}>
                      <Eye size={11} /> Read
                    </button>
                    {p.status === 'DRAFT' && (
                      <button className="btn btn-xs btn-solid" style={{ background: '#16a34a', color: '#fff', border: 'none' }} onClick={() => handlePublishDraft(p)}>
                        Publish
                      </button>
                    )}
                    {p.publicUrl && (
                      <a className="btn btn-xs btn-ghost" href={p.publicUrl} target="_blank" rel="noreferrer" title="Open standalone blog page">
                        <ExternalLink size={11} /> Live
                      </a>
                    )}
                  </div>

                  {/* Social Status + Extension Auto-Post */}
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                    {(() => {
                      const li = p.publishResults?.LINKEDIN;
                      const rd = p.publishResults?.REDDIT;
                      return (
                        <>
                          {li?.ok && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(10,102,194,0.12)', color: '#0a66c2' }}>LI ✓</span>}
                          {!li?.ok && li?.queuedExt && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(124,58,237,0.12)', color: '#7c3aed' }}>LI Queued</span>}
                          {rd?.ok && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(255,69,0,0.12)', color: '#ff4500' }}>RD ✓</span>}
                          {!rd?.ok && rd?.queuedExt && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(124,58,237,0.12)', color: '#7c3aed' }}>RD Queued</span>}
                        </>
                      );
                    })()}
                    <button
                      className="btn btn-xs btn-solid"
                      style={{ background: '#7c3aed', color: '#fff', border: 'none' }}
                      onClick={(e) => handleQueueSocialAutoPost(p, ['LINKEDIN', 'REDDIT'], e)}
                      disabled={postingSocialId === p.id}
                      title="Auto-post to LinkedIn & Reddit via Chrome Extension"
                    >
                      {postingSocialId === p.id ? <Loader2 size={10} className="spin" /> : <Bot size={10} />}
                      Auto-Post
                    </button>
                    <button className="btn btn-xs btn-ghost" onClick={() => shareLinkedIn(p)} title="Manual Share on LinkedIn">
                      <Share2 size={11} color="#0a66c2" />
                    </button>
                    <button className="btn btn-xs btn-ghost" onClick={() => shareReddit(p)} title="Manual Share on Reddit">
                      <Send size={11} color="#ff4500" />
                    </button>
                    <button className="btn btn-xs btn-ghost" onClick={() => shareWhatsApp(p)} title="Share on WhatsApp">
                      <MessageCircle size={11} color="#16a34a" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Blog Reader / Editor Modal */}
      {activePost && draftEdit && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.62)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050, padding: 18,
          }}
          onClick={() => setActivePost(null)}
        >
          <div
            style={{
              background: 'var(--bg-elevated)', borderRadius: 14, border: '1px solid var(--border-default)',
              maxWidth: 880, width: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 24px 60px rgba(0,0,0,0.38)', overflow: 'hidden',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-default)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: (STATUS_BADGE[activePost.status] || STATUS_BADGE.DRAFT).bg, color: (STATUS_BADGE[activePost.status] || STATUS_BADGE.DRAFT).color }}>
                  {(STATUS_BADGE[activePost.status] || STATUS_BADGE.DRAFT).label}
                </span>
                {activePost.publicUrl && (
                  <a href={activePost.publicUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: '#2563eb', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <ExternalLink size={12} /> Open Public URL
                  </a>
                )}
                <button className="btn btn-xs btn-ghost" onClick={() => handleCopy(activePost.publicUrl, 'Public Blog URL')}>
                  <Copy size={11} /> Copy Link
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {socialTab === 'ARTICLE' && (
                  <>
                    <input
                      ref={modalFileInputRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={e => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadCustomImage(activePost, f);
                      }}
                    />
                    <button
                      className="btn btn-xs btn-ghost"
                      onClick={() => modalFileInputRef.current?.click()}
                      disabled={uploadingImgId === activePost.id}
                      title="Upload your own cover photo (PNG/JPG/WebP)"
                    >
                      {uploadingImgId === activePost.id ? <Loader2 size={12} className="spin" /> : <Upload size={12} />}
                      {uploadingImgId === activePost.id ? 'Uploading...' : 'Upload Image'}
                    </button>
                    <button
                      className="btn btn-xs btn-ghost"
                      onClick={() => handleRegenerateImage(activePost)}
                      disabled={regenImgId === activePost.id}
                      title="Generate a fresh cover image matching this written blog"
                    >
                      {regenImgId === activePost.id ? <Loader2 size={12} className="spin" /> : <Image size={12} />}
                      {regenImgId === activePost.id ? 'Generating...' : 'Regenerate Image'}
                    </button>
                    <button className="btn btn-xs btn-ghost" onClick={() => setEditMode(!editMode)}>
                      <Edit3 size={12} /> {editMode ? 'Preview' : 'Edit'}
                    </button>
                  </>
                )}
                <button className="btn btn-xs btn-solid" style={{ background: '#2563eb', color: '#fff', border: 'none' }} onClick={handleSavePost} disabled={savingPost}>
                  {savingPost ? 'Saving...' : 'Save'}
                </button>
                {activePost.status === 'DRAFT' && (
                  <button className="btn btn-xs btn-solid" style={{ background: '#16a34a', color: '#fff', border: 'none' }} onClick={() => handlePublishDraft(activePost)}>
                    Publish Live
                  </button>
                )}
                <button className="btn btn-xs btn-ghost" onClick={() => setActivePost(null)}><X size={16} /></button>
              </div>
            </div>

            {/* Reader Tabs */}
            <div style={{ display: 'flex', gap: 6, padding: '0 20px', borderBottom: '1px solid var(--border-default)', background: 'var(--bg-hover)' }}>
              {[
                { id: 'ARTICLE', label: 'Full Blog Article' },
                { id: 'LINKEDIN', label: 'LinkedIn Share' },
                { id: 'REDDIT', label: 'Reddit Share' },
                { id: 'WHATSAPP', label: 'WhatsApp Share' },
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setSocialTab(t.id)}
                  style={{
                    padding: '9px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    color: socialTab === t.id ? '#2563eb' : 'var(--text-secondary)',
                    borderBottom: socialTab === t.id ? '2px solid #2563eb' : '2px solid transparent',
                    marginBottom: -1,
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Modal Body */}
            <div style={{ padding: 22, overflowY: 'auto', flex: 1 }}>
              {socialTab === 'ARTICLE' && (
                editMode ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <input className="input" style={{ fontSize: 16, fontWeight: 700 }} value={draftEdit.title} onChange={e => setDraftEdit(prev => ({ ...prev, title: e.target.value }))} />
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
                      <input className="input" style={{ fontSize: 12 }} placeholder="Meta Description" value={draftEdit.metaDescription} onChange={e => setDraftEdit(prev => ({ ...prev, metaDescription: e.target.value }))} />
                      <input className="input" style={{ fontSize: 12 }} placeholder="Tags" value={draftEdit.tags} onChange={e => setDraftEdit(prev => ({ ...prev, tags: e.target.value }))} />
                    </div>
                    <textarea className="input mono" rows={16} style={{ fontSize: 12 }} value={draftEdit.htmlContent} onChange={e => setDraftEdit(prev => ({ ...prev, htmlContent: e.target.value }))} />
                  </div>
                ) : (
                  <div>
                    <h2 style={{ margin: '0 0 8px', fontSize: 24, lineHeight: 1.25 }}>{draftEdit.title}</h2>
                    {draftEdit.metaDescription && (
                      <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        {draftEdit.metaDescription}
                      </p>
                    )}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-hover)', border: '1px solid var(--border-default)' }}>
                      <Image size={13} color="#7c3aed" style={{ flexShrink: 0 }} />
                      <input
                        className="input"
                        style={{ flex: 1, fontSize: 11.5, padding: '4px 8px' }}
                        placeholder="Optional image scene prompt (leave blank to auto-derive from written blog content)..."
                        value={customImgPrompt}
                        onChange={e => setCustomImgPrompt(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        onClick={() => handleRegenerateImage(activePost, customImgPrompt)}
                        disabled={regenImgId === activePost.id}
                      >
                        {regenImgId === activePost.id ? <Loader2 size={11} className="spin" /> : <RefreshCw size={11} />}
                        Apply Prompt
                      </button>
                    </div>
                    {resolveBlogCoverSrc(activePost, imageNonce) && !(draftEdit.htmlContent || '').includes('/cover') && (
                      <img
                        key={`modal-cover-${activePost.id}-${activePost.updatedAt || imageNonce}`}
                        src={resolveBlogCoverSrc(activePost, imageNonce)}
                        alt={draftEdit.title}
                        style={{ width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 12, marginBottom: 18, display: 'block', border: '1px solid var(--border-default)' }}
                      />
                    )}
                    <div
                      key={`article-body-${activePost.id}-${activePost.updatedAt || imageNonce}`}
                      style={{ fontSize: 14.5, lineHeight: 1.75 }}
                      dangerouslySetInnerHTML={{ __html: normalizeHtmlCoverSrc(draftEdit.htmlContent, activePost, imageNonce) }}
                    />
                  </div>
                )
              )}

              {socialTab !== 'ARTICLE' && (
                <div
                  style={{
                    marginBottom: 14, padding: 12, borderRadius: 10,
                    background: 'var(--bg-hover)', border: '1px solid var(--border-default)',
                    display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap',
                  }}
                >
                  {resolveBlogCoverSrc(activePost, imageNonce) ? (
                    <img
                      key={`share-cover-${activePost.id}-${activePost.updatedAt || imageNonce}`}
                      src={resolveBlogCoverSrc(activePost, imageNonce)}
                      alt={draftEdit.title}
                      style={{ width: 150, height: 84, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-default)', flexShrink: 0 }}
                    />
                  ) : (
                    <div style={{ width: 150, height: 84, borderRadius: 8, border: '1px dashed var(--border-default)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--text-secondary)', flexShrink: 0 }}>
                      No Cover Image
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>Share Asset &amp; Blog-Grounded Copy</span>
                      {activePost.publicUrl && (
                        <span style={{ fontSize: 10.5, fontWeight: 600, padding: '1px 7px', borderRadius: 99, background: 'rgba(34,197,94,0.12)', color: '#16a34a' }}>
                          Link Preview (og:image) Ready
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Rewrite LinkedIn, Reddit &amp; WhatsApp directly from this blog article, and copy/attach the cover photo below.
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-xs btn-solid"
                        style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', border: 'none' }}
                        onClick={handleGenerateSocialFromBlog}
                        disabled={generatingSocial}
                      >
                        {generatingSocial ? <Loader2 size={11} className="spin" /> : <Sparkles size={11} />}
                        {generatingSocial ? 'Writing from Blog...' : 'Write LI / Reddit / WA from Blog'}
                      </button>
                      {resolveBlogCoverSrc(activePost, imageNonce) && (
                        <>
                          <button type="button" className="btn btn-xs btn-ghost" onClick={() => handleCopyCoverImage(activePost)} disabled={copyingImg}>
                            {copyingImg ? <Loader2 size={11} className="spin" /> : <Copy size={11} />}
                            Copy Image
                          </button>
                          <button type="button" className="btn btn-xs btn-ghost" onClick={() => handleDownloadCoverImage(activePost)}>
                            <Download size={11} /> Download Image
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        onClick={() => handleRegenerateImage(activePost)}
                        disabled={regenImgId === activePost.id}
                      >
                        {regenImgId === activePost.id ? <Loader2 size={11} className="spin" /> : <RefreshCw size={11} />}
                        {resolveBlogCoverSrc(activePost, imageNonce) ? 'New Image' : 'Generate Image'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {socialTab === 'LINKEDIN' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <textarea className="input" rows={9} value={draftEdit.linkedinCopy} onChange={e => setDraftEdit(prev => ({ ...prev, linkedinCopy: e.target.value }))} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {activePost.publishResults?.LINKEDIN?.message || 'Ready to post with cover image & article link'}
                      {activePost.publishResults?.LINKEDIN?.url && (
                        <> · <a href={activePost.publishResults.LINKEDIN.url} target="_blank" rel="noreferrer">View Post</a></>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm btn-ghost" onClick={() => handleCopy(appendBlogUrl(draftEdit.linkedinCopy, activePost.publicUrl), 'LinkedIn Text + Link')}><Copy size={12} /> Copy Text + Link</button>
                      <button className="btn btn-sm btn-solid" style={{ background: '#7c3aed', color: '#fff', border: 'none' }} onClick={() => handleQueueSocialAutoPost(activePost, ['LINKEDIN'])}>
                        <Bot size={12} /> Auto-Post with Image
                      </button>
                      <button className="btn btn-sm btn-solid" style={{ background: '#0a66c2', color: '#fff', border: 'none' }} onClick={() => shareLinkedIn(activePost, draftEdit.linkedinCopy)}>
                        <Share2 size={12} /> Open LinkedIn
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {socialTab === 'REDDIT' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input className="input" value={draftEdit.redditTitle} onChange={e => setDraftEdit(prev => ({ ...prev, redditTitle: e.target.value }))} />
                  <textarea className="input" rows={9} value={draftEdit.redditCopy} onChange={e => setDraftEdit(prev => ({ ...prev, redditCopy: e.target.value }))} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {activePost.publishResults?.REDDIT?.message || 'Ready to post to Reddit with article link'}
                      {activePost.publishResults?.REDDIT?.url && (
                        <> · <a href={activePost.publishResults.REDDIT.url} target="_blank" rel="noreferrer">View Post</a></>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm btn-ghost" onClick={() => handleCopy(`${draftEdit.redditTitle}\n\n${appendBlogUrl(draftEdit.redditCopy, activePost.publicUrl)}`, 'Reddit Text + Link')}><Copy size={12} /> Copy Text + Link</button>
                      <button className="btn btn-sm btn-solid" style={{ background: '#7c3aed', color: '#fff', border: 'none' }} onClick={() => handleQueueSocialAutoPost(activePost, ['REDDIT'])}>
                        <Bot size={12} /> Auto-Post via Extension
                      </button>
                      <button className="btn btn-sm btn-solid" style={{ background: '#ff4500', color: '#fff', border: 'none' }} onClick={() => shareReddit(activePost, draftEdit.redditTitle, draftEdit.redditCopy)}>
                        <Send size={12} /> Open Reddit
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {socialTab === 'WHATSAPP' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <textarea className="input" rows={6} value={draftEdit.whatsappCopy} onChange={e => setDraftEdit(prev => ({ ...prev, whatsappCopy: e.target.value }))} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Link includes OpenGraph cover image preview automatically, or click Copy Image to paste photo in WhatsApp Web.
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm btn-ghost" onClick={() => handleCopy(appendBlogUrl(draftEdit.whatsappCopy, activePost.publicUrl), 'WhatsApp Message')}><Copy size={12} /> Copy Text + Link</button>
                      <button className="btn btn-sm btn-solid" style={{ background: '#16a34a', color: '#fff', border: 'none' }} onClick={() => shareWhatsApp(activePost, draftEdit.whatsappCopy)}>
                        <MessageCircle size={12} /> Send on WhatsApp
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
