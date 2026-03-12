import { getValidToken } from './linkedinAuth.js';
import { query }         from '../db/index.js';
import dotenv            from 'dotenv';
dotenv.config();

const LI_API_BASE      = 'https://api.linkedin.com';
const LI_VERSION       = '202506';

// Derive org ID from LI_COMPANY_URL: https://www.linkedin.com/company/93287763
function getOrgId() {
  const url = process.env.LI_COMPANY_URL || '';
  return url.split('/').filter(Boolean).pop();
}

// ── Core LinkedIn REST API caller ──────────────────────────────────────────────
async function liRequest(method, path, accessToken, body = null) {
  const res = await fetch(`${LI_API_BASE}${path}`, {
    method,
    headers: {
      Authorization:                `Bearer ${accessToken}`,
      'Content-Type':               'application/json',
      'LinkedIn-Version':           LI_VERSION,
      'X-Restli-Protocol-Version':  '2.0.0',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`LinkedIn API ${method} ${path} failed (${res.status}): ${text}`);
  }

  // 201 Created returns no body but has x-restli-id header
  if (res.status === 201) {
    const id = res.headers.get('x-restli-id') || res.headers.get('x-linkedin-id') || null;
    return { id };
  }

  const text = await res.text();
  return text ? JSON.parse(text) : {};
}

// ── Build post payload ─────────────────────────────────────────────────────────
function buildPostBody(authorUrn, content) {
  return {
    author:   authorUrn,
    commentary: content,
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution:              'MAIN_FEED',
      targetEntities:                [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState:            'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };
}

// ── Resolve which account token to use for a draft ────────────────────────────
// personal → use Aram's token (FOUNDER_1) by default
// company  → use same token but post as org
function resolveAccountLabel(profileType) {
  return profileType === 'company' ? 'company' : 'aram';
}

// ── Post a draft to LinkedIn ───────────────────────────────────────────────────
export async function postDraftToLinkedIn(draftId) {
  // Fetch draft
  const draftRes = await query('SELECT * FROM content_drafts WHERE id = $1', [draftId]);
  const draft = draftRes.rows[0];
  if (!draft) throw new Error(`Draft ${draftId} not found`);
  if (draft.status === 'posted') throw new Error(`Draft ${draftId} is already posted`);

  const accountLabel = resolveAccountLabel(draft.profile_type);
  const accessToken  = await getValidToken(accountLabel);
  if (!accessToken) {
    throw new Error(`No valid LinkedIn token for account "${accountLabel}". Please connect via the dashboard.`);
  }

  // Determine author URN
  let authorUrn;
  if (draft.profile_type === 'company') {
    const orgId = getOrgId();
    if (!orgId) throw new Error('LI_COMPANY_URL is not set — cannot post as company');
    authorUrn = `urn:li:organization:${orgId}`;
  } else {
    const tokenRes = await query('SELECT person_id FROM li_tokens WHERE account_label = $1', [accountLabel]);
    const personId = tokenRes.rows[0]?.person_id;
    if (!personId) throw new Error(`No person_id stored for account "${accountLabel}"`);
    authorUrn = `urn:li:person:${personId}`;
  }

  console.log(`[linkedin] Posting draft ${draftId} as ${authorUrn}`);

  const body   = buildPostBody(authorUrn, draft.content);
  const result = await liRequest('POST', '/rest/posts', accessToken, body);

  // Build post URL from returned URN
  const postUrn = result.id;
  const postUrl = postUrn
    ? `https://www.linkedin.com/feed/update/${encodeURIComponent(postUrn)}`
    : null;

  // Update draft: mark as posted
  await query(
    `UPDATE content_drafts
     SET status = 'posted', posted_at = NOW(), li_post_id = $1, li_post_url = $2
     WHERE id = $3`,
    [postUrn, postUrl, draftId]
  );

  console.log(`[linkedin] Draft ${draftId} posted. URN: ${postUrn}`);
  return { postUrn, postUrl };
}

// ── Schedule a draft (store scheduled_for, cron picks it up) ──────────────────
export async function scheduleDraft(draftId, scheduledFor) {
  await query(
    `UPDATE content_drafts SET scheduled_for = $1, status = 'approved' WHERE id = $2`,
    [new Date(scheduledFor), draftId]
  );
  console.log(`[linkedin] Draft ${draftId} scheduled for ${scheduledFor}`);
}

// ── Process all due scheduled posts (called by cron every minute) ─────────────
export async function processScheduledPosts() {
  const res = await query(
    `SELECT id FROM content_drafts
     WHERE status = 'approved'
       AND platform = 'linkedin'
       AND scheduled_for IS NOT NULL
       AND scheduled_for <= NOW()`
  );

  if (!res.rows.length) return 0;

  let posted = 0;
  for (const { id } of res.rows) {
    try {
      await postDraftToLinkedIn(id);
      posted++;
      console.log(`[linkedin] Auto-posted scheduled draft ${id}`);
    } catch (err) {
      console.error(`[linkedin] Failed to auto-post draft ${id}:`, err.message);
    }
  }
  return posted;
}
