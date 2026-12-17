const render = async () => {
  const st = await chrome.storage.local.get([
    'backendUrl',
    'token',
    'running',
    'lastStatus',
    'lastRepliesSync',
    'lastBlogStatus',
  ]);
  document.getElementById('site').textContent = st.token ? (st.backendUrl || 'Linked') : 'Not linked — open website & sign in';
  document.getElementById('state').textContent = st.running ? 'RUNNING' : 'IDLE';
  document.getElementById('status').textContent = st.lastStatus || 'Ready';
  document.getElementById('replyInfo').textContent = st.lastRepliesSync || '';
  document.getElementById('blogInfo').textContent = st.lastBlogStatus || '';
};

chrome.storage.onChanged.addListener(() => {
  render();
});

document.getElementById('startBtn').addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'START_AUTO' }, () => setTimeout(render, 300));
});

document.getElementById('pauseBtn').addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'PAUSE_AUTO' }, render);
});

document.getElementById('syncBtn').addEventListener('click', () => {
  document.getElementById('replyInfo').textContent = 'Scanning LinkedIn inbox...';
  chrome.runtime.sendMessage({ action: 'SYNC_REPLIES', manual: true }, (res) => {
    document.getElementById('replyInfo').textContent = res?.ok ? res.summary : (res?.error || 'Sync failed');
    render();
  });
});

document.getElementById('blogBtn').addEventListener('click', () => {
  document.getElementById('blogInfo').textContent = 'Checking queued LinkedIn/Reddit blogs...';
  chrome.runtime.sendMessage({ action: 'POST_BLOG_NOW' }, (res) => {
    document.getElementById('blogInfo').textContent = res?.message || res?.error || 'Done';
    render();
  });
});

render();

