// Omnix LI — Dashboard App

const API = '';

// ── State ─────────────────────────────────────────────────────────────────────
let currentDraftId   = null;
let currentDraftStatus = null;
let options          = { pillars: [], formats: [] };
let allPostsViewMode = 'list';   // 'list' | 'grid'
let allPostsSort     = { col: 'created_at', dir: 'desc' };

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

// ── All Posts List View ───────────────────────────────────────────────────────
async function loadAllPosts() {
  const container = document.getElementById('all-posts-container');
  container.innerHTML = '<div class="loading">Loading posts...</div>';

  const status  = document.getElementById('all-filter-status').value;
  const profile = document.getElementById('all-filter-profile').value;
  const pillar  = document.getElementById('all-filter-pillar').value;

  try {
    let url = '/api/drafts?limit=200';
    if (status)  url += `&status=${status}`;
    if (profile) url += `&profile_type=${profile}`;
    const drafts = await api(url);

    const filtered = pillar ? drafts.filter(d => d.pillar === pillar) : drafts;

    // Sort
    filtered.sort((a, b) => {
      let av = a[allPostsSort.col] || '';
      let bv = b[allPostsSort.col] || '';
      if (allPostsSort.col === 'created_at' || allPostsSort.col === 'posted_at') {
        av = new Date(av || 0); bv = new Date(bv || 0);
      }
      if (av < bv) return allPostsSort.dir === 'asc' ? -1 : 1;
      if (av > bv) return allPostsSort.dir === 'asc' ? 1 : -1;
      return 0;
    });

    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">No posts found.</div>';
      return;
    }

    container.innerHTML = '';
    if (allPostsViewMode === 'list') {
      container.appendChild(buildListView(filtered));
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

function buildListView(drafts) {
  const cols = [
    { key: 'id',         label: '#',        sortable: true  },
    { key: 'profile_type', label: 'Profile', sortable: true  },
    { key: 'pillar',     label: 'Pillar',   sortable: true  },
    { key: 'format',     label: 'Format',   sortable: false },
    { key: 'status',     label: 'Status',   sortable: true  },
    { key: 'created_at', label: 'Created',  sortable: true  },
    { key: 'posted_at',  label: 'Posted',   sortable: true  },
    { key: 'content',    label: 'Preview',  sortable: false },
  ];

  const table = document.createElement('table');
  table.className = 'post-list';

  // Header
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  cols.forEach(col => {
    const th = document.createElement('th');
    th.className = `col-${col.key.replace('_','-')}`;
    const isSorted = allPostsSort.col === col.key;
    th.innerHTML = col.label + (col.sortable
      ? `<span class="sort-icon">${isSorted ? (allPostsSort.dir === 'asc' ? '▲' : '▼') : '⇅'}</span>`
      : '');
    if (isSorted) th.classList.add('sorted');
    if (col.sortable) {
      th.addEventListener('click', () => {
        if (allPostsSort.col === col.key) {
          allPostsSort.dir = allPostsSort.dir === 'asc' ? 'desc' : 'asc';
        } else {
          allPostsSort.col = col.key;
          allPostsSort.dir = 'desc';
        }
        loadAllPosts();
      });
    }
    hr.appendChild(th);
  });
  thead.appendChild(hr);
  table.appendChild(thead);

  // Body
  const tbody = document.createElement('tbody');
  drafts.forEach(d => {
    const tr = document.createElement('tr');
    tr.addEventListener('click', () => openDraftModal(d));

    const profileClass = d.profile_type === 'personal' ? 'badge-personal' : 'badge-company';
    const profileLabel = d.profile_type === 'personal' ? '👤 Personal' : '🏢 Company';

    tr.innerHTML = `
      <td class="col-id">#${d.id}</td>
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

// ── Draft Card (grid view) ─────────────────────────────────────────────────────
function buildDraftCard(d, showCopy = false) {
  const profileClass = d.profile_type === 'personal' ? 'badge-personal' : 'badge-company';
  const profileLabel = d.profile_type === 'personal' ? '👤 Personal' : '🏢 Company';

  const card = document.createElement('div');
  card.className = 'card';
  card.dataset.id = d.id;
  card.innerHTML = `
    <div class="card-header">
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

// ── Load Pending / Approved / Posted ─────────────────────────────────────────
async function loadDrafts() {
  const grid = document.getElementById('drafts-grid');
  grid.innerHTML = '<div class="loading">Loading drafts...</div>';
  const profile = document.getElementById('filter-profile').value;
  const pillar  = document.getElementById('filter-pillar').value;
  try {
    let url = '/api/drafts?status=pending';
    if (profile) url += `&profile_type=${profile}`;
    const drafts = await api(url);
    const filtered = pillar ? drafts.filter(d => d.pillar === pillar) : drafts;
    grid.innerHTML = '';
    if (!filtered.length) {
      grid.innerHTML = '<div class="empty-state">No pending drafts. Generate a batch to get started.</div>';
      return;
    }
    filtered.forEach(d => grid.appendChild(buildDraftCard(d)));
  } catch (err) {
    grid.innerHTML = `<div class="loading">Error: ${err.message}</div>`;
  }
}

async function loadApproved() {
  const grid = document.getElementById('approved-grid');
  grid.innerHTML = '<div class="loading">Loading...</div>';
  try {
    const drafts = await api('/api/drafts?status=approved');
    grid.innerHTML = '';
    if (!drafts.length) {
      grid.innerHTML = '<div class="empty-state">No approved posts yet.</div>';
      return;
    }
    drafts.forEach(d => grid.appendChild(buildDraftCard(d, true)));
  } catch (err) {
    grid.innerHTML = `<div class="loading">Error: ${err.message}</div>`;
  }
}

async function loadPosted() {
  const grid = document.getElementById('posted-grid');
  grid.innerHTML = '<div class="loading">Loading...</div>';
  try {
    const drafts = await api('/api/drafts?status=posted');
    grid.innerHTML = '';
    if (!drafts.length) {
      grid.innerHTML = '<div class="empty-state">No posts marked as posted yet.</div>';
      return;
    }
    drafts.forEach(d => grid.appendChild(buildDraftCard(d)));
  } catch (err) {
    grid.innerHTML = `<div class="loading">Error: ${err.message}</div>`;
  }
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
  currentDraftId     = d.id;
  currentDraftStatus = d.status;

  const profileClass = d.profile_type === 'personal' ? 'badge-personal' : 'badge-company';
  document.getElementById('modal-meta').innerHTML = `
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

  const textarea = document.getElementById('modal-content');
  textarea.value = d.content;
  updateCharCount();

  document.getElementById('modal-notes').value = '';
  document.getElementById('copy-hint').classList.remove('visible');

  const isPosted   = d.status === 'posted';
  const isApproved = d.status === 'approved';

  document.getElementById('btn-approve').style.display  = isPosted ? 'none' : '';
  document.getElementById('btn-reject').style.display   = isPosted ? 'none' : '';
  document.getElementById('btn-regen').style.display    = isPosted ? 'none' : '';

  // LinkedIn post section — show only for approved or posted drafts
  const postSection = document.getElementById('modal-post-section');
  postSection.style.display = (isApproved || isPosted) ? '' : 'none';

  document.getElementById('btn-post-now').style.display  = isPosted ? 'none' : '';
  document.getElementById('btn-schedule').style.display  = isPosted ? 'none' : '';
  document.getElementById('btn-mark-posted').style.display = isPosted ? 'none' : '';
  document.getElementById('post-result').textContent     = '';
  document.getElementById('post-result').className       = 'post-result';

  // Pre-fill schedule datetime to next hour
  if (!isPosted) {
    const next = new Date(Date.now() + 3600000);
    next.setMinutes(0, 0, 0);
    document.getElementById('schedule-datetime').value =
      next.toISOString().slice(0, 16);
  }

  // Show posted link if already on LinkedIn
  if (isPosted && d.li_post_url) {
    const result = document.getElementById('post-result');
    result.className = 'post-result success';
    result.innerHTML = `✅ Live on LinkedIn: <a href="${d.li_post_url}" target="_blank" style="color:var(--green)">View post →</a>`;
  }

  document.getElementById('modal-overlay').classList.add('open');
  textarea.focus();
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  currentDraftId = null;
}

function updateCharCount() {
  const ta    = document.getElementById('modal-content');
  const count = ta.value.length;
  const el    = document.getElementById('char-count');
  el.textContent = `${count} / 3000`;
  el.classList.toggle('over', count > 3000);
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
    await api(`/api/drafts/${currentDraftId}`, 'PATCH', { status: 'approved', content });
    toast('✅ Approved! Post now or schedule below.');
    document.getElementById('btn-approve').style.display     = 'none';
    document.getElementById('modal-post-section').style.display = '';
    document.getElementById('btn-post-now').style.display    = '';
    document.getElementById('btn-schedule').style.display    = '';
    document.getElementById('btn-mark-posted').style.display = '';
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
async function loadOptions() {
  options = await api('/api/generate/options');

  // Populate pillar filters
  ['filter-pillar', 'all-filter-pillar', 'gen-pillar'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    options.pillars.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.key;
      opt.textContent = p.label;
      el.appendChild(opt);
    });
  });

  const genFormat = document.getElementById('gen-format');
  options.formats.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.key;
    opt.textContent = f.label;
    genFormat.appendChild(opt);
  });
}

async function generateSingle() {
  const btn = document.getElementById('btn-generate-single');
  btn.disabled = true;
  btn.textContent = '✨ Generating...';
  try {
    const pillarKey   = document.getElementById('gen-pillar').value;
    const formatKey   = document.getElementById('gen-format').value;
    const profileType = document.getElementById('gen-profile').value;
    const extraContext = document.getElementById('gen-context').value.trim();
    const newsItemId  = document.getElementById('gen-news-id').value;
    await api('/api/generate/single', 'POST', {
      pillarKey, formatKey, profileType,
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

// ── LinkedIn account status ────────────────────────────────────────────────────
let liAccounts = [];

async function loadLinkedInStatus() {
  try {
    liAccounts = await api('/api/linkedin/status');
  } catch {
    liAccounts = [];
  }

  ['aram', 'aidin'].forEach(account => {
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

// ── LinkedIn post now ──────────────────────────────────────────────────────────
async function postNow() {
  if (!currentDraftId) return;
  const btn    = document.getElementById('btn-post-now');
  const result = document.getElementById('post-result');
  btn.disabled    = true;
  btn.textContent = '🚀 Posting...';
  result.className = 'post-result';
  result.textContent = '';
  try {
    const data = await api(`/api/linkedin/post/${currentDraftId}`, 'POST');
    result.className = 'post-result success';
    result.innerHTML = data.postUrl
      ? `✅ Posted! <a href="${data.postUrl}" target="_blank" style="color:var(--green)">View on LinkedIn →</a>`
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

// ── LinkedIn schedule ──────────────────────────────────────────────────────────
async function schedulePost() {
  if (!currentDraftId) return;
  const dt = document.getElementById('schedule-datetime').value;
  if (!dt) { toast('Pick a date and time first'); return; }
  const scheduledFor = new Date(dt).toISOString();
  const result       = document.getElementById('post-result');
  try {
    await api(`/api/linkedin/schedule/${currentDraftId}`, 'POST', { scheduledFor });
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

document.getElementById('btn-view-list').addEventListener('click', () => {
  allPostsViewMode = 'list';
  document.getElementById('btn-view-list').classList.add('active');
  document.getElementById('btn-view-grid').classList.remove('active');
  loadAllPosts();
});

document.getElementById('btn-view-grid').addEventListener('click', () => {
  allPostsViewMode = 'grid';
  document.getElementById('btn-view-grid').classList.add('active');
  document.getElementById('btn-view-list').classList.remove('active');
  loadAllPosts();
});

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-overlay').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});
document.getElementById('modal-content').addEventListener('input', updateCharCount);

document.getElementById('btn-approve').addEventListener('click', approveDraft);
document.getElementById('btn-reject').addEventListener('click', rejectDraft);
document.getElementById('btn-regen').addEventListener('click', regenDraft);
document.getElementById('btn-copy').addEventListener('click', copyModalContent);
document.getElementById('btn-post-now').addEventListener('click', postNow);
document.getElementById('btn-schedule').addEventListener('click', schedulePost);
document.getElementById('btn-mark-posted').addEventListener('click', markPosted);

document.getElementById('btn-generate-all').addEventListener('click', generateBatch);
document.getElementById('btn-ingest-news').addEventListener('click', fetchNews);
document.getElementById('btn-generate-single').addEventListener('click', generateSingle);

document.getElementById('filter-profile').addEventListener('change', loadDrafts);
document.getElementById('filter-pillar').addEventListener('change', loadDrafts);
document.getElementById('filter-news-category').addEventListener('change', loadNews);
document.getElementById('toggle-unused').addEventListener('change', loadNews);
document.getElementById('all-filter-status').addEventListener('change', loadAllPosts);
document.getElementById('all-filter-profile').addEventListener('change', loadAllPosts);
document.getElementById('all-filter-pillar').addEventListener('change', loadAllPosts);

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
  setInterval(loadStats, 30000);
  // Refresh LinkedIn token status every 5 minutes
  setInterval(loadLinkedInStatus, 5 * 60 * 1000);
})();
