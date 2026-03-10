// Omnix LI — Dashboard App

const API = '';  // same origin

// ── State ─────────────────────────────────────────────────────────────────────
let currentDraftId = null;
let currentDraftStatus = null;
let options = { pillars: [], formats: [] };

// ── Helpers ───────────────────────────────────────────────────────────────────
async function api(path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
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

// ── Views ─────────────────────────────────────────────────────────────────────
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`view-${name}`).classList.add('active');
  document.querySelector(`[data-view="${name}"]`).classList.add('active');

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

// ── Draft Card ─────────────────────────────────────────────────────────────────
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
      <span class="card-time">${timeAgo(d.created_at)}</span>
      <span class="card-format">${formatLabel(d.format)}</span>
      ${showCopy ? `<button class="card-copy-btn" data-copy="${d.id}">📋 Copy</button>` : ''}
    </div>
  `;

  card.addEventListener('click', (e) => {
    if (e.target.classList.contains('card-copy-btn')) {
      e.stopPropagation();
      copyDraft(d);
      return;
    }
    openDraftModal(d);
  });

  return card;
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Load Drafts ───────────────────────────────────────────────────────────────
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
            <span>${timeAgo(item.ingested_at)}</span>
            ${item.used_in_post ? '<span class="news-used">used</span>' : ''}
          </div>
        </div>
        <div class="news-actions">
          <button class="btn-use-news" data-news-id="${item.id}" data-news-title="${escapeHtml(item.title)}">
            ✨ Use
          </button>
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
  currentDraftId = d.id;
  currentDraftStatus = d.status;

  const meta = document.getElementById('modal-meta');
  const profileClass = d.profile_type === 'personal' ? 'badge-personal' : 'badge-company';
  meta.innerHTML = `
    <span class="card-profile-badge ${profileClass}">${d.profile_type === 'personal' ? '👤 Personal' : '🏢 Company'}</span>
    <span class="card-pillar">${pillarLabel(d.pillar)}</span>
    <span>·</span>
    <span>${formatLabel(d.format)}</span>
    <span>·</span>
    <span>#${d.id}</span>
    ${d.news_title ? `<span>· 📰 <a href="${d.news_url}" target="_blank" style="color:var(--accent)">${escapeHtml(d.news_title)}</a></span>` : ''}
  `;

  const textarea = document.getElementById('modal-content');
  textarea.value = d.content;
  updateCharCount();

  document.getElementById('modal-notes').value = '';
  document.getElementById('copy-hint').classList.remove('visible');

  // Show/hide mark-as-posted button
  document.getElementById('btn-mark-posted').style.display =
    d.status === 'approved' ? '' : 'none';

  document.getElementById('modal-overlay').classList.add('open');
  textarea.focus();
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  currentDraftId = null;
}

function updateCharCount() {
  const ta = document.getElementById('modal-content');
  const count = ta.value.length;
  const el = document.getElementById('char-count');
  el.textContent = `${count} / 3000`;
  el.classList.toggle('over', count > 3000);
}

async function copyDraft(d) {
  try {
    await navigator.clipboard.writeText(d.content);
    toast('📋 Copied to clipboard — paste into LinkedIn');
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
    toast('✅ Approved! Copy it and schedule in LinkedIn.');
    document.getElementById('btn-mark-posted').style.display = '';
    loadStats();
    closeModal();
    loadDrafts();
  } catch (err) {
    toast(`Error: ${err.message}`);
  }
}

async function rejectDraft() {
  if (!currentDraftId) return;
  try {
    await api(`/api/drafts/${currentDraftId}`, 'PATCH', { status: 'rejected' });
    toast('❌ Rejected');
    closeModal();
    loadDrafts();
    loadStats();
  } catch (err) {
    toast(`Error: ${err.message}`);
  }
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
    toast('🔄 Regenerating... check Telegram or refresh in a moment.');
    closeModal();
    setTimeout(loadDrafts, 5000);
  } catch (err) {
    toast(`Error: ${err.message}`);
  } finally {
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
    loadApproved();
  } catch (err) {
    toast(`Error: ${err.message}`);
  }
}

async function copyModalContent() {
  const content = document.getElementById('modal-content').value;
  try {
    await navigator.clipboard.writeText(content);
    document.getElementById('copy-hint').classList.add('visible');
    toast('📋 Copied! Open LinkedIn and paste.');
  } catch {
    toast('Copy failed — please select and copy manually');
  }
}

// ── Generate Form ─────────────────────────────────────────────────────────────
async function loadOptions() {
  options = await api('/api/generate/options');

  // Populate pillar filter in drafts view
  const filterPillar = document.getElementById('filter-pillar');
  options.pillars.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.key;
    opt.textContent = p.label;
    filterPillar.appendChild(opt);
  });

  // Populate generate form
  const genPillar = document.getElementById('gen-pillar');
  const genFormat = document.getElementById('gen-format');
  options.pillars.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.key;
    opt.textContent = p.label;
    genPillar.appendChild(opt);
  });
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
      pillarKey,
      formatKey,
      profileType,
      extraContext: extraContext || undefined,
      newsItemId: newsItemId ? +newsItemId : undefined,
    });

    toast('✨ Generating... check Telegram or Pending tab in ~10s');
    setTimeout(() => {
      loadDrafts();
      loadStats();
    }, 12000);
  } catch (err) {
    toast(`Error: ${err.message}`);
  } finally {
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
  } catch (err) {
    toast(`Error: ${err.message}`);
  } finally {
    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = '🔄 Generate Today\'s Batch';
    }, 30000);
  }
}

async function fetchNews() {
  const btn = document.getElementById('btn-ingest-news');
  btn.disabled = true;
  btn.textContent = '📡 Fetching...';
  try {
    await api('/api/news/ingest', 'POST');
    toast('📡 News fetch started — check News tab in ~30s');
    setTimeout(() => { if (document.getElementById('view-news').classList.contains('active')) loadNews(); }, 30000);
  } catch (err) {
    toast(`Error: ${err.message}`);
  } finally {
    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = '📡 Fetch News Now';
    }, 10000);
  }
}

// ── Event Listeners ───────────────────────────────────────────────────────────
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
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
document.getElementById('btn-mark-posted').addEventListener('click', markPosted);

document.getElementById('btn-generate-all').addEventListener('click', generateBatch);
document.getElementById('btn-ingest-news').addEventListener('click', fetchNews);
document.getElementById('btn-generate-single').addEventListener('click', generateSingle);

document.getElementById('filter-profile').addEventListener('change', loadDrafts);
document.getElementById('filter-pillar').addEventListener('change', loadDrafts);
document.getElementById('filter-news-category').addEventListener('change', loadNews);
document.getElementById('toggle-unused').addEventListener('change', loadNews);

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (!currentDraftId) return;
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.key === 'a' && !e.target.matches('textarea, input')) approveDraft();
  if (e.key === 'r' && !e.target.matches('textarea, input')) rejectDraft();
});

// ── Config / Identity ─────────────────────────────────────────────────────────
async function loadConfig() {
  try {
    const cfg = await api('/api/config');

    // Page title
    document.title = `${cfg.product} LI — LinkedIn Dashboard`;
    document.querySelector('.logo-text').textContent = `${cfg.product} LI`;

    // LinkedIn quick-open links
    const f1 = document.getElementById('li-founder1');
    const f2 = document.getElementById('li-founder2');
    const co = document.getElementById('li-company');

    if (cfg.li.founder1) { f1.href = cfg.li.founder1; f1.textContent = `👤 ${cfg.founder1.split(' ')[0]}`; }
    if (cfg.li.founder2) { f2.href = cfg.li.founder2; f2.textContent = `👤 ${cfg.founder2.split(' ')[0]}`; }
    if (cfg.li.company)  { co.href = cfg.li.company;  co.textContent = `🏢 ${cfg.company}`; }
  } catch {}
}

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  await loadConfig();
  await loadOptions();
  loadStats();
  loadDrafts();

  // Auto-refresh stats every 30s
  setInterval(loadStats, 30000);
})();
