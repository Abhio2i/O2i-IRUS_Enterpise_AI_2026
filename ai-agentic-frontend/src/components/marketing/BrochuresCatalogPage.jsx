import React, { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { syncBrochure, syncCatalog } from '../../store/marketingSlice';
import {
  FileText, RefreshCw, CheckCircle, AlertTriangle, Clock, Download,
  Package, Upload, Trash2, Eye, Plus, X, AlertCircle, Folder, FolderPlus,
  Files, Layers, Filter, Image as ImageIcon, Loader2, BookOpen, Sparkles, Video, Play, Film, UserCheck, Monitor
} from 'lucide-react';
import {
  listMarketingAssets,
  listMarketingAssetFolders,
  uploadMarketingAsset,
  uploadMarketingAssetsBulk,
  previewMarketingAsset,
  downloadMarketingAsset,
  changeMarketingAssetType,
  deleteMarketingAsset,
  getMediaAutoSources,
  listMediaJobs,
  generateMarketingMedia,
  deleteMediaJob,
} from '../../services/apiClient';

const SYNC_STATUS = {
  SYNCED:        { color: '#22c55e', bg: 'rgba(34,197,94,0.08)',  border: 'rgba(34,197,94,0.25)',  label: 'SYNCED' },
  OUT_OF_SYNC:   { color: '#ef4444', bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.25)',  label: 'OUT OF SYNC' },
  NOT_PUBLISHED: { color: '#6366f1', bg: 'rgba(99,102,241,0.08)', border: 'rgba(99,102,241,0.25)', label: 'NOT PUBLISHED' },
};

const CAT_STATUS = {
  AUTO_SYNCED:    { color: '#22c55e', label: 'Auto-Synced' },
  PENDING_REVIEW: { color: '#f59e0b', label: 'Pending Review' },
};

const STANDY_STATUS = {
  APPROVED:  { color: '#22c55e', label: 'APPROVED' },
  IN_REVIEW: { color: '#f59e0b', label: 'IN REVIEW' },
  DRAFT:     { color: '#6366f1', label: 'DRAFT' },
};

// In-memory cache for asset blob preview URLs
const assetThumbnailCache = new Map();

const AssetThumbnail = ({ asset, onPreview }) => {
  const [thumbUrl, setThumbUrl] = useState(() => (asset?.id ? assetThumbnailCache.get(asset.id) : null) || null);
  const [loading, setLoading] = useState(false);

  const isImage = Boolean(
    (asset?.contentType && asset.contentType.startsWith('image/')) ||
    /\.(png|jpe?g|webp|gif|svg|bmp|ico)$/i.test(asset?.name || asset?.filename || '')
  );

  useEffect(() => {
    if (!asset?.id || !isImage) return;

    if (assetThumbnailCache.has(asset.id)) {
      setThumbUrl(assetThumbnailCache.get(asset.id));
      return;
    }

    let active = true;
    setLoading(true);

    previewMarketingAsset(asset.id)
      .then(({ blobUrl }) => {
        assetThumbnailCache.set(asset.id, blobUrl);
        if (active) {
          setThumbUrl(blobUrl);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [asset?.id, isImage]);

  const isPdf = Boolean(
    asset?.contentType === 'application/pdf' ||
    /\.pdf$/i.test(asset?.name || asset?.filename || '')
  );

  const isVideo = Boolean(
    asset?.type === 'VIDEO' ||
    (asset?.contentType && asset.contentType.startsWith('video/')) ||
    /\.(mp4|webm|mov)$/i.test(asset?.name || asset?.filename || '')
  );

  const accentColor = isVideo ? '#7c3aed' : (asset?.type === 'CATALOG' ? '#10b981' : '#2563eb');

  return (
    <div
      onClick={() => onPreview && onPreview(asset.id)}
      title="Click to preview file"
      style={{
        width: 62,
        height: 62,
        minWidth: 62,
        borderRadius: 12,
        overflow: 'hidden',
        border: '1.5px solid var(--border-subtle, rgba(0,0,0,0.1))',
        background: isImage ? '#f8fafc' : (asset?.type === 'CATALOG' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(37, 99, 235, 0.08)'),
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        position: 'relative',
        flexShrink: 0,
        transition: 'transform 0.15s ease, box-shadow 0.15s ease'
      }}
      onMouseEnter={e => {
        e.currentTarget.style.transform = 'scale(1.05)';
        e.currentTarget.style.boxShadow = '0 4px 14px rgba(0,0,0,0.12)';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.transform = 'scale(1)';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.06)';
      }}
    >
      {isImage && thumbUrl ? (
        <img
          src={thumbUrl}
          alt={asset?.name || 'Collateral image'}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : isImage && loading ? (
        <Loader2 size={18} className="spin" color="var(--text-muted)" />
      ) : isImage ? (
        <ImageIcon size={24} color={accentColor} />
      ) : isVideo ? (
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Film size={22} color="#7c3aed" />
          <span style={{ fontSize: 9, fontWeight: 800, color: '#7c3aed', marginTop: 1, letterSpacing: 0.5 }}>MP4</span>
        </div>
      ) : isPdf ? (
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <FileText size={22} color="#dc2626" />
          <span style={{ fontSize: 9, fontWeight: 800, color: '#dc2626', marginTop: 1, letterSpacing: 0.5 }}>PDF</span>
        </div>
      ) : (
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <FileText size={22} color={accentColor} />
          <span style={{ fontSize: 8.5, fontWeight: 800, color: accentColor, marginTop: 1, letterSpacing: 0.5 }}>DOC</span>
        </div>
      )}
    </div>
  );
};

const tabs = ['Brochures', 'Catalogs', 'Videos', 'Standies'];

export const BrochuresCatalogPage = () => {
  const dispatch = useDispatch();
  const reduxBrochures = useSelector(s => s.marketing.brochures);
  const reduxCatalogs = useSelector(s => s.marketing.catalogs);
  const standies = useSelector(s => s.marketing.standies);

  const [activeTab, setActiveTab] = useState('Brochures');

  // Backend Marketing Assets & Folders state
  const [backendAssets, setBackendAssets] = useState([]);
  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState('ALL');
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // Upload modal state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState('single'); // 'single' | 'bulk'
  const [uploadFile, setUploadFile] = useState(null);
  const [bulkFiles, setBulkFiles] = useState([]);
  const [uploadType, setUploadType] = useState('BROCHURE');
  const [uploadFolder, setUploadFolder] = useState('General');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);
  const bulkFileInputRef = useRef(null);

  // Auto-Create Brochure & Video state
  const [isAutoModalOpen, setIsAutoModalOpen] = useState(false);
  const [autoSources, setAutoSources] = useState(null);
  const [mediaJobs, setMediaJobs] = useState([]);
  const [creatingMedia, setCreatingMedia] = useState(false);
  const [autoCreateMode, setAutoCreateMode] = useState('BOTH'); // 'BOTH' | 'BROCHURE' | 'VIDEO'
  const [autoSourceMode, setAutoSourceMode] = useState('AUTO_ALL');
  const [autoSourceId, setAutoSourceId] = useState('');
  const [autoSourceUrl, setAutoSourceUrl] = useState('');
  const [autoFolder, setAutoFolder] = useState('AI Generated');
  const [autoTone, setAutoTone] = useState('EXECUTIVE');
  const [autoBrandColor, setAutoBrandColor] = useState('#2563EB');
  const [autoAspectRatio, setAutoAspectRatio] = useState('16:9');
  const [autoCustomNotes, setAutoCustomNotes] = useState('');
  const [charImageBase64, setCharImageBase64] = useState('');
  const [charName, setCharName] = useState('');
  const [charVoice, setCharVoice] = useState('AUTO');
  const charFileRef = useRef(null);
  const [screenImageBase64, setScreenImageBase64] = useState('');
  const screenFileRef = useRef(null);

  // Inline Video Player modal state
  const [videoModal, setVideoModal] = useState(null); // { url, title, assetId }

  // Load assets and folders from backend
  const fetchAssetsAndFolders = async () => {
    setLoadingAssets(true);
    try {
      const [assetsData, foldersData] = await Promise.all([
        listMarketingAssets().catch(err => {
          console.warn('Failed to load assets:', err.message);
          return [];
        }),
        listMarketingAssetFolders().catch(err => {
          console.warn('Failed to load folders:', err.message);
          return [];
        }),
      ]);

      setBackendAssets(Array.isArray(assetsData) ? assetsData : []);
      
      // Compute union of inferred folders + API folders
      const assetFolders = (Array.isArray(assetsData) ? assetsData : [])
        .map(a => a.folder || 'General')
        .filter(Boolean);
      const allUniqueFolders = Array.from(new Set([...(Array.isArray(foldersData) ? foldersData : []), ...assetFolders, 'General'])).sort();
      setFolders(allUniqueFolders);
    } finally {
      setLoadingAssets(false);
    }
  };

  const fetchMediaJobsAndSources = async () => {
    try {
      const [jobs, sources] = await Promise.all([
        listMediaJobs().catch(() => []),
        getMediaAutoSources().catch(() => null),
      ]);
      if (Array.isArray(jobs)) setMediaJobs(jobs);
      if (sources) setAutoSources(sources);
    } catch {}
  };

  useEffect(() => {
    fetchAssetsAndFolders();
    fetchMediaJobsAndSources();
  }, []);

  const hasActiveMediaJob = mediaJobs.some(j => !['COMPLETED', 'FAILED'].includes(j.status));

  useEffect(() => {
    if (!hasActiveMediaJob) return;
    const timer = setInterval(async () => {
      try {
        const jobs = await listMediaJobs();
        if (Array.isArray(jobs)) {
          setMediaJobs(jobs);
          const stillRunning = jobs.some(j => !['COMPLETED', 'FAILED'].includes(j.status));
          if (!stillRunning) {
            fetchAssetsAndFolders();
          }
        }
      } catch {}
    }, 2500);
    return () => clearInterval(timer);
  }, [hasActiveMediaJob]);

  const handleOpenAutoModal = async (presetMode = null) => {
    if (typeof presetMode === 'string' && presetMode) {
      setAutoCreateMode(presetMode);
    }
    setIsAutoModalOpen(true);
    try {
      const sources = await getMediaAutoSources();
      if (sources) setAutoSources(sources);
    } catch {}
  };

  const readResizedImageDataUrl = (file, maxDim, mimeType, quality, onDone) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        onDone(canvas.toDataURL(mimeType, quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleCharacterPhotoChange = (e) => {
    readResizedImageDataUrl(e.target.files?.[0], 640, 'image/jpeg', 0.88, setCharImageBase64);
  };

  const handleScreenPhotoChange = (e) => {
    readResizedImageDataUrl(e.target.files?.[0], 1280, 'image/png', 0.92, (dataUrl) => {
      setScreenImageBase64(dataUrl);
      if (autoSourceMode === 'AUTO_ALL') {
        setAutoSourceMode('PROMPT_ONLY');
      }
    });
  };

  const handleAutoGenerateSubmit = async (e) => {
    e.preventDefault();
    const wantVideo = autoCreateMode === 'BOTH' || autoCreateMode === 'VIDEO';
    if (autoSourceMode === 'PROMPT_ONLY' && !autoCustomNotes.trim() && !screenImageBase64) {
      showNotice('Enter a script/prompt or upload a website screenshot for Custom Prompt mode.', true);
      return;
    }
    setCreatingMedia(true);
    try {
      const includeChar = autoCreateMode !== 'BROCHURE' && Boolean(charImageBase64);
      const includeScreen = autoCreateMode !== 'BROCHURE' && Boolean(screenImageBase64);
      const job = await generateMarketingMedia({
        createBrochure: autoCreateMode === 'BOTH' || autoCreateMode === 'BROCHURE',
        createVideo: wantVideo,
        sourceMode: autoSourceMode,
        sourceId: ['CATALOG_ASSET', 'PROPOSAL', 'CUSTOMER_LIST'].includes(autoSourceMode) ? (autoSourceId || null) : null,
        sourceUrl: autoSourceMode === 'WEBSITE_URL' ? autoSourceUrl.trim() : null,
        folder: autoFolder.trim() || 'AI Generated',
        tone: autoTone,
        brandColor: autoBrandColor,
        aspectRatio: autoAspectRatio,
        customNotes: autoCustomNotes.trim() || null,
        characterImageBase64: includeChar ? charImageBase64 : null,
        characterName: autoCreateMode !== 'BROCHURE' ? (charName.trim() || null) : null,
        characterVoice: autoCreateMode !== 'BROCHURE' ? charVoice : null,
        screenImageBase64: includeScreen ? screenImageBase64 : null,
      });
      setMediaJobs(prev => [job, ...prev]);
      setIsAutoModalOpen(false);
      showNotice(
        wantVideo
          ? 'AI Cinematic Video started via Google Gemini! Generating presenter & scene (~1-3 min)...'
          : 'Auto-generation started! Gathering your platform data automatically...'
      );
    } catch (err) {
      showNotice(err.message || 'Could not start auto-generation.', true);
    } finally {
      setCreatingMedia(false);
    }
  };

  const handlePlayVideo = async (assetId, title) => {
    try {
      const { blobUrl } = await previewMarketingAsset(assetId);
      setVideoModal({ url: blobUrl, title: title || 'Promo Video', assetId });
    } catch (err) {
      showNotice(`Video playback failed: ${err.message}`, true);
    }
  };

  const closeVideoModal = () => {
    if (videoModal?.url) {
      try { URL.revokeObjectURL(videoModal.url); } catch {}
    }
    setVideoModal(null);
  };

  const showNotice = (msg, isErr = false) => {
    if (isErr) {
      setActionError(msg);
      setTimeout(() => setActionError(''), 4500);
    } else {
      setActionNotice(msg);
      setTimeout(() => setActionNotice(''), 4500);
    }
  };

  // Upload handler (supports single and bulk up to 50 files)
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    const effectiveFolder = uploadFolder.trim() || 'General';

    if (uploadMode === 'single') {
      if (!uploadFile) {
        showNotice('Please select a file to upload.', true);
        return;
      }
      setIsUploading(true);
      try {
        const created = await uploadMarketingAsset({
          file: uploadFile,
          type: uploadType,
          folder: effectiveFolder,
        });
        setBackendAssets(prev => [created, ...prev]);
        if (!folders.includes(effectiveFolder)) {
          setFolders(prev => Array.from(new Set([...prev, effectiveFolder])).sort());
        }
        setSelectedFolder(effectiveFolder);
        setIsUploadOpen(false);
        setUploadFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        showNotice(`Successfully uploaded ${uploadType.toLowerCase()} to folder "${effectiveFolder}": "${created.name || uploadFile.name}".`);
      } catch (err) {
        showNotice(err.message || 'Upload failed.', true);
      } finally {
        setIsUploading(false);
      }
    } else {
      // Bulk upload
      if (!bulkFiles.length) {
        showNotice('Please select at least 1 file for bulk upload.', true);
        return;
      }
      if (bulkFiles.length > 50) {
        showNotice('A maximum of 50 files can be uploaded at once.', true);
        return;
      }
      setIsUploading(true);
      try {
        const createdList = await uploadMarketingAssetsBulk({
          files: bulkFiles,
          type: uploadType,
          folder: effectiveFolder,
        });
        setBackendAssets(prev => [...(Array.isArray(createdList) ? createdList : [createdList]), ...prev]);
        if (!folders.includes(effectiveFolder)) {
          setFolders(prev => Array.from(new Set([...prev, effectiveFolder])).sort());
        }
        setSelectedFolder(effectiveFolder);
        setIsUploadOpen(false);
        setBulkFiles([]);
        if (bulkFileInputRef.current) bulkFileInputRef.current.value = '';
        showNotice(`Successfully bulk uploaded ${bulkFiles.length} ${uploadType.toLowerCase()} files to folder "${effectiveFolder}".`);
      } catch (err) {
        showNotice(err.message || 'Bulk upload failed.', true);
      } finally {
        setIsUploading(false);
      }
    }
  };

  // Preview Asset
  const handlePreview = async (assetId) => {
    try {
      const { blobUrl } = await previewMarketingAsset(assetId);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      showNotice(`Preview failed: ${err.message}`, true);
    }
  };

  // Download Asset
  const handleDownload = async (assetId, name) => {
    try {
      await downloadMarketingAsset(assetId, name || 'asset');
    } catch (err) {
      showNotice(`Download failed: ${err.message}`, true);
    }
  };

  // Change Type
  const handleChangeType = async (assetId, currentType) => {
    const nextType = currentType === 'BROCHURE' ? 'CATALOG' : 'BROCHURE';
    try {
      const updated = await changeMarketingAssetType(assetId, nextType);
      setBackendAssets(prev => prev.map(a => (a.id === assetId ? { ...a, type: updated.type || nextType } : a)));
      showNotice(`Asset converted to ${nextType}.`);
    } catch (err) {
      showNotice(`Change type failed: ${err.message}`, true);
    }
  };

  // Delete Asset
  const handleDelete = async (assetId, name) => {
    if (!window.confirm(`Permanently delete "${name || assetId}"?`)) return;
    try {
      await deleteMarketingAsset(assetId);
      setBackendAssets(prev => prev.filter(a => a.id !== assetId));
      showNotice(`Deleted "${name || assetId}".`);
    } catch (err) {
      showNotice(`Delete failed: ${err.message}`, true);
    }
  };

  // Filter backend assets by activeTab and selectedFolder
  const tabFilteredAssets = backendAssets.filter(a => {
    if (activeTab === 'Brochures' && a.type !== 'BROCHURE') return false;
    if (activeTab === 'Catalogs' && a.type !== 'CATALOG') return false;
    if (activeTab === 'Videos' && a.type !== 'VIDEO') return false;
    if (activeTab === 'Standies' && a.type !== 'STANDY') return false;
    return true;
  });

  const displayedAssets = tabFilteredAssets.filter(a => {
    if (selectedFolder === 'ALL') return true;
    return (a.folder || 'General') === selectedFolder;
  });

  const backendBrochures = backendAssets.filter(a => a.type === 'BROCHURE');
  const backendCatalogs = backendAssets.filter(a => a.type === 'CATALOG');
  const backendVideos = backendAssets.filter(a => a.type === 'VIDEO');
  const backendStandies = backendAssets.filter(a => a.type === 'STANDY');

  const draftStandies = standies.filter(s => s.status === 'DRAFT').length;

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <div className="page-tag">Marketing · Collateral Folders & Asset Manager</div>
          <h2>Brochures, Catalogs & Asset Folders</h2>
          <p>
            Organize collateral into named folders with single and bulk uploads (up to 50 files at once).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-solid btn-sm"
            style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', display: 'flex', alignItems: 'center', gap: 6, border: 'none' }}
            onClick={handleOpenAutoModal}
          >
            <Sparkles size={13} /> Auto-Create Brochure / Video
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => { fetchAssetsAndFolders(); fetchMediaJobsAndSources(); }} disabled={loadingAssets}>
            <RefreshCw size={13} className={loadingAssets ? 'spin' : ''} /> Refresh
          </button>
          <button
            className="btn btn-solid btn-sm"
            style={{ background: 'var(--brand-primary, #2563eb)', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => {
              setUploadType(
                activeTab === 'Catalogs' ? 'CATALOG'
                  : activeTab === 'Videos' ? 'VIDEO'
                  : activeTab === 'Standies' ? 'STANDY'
                  : 'BROCHURE'
              );
              setUploadMode('single');
              setIsUploadOpen(true);
            }}
          >
            <Plus size={13} /> Upload File
          </button>
          <button
            className="btn btn-solid btn-sm"
            style={{ background: '#4f46e5', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => {
              setUploadType(
                activeTab === 'Catalogs' ? 'CATALOG'
                  : activeTab === 'Videos' ? 'VIDEO'
                  : activeTab === 'Standies' ? 'STANDY'
                  : 'BROCHURE'
              );
              setUploadMode('bulk');
              setIsUploadOpen(true);
            }}
          >
            <Files size={13} /> Bulk Upload (up to 50)
          </button>
        </div>
      </div>

      {actionNotice && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', color: '#16a34a', fontSize: 12.5, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle size={14} /> {actionNotice}
        </div>
      )}

      {actionError && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#dc2626', fontSize: 12.5, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={14} /> {actionError}
        </div>
      )}

      {/* Summary Strip */}
      <div className="stats-grid cols-4" style={{ marginBottom: 22 }}>
        <div className="stat-card">
          <div className="stat-label">Brochures (Live + Pre-set)</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{backendBrochures.length + reduxBrochures.length}</div>
          <div className="stat-desc">{backendBrochures.length} uploaded files</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Catalogs (Live + Pre-set)</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{backendCatalogs.length + reduxCatalogs.length}</div>
          <div className="stat-desc">{backendCatalogs.length} uploaded files</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Asset Folders</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{folders.length}</div>
          <div className="stat-desc">{folders.slice(0, 3).join(', ')}{folders.length > 3 ? '...' : ''}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Collateral Files</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{backendAssets.length}</div>
          <div className="stat-desc">Across all tenant folders</div>
        </div>
      </div>

      {/* Tab Bar */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-default)', marginBottom: 16 }}>
        {tabs.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer',
              fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: activeTab === tab ? 'var(--text-primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === tab ? '2px solid var(--text-primary)' : '2px solid transparent',
              marginBottom: -1, transition: 'all 0.15s',
            }}
          >
            {tab}
            {tab === 'Brochures' && backendBrochures.length > 0 && <span style={{ marginLeft: 6, background: '#2563eb', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 9, fontWeight: 700 }}>{backendBrochures.length} Live</span>}
            {tab === 'Catalogs' && backendCatalogs.length > 0 && <span style={{ marginLeft: 6, background: '#2563eb', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 9, fontWeight: 700 }}>{backendCatalogs.length} Live</span>}
            {tab === 'Videos' && backendVideos.length > 0 && <span style={{ marginLeft: 6, background: '#7c3aed', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 9, fontWeight: 700 }}>{backendVideos.length} Live</span>}
            {tab === 'Standies' && backendStandies.length > 0 && <span style={{ marginLeft: 6, background: '#0d9488', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 9, fontWeight: 700 }}>{backendStandies.length} Live</span>}
          </button>
        ))}
      </div>

      {/* Auto-Generation Jobs Activity Strip */}
      {mediaJobs.length > 0 && (
        <div className="card" style={{ marginBottom: 18, padding: '14px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={14} color="#7c3aed" /> Automated Brochure &amp; Video Studio Jobs
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Auto-pulls platform docs, proposals, lists, SEO &amp; chatbot insights
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {mediaJobs.slice(0, 5).map(job => {
              const isDone = job.status === 'COMPLETED';
              const isFailed = job.status === 'FAILED';
              const isActive = !isDone && !isFailed;
              return (
                <div key={job.jobId} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                  padding: '9px 12px', borderRadius: 8, background: 'var(--bg-hover)',
                  border: `1px solid ${isFailed ? 'rgba(239,68,68,0.3)' : (isDone ? 'rgba(34,197,94,0.25)' : 'rgba(99,102,241,0.3)')}`
                }}>
                  <div style={{ minWidth: 220, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 2 }}>
                      <span style={{ fontWeight: 700, fontSize: 12.5 }}>{job.title}</span>
                      <span className="badge" style={{ fontSize: 9.5 }}>{job.jobType}</span>
                      <span className={`pill-badge ${isDone ? 'success' : (isFailed ? 'danger' : 'neutral')}`} style={{ fontSize: 9.5 }}>
                        {isActive && <Loader2 size={10} className="spin" style={{ marginRight: 4 }} />}
                        {job.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: isFailed ? '#dc2626' : 'var(--text-secondary)' }}>
                      {isFailed ? (job.errorMessage || 'Generation failed') : job.progressMessage}
                    </div>
                    {job.sourcesSummary && (
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                        Sources used: {job.sourcesSummary}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {job.brochureAssetId && (
                      <button className="btn btn-xs btn-solid" style={{ background: '#2563eb', color: '#fff' }} onClick={() => handlePreview(job.brochureAssetId)}>
                        <Eye size={11} /> Preview PDF
                      </button>
                    )}
                    {job.videoAssetId && (
                      <button className="btn btn-xs btn-solid" style={{ background: '#7c3aed', color: '#fff' }} onClick={() => handlePlayVideo(job.videoAssetId, job.title)}>
                        <Play size={11} /> Play Video
                      </button>
                    )}
                    <button
                      className="btn btn-xs btn-ghost"
                      style={{ color: '#dc2626' }}
                      onClick={async () => {
                        await deleteMediaJob(job.jobId);
                        setMediaJobs(prev => prev.filter(j => j.jobId !== job.jobId));
                      }}
                      title="Remove from list"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── FOLDER MANAGER BAR ── */}
      {true && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 18,
          scrollbarWidth: 'thin'
        }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 4, marginRight: 4 }}>
            <Filter size={12} /> Folder:
          </span>

          <button
            className={`btn btn-xs ${selectedFolder === 'ALL' ? 'btn-solid' : 'btn-ghost'}`}
            style={{ borderRadius: 14, padding: '4px 10px', fontSize: 11.5 }}
            onClick={() => setSelectedFolder('ALL')}
          >
            <Layers size={11} /> All Folders ({tabFilteredAssets.length})
          </button>

          {folders.map(fName => {
            const count = tabFilteredAssets.filter(a => (a.folder || 'General') === fName).length;
            const isSelected = selectedFolder === fName;
            return (
              <button
                key={fName}
                className={`btn btn-xs ${isSelected ? 'btn-solid' : 'btn-ghost'}`}
                style={{
                  borderRadius: 14, padding: '4px 10px', fontSize: 11.5,
                  background: isSelected ? 'var(--brand-primary, #2563eb)' : 'var(--bg-hover)',
                  color: isSelected ? '#fff' : 'var(--text-primary)',
                  border: '1px solid var(--border-default)',
                }}
                onClick={() => setSelectedFolder(fName)}
              >
                <Folder size={11} /> {fName} ({count})
              </button>
            );
          })}

          <button
            className="btn btn-xs btn-ghost"
            style={{ borderRadius: 14, padding: '4px 8px', fontSize: 11, color: 'var(--brand-primary, #2563eb)' }}
            onClick={() => {
              setUploadMode('bulk');
              setUploadFolder('');
              setIsUploadOpen(true);
            }}
            title="Upload into a new folder"
          >
            <FolderPlus size={11} /> + New Folder Upload
          </button>
        </div>
      )}

      {/* ── BROCHURES TAB ─────────────────────────── */}
      {activeTab === 'Brochures' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Uploaded Backend Brochure Assets */}
          {displayedAssets.map(asset => (
            <div key={asset.id} className="card" style={{ borderLeft: '4px solid #2563eb' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
                  <AssetThumbnail asset={asset} onPreview={handlePreview} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--brand-primary, #2563eb)', background: 'rgba(37, 99, 235, 0.08)', padding: '2px 6px', borderRadius: 4 }}>{asset.id}</span>
                      <span className="badge" style={{ fontSize: 10 }}>BROCHURE</span>
                      <span
                        className="badge"
                        style={{ fontSize: 10, background: 'rgba(99, 102, 241, 0.1)', color: '#4f46e5', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => setSelectedFolder(asset.folder || 'General')}
                        title={`Filter by folder: ${asset.folder || 'General'}`}
                      >
                        <Folder size={10} /> {asset.folder || 'General'}
                      </span>
                      <span className="badge success" style={{ fontSize: 9 }}>ONLINE</span>
                    </div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>{asset.name || asset.filename || 'Uploaded Brochure'}</h4>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                      <span>{asset.size ? `${(asset.size / (1024 * 1024)).toFixed(2)} MB` : 'PDF'}</span>
                      <span>{asset.contentType || 'application/pdf'}</span>
                      <span>Uploaded {asset.uploadedAt || asset.createdAt ? new Date(asset.uploadedAt || asset.createdAt).toLocaleDateString() : 'Recent'}</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                  <button className="btn btn-sm btn-ghost" onClick={() => handlePreview(asset.id)} title="Preview File">
                    <Eye size={12} /> Preview
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => handleDownload(asset.id, asset.name)} title="Download File">
                    <Download size={12} /> Download
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => handleChangeType(asset.id, 'BROCHURE')} title="Convert to Catalog">
                    Move to Catalog
                  </button>
                  <button className="btn btn-sm btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(asset.id, asset.name)} title="Delete Asset">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {displayedAssets.length === 0 && (
            <div style={{ padding: '24px', textAlign: 'center', background: 'var(--bg-hover)', borderRadius: 10, color: 'var(--text-muted)', fontSize: 13 }}>
              {selectedFolder !== 'ALL'
                ? `No brochures found in folder "${selectedFolder}".`
                : 'No brochures uploaded yet. Click "Upload File" or "Bulk Upload" to add collateral.'}
            </div>
          )}

          {/* Seeded Brochures */}
          {selectedFolder === 'ALL' && reduxBrochures.map(b => {
            const ss = SYNC_STATUS[b.syncStatus] || SYNC_STATUS.NOT_PUBLISHED;
            return (
              <div key={b.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        width: 62,
                        height: 62,
                        minWidth: 62,
                        borderRadius: 12,
                        border: '1.5px solid var(--border-subtle, rgba(0,0,0,0.1))',
                        background: 'rgba(37, 99, 235, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                      title="Brochure Asset"
                    >
                      <BookOpen size={24} color="#2563eb" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{b.id}</span>
                        <span className="badge" style={{ fontSize: 10 }}>{b.type}</span>
                        <span className="badge" style={{ fontSize: 10 }}>{b.version}</span>
                        <span style={{ fontSize: 9, fontWeight: 700, background: ss.bg, color: ss.color, border: `1px solid ${ss.border}`, borderRadius: 6, padding: '2px 7px' }}>{ss.label}</span>
                        {b.aiSyncEnabled && <span className="badge" style={{ fontSize: 9, color: '#6366f1', background: 'rgba(99,102,241,0.08)', borderColor: 'rgba(99,102,241,0.25)' }}>AI Sync ON</span>}
                      </div>
                      <h4 style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 5 }}>{b.title}</h4>
                      <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                        <span>{b.pages} pages · {b.format}</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Download size={11} /> {b.downloadCount.toLocaleString()} downloads</span>
                        <span>Updated {b.lastUpdated}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                    {b.syncStatus === 'OUT_OF_SYNC' ? (
                      <button className="btn btn-sm btn-solid" onClick={() => dispatch(syncBrochure(b.id))}>
                        <RefreshCw size={12} /> Sync Now ({b.pendingChanges} changes)
                      </button>
                    ) : (
                      <button className="btn btn-sm btn-ghost" onClick={() => dispatch(syncBrochure(b.id))}>
                        <RefreshCw size={12} /> Force Re-Sync
                      </button>
                    )}
                    <button className="btn btn-sm btn-ghost"><FileText size={12} /> View Brochure</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── CATALOGS TAB ─────────────────────────── */}
      {activeTab === 'Catalogs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Uploaded Backend Catalog Assets */}
          {displayedAssets.map(asset => (
            <div key={asset.id} className="card" style={{ borderLeft: '4px solid #10b981' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
                  <AssetThumbnail asset={asset} onPreview={handlePreview} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 10, color: '#10b981', background: 'rgba(16, 185, 129, 0.08)', padding: '2px 6px', borderRadius: 4 }}>{asset.id}</span>
                      <span className="badge" style={{ fontSize: 10 }}>CATALOG</span>
                      <span
                        className="badge"
                        style={{ fontSize: 10, background: 'rgba(16, 185, 129, 0.1)', color: '#059669', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => setSelectedFolder(asset.folder || 'General')}
                        title={`Filter by folder: ${asset.folder || 'General'}`}
                      >
                        <Folder size={10} /> {asset.folder || 'General'}
                      </span>
                      <span className="badge success" style={{ fontSize: 9 }}>ONLINE</span>
                    </div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>{asset.name || asset.filename || 'Product Catalog'}</h4>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                      <span>{asset.size ? `${(asset.size / (1024 * 1024)).toFixed(2)} MB` : 'Document'}</span>
                      <span>{asset.contentType || 'application/pdf'}</span>
                      <span>Uploaded {asset.uploadedAt || asset.createdAt ? new Date(asset.uploadedAt || asset.createdAt).toLocaleDateString() : 'Recent'}</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                  <button className="btn btn-sm btn-ghost" onClick={() => handlePreview(asset.id)} title="Preview File">
                    <Eye size={12} /> Preview
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => handleDownload(asset.id, asset.name)} title="Download File">
                    <Download size={12} /> Download
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => handleChangeType(asset.id, 'CATALOG')} title="Convert to Brochure">
                    Move to Brochure
                  </button>
                  <button className="btn btn-sm btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(asset.id, asset.name)} title="Delete Asset">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {displayedAssets.length === 0 && (
            <div style={{ padding: '24px', textAlign: 'center', background: 'var(--bg-hover)', borderRadius: 10, color: 'var(--text-muted)', fontSize: 13 }}>
              {selectedFolder !== 'ALL'
                ? `No catalogs found in folder "${selectedFolder}".`
                : 'No catalogs uploaded yet. Click "Upload File" or "Bulk Upload" to add collateral.'}
            </div>
          )}

          {/* Seeded Catalogs */}
          {selectedFolder === 'ALL' && reduxCatalogs.map(c => {
            const cs = CAT_STATUS[c.status] || CAT_STATUS.PENDING_REVIEW;
            return (
              <div key={c.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        width: 62,
                        height: 62,
                        minWidth: 62,
                        borderRadius: 12,
                        border: '1.5px solid var(--border-subtle, rgba(0,0,0,0.1))',
                        background: 'rgba(16, 185, 129, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                      title="Catalog Asset"
                    >
                      <Package size={24} color="#10b981" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{c.id}</span>
                        <span className="badge" style={{ fontSize: 10 }}>{c.version}</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: cs.color, background: cs.color + '15', border: `1px solid ${cs.color}40`, borderRadius: 6, padding: '2px 8px' }}>{cs.label}</span>
                        {c.autoUpdateEnabled && <span className="badge" style={{ fontSize: 9, color: '#22c55e', background: 'rgba(34,197,94,0.08)', borderColor: 'rgba(34,197,94,0.25)' }}>Auto-Update ON</span>}
                      </div>
                      <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>{c.name}</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, auto)', gap: '4px 20px', fontSize: 12, color: 'var(--text-secondary)' }}>
                        <span><Package size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />{c.products} products</span>
                        <span><Clock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />Last sync: {c.lastSync}</span>
                        <span><RefreshCw size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />Next: {c.nextScheduledSync}</span>
                      </div>
                      {c.changesSinceLastSync > 0 && (
                        <div style={{ marginTop: 8, padding: '6px 10px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 6, fontSize: 12, color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <AlertTriangle size={12} /> {c.changesSinceLastSync} pending changes since last sync
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                    <button className="btn btn-sm btn-solid" onClick={() => dispatch(syncCatalog(c.id))}>
                      <RefreshCw size={12} /> Sync Catalog
                    </button>
                    {!c.autoUpdateEnabled && (
                      <button className="btn btn-sm btn-ghost"><CheckCircle size={12} /> Approve Changes</button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── VIDEOS TAB ─────────────────────────── */}
      {activeTab === 'Videos' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Generate promo videos or upload a Character photo so an animated presenter explains your prompt with voiceover &amp; slides.
            </div>
            <button
              className="btn btn-solid btn-sm"
              style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none' }}
              onClick={() => handleOpenAutoModal('VIDEO')}
            >
              <UserCheck size={13} /> Create Character Video
            </button>
          </div>
          {displayedAssets.map(asset => (
            <div key={asset.id} className="card" style={{ borderLeft: '4px solid #7c3aed' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
                  <AssetThumbnail asset={asset} onPreview={(id) => handlePlayVideo(id, asset.name)} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 10, color: '#7c3aed', background: 'rgba(124, 58, 237, 0.08)', padding: '2px 6px', borderRadius: 4 }}>{asset.id}</span>
                      <span className="badge" style={{ fontSize: 10 }}>VIDEO</span>
                      <span
                        className="badge"
                        style={{ fontSize: 10, background: 'rgba(99, 102, 241, 0.1)', color: '#4f46e5', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => setSelectedFolder(asset.folder || 'General')}
                      >
                        <Folder size={10} /> {asset.folder || 'General'}
                      </span>
                      <span className="badge success" style={{ fontSize: 9 }}>ONLINE</span>
                    </div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>{asset.name || 'Generated Promo Video'}</h4>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                      <span>{asset.size ? `${(asset.size / (1024 * 1024)).toFixed(2)} MB` : 'MP4'}</span>
                      <span>{asset.contentType || 'video/mp4'}</span>
                      <span>Created {asset.uploadedAt ? new Date(asset.uploadedAt).toLocaleDateString() : 'Recent'}</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                  <button className="btn btn-sm btn-solid" style={{ background: '#7c3aed', color: '#fff' }} onClick={() => handlePlayVideo(asset.id, asset.name)}>
                    <Play size={12} /> Play Video
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => handleDownload(asset.id, asset.name)}>
                    <Download size={12} /> Download
                  </button>
                  <button className="btn btn-sm btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(asset.id, asset.name)} title="Delete Video">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {displayedAssets.length === 0 && (
            <div style={{ padding: '28px', textAlign: 'center', background: 'var(--bg-hover)', borderRadius: 10, color: 'var(--text-muted)', fontSize: 13 }}>
              <Video size={26} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
              <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>No Promo Videos Yet</div>
              <div>Click <strong>"Auto-Create Brochure / Video"</strong> above to automatically generate a promo video from your platform data.</div>
            </div>
          )}
        </div>
      )}

      {/* ── STANDIES TAB ─────────────────────────── */}
      {activeTab === 'Standies' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Upload print-ready standee artwork (PDF, PNG, JPG, SVG) organized by event or campaign folder.
            </div>
            <button
              className="btn btn-solid btn-sm"
              style={{ background: '#0d9488', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => {
                setUploadType('STANDY');
                setUploadMode('single');
                setIsUploadOpen(true);
              }}
            >
              <Upload size={13} /> Upload Standie
            </button>
          </div>

          {displayedAssets.map(asset => (
            <div key={asset.id} className="card" style={{ borderLeft: '4px solid #0d9488' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
                  <AssetThumbnail asset={asset} onPreview={handlePreview} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 10, color: '#0d9488', background: 'rgba(13, 148, 136, 0.08)', padding: '2px 6px', borderRadius: 4 }}>{asset.id}</span>
                      <span className="badge" style={{ fontSize: 10 }}>STANDY</span>
                      <span
                        className="badge"
                        style={{ fontSize: 10, background: 'rgba(13, 148, 136, 0.1)', color: '#0d9488', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => setSelectedFolder(asset.folder || 'General')}
                        title={`Filter by folder: ${asset.folder || 'General'}`}
                      >
                        <Folder size={10} /> {asset.folder || 'General'}
                      </span>
                      <span className="badge success" style={{ fontSize: 9 }}>ONLINE</span>
                    </div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>{asset.name || asset.filename || 'Uploaded Standie'}</h4>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                      <span>{asset.size ? `${(asset.size / (1024 * 1024)).toFixed(2)} MB` : 'File'}</span>
                      <span>{asset.contentType || 'application/pdf'}</span>
                      <span>Uploaded {asset.uploadedAt || asset.createdAt ? new Date(asset.uploadedAt || asset.createdAt).toLocaleDateString() : 'Recent'}</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                  <button className="btn btn-sm btn-ghost" onClick={() => handlePreview(asset.id)} title="Preview File">
                    <Eye size={12} /> Preview
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => handleDownload(asset.id, asset.name)} title="Download File">
                    <Download size={12} /> Download
                  </button>
                  <button className="btn btn-sm btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(asset.id, asset.name)} title="Delete Standie">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {displayedAssets.length === 0 && (
            <div style={{ padding: '22px', textAlign: 'center', background: 'var(--bg-hover)', borderRadius: 10, color: 'var(--text-muted)', fontSize: 13 }}>
              {selectedFolder !== 'ALL'
                ? `No standies found in folder "${selectedFolder}".`
                : 'No standie designs uploaded yet. Click "Upload Standie" above to add roll-up standee artwork.'}
            </div>
          )}

          {selectedFolder === 'ALL' && standies.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
              {standies.map(s => {
                const ss = STANDY_STATUS[s.status] || STANDY_STATUS.DRAFT;
                return (
                  <div key={s.id} className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div>
                        <div style={{ display: 'flex', gap: 7, marginBottom: 6 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: ss.color, background: ss.color + '15', border: `1px solid ${ss.color}40`, borderRadius: 6, padding: '2px 7px' }}>{ss.label}</span>
                          <span className="badge" style={{ fontSize: 10 }}>{s.version}</span>
                        </div>
                        <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{s.title}</h4>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 14, fontSize: 12, color: 'var(--text-secondary)' }}>
                      <div><strong>Dimensions:</strong> {s.dimensions}</div>
                      <div><strong>Target Event:</strong> {s.targetEvent}</div>
                      <div><strong>Print Vendor:</strong> {s.printer}</div>
                      <div><strong>Print Quantity:</strong> {s.quantity} units</div>
                    </div>

                    {s.notes && (
                      <div style={{ padding: '8px 10px', background: 'var(--bg-hover)', borderRadius: 6, border: '1px solid var(--border-subtle)', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4, marginBottom: 12 }}>
                        {s.notes}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-sm btn-ghost" style={{ flex: 1 }}><FileText size={12} /> View Design</button>
                      {s.status !== 'APPROVED' && <button className="btn btn-sm btn-solid" style={{ flex: 1 }}><CheckCircle size={12} /> Approve</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── AUTO-CREATE BROCHURE & VIDEO MODAL ─────────────────────────── */}
      {isAutoModalOpen && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.58)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16,
          }}
          onClick={() => !creatingMedia && setIsAutoModalOpen(false)}
        >
          <div
            style={{
              background: 'var(--bg-elevated)', borderRadius: 14, border: '1px solid var(--border-default)',
              maxWidth: 680, width: '100%', padding: 24, boxShadow: '0 24px 48px rgba(0,0,0,0.32)',
              maxHeight: '90vh', overflowY: 'auto'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="#7c3aed" /> Auto-Create Brochure &amp; Video
              </h3>
              {!creatingMedia && (
                <button className="btn btn-ghost btn-sm" onClick={() => setIsAutoModalOpen(false)}><X size={16} /></button>
              )}
            </div>

            {autoSources && (
              <div style={{
                padding: '9px 12px', borderRadius: 8, background: 'rgba(37,99,235,0.08)',
                border: '1px solid rgba(37,99,235,0.2)', fontSize: 11.5, marginBottom: 16, color: 'var(--text-secondary)'
              }}>
                <strong style={{ color: 'var(--text-primary)' }}>Detected Auto-Data:</strong>{' '}
                {autoSources.documentCount || 0} Docs/Catalogs · {autoSources.proposalCount || 0} Proposals · {autoSources.customerListCount || 0} Customer Lists · {autoSources.seoKeywordCount || 0} SEO Keywords
                {autoSources.chatbotConfigured ? ' · Live Chatbot Insights' : ''}
              </div>
            )}

            <form onSubmit={handleAutoGenerateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>What Should Be Generated?</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {[
                    { id: 'BOTH', label: 'Both (PDF + Video)' },
                    { id: 'BROCHURE', label: 'Brochure PDF Only' },
                    { id: 'VIDEO', label: 'Promo Video Only' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`btn btn-sm ${autoCreateMode === opt.id ? 'btn-solid' : 'btn-ghost'}`}
                      style={autoCreateMode === opt.id ? { background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff' } : undefined}
                      onClick={() => setAutoCreateMode(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Data & Script Source</label>
                <select className="input" value={autoSourceMode} onChange={e => { setAutoSourceMode(e.target.value); setAutoSourceId(''); }}>
                  <option value="AUTO_ALL">Full Auto (Automatically pull Docs, Proposals, Audience, SEO & Chatbot)</option>
                  <option value="PROMPT_ONLY">Custom Script & Uploaded Visuals Only (Follow My Prompt Verbatim)</option>
                  <option value="CATALOG_ASSET">Specific Uploaded Document / Catalog</option>
                  <option value="PROPOSAL">Specific Client Proposal</option>
                  <option value="CUSTOMER_LIST">Specific Target Customer List</option>
                  <option value="WEBSITE_URL">Fetch from Website / Product URL</option>
                </select>
              </div>

              {autoSourceMode === 'CATALOG_ASSET' && (
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Select Document / Catalog</label>
                  <select className="input" value={autoSourceId} onChange={e => setAutoSourceId(e.target.value)} required>
                    <option value="">-- Choose document --</option>
                    {(autoSources?.documents || []).map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {autoSourceMode === 'PROPOSAL' && (
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Select Proposal</label>
                  <select className="input" value={autoSourceId} onChange={e => setAutoSourceId(e.target.value)} required>
                    <option value="">-- Choose proposal --</option>
                    {(autoSources?.proposals || []).map(p => (
                      <option key={p.id} value={p.id}>{p.clientCompany} ({p.industry})</option>
                    ))}
                  </select>
                </div>
              )}

              {autoSourceMode === 'CUSTOMER_LIST' && (
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Select Target Customer List</label>
                  <select className="input" value={autoSourceId} onChange={e => setAutoSourceId(e.target.value)} required>
                    <option value="">-- Choose customer list --</option>
                    {(autoSources?.customerLists || []).map(l => (
                      <option key={l.id} value={l.id}>{l.name} ({l.segment})</option>
                    ))}
                  </select>
                </div>
              )}

              {autoSourceMode === 'WEBSITE_URL' && (
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Website / Product Page URL</label>
                  <input
                    type="url"
                    className="input"
                    placeholder="https://example.com/solutions"
                    value={autoSourceUrl}
                    onChange={e => setAutoSourceUrl(e.target.value)}
                    required
                  />
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Save to Folder</label>
                  <input className="input" value={autoFolder} onChange={e => setAutoFolder(e.target.value)} placeholder="AI Generated" />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Tone</label>
                  <select className="input" value={autoTone} onChange={e => setAutoTone(e.target.value)}>
                    <option value="EXECUTIVE">Executive</option>
                    <option value="TECHNICAL">Technical</option>
                    <option value="PERSUASIVE">Persuasive / Sales</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {autoCreateMode !== 'BROCHURE' && (
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Video Format</label>
                    <select className="input" value={autoAspectRatio} onChange={e => setAutoAspectRatio(e.target.value)}>
                      <option value="16:9">16:9 Landscape (LinkedIn / Web)</option>
                      <option value="9:16">9:16 Vertical (Reels / Shorts)</option>
                    </select>
                  </div>
                )}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Brand Accent Color</label>
                  <input type="color" value={autoBrandColor} onChange={e => setAutoBrandColor(e.target.value)} style={{ width: '100%', height: 36, padding: 2, borderRadius: 6, border: '1px solid var(--border-default)', cursor: 'pointer' }} />
                </div>
              </div>

              {autoCreateMode !== 'BROCHURE' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {/* Presenter Card */}
                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-hover)', border: '1px solid var(--border-default)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <UserCheck size={14} color="#7c3aed" /> Presenter (Optional)
                      </span>
                      {charImageBase64 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ color: '#ef4444', fontSize: 11, padding: '2px 6px' }}
                          onClick={() => {
                            setCharImageBase64('');
                            if (charFileRef.current) charFileRef.current.value = '';
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <div
                        onClick={() => charFileRef.current?.click()}
                        style={{
                          width: 52, height: 52, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, cursor: 'pointer',
                          border: `2px dashed ${charImageBase64 ? '#7c3aed' : 'var(--border-default)'}`,
                          background: 'var(--bg-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                        title="Upload presenter photo"
                      >
                        {charImageBase64 ? (
                          <img src={charImageBase64} alt="Character" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <ImageIcon size={20} color="var(--text-muted)" />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <button type="button" className="btn btn-ghost btn-xs" style={{ width: '100%', justifyContent: 'center' }} onClick={() => charFileRef.current?.click()}>
                          <Upload size={12} /> {charImageBase64 ? 'Change Photo' : 'Upload Photo'}
                        </button>
                        <input
                          ref={charFileRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          style={{ display: 'none' }}
                          onChange={handleCharacterPhotoChange}
                        />
                      </div>
                    </div>

                    <input
                      className="input"
                      style={{ fontSize: 12 }}
                      placeholder="Presenter Name (e.g. Aarav)"
                      value={charName}
                      onChange={e => setCharName(e.target.value)}
                    />
                    <select className="input" style={{ fontSize: 12 }} value={charVoice} onChange={e => setCharVoice(e.target.value)}>
                      <option value="AUTO">Voice: Auto-Detect</option>
                      <option value="IN_MALE">Voice: India Male</option>
                      <option value="IN_FEMALE">Voice: India Female</option>
                      <option value="FEMALE">Voice: US Female</option>
                      <option value="MALE">Voice: US Male</option>
                    </select>
                  </div>

                  {/* Screen / Background Card */}
                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-hover)', border: '1px solid var(--border-default)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Monitor size={14} color="#3b82f6" /> Website Screen (Optional)
                      </span>
                      {screenImageBase64 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ color: '#ef4444', fontSize: 11, padding: '2px 6px' }}
                          onClick={() => {
                            setScreenImageBase64('');
                            if (screenFileRef.current) screenFileRef.current.value = '';
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div
                      onClick={() => screenFileRef.current?.click()}
                      style={{
                        width: '100%', height: 92, borderRadius: 8, overflow: 'hidden', cursor: 'pointer',
                        border: `2px dashed ${screenImageBase64 ? '#3b82f6' : 'var(--border-default)'}`,
                        background: 'var(--bg-elevated)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
                      }}
                      title="Upload website screenshot or product UI"
                    >
                      {screenImageBase64 ? (
                        <img src={screenImageBase64} alt="Website Screen" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <>
                          <Monitor size={22} color="var(--text-muted)" />
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Click to upload PNG / JPG</span>
                        </>
                      )}
                    </div>

                    <button type="button" className="btn btn-ghost btn-xs" style={{ width: '100%', justifyContent: 'center' }} onClick={() => screenFileRef.current?.click()}>
                      <Upload size={12} /> {screenImageBase64 ? 'Change Screenshot' : 'Upload Website Screenshot'}
                    </button>
                    <input
                      ref={screenFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display: 'none' }}
                      onChange={handleScreenPhotoChange}
                    />
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  {autoCreateMode !== 'BROCHURE'
                    ? 'Video Script & Creative Prompt (Quoted dialogue is spoken verbatim)'
                    : 'Optional Prompt / Focus Instructions'}
                </label>
                <textarea
                  className="input"
                  rows={4}
                  placeholder={
                    autoCreateMode !== 'BROCHURE'
                      ? 'Paste your script, scene instructions, and exact dialogue (e.g. "Welcome to AI-AGENTIC..."). Choose Custom Script Only above to skip platform docs.'
                      : 'Optional — leave blank to let the system decide everything automatically from your platform data'
                  }
                  value={autoCustomNotes}
                  onChange={e => setAutoCustomNotes(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsAutoModalOpen(false)} disabled={creatingMedia}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-solid btn-sm"
                  style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)', color: '#fff', border: 'none' }}
                  disabled={creatingMedia}
                >
                  {creatingMedia ? 'Starting...' : 'Generate Automatically'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── INLINE VIDEO PLAYER MODAL ─────────────────────────── */}
      {videoModal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 20,
          }}
          onClick={closeVideoModal}
        >
          <div
            style={{
              background: '#0f172a', borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)',
              maxWidth: 820, width: '100%', padding: 18, boxShadow: '0 24px 60px rgba(0,0,0,0.5)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, color: '#f8fafc' }}>
              <span style={{ fontWeight: 700, fontSize: 14 }}>{videoModal.title}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-xs btn-ghost" style={{ color: '#e2e8f0' }} onClick={() => handleDownload(videoModal.assetId, videoModal.title)}>
                  <Download size={12} /> Download MP4
                </button>
                <button className="btn btn-xs btn-ghost" style={{ color: '#e2e8f0' }} onClick={closeVideoModal}>
                  <X size={14} />
                </button>
              </div>
            </div>
            <video src={videoModal.url} controls autoPlay style={{ width: '100%', maxHeight: '72vh', borderRadius: 8, background: '#000' }} />
          </div>
        </div>
      )}

      {/* UPLOAD MODAL (Single + Bulk up to 50 files with Folder assignment) */}
      {isUploadOpen && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: 16, backdropFilter: 'blur(4px)',
          }}
          onClick={() => setIsUploadOpen(false)}
        >
          <div
            style={{
              background: 'var(--bg-elevated, #ffffff)', borderRadius: 14,
              border: '1px solid var(--border-default)', maxWidth: 540, width: '100%',
              padding: 24, boxShadow: '0 24px 48px rgba(0,0,0,0.22)', maxHeight: '90vh', overflowY: 'auto',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                  {uploadMode === 'bulk' ? 'Bulk Upload Marketing Collateral' : 'Upload Marketing Asset'}
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {uploadMode === 'bulk' ? 'Upload up to 50 brochure/catalog files in one batch' : 'Upload single brochure or catalog to a target folder'}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setIsUploadOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {/* Mode Selector */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 16, borderBottom: '1px solid var(--border-subtle)', paddingBottom: 12 }}>
              <button
                type="button"
                className={`btn btn-sm ${uploadMode === 'single' ? 'btn-solid' : 'btn-ghost'}`}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                onClick={() => setUploadMode('single')}
              >
                <Upload size={13} /> Single File Upload
              </button>
              <button
                type="button"
                className={`btn btn-sm ${uploadMode === 'bulk' ? 'btn-solid' : 'btn-ghost'}`}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                onClick={() => setUploadMode('bulk')}
              >
                <Files size={13} /> Bulk Upload (up to 50)
              </button>
            </div>

            <form onSubmit={handleUploadSubmit}>
              {/* Asset Type */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Asset Type</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                  {[
                    { id: 'BROCHURE', label: 'Brochure' },
                    { id: 'CATALOG', label: 'Catalog' },
                    { id: 'STANDY', label: 'Standie' },
                    { id: 'VIDEO', label: 'Video' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`btn btn-sm ${uploadType === opt.id ? 'btn-solid' : 'btn-ghost'}`}
                      onClick={() => setUploadType(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Folder */}
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  <span>Target Folder Name</span>
                  <span style={{ fontSize: 11, color: 'var(--brand-primary, #2563eb)' }}>Select or create new</span>
                </label>
                <input
                  type="text"
                  list="asset-folders-list"
                  className="input"
                  placeholder="e.g. Enterprise 2026 or ERP Integrations"
                  value={uploadFolder}
                  onChange={e => setUploadFolder(e.target.value)}
                  required
                />
                <datalist id="asset-folders-list">
                  {folders.map(f => <option key={f} value={f} />)}
                </datalist>

                {/* Quick Folder Chips */}
                {folders.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    {folders.slice(0, 5).map(f => (
                      <button
                        key={f}
                        type="button"
                        className="btn btn-xs btn-ghost"
                        style={{
                          fontSize: 10.5, padding: '2px 8px', borderRadius: 12,
                          background: uploadFolder === f ? 'rgba(37, 99, 235, 0.12)' : 'var(--bg-hover)',
                          borderColor: uploadFolder === f ? 'var(--brand-primary, #2563eb)' : 'var(--border-subtle)',
                        }}
                        onClick={() => setUploadFolder(f)}
                      >
                        📁 {f}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* SINGLE FILE UPLOADER */}
              {uploadMode === 'single' && (
                <div style={{ marginBottom: 18 }}>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Select Asset File (Max 20 MiB)</label>
                  <div
                    style={{
                      padding: '24px 16px', borderRadius: 8, border: '2px dashed var(--border-default)',
                      background: 'var(--bg-hover)', textAlign: 'center', cursor: 'pointer',
                    }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={24} color="var(--text-muted)" style={{ margin: '0 auto 8px' }} />
                    {uploadFile ? (
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{uploadFile.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{(uploadFile.size / (1024 * 1024)).toFixed(2)} MB</div>
                      </div>
                    ) : (
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        Click to choose PDF, image, standie artwork, or video file
                      </div>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.mp4,.zip"
                      style={{ display: 'none' }}
                      onChange={e => setUploadFile(e.target.files?.[0] || null)}
                    />
                  </div>
                </div>
              )}

              {/* BULK FILE UPLOADER (Up to 50 files) */}
              {uploadMode === 'bulk' && (
                <div style={{ marginBottom: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Select Multiple Files (Up to 50 files)</label>
                    {bulkFiles.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        style={{ color: '#dc2626', fontSize: 11 }}
                        onClick={() => setBulkFiles([])}
                      >
                        Clear All ({bulkFiles.length})
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      padding: '20px 16px', borderRadius: 8, border: '2px dashed var(--border-default)',
                      background: 'var(--bg-hover)', textAlign: 'center', cursor: 'pointer', marginBottom: 10,
                    }}
                    onClick={() => bulkFileInputRef.current?.click()}
                  >
                    <Files size={24} color="#4f46e5" style={{ margin: '0 auto 8px' }} />
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Click to select multiple collateral files</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      Hold Ctrl / Shift to pick up to 50 files (PDF, images, etc.)
                    </div>
                    <input
                      ref={bulkFileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.mp4,.zip"
                      style={{ display: 'none' }}
                      onChange={e => {
                        const selected = Array.from(e.target.files || []);
                        if (selected.length + bulkFiles.length > 50) {
                          showNotice('Maximum 50 files allowed per bulk upload batch.', true);
                        }
                        const combined = [...bulkFiles, ...selected].slice(0, 50);
                        setBulkFiles(combined);
                      }}
                    />
                  </div>

                  {/* Bulk files preview list */}
                  {bulkFiles.length > 0 && (
                    <div style={{
                      maxHeight: 140, overflowY: 'auto', borderRadius: 8, background: 'var(--bg-surface, #f8fafc)',
                      border: '1px solid var(--border-subtle)', padding: '8px 10px', fontSize: 11.5,
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 6, color: 'var(--text-secondary)' }}>
                        <span>Selected Files ({bulkFiles.length})</span>
                        <span>Total: {(bulkFiles.reduce((s, f) => s + f.size, 0) / (1024 * 1024)).toFixed(2)} MB</span>
                      </div>
                      {bulkFiles.map((file, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            padding: '4px 0', borderBottom: idx < bulkFiles.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 360 }}>
                            {idx + 1}. {file.name}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                            <span style={{ color: 'var(--text-muted)' }}>{(file.size / 1024).toFixed(0)} KB</span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              style={{ padding: '0 4px', color: '#dc2626' }}
                              onClick={() => setBulkFiles(prev => prev.filter((_, i) => i !== idx))}
                              title="Remove file"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsUploadOpen(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-solid btn-sm"
                  style={{ background: uploadMode === 'bulk' ? '#4f46e5' : 'var(--brand-primary, #2563eb)', color: '#fff' }}
                  disabled={isUploading || (uploadMode === 'single' ? !uploadFile : !bulkFiles.length)}
                >
                  {isUploading
                    ? (uploadMode === 'bulk' ? `Uploading ${bulkFiles.length} files...` : 'Uploading...')
                    : (uploadMode === 'bulk' ? `Upload All (${bulkFiles.length}) to "${uploadFolder || 'General'}"` : `Upload to "${uploadFolder || 'General'}"`)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
