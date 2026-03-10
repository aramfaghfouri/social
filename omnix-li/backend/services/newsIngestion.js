import Parser from 'rss-parser';
import { FEEDS, RELEVANCE_THRESHOLD, MAX_ITEMS_PER_FEED } from '../config/feeds.js';
import { insertNewsItem } from '../db/index.js';
import { scoreNewsRelevance } from './claude.js';

const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; OmnixBot/1.0)',
  },
});

/**
 * Fetch one RSS feed, score items, store relevant ones.
 * Returns count of newly stored items.
 */
async function processFeed(feed) {
  let items;
  try {
    const parsed = await parser.parseURL(feed.url);
    items = (parsed.items || []).slice(0, MAX_ITEMS_PER_FEED);
  } catch (err) {
    console.warn(`[news] Failed to fetch feed "${feed.name}": ${err.message}`);
    return 0;
  }

  let stored = 0;
  for (const item of items) {
    const title   = item.title?.trim();
    const url     = item.link?.trim();
    if (!title || !url) continue;

    const summary     = item.contentSnippet || item.summary || '';
    const published_at = item.pubDate ? new Date(item.pubDate) : null;

    // Score relevance via Claude
    let relevance_score = 0;
    try {
      relevance_score = await scoreNewsRelevance(title, summary);
    } catch (err) {
      console.warn(`[news] Scoring failed for "${title}": ${err.message}`);
      relevance_score = 5; // default: store and let human decide
    }

    if (relevance_score < RELEVANCE_THRESHOLD) {
      console.log(`[news] Skipped (score ${relevance_score}): ${title}`);
      continue;
    }

    try {
      const row = await insertNewsItem({
        source_name: feed.name,
        category: feed.category,
        title,
        url,
        summary: summary.slice(0, 500),
        published_at,
        relevance_score,
      });
      if (row) {
        stored++;
        console.log(`[news] Stored (score ${relevance_score}): ${title}`);
      }
    } catch (err) {
      console.warn(`[news] DB insert failed for "${title}": ${err.message}`);
    }
  }

  return stored;
}

/**
 * Run ingestion across all feeds (sequentially to avoid rate-limiting Claude).
 */
export async function ingestAllFeeds() {
  console.log(`[news] Starting ingestion of ${FEEDS.length} feeds...`);
  let total = 0;

  for (const feed of FEEDS) {
    const count = await processFeed(feed);
    total += count;
    // Small delay between feeds to be polite to servers
    await new Promise(r => setTimeout(r, 500));
  }

  console.log(`[news] Ingestion complete. ${total} new items stored.`);
  return total;
}

/**
 * Ingest a single category of feeds.
 */
export async function ingestCategory(category) {
  const feeds = FEEDS.filter(f => f.category === category);
  let total = 0;
  for (const feed of feeds) {
    total += await processFeed(feed);
  }
  return total;
}
