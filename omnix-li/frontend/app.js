// Omnix LI — Dashboard App

const API = '';

// ── State ─────────────────────────────────────────────────────────────────────
let currentDraftId       = null;
let currentDraftStatus   = null;
let currentDraftPlatform = 'linkedin';
let currentThreadTweets  = null; // array of tweet strings for thread drafts
let currentCharLimit     = 3000;
let options              = { pillars: [], formats: [] };

const PLATFORM_LABELS = { linkedin: '🔗 LinkedIn', twitter: '🐦 Twitter/X', instagram: '📸 Instagram' };
const CHAR_LIMITS     = { linkedin: 3000, twitter: 280, instagram: 2200 };

// Per-view sort + mode state
const viewStates = {
  all:      { mode: 'list', sort: { col: 'created_at', dir: 'desc' } },
  drafts:   { mode: 'list', sort: { col: 'created_at', dir: 'desc' } },
  approved: { mode: 'list', sort: { col: 'created_at', dir: 'desc' } },
  posted:   { mode: 'list', sort: { col: 'posted_at',  dir: 'desc' } },
};

// ── Helpers ───────────────────────────────────────────────────────────────────
async function api(path, method = 'GET', body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

function toast(msg, duration = 3000) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), duration);
}

function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr)) / 1000;
  if (diff < 60)    return 'just now';
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function pillarLabel(key) {
  const p = options.pillars.find(p => p.key === key);
  return p ? p.label : key;
}

function formatLabel(key) {
  const f = options.formats.find(f => f.key === key);
  return f ? f.label : key;
}

function categoryIcon(cat) {
  return { voice_ai: '🎙️', sales_ai: '💼', insurtech: '🏢', ai_agents: '🤖', fintech: '💰' }[cat] || '📰';
}

function escapeHtml(str = '') {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function platformBadge(platform) {
  const map = { linkedin: '🔗 LI', twitter: '🐦 X', instagram: '📸 IG' };
  const cls = { linkedin: 'badge-linkedin', twitter: 'badge-twitter', instagram: 'badge-instagram' };
  return `<span class="card-platform-badge ${cls[platform] || ''}">${map[platform] || platform}</span>`;
}

// ── Views ─────────────────────────────────────────────────────────────────────
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`view-${name}`).classList.add('active');
  document.querySelector(`[data-view="${name}"]`).classList.add('active');

  if (name === 'all')      loadAllPosts();
  if (name === 'drafts')   loadDrafts();
  if (name === 'approved') loadApproved();
  if (name === 'posted')   loadPosted();
  if (name === 'news')     loadNews();
}

// ── Stats ─────────────────────────────────────────────────────────────────────
async function loadStats() {
  try {
    const stats = await api('/api/drafts/stats');
    document.getElementById('stat-pending').textContent  = stats.drafts.pending;
    document.getElementById('stat-approved').textContent = stats.drafts.approved;
    document.getElementById('stat-posted').textContent   = stats.drafts.posted;

    const badge = document.getElementById('pending-badge');
    badge.textContent = stats.drafts.pending;
    badge.style.display = +stats.drafts.pending > 0 ? '' : 'none';
  } catch {}
}

// ── Shared list builder ───────────────────────────────────────────────────────
function buildListView(drafts, sortState, onSort) {
  const cols = [
    { key: 'id',           label: '#',        sortable: true  },
    { key: 'platform',     label: 'Platform', sortable: true  },
    { key: 'profile_type', label: 'Profile',  sortable: true  },
    { key: 'pillar',       label: 'Pillar',   sortable: true  },
    { key: 'format',       label: 'Format',   sortable: false },
    { key: 'status',       label: 'Status',   sortable: true  },
    { key: 'created_at',   label: 'Created',  sortable: true  },
    { key: 'posted_at',    label: 'Posted',   sortable: true  },
    { key: 'content',      label: 'Preview',  sortable: false },
  ];

  const table = document.createElement('table');
  table.className = 'post-list';

  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  cols.forEach(col => {
    const th = document.createElement('th');
    th.className = `col-${col.key.replace('_','-')}`;
    const isSorted = sortState.col === col.key;
    th.innerHTML = col.label + (col.sortable
      ? `<span class="sort-icon">${isSorted ? (sortState.dir === 'asc' ? '▲' : '▼') : '⇅'}</span>`
      : '');
    if (isSorted) th.classList.add('sorted');
    if (col.sortable) th.addEventListener('click', () => onSort(col.key));
    hr.appendChild(th);
  });
  thead.appendChild(hr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  drafts.forEach(d => {
    const tr = document.createElement('tr');
    tr.addEventListener('click', () => openDraftModal(d));

    const profileClass = d.profile_type === 'personal' ? 'badge-personal' : 'badge-company';
    const profileLabel = d.profile_type === 'personal' ? '👤 Personal' : '🏢 Company';

    tr.innerHTML = `
      <td class="col-id">#${d.id}</td>
      <td class="col-platform">${platformBadge(d.platform)}</td>
      <td class="col-profile"><span class="card-profile-badge ${profileClass}">${profileLabel}</span></td>
      <td class="col-pillar">${escapeHtml(pillarLabel(d.pillar))}</td>
      <td class="col-format">${escapeHtml(formatLabel(d.format))}</td>
      <td class="col-status"><span class="status-pill status-${d.status}">${d.status}</span></td>
      <td class="col-date">
        <div class="date-cell">
          <span class="date-full">${formatDate(d.created_at)}</span>
          <span class="date-rel">${timeAgo(d.created_at)}</span>
        </div>
      </td>
      <td class="col-date">
        <div class="date-cell">
          ${d.posted_at
            ? `<span class="date-full">${formatDate(d.posted_at)}</span><span class="date-rel">${timeAgo(d.posted_at)}</span>`
            : '<span class="date-rel">—</span>'}
        </div>
      </td>
      <td class="col-preview"><div class="preview-text">${escapeHtml(d.content)}</div></td>
    `;
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  return table;
}

// ── Draft Card (grid view) ────────────────────────────────────────────────────
function buildDraftCard(d, showCopy = false) {
  const profileClass = d.profile_type === 'personal' ? 'badge-personal' : 'badge-company';
  const profileLabel = d.profile_type === 'personal' ? '👤 Personal' : '🏢 Company';

  const card = document.createElement('div');
  card.className = 'card';
  card.dataset.id = d.id;
  card.innerHTML = `
    <div class="card-header">
      ${platformBadge(d.platform)}
      <span class="card-profile-badge ${profileClass}">${profileLabel}</span>
      <span class="card-pillar">${pillarLabel(d.pillar)}</span>
      <span class="card-id">#${d.id}</span>
    </div>
    <div class="card-preview">${escapeHtml(d.content)}</div>
    <div class="card-footer">
      <div class="date-cell">
        <span class="date-full">${formatDate(d.created_at)}</span>
        <span class="date-rel">${timeAgo(d.created_at)}</span>
      </div>
      <span class="card-format">${formatLabel(d.format)}</span>
      ${showCopy ? `<button class="card-copy-btn" data-copy="${d.id}">📋 Copy</button>` : ''}
    </div>
    ${d.posted_at ? `<div class="card-posted-badge">📤 Posted ${formatDate(d.posted_at)}</div>` : ''}
    <div style="margin-top:6px"><span class="status-pill status-${d.status}">${d.status}</span></div>
  `;

  card.addEventListener('click', (e) => {
    if (e.target.classList.contains('card-copy-btn')) {
      e.stopPropagation();
      copyDraftContent(d.content);
      return;
    }
    openDraftModal(d);
  });

  return card;
}

// ── Generic status view loader ────────────────────────────────────────────────
async function loadStatusView(viewName, status, { containerId, filterProfileId, filterPillarId }) {
  const state = viewStates[viewName];
  const container = document.getElementById(containerId);
  container.innerHTML = '<div class="loading">Loading...</div>';

  const profile = filterProfileId ? document.getElementById(filterProfileId)?.value : '';
  const pillar  = filterPillarId  ? document.getElementById(filterPillarId)?.value  : '';

  try {
    let url = `/api/drafts?limit=200&status=${status}`;
    if (profile) url += `&profile_type=${profile}`;
    const drafts = await api(url);
    const filtered = pillar ? drafts.filter(d => d.pillar === pillar) : drafts;

    filtered.sort((a, b) => {
      let av = a[state.sort.col] || '';
      let bv = b[state.sort.col] || '';
      if (['created_at','posted_at','approved_at'].includes(state.sort.col)) {
        av = new Date(av || 0); bv = new Date(bv || 0);
      }
      if (av < bv) return state.sort.dir === 'asc' ? -1 : 1;
      if (av > bv) return state.sort.dir === 'asc' ? 1 : -1;
      return 0;
    });

    container.innerHTML = '';
    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">No posts found.</div>';
      return;
    }

    if (state.mode === 'list') {
      container.appendChild(buildListView(filtered, state.sort, (col) => {
        if (state.sort.col === col) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
        else { state.sort.col = col; state.sort.dir = 'desc'; }
        loadStatusView(viewName, status, { containerId, filterProfileId, filterPillarId });
      }));
    } else {
      const grid = document.createElement('div');
      grid.className = 'card-grid';
      filtered.forEach(d => grid.appendChild(buildDraftCard(d, status === 'approved')));
      container.appendChild(grid);
    }
  } catch (err) {
    container.innerHTML = `<div class="loading">Error: ${err.message}</div>`;
  }
}

// ── View toggle helper ────────────────────────────────────────────────────────
function setupToggle(viewName, listBtnId, gridBtnId, reload) {
  document.getElementById(listBtnId).addEventListener('click', () => {
    viewStates[viewName].mode = 'list';
    document.getElementById(listBtnId).classList.add('active');
    document.getElementById(gridBtnId).classList.remove('active');
    reload();
  });
  document.getElementById(gridBtnId).addEventListener('click', () => {
    viewStates[viewName].mode = 'grid';
    document.getElementById(gridBtnId).classList.add('active');
    document.getElementById(listBtnId).classList.remove('active');
    reload();
  });
}

// ── View loaders ──────────────────────────────────────────────────────────────
async function loadAllPosts() {
  const state = viewStates.all;
  const container = document.getElementById('all-posts-container');
  container.innerHTML = '<div class="loading">Loading posts...</div>';

  const status   = document.getElementById('all-filter-status').value;
  const profile  = document.getElementById('all-filter-profile').value;
  const pillar   = document.getElementById('all-filter-pillar').value;
  const platform = document.getElementById('all-filter-platform').value;

  try {
    let url = '/api/drafts?limit=200';
    if (status)   url += `&status=${status}`;
    if (profile)  url += `&profile_type=${profile}`;
    if (platform) url += `&platform=${platform}`;
    const drafts = await api(url);
    const filtered = pillar ? drafts.filter(d => d.pillar === pillar) : drafts;

    filtered.sort((a, b) => {
      let av = a[state.sort.col] || '';
      let bv = b[state.sort.col] || '';
      if (['created_at','posted_at'].includes(state.sort.col)) {
        av = new Date(av || 0); bv = new Date(bv || 0);
      }
      if (av < bv) return state.sort.dir === 'asc' ? -1 : 1;
      if (av > bv) return state.sort.dir === 'asc' ? 1 : -1;
      return 0;
    });

    container.innerHTML = '';
    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">No posts found.</div>';
      return;
    }

    if (state.mode === 'list') {
      container.appendChild(buildListView(filtered, state.sort, (col) => {
        if (state.sort.col === col) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
        else { state.sort.col = col; state.sort.dir = 'desc'; }
        loadAllPosts();
      }));
    } else {
      const grid = document.createElement('div');
      grid.className = 'card-grid';
      filtered.forEach(d => grid.appendChild(buildDraftCard(d, d.status === 'approved')));
      container.appendChild(grid);
    }
  } catch (err) {
    container.innerHTML = `<div class="loading">Error: ${err.message}</div>`;
  }
}

function loadDrafts() {
  loadStatusView('drafts', 'pending', {
    containerId:     'drafts-container',
    filterProfileId: 'filter-profile',
    filterPillarId:  'filter-pillar',
  });
}

function loadApproved() {
  loadStatusView('approved', 'approved', {
    containerId:     'approved-container',
    filterProfileId: 'approved-filter-profile',
    filterPillarId:  'approved-filter-pillar',
  });
}

function loadPosted() {
  loadStatusView('posted', 'posted', {
    containerId:     'posted-container',
    filterProfileId: 'posted-filter-profile',
    filterPillarId:  'posted-filter-pillar',
  });
}

// ── Load News ─────────────────────────────────────────────────────────────────
async function loadNews() {
  const list = document.getElementById('news-list');
  list.innerHTML = '<div class="loading">Loading news...</div>';
  const cat    = document.getElementById('filter-news-category').value;
  const unused = document.getElementById('toggle-unused').checked;
  try {
    let url = '/api/news?limit=80';
    if (cat)    url += `&category=${cat}`;
    if (unused) url += '&unused=true';
    const items = await api(url);
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = '<div class="empty-state">No news items yet. Click "Fetch News Now" to ingest.</div>';
      return;
    }
    items.forEach(item => {
      const scoreClass = item.relevance_score >= 8 ? 'score-high' : item.relevance_score >= 6 ? 'score-mid' : 'score-low';
      const el = document.createElement('div');
      el.className = 'news-item';
      el.innerHTML = `
        <div class="news-score ${scoreClass}">${item.relevance_score}</div>
        <div class="news-body">
          <div class="news-title">
            <a href="${item.url}" target="_blank" rel="noopener">${escapeHtml(item.title)}</a>
          </div>
          <div class="news-meta">
            <span>${categoryIcon(item.category)} ${item.source_name}</span>
            <span>${formatDate(item.ingested_at)}</span>
            ${item.used_in_post ? '<span class="news-used">used</span>' : ''}
          </div>
        </div>
        <div class="news-actions">
          <button class="btn-use-news" data-news-id="${item.id}">✨ Use</button>
        </div>
      `;
      el.querySelector('.btn-use-news').addEventListener('click', () => {
        showView('generate');
        document.getElementById('gen-news-id').value = item.id;
        document.getElementById('gen-pillar').value = 'voice_ai_news';
        document.getElementById('gen-format').value = 'news_commentary';
        document.getElementById('gen-context').value = `Based on: ${item.title}`;
        toast(`News item #${item.id} pre-filled in Generate form`);
      });
      list.appendChild(el);
    });
  } catch (err) {
    list.innerHTML = `<div class="loading">Error: ${err.message}</div>`;
  }
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function openDraftModal(d) {
  currentDraftId       = d.id;
  currentDraftStatus   = d.status;
  currentDraftPlatform = d.platform || 'linkedin';
  currentThreadTweets  = d.thread_tweets ? [...d.thread_tweets] : null;
  currentCharLimit     = CHAR_LIMITS[currentDraftPlatform] || 3000;

  const profileClass = d.profile_type === 'personal' ? 'badge-personal' : 'badge-company';
  document.getElementById('modal-meta').innerHTML = `
    ${platformBadge(d.platform)}
    <span class="card-profile-badge ${profileClass}">${d.profile_type === 'personal' ? '👤 Personal' : '🏢 Company'}</span>
    <span class="card-pillar">${pillarLabel(d.pillar)}</span>
    <span>·</span>
    <span>${formatLabel(d.format)}</span>
    <span>·</span>
    <span class="status-pill status-${d.status}">${d.status}</span>
    <span>·</span>
    <span style="font-size:12px;color:var(--text-muted)">#${d.id}</span>
    <br/>
    <span style="font-size:12px;color:var(--text-muted)">Created: ${formatDate(d.created_at)}</span>
    ${d.posted_at ? `<span style="font-size:12px;color:var(--accent)"> · Posted: ${formatDate(d.posted_at)}</span>` : ''}
    ${d.news_title ? `<br/><span style="font-size:12px">📰 <a href="${d.news_url}" target="_blank" style="color:var(--accent)">${escapeHtml(d.news_title)}</a></span>` : ''}
  `;

  // Show thread viewer or single textarea
  const isThread = currentDraftPlatform === 'twitter' && currentThreadTweets && currentThreadTweets.length > 1;
  const textarea  = document.getElementById('modal-content');
  const threadWrap = document.getElementById('modal-thread-wrap');
  const contentWrap = textarea.closest('.modal-content-wrap');

  if (isThread) {
    contentWrap.style.display = 'none';
    threadWrap.style.display  = '';
    renderThreadEditor(currentThreadTweets);
  } else {
    contentWrap.style.display = '';
    threadWrap.style.display  = 'none';
    textarea.value = d.content;
    updateCharCount();
  }

  document.getElementById('modal-notes').value = '';
  document.getElementById('copy-hint').classList.remove('visible');

  const isPosted   = d.status === 'posted';
  const isApproved = d.status === 'approved';

  document.getElementById('btn-approve').style.display = isPosted ? 'none' : '';
  document.getElementById('btn-reject').style.display  = isPosted ? 'none' : '';
  document.getElementById('btn-regen').style.display   = isPosted ? 'none' : '';

  const postSection = document.getElementById('modal-post-section');
  postSection.style.display = (isApproved || isPosted) ? '' : 'none';

  // Platform-aware post section
  const canAutoPost = currentDraftPlatform === 'linkedin' || currentDraftPlatform === 'twitter';
  document.getElementById('btn-post-now').style.display    = (isPosted || !canAutoPost) ? 'none' : '';
  document.getElementById('btn-copy-ig').style.display     = (!isPosted && !canAutoPost) ? '' : 'none';
  document.getElementById('btn-schedule').style.display    = (isPosted || !canAutoPost) ? 'none' : '';
  document.getElementById('btn-mark-posted').style.display = isPosted ? 'none' : '';
  document.getElementById('modal-post-divider').textContent =
    `Post to ${PLATFORM_LABELS[currentDraftPlatform] || currentDraftPlatform}`;
  document.getElementById('post-result').textContent = '';
  document.getElementById('post-result').className   = 'post-result';

  if (!isPosted && canAutoPost) {
    const next = new Date(Date.now() + 3600000);
    next.setMinutes(0, 0, 0);
    document.getElementById('schedule-datetime').value = next.toISOString().slice(0, 16);
  }

  // Show posted URL for the correct platform
  if (isPosted) {
    const url = d.li_post_url || d.tw_post_url || null;
    if (url) {
      const label = currentDraftPlatform === 'twitter' ? 'View on Twitter →' : 'View on LinkedIn →';
      const result = document.getElementById('post-result');
      result.className = 'post-result success';
      result.innerHTML = `✅ Posted: <a href="${url}" target="_blank" style="color:var(--green)">${label}</a>`;
    }
  }

  document.getElementById('modal-overlay').classList.add('open');
  if (!isThread) textarea.focus();
}

function renderThreadEditor(tweets) {
  const container = document.getElementById('modal-thread-container');
  container.innerHTML = '';
  tweets.forEach((text, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'thread-tweet-wrap';

    const header = document.createElement('div');
    header.className = 'thread-tweet-label';
    header.textContent = `${i + 1} / ${tweets.length}`;

    const ta = document.createElement('textarea');
    ta.className = 'thread-tweet-textarea';
    ta.value = text;
    ta.maxLength = 280;

    const counter = document.createElement('div');
    counter.className = 'char-count';
    counter.textContent = `${text.length} / 260`;

    ta.addEventListener('input', () => {
      currentThreadTweets[i] = ta.value;
      counter.textContent = `${ta.value.length} / 260`;
      counter.classList.toggle('over', ta.value.length > 260);
    });

    wrap.appendChild(header);
    wrap.appendChild(ta);
    wrap.appendChild(counter);
    container.appendChild(wrap);
  });
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  currentDraftId       = null;
  currentDraftPlatform = 'linkedin';
  currentThreadTweets  = null;
}

function updateCharCount() {
  const ta    = document.getElementById('modal-content');
  const count = ta.value.length;
  const el    = document.getElementById('char-count');
  el.textContent = `${count} / ${currentCharLimit}`;
  el.classList.toggle('over', count > currentCharLimit);
}

async function copyDraftContent(content) {
  try {
    await navigator.clipboard.writeText(content);
    toast('📋 Copied! Open LinkedIn and paste.');
  } catch {
    toast('Copy failed — select text manually');
  }
}

// ── Actions ───────────────────────────────────────────────────────────────────
async function approveDraft() {
  if (!currentDraftId) return;
  try {
    const content = document.getElementById('modal-content').value;
    const body = { status: 'approved', content };
    if (currentThreadTweets) body.thread_tweets = currentThreadTweets;
    await api(`/api/drafts/${currentDraftId}`, 'PATCH', body);
    toast('✅ Approved! Post now or schedule below.');
    document.getElementById('btn-approve').style.display        = 'none';
    document.getElementById('modal-post-section').style.display = '';
    document.getElementById('btn-post-now').style.display       = '';
    document.getElementById('btn-schedule').style.display       = '';
    document.getElementById('btn-mark-posted').style.display    = '';
    currentDraftStatus = 'approved';
    loadStats();
    refreshCurrentView();
  } catch (err) { toast(`Error: ${err.message}`); }
}

async function rejectDraft() {
  if (!currentDraftId) return;
  try {
    await api(`/api/drafts/${currentDraftId}`, 'PATCH', { status: 'rejected' });
    toast('❌ Rejected');
    closeModal();
    loadStats();
    refreshCurrentView();
  } catch (err) { toast(`Error: ${err.message}`); }
}

async function regenDraft() {
  if (!currentDraftId) return;
  const notes = document.getElementById('modal-notes').value.trim();
  const btn = document.getElementById('btn-regen');
  btn.disabled = true;
  btn.textContent = '🔄 Regenerating...';
  try {
    await api(`/api/generate/regenerate/${currentDraftId}`, 'POST', {
      editorNotes: notes || 'Rewrite with a fresh angle and stronger hook.',
    });
    toast('🔄 Regenerating — check Telegram or refresh in a moment.');
    closeModal();
    setTimeout(refreshCurrentView, 5000);
  } catch (err) { toast(`Error: ${err.message}`); }
  finally {
    btn.disabled = false;
    btn.textContent = '🔄 Regenerate with Notes';
  }
}

async function markPosted() {
  if (!currentDraftId) return;
  try {
    await api(`/api/drafts/${currentDraftId}`, 'PATCH', { status: 'posted' });
    toast('📤 Marked as posted!');
    closeModal();
    loadStats();
    refreshCurrentView();
  } catch (err) { toast(`Error: ${err.message}`); }
}

async function copyModalContent() {
  const content = document.getElementById('modal-content').value;
  try {
    await navigator.clipboard.writeText(content);
    document.getElementById('copy-hint').classList.add('visible');
    toast('📋 Copied! Open LinkedIn and paste.');
  } catch {
    toast('Copy failed — select and copy manually');
  }
}

function refreshCurrentView() {
  const active = document.querySelector('.nav-btn.active')?.dataset?.view;
  if (active === 'all')      loadAllPosts();
  if (active === 'drafts')   loadDrafts();
  if (active === 'approved') loadApproved();
  if (active === 'posted')   loadPosted();
}

// ── Generate ──────────────────────────────────────────────────────────────────
function updateGenFormForPlatform(platform) {
  // Update pillar dropdown — only show pillars available for this platform
  const pillarEl = document.getElementById('gen-pillar');
  const currentPillar = pillarEl.value;
  pillarEl.innerHTML = '';
  options.pillars
    .filter(p => !p.platforms || p.platforms.includes(platform))
    .forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.key;
      opt.textContent = p.label;
      if (p.key === currentPillar) opt.selected = true;
      pillarEl.appendChild(opt);
    });

  // Update format dropdown — only show formats for this platform
  const formatEl = document.getElementById('gen-format');
  formatEl.innerHTML = '';
  options.formats
    .filter(f => (f.platform || 'linkedin') === platform)
    .forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.key;
      opt.textContent = f.label;
      formatEl.appendChild(opt);
    });
}

async function loadOptions() {
  options = await api('/api/generate/options');

  // Populate pillar filters in status views (all pillars)
  ['filter-pillar', 'all-filter-pillar', 'approved-filter-pillar', 'posted-filter-pillar'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    options.pillars.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.key;
      opt.textContent = p.label;
      el.appendChild(opt);
    });
  });

  // Generate form: initialize for default platform (linkedin)
  updateGenFormForPlatform('linkedin');
}

async function generateSingle() {
  const btn = document.getElementById('btn-generate-single');
  btn.disabled = true;
  btn.textContent = '✨ Generating...';
  try {
    const platform     = document.getElementById('gen-platform').value;
    const pillarKey    = document.getElementById('gen-pillar').value;
    const formatKey    = document.getElementById('gen-format').value;
    const profileType  = document.getElementById('gen-profile').value;
    const extraContext = document.getElementById('gen-context').value.trim();
    const newsItemId   = document.getElementById('gen-news-id').value;
    await api('/api/generate/single', 'POST', {
      platform, pillarKey, formatKey, profileType,
      extraContext: extraContext || undefined,
      newsItemId: newsItemId ? +newsItemId : undefined,
    });
    toast('✨ Generating — check Telegram or Pending tab in ~10s');
    setTimeout(() => { loadDrafts(); loadStats(); }, 12000);
  } catch (err) { toast(`Error: ${err.message}`); }
  finally {
    btn.disabled = false;
    btn.textContent = '✨ Generate Draft';
  }
}

async function generateBatch() {
  const btn = document.getElementById('btn-generate-all');
  btn.disabled = true;
  btn.textContent = '🔄 Generating...';
  try {
    await api('/api/generate/batch', 'POST');
    toast('🔄 Batch started — drafts will appear shortly');
    setTimeout(() => { loadDrafts(); loadStats(); }, 15000);
  } catch (err) { toast(`Error: ${err.message}`); }
  finally {
    setTimeout(() => { btn.disabled = false; btn.textContent = '🔄 Generate Today\'s Batch'; }, 30000);
  }
}

async function fetchNews() {
  const btn = document.getElementById('btn-ingest-news');
  btn.disabled = true;
  btn.textContent = '📡 Fetching...';
  try {
    await api('/api/news/ingest', 'POST');
    toast('📡 News fetch started — check News tab in ~30s');
    setTimeout(() => {
      if (document.getElementById('view-news').classList.contains('active')) loadNews();
    }, 30000);
  } catch (err) { toast(`Error: ${err.message}`); }
  finally {
    setTimeout(() => { btn.disabled = false; btn.textContent = '📡 Fetch News Now'; }, 10000);
  }
}

// ── Instagram copy caption ────────────────────────────────────────────────────
async function copyIgCaption() {
  const content = document.getElementById('modal-content').value;
  try {
    await navigator.clipboard.writeText(content);
    document.getElementById('copy-hint').classList.add('visible');
    toast('📸 Caption copied! Open Instagram → New Post → paste caption.');
  } catch {
    toast('Copy failed — select and copy manually');
  }
}

// ── LinkedIn account status ───────────────────────────────────────────────────
let liAccounts = [];

async function loadLinkedInStatus() {
  try {
    liAccounts = await api('/api/linkedin/status');
  } catch {
    liAccounts = [];
  }

  ['aram', 'aidin', 'company'].forEach(account => {
    const token = liAccounts.find(a => a.account === account);
    const dot   = document.getElementById(`li-dot-${account}`);
    const btn   = document.getElementById(`li-btn-${account}`);
    const row   = document.getElementById(`li-acc-${account}`);

    const existing = row.querySelector('.li-acc-expiry');
    if (existing) existing.remove();

    if (token && !token.is_expired) {
      dot.className   = `li-acc-dot ${token.expires_in_days <= 7 ? 'expiring' : 'connected'}`;
      btn.textContent = 'Disconnect';
      btn.className   = 'li-acc-btn disconnect-btn';
      btn.onclick     = () => disconnectLinkedIn(account);

      const expiry = document.createElement('div');
      expiry.className   = 'li-acc-expiry';
      expiry.textContent = token.expires_in_days <= 7
        ? `⚠️ Expires in ${token.expires_in_days}d`
        : `✓ ${token.person_name || account} · ${token.expires_in_days}d left`;
      row.appendChild(expiry);
    } else {
      dot.className   = 'li-acc-dot disconnected';
      btn.textContent = 'Connect';
      btn.className   = 'li-acc-btn';
      btn.onclick     = () => connectLinkedIn(account);
    }
  });
}

// ── Twitter account status ────────────────────────────────────────────────────
let twAccounts = [];

async function loadTwitterStatus() {
  try {
    twAccounts = await api('/api/twitter/status');
  } catch {
    twAccounts = [];
  }

  ['aram', 'aidin'].forEach(account => {
    const token = twAccounts.find(a => a.account === account);
    const dot   = document.getElementById(`tw-dot-${account}`);
    const btn   = document.getElementById(`tw-btn-${account}`);
    const row   = document.getElementById(`tw-acc-${account}`);
    if (!dot || !btn || !row) return;

    const existing = row.querySelector('.li-acc-expiry');
    if (existing) existing.remove();

    if (token && !token.is_expired) {
      dot.className   = `li-acc-dot ${token.expires_in_days !== null && token.expires_in_days <= 7 ? 'expiring' : 'connected'}`;
      btn.textContent = 'Disconnect';
      btn.className   = 'li-acc-btn disconnect-btn';
      btn.onclick     = () => disconnectTwitter(account);

      const expiry = document.createElement('div');
      expiry.className   = 'li-acc-expiry';
      expiry.textContent = token.expires_in_days !== null && token.expires_in_days <= 7
        ? `⚠️ Expires in ${token.expires_in_days}d`
        : `✓ @${token.username || account}${token.expires_in_days !== null ? ` · ${token.expires_in_days}d` : ''}`;
      row.appendChild(expiry);
    } else {
      dot.className   = 'li-acc-dot disconnected';
      btn.textContent = 'Connect';
      btn.className   = 'li-acc-btn';
      btn.onclick     = () => connectTwitter(account);
    }
  });
}

function connectTwitter(account) {
  const win = window.open(`/api/twitter/auth?account=${account}`, '_blank', 'width=600,height=700');
  const poll = setInterval(async () => {
    if (win && win.closed) {
      clearInterval(poll);
      await loadTwitterStatus();
      toast(`✅ Twitter account "${account}" connected`);
    }
  }, 1000);
}

async function disconnectTwitter(account) {
  if (!confirm(`Disconnect Twitter account "${account}"?`)) return;
  try {
    await api(`/api/twitter/disconnect/${account}`, 'DELETE');
    toast(`Disconnected ${account}`);
    await loadTwitterStatus();
  } catch (err) { toast(`Error: ${err.message}`); }
}

function connectLinkedIn(account) {
  const win = window.open(`/api/linkedin/auth?account=${account}`, '_blank', 'width=600,height=700');
  const poll = setInterval(async () => {
    if (win && win.closed) {
      clearInterval(poll);
      await loadLinkedInStatus();
      toast(`✅ LinkedIn account "${account}" connected`);
    }
  }, 1000);
}

async function disconnectLinkedIn(account) {
  if (!confirm(`Disconnect LinkedIn account "${account}"?`)) return;
  try {
    await api(`/api/linkedin/disconnect/${account}`, 'DELETE');
    toast(`Disconnected ${account}`);
    await loadLinkedInStatus();
  } catch (err) { toast(`Error: ${err.message}`); }
}

// ── LinkedIn post now ─────────────────────────────────────────────────────────
async function postNow() {
  if (!currentDraftId) return;
  const btn    = document.getElementById('btn-post-now');
  const result = document.getElementById('post-result');
  btn.disabled    = true;
  btn.textContent = '🚀 Posting...';
  result.className   = 'post-result';
  result.textContent = '';
  try {
    const endpoint = currentDraftPlatform === 'twitter'
      ? `/api/twitter/post/${currentDraftId}`
      : `/api/linkedin/post/${currentDraftId}`;
    const data = await api(endpoint, 'POST');
    const viewLabel = currentDraftPlatform === 'twitter' ? 'View on Twitter →' : 'View on LinkedIn →';
    result.className = 'post-result success';
    result.innerHTML = data.postUrl
      ? `✅ Posted! <a href="${data.postUrl}" target="_blank" style="color:var(--green)">${viewLabel}</a>`
      : '✅ Posted successfully!';
    currentDraftStatus = 'posted';
    document.getElementById('btn-approve').style.display  = 'none';
    document.getElementById('btn-reject').style.display   = 'none';
    document.getElementById('btn-regen').style.display    = 'none';
    btn.style.display = 'none';
    document.getElementById('btn-schedule').style.display = 'none';
    loadStats();
    refreshCurrentView();
  } catch (err) {
    result.className   = 'post-result error';
    result.textContent = `❌ ${err.message}`;
  } finally {
    btn.disabled    = false;
    btn.textContent = '🚀 Post Now';
  }
}

// ── LinkedIn schedule ─────────────────────────────────────────────────────────
async function schedulePost() {
  if (!currentDraftId) return;
  const dt = document.getElementById('schedule-datetime').value;
  if (!dt) { toast('Pick a date and time first'); return; }
  const scheduledFor = new Date(dt).toISOString();
  const result       = document.getElementById('post-result');
  try {
    const scheduleEndpoint = currentDraftPlatform === 'twitter'
      ? `/api/twitter/schedule/${currentDraftId}`
      : `/api/linkedin/schedule/${currentDraftId}`;
    await api(scheduleEndpoint, 'POST', { scheduledFor });
    result.className   = 'post-result success';
    result.textContent = `✅ Scheduled for ${formatDate(scheduledFor)} — will post automatically.`;
    toast('🗓 Scheduled!');
    refreshCurrentView();
  } catch (err) {
    result.className   = 'post-result error';
    result.textContent = `❌ ${err.message}`;
  }
}

// ── Config / Identity ─────────────────────────────────────────────────────────
async function loadConfig() {
  try {
    const cfg = await api('/api/config');
    document.title = `${cfg.product} LI — LinkedIn Dashboard`;
    document.querySelector('.logo-text').textContent = `${cfg.product} LI`;

    const f1 = document.getElementById('li-founder1');
    const f2 = document.getElementById('li-founder2');
    const co = document.getElementById('li-company');

    if (cfg.li.founder1) { f1.href = cfg.li.founder1; f1.textContent = `👤 ${cfg.founder1.split(' ')[0]}`; }
    if (cfg.li.founder2) { f2.href = cfg.li.founder2; f2.textContent = `👤 ${cfg.founder2.split(' ')[0]}`; }
    if (cfg.li.company)  { co.href = cfg.li.company;  co.textContent = `🏢 ${cfg.company}`; }
  } catch {}
}

// ── Event Listeners ───────────────────────────────────────────────────────────
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});

// View toggles — All Posts
setupToggle('all', 'btn-view-list', 'btn-view-grid', loadAllPosts);
// View toggles — Pending
setupToggle('drafts', 'btn-drafts-list', 'btn-drafts-grid', loadDrafts);
// View toggles — Approved
setupToggle('approved', 'btn-approved-list', 'btn-approved-grid', loadApproved);
// View toggles — Posted
setupToggle('posted', 'btn-posted-list', 'btn-posted-grid', loadPosted);

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-overlay').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});
document.getElementById('modal-content').addEventListener('input', updateCharCount);

document.getElementById('btn-approve').addEventListener('click', approveDraft);
document.getElementById('btn-reject').addEventListener('click', rejectDraft);
document.getElementById('btn-regen').addEventListener('click', regenDraft);
document.getElementById('btn-copy').addEventListener('click', copyModalContent);
document.getElementById('btn-copy-ig').addEventListener('click', copyIgCaption);
document.getElementById('btn-post-now').addEventListener('click', postNow);
document.getElementById('btn-schedule').addEventListener('click', schedulePost);
document.getElementById('btn-mark-posted').addEventListener('click', markPosted);

document.getElementById('btn-generate-all').addEventListener('click', generateBatch);
document.getElementById('btn-ingest-news').addEventListener('click', fetchNews);
document.getElementById('btn-generate-single').addEventListener('click', generateSingle);

// Filter changes
document.getElementById('filter-profile').addEventListener('change', loadDrafts);
document.getElementById('filter-pillar').addEventListener('change', loadDrafts);
document.getElementById('approved-filter-profile').addEventListener('change', loadApproved);
document.getElementById('approved-filter-pillar').addEventListener('change', loadApproved);
document.getElementById('posted-filter-profile').addEventListener('change', loadPosted);
document.getElementById('posted-filter-pillar').addEventListener('change', loadPosted);
document.getElementById('filter-news-category').addEventListener('change', loadNews);
document.getElementById('toggle-unused').addEventListener('change', loadNews);
document.getElementById('all-filter-status').addEventListener('change', loadAllPosts);
document.getElementById('all-filter-profile').addEventListener('change', loadAllPosts);
document.getElementById('all-filter-pillar').addEventListener('change', loadAllPosts);
document.getElementById('all-filter-platform').addEventListener('change', loadAllPosts);
document.getElementById('gen-platform').addEventListener('change', (e) => updateGenFormForPlatform(e.target.value));

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (!currentDraftId) return;
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.target.matches('textarea, input')) return;
  if (e.key === 'a') approveDraft();
  if (e.key === 'r') rejectDraft();
  if (e.key === 'c') copyModalContent();
});

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  await loadConfig();
  await loadOptions();
  loadStats();
  loadAllPosts();
  loadLinkedInStatus();
  loadTwitterStatus();
  setInterval(loadStats, 30000);
  setInterval(loadLinkedInStatus, 5 * 60 * 1000);
  setInterval(loadTwitterStatus, 5 * 60 * 1000);
})();
