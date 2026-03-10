import {
  PILLARS, FORMATS, DAILY_SCHEDULE, PILLAR_ROTATION, FOUNDER_BIO, AUDIENCE_CONTEXT,
} from '../config/pillars.js';
import { generatePost, regeneratePost } from './claude.js';
import {
  insertDraft, getDraftById, updateDraftStatus, getRecentNews, markNewsUsed,
  createBatch, completeBatch,
} from '../db/index.js';
import { notifyNewDraft } from './telegram.js';

/**
 * Pick a news item for the voice_ai_news pillar.
 * Returns null if none available.
 */
async function pickNewsItem() {
  const items = await getRecentNews({ limit: 10, unused: true });
  if (!items.length) return null;
  // Pick the highest relevance score item
  return items.sort((a, b) => b.relevance_score - a.relevance_score)[0];
}

/**
 * Generate a single post draft.
 */
async function generateOneDraft({ pillarKey, formatKey, profileType, extraContext, newsItem } = {}) {
  const pillar = PILLARS[pillarKey];
  const format = FORMATS[formatKey];

  if (!pillar) throw new Error(`Unknown pillar: ${pillarKey}`);
  if (!format) throw new Error(`Unknown format: ${formatKey}`);

  // For news_commentary format, we need a news item
  let resolvedNewsItem = newsItem;
  if (formatKey === 'news_commentary' || pillarKey === 'voice_ai_news') {
    resolvedNewsItem = resolvedNewsItem || await pickNewsItem();
  }

  const content = await generatePost({
    pillarLabel: pillar.label,
    pillarDesc: pillar.description,
    pillarExamples: pillar.examples || [],
    formatInstructions: format.instructions,
    profileType,
    newsTitle: resolvedNewsItem?.title,
    newsUrl: resolvedNewsItem?.url,
    founderBio: FOUNDER_BIO,
    audienceContext: AUDIENCE_CONTEXT,
    extraContext,
  });

  // Extract hashtags from end of content (lines starting with #)
  const lines = content.split('\n');
  const hashtagLine = lines.findLast(l => l.trim().startsWith('#'));
  const hashtags = hashtagLine
    ? hashtagLine.match(/#[\w]+/g) || []
    : [];

  const draft = await insertDraft({
    profile_type: profileType,
    pillar: pillarKey,
    format: formatKey,
    content,
    hashtags,
    news_item_id: resolvedNewsItem?.id ?? null,
    generation_prompt: `${pillarKey}/${formatKey}/${profileType}`,
  });

  if (resolvedNewsItem) {
    await markNewsUsed(resolvedNewsItem.id);
  }

  return draft;
}

/**
 * Generate the full daily batch of posts.
 * Uses DAILY_SCHEDULE as the base plan.
 */
export async function generateDailyBatch(triggeredBy = 'cron') {
  const batch = await createBatch(triggeredBy);
  const drafts = [];
  const errors = [];

  // Rotate pillar for personal morning post to keep variety
  const today = new Date();
  const dayIndex = today.getDay(); // 0-6
  const rotatingPillar = PILLAR_ROTATION[dayIndex % PILLAR_ROTATION.length];

  for (const slot of DAILY_SCHEDULE) {
    try {
      const pillarKey = (slot.pillar === 'pain_points' && slot.time_slot === 'morning' && slot.profile_type === 'personal')
        ? rotatingPillar
        : slot.pillar;

      const draft = await generateOneDraft({
        pillarKey,
        formatKey: slot.format,
        profileType: slot.profile_type,
      });

      drafts.push(draft);
      console.log(`[gen] Draft ${draft.id} created: ${slot.profile_type}/${pillarKey}/${slot.format}`);

      // Notify via Telegram
      try {
        await notifyNewDraft(draft);
      } catch (tgErr) {
        console.warn(`[gen] Telegram notify failed for draft ${draft.id}:`, tgErr.message);
      }

      // Delay between Claude calls to be cost-efficient and avoid rate limits
      await new Promise(r => setTimeout(r, 2000));
    } catch (err) {
      console.error(`[gen] Failed to generate slot ${slot.profile_type}/${slot.pillar}:`, err.message);
      errors.push({ slot, error: err.message });
    }
  }

  await completeBatch(batch.id, drafts.length, errors.length > 0 && drafts.length === 0);
  return { batch_id: batch.id, generated: drafts.length, errors };
}

/**
 * Generate a single on-demand post.
 */
export async function generateOnDemand({ pillarKey, formatKey, profileType, extraContext, newsItemId }) {
  let newsItem = null;
  if (newsItemId) {
    // fetch from DB
    const { query } = await import('../db/index.js');
    const res = await query('SELECT * FROM news_items WHERE id = $1', [newsItemId]);
    newsItem = res.rows[0] || null;
  }

  const draft = await generateOneDraft({ pillarKey, formatKey, profileType, extraContext, newsItem });

  try {
    await notifyNewDraft(draft);
  } catch (err) {
    console.warn('[gen] Telegram notify failed:', err.message);
  }

  return draft;
}

/**
 * Regenerate an existing draft with editor notes.
 */
export async function regenerateDraft(draftId, editorNotes) {
  const existing = await getDraftById(draftId);
  if (!existing) throw new Error(`Draft ${draftId} not found`);

  const newContent = await regeneratePost(existing.content, editorNotes, {
    founderBio: FOUNDER_BIO,
    audienceContext: AUDIENCE_CONTEXT,
  });

  const updated = await updateDraftStatus(draftId, 'pending', {
    content: newContent,
    editor_notes: editorNotes,
  });

  try {
    await notifyNewDraft(updated);
  } catch (err) {
    console.warn('[gen] Telegram notify failed:', err.message);
  }

  return updated;
}
