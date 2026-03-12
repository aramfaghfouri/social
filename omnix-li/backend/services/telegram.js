import { Telegraf, Markup } from 'telegraf';
import dotenv from 'dotenv';
import { updateDraftStatus, getDraftByTelegramMessageId } from '../db/index.js';
dotenv.config();

// Dynamic import breaks the circular dep: telegram <- contentGenerator <- telegram
async function regenerateDraft(...args) {
  const { regenerateDraft: fn } = await import('./contentGenerator.js');
  return fn(...args);
}

let bot = null;

// In-memory state for pending edit conversations: userId -> draftId
const pendingEdits = new Map();

export function initTelegramBot() {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.warn('[telegram] TELEGRAM_BOT_TOKEN not set — bot disabled.');
    return null;
  }

  bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
  const adminId = parseInt(process.env.TELEGRAM_ADMIN_ID, 10);

  // Guard: only respond to admin
  bot.use(async (ctx, next) => {
    const userId = ctx.from?.id;
    if (adminId && userId !== adminId) return;
    return next();
  });

  // ─── Inline button callbacks ──────────────────────────────────────────────
  bot.action(/^approve:(\d+)$/, async (ctx) => {
    const draftId = parseInt(ctx.match[1], 10);
    const draft = await updateDraftStatus(draftId, 'approved');
    await ctx.answerCbQuery('✅ Approved');
    await ctx.editMessageReplyMarkup(
      Markup.inlineKeyboard([
        [Markup.button.callback('✅ APPROVED — copy from web UI', 'noop')],
      ]).reply_markup
    );
    await ctx.reply(`✅ Draft #${draftId} approved.\n\nOpen the web UI to copy and schedule.`);
  });

  bot.action(/^reject:(\d+)$/, async (ctx) => {
    const draftId = parseInt(ctx.match[1], 10);
    await updateDraftStatus(draftId, 'rejected');
    await ctx.answerCbQuery('❌ Rejected');
    await ctx.editMessageReplyMarkup(
      Markup.inlineKeyboard([
        [Markup.button.callback('❌ REJECTED', 'noop')],
      ]).reply_markup
    );
  });

  bot.action(/^edit:(\d+)$/, async (ctx) => {
    const draftId = parseInt(ctx.match[1], 10);
    pendingEdits.set(ctx.from.id, { draftId, mode: 'replace' });
    await ctx.answerCbQuery('✏️ Send your edited version');
    await ctx.reply(`✏️ Send me your notes or the fully rewritten post for Draft #${draftId}.\n\nStart with "REWRITE:" for a full replacement, or just type notes and I will regenerate using Claude.`);
  });

  bot.action(/^regen:(\d+)$/, async (ctx) => {
    const draftId = parseInt(ctx.match[1], 10);
    await ctx.answerCbQuery('🔄 Regenerating...');
    await ctx.reply(`🔄 Regenerating draft #${draftId} from scratch...`);
    try {
      const updated = await regenerateDraft(draftId, 'Regenerate completely — new angle, same pillar and format.');
      await ctx.reply(`✅ Regenerated draft #${draftId}:\n\n${updated.content}`);
    } catch (err) {
      await ctx.reply(`❌ Regeneration failed: ${err.message}`);
    }
  });

  // Hold an auto-scheduled Twitter draft (pull back to pending, clear schedule)
  bot.action(/^hold:(\d+)$/, async (ctx) => {
    const draftId = parseInt(ctx.match[1], 10);
    await updateDraftStatus(draftId, 'pending', { scheduled_for: null });
    await ctx.answerCbQuery('⏸ Held — back to Pending');
    await ctx.editMessageReplyMarkup(
      Markup.inlineKeyboard([
        [Markup.button.callback('⏸ ON HOLD — review in web UI', 'noop')],
      ]).reply_markup
    );
    await ctx.reply(`⏸ Draft #${draftId} moved back to Pending. Edit or approve it in the web UI.`);
  });

  bot.action('noop', (ctx) => ctx.answerCbQuery());

  // ─── Text messages (used for edits) ──────────────────────────────────────
  bot.on('text', async (ctx) => {
    const pending = pendingEdits.get(ctx.from.id);
    if (!pending) {
      await ctx.reply('Use /status for stats or wait for a draft notification.');
      return;
    }

    pendingEdits.delete(ctx.from.id);
    const { draftId } = pending;
    const text = ctx.message.text.trim();

    try {
      if (text.toUpperCase().startsWith('REWRITE:')) {
        // Full replacement
        const newContent = text.slice('REWRITE:'.length).trim();
        const updated = await updateDraftStatus(draftId, 'pending', { content: newContent, editor_notes: 'Manual rewrite via Telegram' });
        await ctx.reply(`✅ Draft #${draftId} updated. Use the web UI to approve.`);
      } else {
        // Treat as editor notes for Claude regeneration
        await ctx.reply(`🔄 Regenerating draft #${draftId} with your notes...`);
        const updated = await regenerateDraft(draftId, text);
        await ctx.reply(`✅ Regenerated draft #${draftId}:\n\n${updated.content.slice(0, 3000)}`);
      }
    } catch (err) {
      await ctx.reply(`❌ Error: ${err.message}`);
    }
  });

  // ─── Commands ─────────────────────────────────────────────────────────────
  bot.command('status', async (ctx) => {
    const { getStats } = await import('../db/index.js');
    const stats = await getStats();
    await ctx.reply(
      `📊 *${process.env.PRODUCT_NAME || 'Omnix'} LI Status*\n\n` +
      `Drafts pending: ${stats.drafts.pending}\n` +
      `Drafts approved: ${stats.drafts.approved}\n` +
      `Posts posted: ${stats.drafts.posted}\n` +
      `Posts rejected: ${stats.drafts.rejected}\n` +
      `Last 7 days generated: ${stats.drafts.last_7_days}\n\n` +
      `News items stored: ${stats.news.total}`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.command('generate', async (ctx) => {
    await ctx.reply('🔄 Triggering on-demand generation batch...');
    const { generateDailyBatch } = await import('./contentGenerator.js');
    try {
      const result = await generateDailyBatch('manual');
      await ctx.reply(`✅ Generated ${result.generated} drafts. Check the web UI.`);
    } catch (err) {
      await ctx.reply(`❌ Generation failed: ${err.message}`);
    }
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(
      `📋 *Omnix LI Bot Commands*\n\n` +
      `/status — see stats\n` +
      `/generate — trigger a batch now\n` +
      `/help — this message\n\n` +
      `When a draft arrives:\n` +
      `✅ Approve | ❌ Reject | ✏️ Edit | 🔄 Regenerate`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.launch().then(() => {
    console.log('[telegram] Bot started');
  }).catch(err => {
    console.error('[telegram] Bot launch failed:', err.message);
  });

  // Graceful stop
  process.once('SIGINT', () => bot.stop('SIGINT'));
  process.once('SIGTERM', () => bot.stop('SIGTERM'));

  return bot;
}

const PILLAR_EMOJI = {
  pain_points:      '🎯',
  education:        '📚',
  voice_ai_news:    '🎙️',
  pcm_psychology:   '🧠',
  compliance:       '⚖️',
  product_spotlight:'✨',
  founder_insights: '💡',
  social_proof:     '🏆',
};

const PLATFORM_ICON = { linkedin: '🔗', twitter: '🐦', instagram: '📸' };

function formatScheduledTime(date) {
  if (!date) return '';
  const d = new Date(date);
  return d.toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

/**
 * Notify about an auto-scheduled Twitter draft.
 * Shows the scheduled time and a Hold button to cancel auto-posting.
 */
export async function notifyAutoScheduled(draft) {
  if (!bot || !process.env.TELEGRAM_ADMIN_ID) return;

  const emoji       = PILLAR_EMOJI[draft.pillar] || '📝';
  const platformIcon = PLATFORM_ICON[draft.platform] || '📱';
  const isThread     = draft.thread_tweets && draft.thread_tweets.length > 1;
  const preview      = isThread
    ? draft.thread_tweets.map((t, i) => `${i + 1}/ ${t}`).join('\n\n')
    : draft.content;

  const header = [
    `${platformIcon} *Auto-scheduled Tweet — #${draft.id}*`,
    `${emoji} ${draft.pillar.replace(/_/g, ' ')} · ${isThread ? `Thread (${draft.thread_tweets.length} tweets)` : 'Tweet'}`,
    `🕐 Posts at: *${formatScheduledTime(draft.scheduled_for)}*`,
    '─────────────────────',
    '',
    preview.slice(0, 3500),
  ].filter(Boolean).join('\n');

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('⏸ Hold',        `hold:${draft.id}`),
      Markup.button.callback('✏️ Edit',        `edit:${draft.id}`),
      Markup.button.callback('🔄 Regenerate',  `regen:${draft.id}`),
    ],
  ]);

  try {
    const msg = await bot.telegram.sendMessage(
      process.env.TELEGRAM_ADMIN_ID,
      header,
      { ...keyboard, parse_mode: 'Markdown' }
    );
    await updateDraftStatus(draft.id, 'approved', { telegram_message_id: msg.message_id });
  } catch (err) {
    if (err.description?.includes('parse')) {
      await bot.telegram.sendMessage(
        process.env.TELEGRAM_ADMIN_ID,
        `🐦 Auto-scheduled Tweet #${draft.id} — posts at ${formatScheduledTime(draft.scheduled_for)}. Tap Hold to cancel.`,
        keyboard
      );
    } else {
      throw err;
    }
  }
}

/**
 * Send a new draft notification to the admin.
 */
export async function notifyNewDraft(draft) {
  if (!bot || !process.env.TELEGRAM_ADMIN_ID) return;

  const emoji        = PILLAR_EMOJI[draft.pillar] || '📝';
  const platformIcon = PLATFORM_ICON[draft.platform] || '📱';
  const profileIcon  = draft.profile_type === 'personal' ? '👤' : '🏢';

  const header = [
    `${emoji} *New Draft Ready — #${draft.id}*`,
    `${platformIcon} ${draft.platform || 'linkedin'} · ${profileIcon} ${draft.profile_type === 'personal' ? 'Personal' : 'Company'}`,
    `📌 ${draft.pillar.replace(/_/g, ' ')} · ${draft.format.replace(/_/g, ' ')}`,
    draft.news_title ? `📰 Based on: ${draft.news_title}` : '',
    '─────────────────────',
    '',
    draft.content.slice(0, 3500),
  ].filter(Boolean).join('\n');

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Approve', `approve:${draft.id}`),
      Markup.button.callback('❌ Reject',  `reject:${draft.id}`),
    ],
    [
      Markup.button.callback('✏️ Edit',       `edit:${draft.id}`),
      Markup.button.callback('🔄 Regenerate', `regen:${draft.id}`),
    ],
  ]);

  try {
    const msg = await bot.telegram.sendMessage(
      process.env.TELEGRAM_ADMIN_ID,
      header,
      { ...keyboard, parse_mode: 'Markdown' }
    );
    // Store message ID so we can link replies back to draft
    await updateDraftStatus(draft.id, 'pending', { telegram_message_id: msg.message_id });
  } catch (err) {
    // Fallback: try without Markdown if parse error
    if (err.description?.includes('parse')) {
      await bot.telegram.sendMessage(
        process.env.TELEGRAM_ADMIN_ID,
        `New Draft #${draft.id} ready. Check the web UI.`,
        keyboard
      );
    } else {
      throw err;
    }
  }
}
