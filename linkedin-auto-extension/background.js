const ALARM_NEXT_DM = 'o2i_next_dm';
const ALARM_REPLY_SYNC = 'o2i_reply_sync';
const ALARM_BLOG_POST = 'o2i_blog_post';

let isPostingBlog = false;

const getState = () => chrome.storage.local.get([
  'token',
  'backendUrl',
  'running',
  'activeCampaignId',
  'lastStatus',
  'lastRunAt',
  'lastRepliesSync',
  'lastBlogStatus',
]);

const setState = (patch) => chrome.storage.local.set(patch);

async function apiFetch(path, options = {}) {
  const st = await getState();
  if (!st.token || !st.backendUrl) {
    throw new Error('Open your O2i website and sign in first so the extension links automatically.');
  }
  const url = `${st.backendUrl.replace(/\/+$/, '')}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${st.token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      msg = j.message || j.error || j.detail || msg;
    } catch {}
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchCoverAsDataUrl(coverUrl) {
  if (!coverUrl || !coverUrl.startsWith('http')) return '';
  try {
    const res = await fetch(coverUrl, { cache: 'no-store' });
    if (!res.ok) return '';
    const blob = await res.blob();
    if (!blob || blob.size === 0 || blob.size > 8 * 1024 * 1024) return '';
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

async function waitForTabSettled(tabId, timeoutMs = 25000) {
  const start = Date.now();
  let stableCount = 0;
  while (Date.now() - start < timeoutMs) {
    let tab;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch {
      throw new Error('LinkedIn tab was closed');
    }
    if (tab && tab.status === 'complete' && tab.url && !tab.url.startsWith('about:')) {
      stableCount++;
      if (stableCount >= 3) {
        return tab;
      }
    } else {
      stableCount = 0;
    }
    await sleepMs(600);
  }
  return chrome.tabs.get(tabId);
}

async function runWorkerInTab(tabId, fn, args, workerFiles = ['linkedin-worker.js']) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: workerFiles,
  });
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: fn,
    args,
  });
  return results?.[0]?.result || { success: false, errorMessage: 'Browser tab returned empty response.' };
}

async function openTabAndRun(url, runnerFn, runnerArgs = [], activeTab = false, workerFiles = ['linkedin-worker.js']) {
  const tab = await chrome.tabs.create({ url, active: activeTab });
  try {
    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const settled = await waitForTabSettled(tab.id, 25000);
        // If clicking Message navigated to /messaging/, complete the DM there
        if (attempt > 1 && settled?.url?.includes('linkedin.com/messaging') && runnerArgs?.[0]?.activeStep) {
          return await runWorkerInTab(
            tab.id,
            (payload) => window.__o2iCompleteComposeMessage(payload),
            [runnerArgs[0]],
            workerFiles
          );
        }
        return await runWorkerInTab(tab.id, runnerFn, runnerArgs, workerFiles);
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || '');
        const isFrameNav = msg.includes('Frame with ID 0') || msg.includes('frame') || msg.includes('navigat') || msg.includes('Cannot access');
        if (!isFrameNav || attempt === 3) {
          return { success: false, errorMessage: `Extension tab error: ${msg || 'Unknown error'}` };
        }
        await sleepMs(1800);
      }
    }
    return { success: false, errorMessage: `Extension tab error: ${lastErr?.message || 'Unknown error'}` };
  } finally {
    try { await chrome.tabs.remove(tab.id); } catch {}
  }
}

async function processNextJob() {
  const st = await getState();
  if (!st.running) return;

  try {
    const q = st.activeCampaignId ? `?campaignId=${encodeURIComponent(st.activeCampaignId)}` : '';
    const job = await apiFetch(`/api/marketing/linkedin/extension/next-job${q}`, { method: 'GET' });

    if (!job || !job.hasJob) {
      const reason = job?.reason || 'NO_ACTIVE_CAMPAIGN';
      const statusText = reason === 'DAILY_LIMIT_REACHED'
        ? `Paused: Daily limit reached (${job.sentToday}/${job.dailyDmLimit})`
        : reason === 'CAMPAIGN_COMPLETED'
          ? 'Completed all queued leads!'
          : 'Idle — no queued auto campaign (click Re-Queue or Upload CSV on website)';
      await setState({ running: false, lastStatus: statusText, lastRunAt: new Date().toISOString() });
      chrome.alarms.clear(ALARM_NEXT_DM);
      return;
    }

    let targetUrl = (job.linkedinUrl || '').trim();
    let resolvedUrl = '';
    if (targetUrl && !targetUrl.startsWith('http')) {
      targetUrl = `https://${targetUrl}`;
    }

    // If lead has no LinkedIn URL yet, search LinkedIn People first
    if (!targetUrl) {
      const kw = encodeURIComponent(`${job.leadName || ''} ${job.company || ''}`.trim());
      const searchUrl = `https://www.linkedin.com/search/results/people/?keywords=${kw}`;
      const found = await openTabAndRun(
        searchUrl,
        (name) => window.__o2iFindProfileUrl(name),
        [job.leadName || ''],
        true
      );
      if (found?.url) {
        targetUrl = found.url;
        resolvedUrl = found.url;
      } else {
        await apiFetch(`/api/marketing/linkedin/messages/${encodeURIComponent(job.messageId)}/extension-result`, {
          method: 'POST',
          body: JSON.stringify({
            success: false,
            step: job.activeStep,
            errorMessage: found?.error || 'Missing LinkedIn URL and search found no exact match.',
          }),
        });
        scheduleNextAlarm(12);
        return;
      }
    }

    await setState({ lastStatus: `Sending to ${job.leadName}...`, lastRunAt: new Date().toISOString() });

    const outcome = await openTabAndRun(
      targetUrl,
      (payload) => window.__o2iSendLinkedIn(payload),
      [job],
      true
    );

    const ok = Boolean(outcome?.success);
    const errMsg = ok
      ? ''
      : (outcome?.errorMessage && String(outcome.errorMessage).trim()) || 'Unknown LinkedIn automation error';
    await apiFetch(`/api/marketing/linkedin/messages/${encodeURIComponent(job.messageId)}/extension-result`, {
      method: 'POST',
      body: JSON.stringify({
        success: ok,
        step: outcome?.step || job.activeStep,
        resolvedLinkedinUrl: resolvedUrl,
        errorMessage: errMsg,
      }),
    });

    const minS = Number(job.minDelaySec) || 45;
    const maxS = Number(job.maxDelaySec) || 90;
    const delaySec = Math.floor(minS + Math.random() * Math.max(5, maxS - minS));

    await setState({
      lastStatus: ok
        ? `Sent to ${job.leadName}. Next DM in ${delaySec}s...`
        : `Skipped/Failed ${job.leadName}: ${errMsg}. Next in ${delaySec}s...`,
      lastRunAt: new Date().toISOString(),
    });
    scheduleNextAlarm(delaySec);
  } catch (err) {
    await setState({
      running: false,
      lastStatus: `Stopped: ${err.message}`,
      lastRunAt: new Date().toISOString(),
    });
    chrome.alarms.clear(ALARM_NEXT_DM);
  }
}

function scheduleNextAlarm(delaySeconds) {
  const delayInMinutes = Math.max(0.2, delaySeconds / 60);
  chrome.alarms.create(ALARM_NEXT_DM, { delayInMinutes });
}

async function runReplySync(isManual = false) {
  const st = await getState();
  if (!st.token || !st.backendUrl) {
    return { ok: false, error: 'Not linked to O2i website yet.' };
  }
  try {
    const scraped = await openTabAndRun(
      'https://www.linkedin.com/messaging/',
      () => window.__o2iScrapeReplies(),
      [],
      Boolean(isManual)
    );
    if (!scraped || !scraped.ok) {
      return { ok: false, error: scraped?.error || 'Could not read LinkedIn inbox' };
    }
    const resp = await apiFetch('/api/marketing/linkedin/extension/sync-replies', {
      method: 'POST',
      body: JSON.stringify({ replies: scraped.replies || [] }),
    });
    const summary = `Synced ${resp?.syncedCount || 0} new replies (checked ${resp?.checkedCount || 0} threads)`;
    await setState({ lastRepliesSync: `${summary} at ${new Date().toLocaleTimeString()}` });
    return { ok: true, ...(resp || {}), summary };
  } catch (err) {
    return { ok: false, error: err.message || 'Reply sync failed' };
  }
}

async function processBlogAutoPostQueue(manual = false) {
  if (isPostingBlog) {
    return { ok: false, error: 'Blog auto-poster is already running.' };
  }
  const st = await getState();
  if (!st.token || !st.backendUrl) {
    return { ok: false, error: 'Open your O2i website and sign in first.' };
  }

  isPostingBlog = true;
  let postedCount = 0;
  let lastMsg = '';
  try {
    for (let round = 0; round < 4; round++) {
      const job = await apiFetch('/api/marketing/blogs/extension/next-post', { method: 'GET' });
      if (!job || !job.hasJob) {
        if (round === 0 && manual) {
          lastMsg = 'No LinkedIn/Reddit blog posts queued right now.';
          await setState({ lastBlogStatus: lastMsg });
        }
        break;
      }

      const channel = (job.channel || 'LINKEDIN').toUpperCase();
      await setState({ lastBlogStatus: `Posting "${(job.title || '').slice(0, 32)}" to ${channel}...` });
      const coverDataUrl = channel === 'LINKEDIN' && job.coverImageUrl
        ? await fetchCoverAsDataUrl(job.coverImageUrl)
        : '';

      let result;
      if (channel === 'REDDIT') {
        result = await openTabAndRun(
          'https://old.reddit.com/submit?selftext=true',
          (payload) => window.__o2iPostReddit(payload),
          [{ title: job.redditTitle || job.title, text: job.text || '', subreddit: job.subreddit || '', coverImageUrl: job.coverImageUrl || '' }],
          true,
          ['social-post-worker.js']
        );
      } else {
        result = await openTabAndRun(
          'https://www.linkedin.com/feed/?shareActive=true',
          (payload) => window.__o2iPostLinkedInFeed(payload),
          [{ text: job.text || '', coverDataUrl }],
          true,
          ['social-post-worker.js']
        );
      }

      const success = Boolean(result?.success);
      await apiFetch(`/api/marketing/blogs/posts/${job.postId}/extension-result`, {
        method: 'POST',
        body: JSON.stringify({
          channel,
          success,
          postUrl: result?.postUrl || '',
          errorMessage: result?.errorMessage || '',
        }),
      });

      if (success) {
        postedCount++;
        lastMsg = `Posted to ${channel} at ${new Date().toLocaleTimeString()}`;
        await setState({ lastBlogStatus: lastMsg });
        await sleepMs(3000);
      } else {
        lastMsg = `${channel} failed: ${result?.errorMessage || 'Unknown error'}`;
        await setState({ lastBlogStatus: lastMsg });
        break;
      }
    }

    return {
      ok: true,
      posted: postedCount,
      message: lastMsg || (postedCount > 0 ? `Posted ${postedCount} blog update(s).` : 'Blog queue is empty.'),
    };
  } catch (err) {
    const errMsg = err?.message || 'Blog auto-post failed';
    await setState({ lastBlogStatus: errMsg });
    return { ok: false, error: errMsg };
  } finally {
    isPostingBlog = false;
  }
}

const ensureAlarms = () => {
  chrome.alarms.create(ALARM_REPLY_SYNC, { periodInMinutes: 10 });
  chrome.alarms.create(ALARM_BLOG_POST, { periodInMinutes: 2 });
};

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarms();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarms();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NEXT_DM) {
    processNextJob();
  } else if (alarm.name === ALARM_REPLY_SYNC) {
    runReplySync();
  } else if (alarm.name === ALARM_BLOG_POST) {
    processBlogAutoPostQueue(false);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (msg.action === 'SET_CONTEXT') {
      const cur = await getState();
      const patch = { token: msg.token, backendUrl: msg.backendUrl };
      if (cur.lastBlogStatus && cur.lastBlogStatus.includes('401')) {
        patch.lastBlogStatus = 'Ready (token synced)';
      }
      await setState(patch);
      ensureAlarms();
      sendResponse({ ok: true });
      return;
    }
    if (msg.action === 'PING') {
      const cur = await getState();
      if (msg.token && msg.backendUrl) {
        const patch = { token: msg.token, backendUrl: msg.backendUrl };
        if (cur.lastBlogStatus && cur.lastBlogStatus.includes('401')) {
          patch.lastBlogStatus = 'Ready';
        }
        await setState(patch);
      }
      ensureAlarms();
      const st = await getState();
      sendResponse({
        ok: true,
        running: Boolean(st.running),
        activeCampaignId: st.activeCampaignId || null,
        lastStatus: st.lastStatus || 'Ready',
        lastBlogStatus: st.lastBlogStatus || '',
      });
      return;
    }
    if (msg.action === 'START_AUTO') {
      const patch = {
        running: true,
        lastStatus: 'Starting auto-sender...',
      };
      if (msg.token) patch.token = msg.token;
      if (msg.backendUrl) patch.backendUrl = msg.backendUrl;
      if (msg.campaignId !== undefined) patch.activeCampaignId = msg.campaignId;
      await setState(patch);
      processNextJob();
      sendResponse({ ok: true, running: true, activeCampaignId: patch.activeCampaignId, lastStatus: patch.lastStatus });
      return;
    }
    if (msg.action === 'PAUSE_AUTO') {
      chrome.alarms.clear(ALARM_NEXT_DM);
      await setState({ running: false, lastStatus: 'Paused by user' });
      sendResponse({ ok: true, running: false, lastStatus: 'Paused by user' });
      return;
    }
    if (msg.action === 'SYNC_REPLIES') {
      if (msg.token && msg.backendUrl) {
        await setState({ token: msg.token, backendUrl: msg.backendUrl });
      }
      const res = await runReplySync(Boolean(msg.manual));
      sendResponse(res);
      return;
    }
    if (msg.action === 'POST_BLOG_NOW') {
      if (msg.token && msg.backendUrl) {
        await setState({ token: msg.token, backendUrl: msg.backendUrl });
      }
      const res = await processBlogAutoPostQueue(true);
      sendResponse(res);
      return;
    }
  })();
  return true;
});
