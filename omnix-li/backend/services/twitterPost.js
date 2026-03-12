import { getValidToken } from './twitterAuth.js';
import { query }         from '../db/index.js';

const TW_TWEETS_URL = 'https://api.twitter.com/2/tweets';

// ── Core tweet POST helper ────────────────────────────────────────────────────
async function tweetRequest(accessToken, body) {
  const res = await fetch(TW_TWEETS_URL, {
    method: 'POST',
    headers: {
      Authorization:  `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Twitter API POST /tweets failed (${res.status}): ${text}`);
  }
  return res.json();
}

// ── Post a thread (reply-chain) ───────────────────────────────────────────────
async function postThread(tweets, accessToken) {
  let replyToId   = null;
  let firstTweetId = null;

  for (const text of tweets) {
    const body = replyToId
      ? { text, reply: { in_reply_to_tweet_id: replyToId } }
      : { text };

    const data    = await tweetRequest(accessToken, body);
    const tweetId = data.data.id;

    if (!firstTweetId) firstTweetId = tweetId;
    replyToId = tweetId;

    // Brief pause between tweets to avoid rate limits
    if (replyToId !== tweetId) await new Promise(r => setTimeout(r, 500));
  }

  return firstTweetId;
}

function resolveAccountLabel(/* profileType */) {
  return 'aram'; // expand when multiple accounts are connected
}

// ── Post a draft to Twitter ───────────────────────────────────────────────────
export async function postDraftToTwitter(draftId) {
  const draftRes = await query('SELECT * FROM content_drafts WHERE id = $1', [draftId]);
  const draft    = draftRes.rows[0];
  if (!draft) throw new Error(`Draft ${draftId} not found`);
  if (draft.platform !== 'twitter') throw new Error(`Draft ${draftId} is not a Twitter draft`);
  if (draft.status === 'posted')    throw new Error(`Draft ${draftId} is already posted`);

  const accountLabel = resolveAccountLabel(draft.profile_type);
  const accessToken  = await getValidToken(accountLabel);
  if (!accessToken) {
    throw new Error(`No valid Twitter token for "${accountLabel}". Connect via the dashboard.`);
  }

  let tweetId;
  if (draft.thread_tweets && draft.thread_tweets.length > 1) {
    tweetId = await postThread(draft.thread_tweets, accessToken);
  } else {
    const data = await tweetRequest(accessToken, { text: draft.content });
    tweetId    = data.data.id;
  }

  const postUrl = `https://twitter.com/i/web/status/${tweetId}`;

  await query(
    `UPDATE content_drafts
     SET status = 'posted', posted_at = NOW(), tw_post_id = $1, tw_post_url = $2
     WHERE id = $3`,
    [tweetId, postUrl, draftId]
  );

  console.log(`[twitter] Draft ${draftId} posted. Tweet ID: ${tweetId}`);
  return { tweetId, postUrl };
}

// ── Schedule a draft ──────────────────────────────────────────────────────────
export async function scheduleDraft(draftId, scheduledFor) {
  await query(
    `UPDATE content_drafts SET scheduled_for = $1, status = 'approved' WHERE id = $2`,
    [new Date(scheduledFor), draftId]
  );
  console.log(`[twitter] Draft ${draftId} scheduled for ${scheduledFor}`);
}

// ── Process all due scheduled Twitter posts (called by cron) ─────────────────
export async function processScheduledTwitterPosts() {
  const res = await query(
    `SELECT id FROM content_drafts
     WHERE status = 'approved'
       AND platform = 'twitter'
       AND scheduled_for IS NOT NULL
       AND scheduled_for <= NOW()`
  );

  if (!res.rows.length) return 0;

  let posted = 0;
  for (const { id } of res.rows) {
    try {
      await postDraftToTwitter(id);
      posted++;
      console.log(`[twitter] Auto-posted scheduled draft ${id}`);
    } catch (err) {
      console.error(`[twitter] Failed to auto-post draft ${id}:`, err.message);
    }
  }
  return posted;
}
