import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
dotenv.config();

// Resolves LLM config from LLM_MODEL prefix.
// e.g. LLM_MODEL=AZURE_CLAUDE_SONNET4.5 looks up:
//   AZURE_CLAUDE_SONNET4.5_ENDPOINT, _API_KEY, _MODEL, _API_VERSION
function buildClient() {
  const prefix = process.env.LLM_MODEL;

  if (prefix) {
    const endpoint   = process.env[`${prefix}_ENDPOINT`];
    const apiKey     = process.env[`${prefix}_API_KEY`];
    const apiVersion = process.env[`${prefix}_API_VERSION`];

    if (!endpoint || !apiKey) {
      throw new Error(`LLM_MODEL is set to "${prefix}" but ${prefix}_ENDPOINT or ${prefix}_API_KEY is missing in .env`);
    }

    return new Anthropic({
      apiKey,
      baseURL: endpoint.replace(/\/$/, ''),
      defaultHeaders: { 'api-key': apiKey },
      defaultQuery:   apiVersion ? { 'api-version': apiVersion } : {},
    });
  }

  // Fallback: direct Anthropic API
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('No LLM configured. Set LLM_MODEL or ANTHROPIC_API_KEY in .env');
  }
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

function resolveModel() {
  const prefix = process.env.LLM_MODEL;
  if (prefix) return process.env[`${prefix}_MODEL`] || 'claude-sonnet-4-5';
  return 'claude-sonnet-4-5';
}

const client = buildClient();
const MODEL  = resolveModel();

// Remove em dashes and en dashes, replacing with a plain hyphen-space where mid-sentence
// or stripping the surrounding space when used as a separator.
function sanitize(text) {
  return text
    .replace(/ [—–] /g, ', ')   // " — " → ", "
    .replace(/[—–]/g, '-');      // any remaining em/en dash → hyphen
}

/**
 * Core completion wrapper with retry on rate-limit (429).
 */
async function complete(systemPrompt, userPrompt, { maxTokens = 1000 } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const msg = await client.messages.create({
        model: MODEL,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      });
      return sanitize(msg.content[0].text.trim());
    } catch (err) {
      if (err.status === 429 && attempt < 3) {
        const wait = attempt * 5000;
        console.warn(`Rate limited, retrying in ${wait}ms...`);
        await new Promise(r => setTimeout(r, wait));
      } else {
        throw err;
      }
    }
  }
}

/**
 * Score a news item's relevance for Omnix's audience (0-10).
 * Returns integer relevance score.
 */
export async function scoreNewsRelevance(title, summary = '') {
  const text = await complete(
    `You score news article relevance for a specific audience.
Respond with ONLY a single integer from 0 to 10. No explanation.

Audience: life insurance agents, IUL specialists, financial advisors, agency owners.
Topics that are highly relevant (score 7-10): voice AI, speech AI, conversational AI,
AI in sales, insurance technology, InsurTech, AI sales tools, compliance technology,
sentiment analysis, sales coaching AI, financial planning technology, NLP in business.
Topics that are somewhat relevant (score 4-6): general AI agents, LLMs, sales methodology,
fintech broadly, financial regulation changes.
Topics that are not relevant (score 0-3): unrelated tech, politics, sports, consumer AI
products with no business angle, pure research papers.`,
    `Title: ${title}\nSummary: ${summary || '(none)'}`
  );
  const score = parseInt(text, 10);
  return isNaN(score) ? 0 : Math.min(10, Math.max(0, score));
}

/**
 * Generate a LinkedIn post draft.
 *
 * @param {object} params
 * @param {string} params.pillarLabel     - e.g. "Agent Pain Points"
 * @param {string} params.pillarDesc      - pillar description
 * @param {string} params.formatInstructions - format prompt
 * @param {string} params.profileType    - 'personal' | 'company'
 * @param {string} [params.newsTitle]    - optional news item to react to
 * @param {string} [params.newsUrl]      - optional URL for context
 * @param {string} [params.founderBio]
 * @param {string} [params.audienceContext]
 * @param {string} [params.extraContext] - any extra seed/direction
 */
export async function generatePost({
  pillarLabel,
  pillarDesc,
  pillarExamples = [],
  formatInstructions,
  profileType,
  newsTitle,
  newsUrl,
  founderBio,
  audienceContext,
  extraContext,
}) {
  const newsSection = newsTitle
    ? `\nNEWS ITEM TO REFERENCE:\nTitle: ${newsTitle}\n${newsUrl ? `URL: ${newsUrl}` : ''}\n`
    : '';

  const profileNote = profileType === 'company'
    ? `Write this as the company "${process.env.PRODUCT_NAME || 'Omnix'}" by ${process.env.COMPANY_NAME || 'Talkscriber'} — slightly more formal than personal, but still direct and human. Refer to "we" occasionally.`
    : 'Write this in first person as the founder — personal, direct, expert voice.';

  const examplesSection = pillarExamples.length
    ? `\nEXAMPLE TOPIC IDEAS FOR THIS PILLAR (use as inspiration, do not copy):\n${pillarExamples.map(e => `- ${e}`).join('\n')}\n`
    : '';

  const system = [
    founderBio,
    '',
    audienceContext,
    '',
    `PILLAR: ${pillarLabel}`,
    `PILLAR FOCUS: ${pillarDesc}`,
    examplesSection,
    profileNote,
    '',
    'RULES:',
    '- Never use buzzwords: game-changer, revolutionary, paradigm shift, leverage, synergy.',
    '- Never start with "I am excited to..." or "I am thrilled to..."',
    '- Be specific. Vague posts get ignored.',
    '- Write at a 9th-grade reading level but with expert credibility.',
    '- Max post length: 1300 characters (LinkedIn sweet spot).',
    '- Do not use markdown formatting (no **, no ##). LinkedIn renders plain text.',
    '- NEVER use em dashes (— or –). Use a comma, period, or rewrite the sentence instead.',
    '',
    'EMOJI RULES:',
    '- Use emojis intentionally and sparingly — 3 to 6 per post maximum.',
    '- Place one strong emoji at the very start of the first line to stop the scroll.',
    '- Use emojis to open bullet points or list items, not mid-sentence.',
    '- Choose emojis that are semantically accurate to the point being made.',
    '- Never stack multiple emojis together (no 🔥💥👇).',
    '- Avoid generic filler emojis: 👍 ❤️ 😊 🙌 💯 🚀 — use specific ones instead.',
    `- Pillar-appropriate emoji sets:
      Pain points / mistakes:  ⚠️ 🎯 📉 🔍 💬
      Education / IUL / tax:   📊 💡 🧮 📋 💰
      Voice AI / tech news:    🎙️ 🤖 📡 🔬 🧠
      PCM / communication:     🧠 🎭 👁️ 🗣️ 🔄
      Compliance / risk:       ⚖️ 🚨 📜 🔒 ✅
      Product spotlight:       ✨ 🛠️ 📱 💻 🎯
      Founder insight:         💡 📐 🔭 🧩 📈
      Social proof / results:  🏆 📈 ✅ 💪 🎉`,
  ].filter(Boolean).join('\n');

  const user = [
    `Generate a LinkedIn post for the "${pillarLabel}" content pillar.`,
    newsSection,
    extraContext ? `DIRECTION / SEED IDEA: ${extraContext}` : '',
    '',
    'POST FORMAT INSTRUCTIONS:',
    formatInstructions,
  ].filter(Boolean).join('\n');

  return complete(system, user, { maxTokens: 800 });
}

/**
 * Regenerate a post with an improved prompt, incorporating editor notes.
 */
export async function regeneratePost(originalPost, editorNotes, context) {
  const system = `${context.founderBio}\n\n${context.audienceContext}\n\nYou are rewriting a LinkedIn post based on editor feedback. Improve the post significantly based on the notes provided. Keep the same pillar and format intent but make it better.`;

  const user = `ORIGINAL POST:\n${originalPost}\n\nEDITOR NOTES:\n${editorNotes}\n\nRewrite the post incorporating the feedback. Output only the improved post text.`;

  return complete(system, user, { maxTokens: 800 });
}

/**
 * Generate a short summary of a news article for internal display.
 */
export async function summarizeArticle(title, content = '') {
  if (!content) return title;
  return complete(
    'Summarize news articles in 2-3 sentences. Be factual and concise. No opinions.',
    `Title: ${title}\n\nContent: ${content.slice(0, 2000)}`
  );
}
