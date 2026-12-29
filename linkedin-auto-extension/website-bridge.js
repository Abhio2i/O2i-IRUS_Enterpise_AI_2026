(() => {
  const getAuthContext = () => {
    try {
      const token = localStorage.getItem('agentic_access_token') || '';
      if (!token) return null;
      const override = localStorage.getItem('agentic_backend_url');
      let backendUrl = override && override.trim() ? override.trim() : '';
      if (!backendUrl) {
        const host = window.location.hostname;
        if (host && host !== 'localhost' && host !== '127.0.0.1') {
          backendUrl = `${window.location.protocol}//${host}:9095`;
        } else {
          backendUrl = 'http://127.0.0.1:9095';
        }
      }
      return { token, backendUrl: backendUrl.replace(/\/+$/, '') };
    } catch {
      return null;
    }
  };

  // Keep extension synced automatically whenever user is signed into O2i
  const syncAuthToExtension = () => {
    const ctx = getAuthContext();
    if (!ctx) return;
    chrome.runtime.sendMessage({ action: 'SET_CONTEXT', ...ctx }, () => {
      void chrome.runtime.lastError;
    });
  };

  syncAuthToExtension();

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') return;
    const msg = event.data;

    if (msg.type === 'O2I_EXT_PING') {
      const ctx = getAuthContext();
      chrome.runtime.sendMessage(
        { action: 'PING', ...(ctx || {}), token: msg.token || ctx?.token || '', backendUrl: msg.backendUrl || ctx?.backendUrl },
        (resp) => {
          if (chrome.runtime.lastError) return;
          window.postMessage({
            type: 'O2I_EXT_PONG',
            version: '1.0.9',
            running: Boolean(resp?.running),
            activeCampaignId: resp?.activeCampaignId || null,
            lastStatus: resp?.lastStatus || '',
            lastBlogStatus: resp?.lastBlogStatus || '',
          }, '*');
        }
      );
    }

    if (msg.type === 'O2I_EXT_START_AUTO') {
      const ctx = getAuthContext();
      chrome.runtime.sendMessage(
        {
          action: 'START_AUTO',
          token: msg.token || ctx?.token || '',
          backendUrl: msg.backendUrl || ctx?.backendUrl || '',
          campaignId: msg.campaignId || null,
        },
        (resp) => {
          if (chrome.runtime.lastError) return;
          window.postMessage({
            type: 'O2I_EXT_STATUS',
            running: Boolean(resp?.running),
            activeCampaignId: resp?.activeCampaignId || null,
            lastStatus: resp?.lastStatus || 'Auto runner started',
          }, '*');
        }
      );
    }

    if (msg.type === 'O2I_EXT_PAUSE_AUTO') {
      chrome.runtime.sendMessage({ action: 'PAUSE_AUTO' }, (resp) => {
        if (chrome.runtime.lastError) return;
        window.postMessage({
          type: 'O2I_EXT_STATUS',
          running: false,
          lastStatus: resp?.lastStatus || 'Paused',
        }, '*');
      });
    }

    if (msg.type === 'O2I_EXT_SYNC_REPLIES') {
      const ctx = getAuthContext();
      chrome.runtime.sendMessage(
        {
          action: 'SYNC_REPLIES',
          manual: true,
          token: msg.token || ctx?.token || '',
          backendUrl: msg.backendUrl || ctx?.backendUrl || '',
        },
        (resp) => {
          if (chrome.runtime.lastError) {
            window.postMessage({ type: 'O2I_EXT_REPLIES_DONE', ok: false, error: chrome.runtime.lastError.message }, '*');
            return;
          }
          window.postMessage({ type: 'O2I_EXT_REPLIES_DONE', ...(resp || { ok: false }) }, '*');
        }
      );
    }

    if (msg.type === 'O2I_EXT_POST_BLOGS') {
      const ctx = getAuthContext();
      chrome.runtime.sendMessage(
        {
          action: 'POST_BLOG_NOW',
          token: msg.token || ctx?.token || '',
          backendUrl: msg.backendUrl || ctx?.backendUrl || '',
        },
        (resp) => {
          if (chrome.runtime.lastError) {
            window.postMessage({ type: 'O2I_EXT_BLOGS_DONE', ok: false, error: chrome.runtime.lastError.message }, '*');
            return;
          }
          window.postMessage({ type: 'O2I_EXT_BLOGS_DONE', ...(resp || { ok: false }) }, '*');
        }
      );
    }
  });
})();
