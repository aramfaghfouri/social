import cron from 'node-cron';
import { generateDailyBatch }          from './contentGenerator.js';
import { ingestAllFeeds }              from './newsIngestion.js';
import { processScheduledPosts }       from './linkedinPost.js';
import { processScheduledTwitterPosts } from './twitterPost.js';

/**
 * Start all scheduled tasks.
 *
 * Schedule (all times local server time):
 *   06:00  — Ingest news feeds
 *   07:00  — Generate daily batch of drafts
 *   13:00  — Ingest news feeds (midday refresh)
 *   18:00  — Ingest news feeds (evening refresh for next morning)
 */
export function startScheduler() {
  console.log('[scheduler] Starting...');

  // News ingestion — 6am
  cron.schedule('0 6 * * *', async () => {
    console.log('[scheduler] Running morning news ingestion...');
    try {
      const count = await ingestAllFeeds();
      console.log(`[scheduler] Morning ingestion: ${count} new items`);
    } catch (err) {
      console.error('[scheduler] Morning ingestion failed:', err.message);
    }
  });

  // Daily content generation — 7am
  cron.schedule('0 7 * * *', async () => {
    console.log('[scheduler] Running daily content generation...');
    try {
      const result = await generateDailyBatch('cron');
      console.log(`[scheduler] Generated ${result.generated} drafts`);
    } catch (err) {
      console.error('[scheduler] Daily generation failed:', err.message);
    }
  });

  // Midday news refresh — 1pm
  cron.schedule('0 13 * * *', async () => {
    console.log('[scheduler] Running midday news ingestion...');
    try {
      const count = await ingestAllFeeds();
      console.log(`[scheduler] Midday ingestion: ${count} new items`);
    } catch (err) {
      console.error('[scheduler] Midday ingestion failed:', err.message);
    }
  });

  // Evening news refresh — 6pm
  cron.schedule('0 18 * * *', async () => {
    console.log('[scheduler] Running evening news ingestion...');
    try {
      const count = await ingestAllFeeds();
      console.log(`[scheduler] Evening ingestion: ${count} new items`);
    } catch (err) {
      console.error('[scheduler] Evening ingestion failed:', err.message);
    }
  });

  // Auto-post scheduled drafts — every minute
  cron.schedule('* * * * *', async () => {
    try {
      const liCount = await processScheduledPosts();
      const twCount = await processScheduledTwitterPosts();
      const total   = liCount + twCount;
      if (total > 0) console.log(`[scheduler] Auto-posted ${liCount} LinkedIn, ${twCount} Twitter`);
    } catch (err) {
      console.error('[scheduler] Auto-post check failed:', err.message);
    }
  });

  console.log('[scheduler] All cron jobs registered.');
}
