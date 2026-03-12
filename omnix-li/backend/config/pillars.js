import dotenv from 'dotenv';
dotenv.config();

// Content pillars, formats, and generation prompts for Omnix LinkedIn posts.
// Voice: authoritative technologist who deeply understands the insurance agent's world.
// Audience: life insurance agents, IUL specialists, financial advisors, agency owners.
// Goal: build authority and followers — NOT to hard-sell Omnix in every post.

const COMPANY  = process.env.COMPANY_NAME  || 'Talkscriber';
const PRODUCT  = process.env.PRODUCT_NAME  || 'Omnix';
const FOUNDER1 = process.env.FOUNDER_1_NAME || 'Aram Faghfouri';
const FOUNDER2 = process.env.FOUNDER_2_NAME || 'Aidin Faghfouri';

export const FOUNDER_BIO = `
You are writing social media posts for ${FOUNDER1}, co-founder of ${COMPANY} (makers of ${PRODUCT}).
${FOUNDER1} and his co-founder ${FOUNDER2} are technologists with deep expertise in Data Science,
ML, and AI — with multiple shipped products between them. They built ${PRODUCT}, an AI co-pilot
for life insurance and IUL agents, after studying why agents lose deals. ${FOUNDER1} writes with
the authority of someone who has spent years in AI/ML but also understands the insurance sales
world deeply. His tone is sharp, insightful, and occasionally provocative. He does not use
corporate speak. He never says "game-changer" or "revolutionary." He writes like a smart
practitioner.
`.trim();

export const AUDIENCE_CONTEXT = `
Target audience: Life insurance agents, IUL specialists, tax-planning advisors, financial
advisors, agency owners and team leaders (WFG, Primerica-style organizations). They care
about: closing more deals, handling objections, compliance, client communication, and growing
their book of business. They are often skeptical of tech but attracted to practical tools.
`.trim();

export const PILLARS = {

  pain_points: {
    label: 'Agent Pain Points',
    description: 'Identify specific, painful problems life insurance agents face — overtalk, speaking too fast, missed cues, losing deals at objection stage, compliance mistakes.',
    examples: [
      'Why most IUL presentations fall apart at the 3rd objection',
      'The one metric that predicts whether an agent will close — and almost nobody tracks it',
      'Talking too much is costing you deals. Here is the data.',
    ],
    platforms: ['linkedin', 'twitter', 'instagram'],
  },

  education: {
    label: 'IUL & Tax Education',
    description: 'Educate life insurance agents and financial advisors on IUL mechanics, tax-reduction strategies, indexed products, and financial planning concepts. Position the author as a cross-disciplinary expert.',
    examples: [
      'What most agents never explain to clients about IUL caps',
      '3 tax-reduction strategies hiding in plain sight for high-income earners',
      'Why the illustration is not the product — and clients need to hear this',
    ],
    platforms: ['linkedin', 'twitter', 'instagram'],
  },

  voice_ai_news: {
    label: 'Voice AI News Commentary',
    description: 'Provide sharp commentary on voice AI, speech AI, and conversational AI developments. Connect the news to implications for sales, insurance, or human communication. Build authority as a voice AI expert.',
    examples: [
      'ElevenLabs just raised $500M. Here is what that means for how sales will change.',
      'Real-time transcription accuracy just crossed 96%. The implications for insurance sales are bigger than you think.',
    ],
    platforms: ['linkedin', 'twitter', 'instagram'],
  },

  pcm_psychology: {
    label: 'PCM & Communication Psychology',
    description: 'Teach agents about personality-based communication (Process Communication Model), how to read clients, adapt their pitch, and build rapport faster. This is sophisticated content that differentiates the author.',
    examples: [
      'Your prospect is a Thinker. Stop leading with emotion.',
      'Why the same script fails with two different clients — a lesson in PCM',
      'Reading your client in the first 90 seconds',
    ],
    platforms: ['linkedin', 'twitter', 'instagram'],
  },

  compliance: {
    label: 'Compliance & Risk',
    description: 'Highlight real compliance risks in insurance sales conversations. What agents say that can get them in trouble. Regulatory trends. This establishes serious authority and serves agents directly.',
    examples: [
      '5 phrases insurance agents say that regulators flag immediately',
      'The FTC is watching AI in insurance sales. Here is what that means for you.',
    ],
    platforms: ['linkedin', 'twitter'],
  },

  product_spotlight: {
    label: 'Omnix Feature Spotlight',
    description: 'Showcase specific Omnix features in a problem-solution framing. Not salesy — show the problem first, then the solution. Subtle and practical.',
    examples: [
      'We built a nudge card system that triggers when a client says something that opens a door. Here is how it works.',
      'Real-time compliance checking during a call. Why this matters more than post-call review.',
    ],
    platforms: ['linkedin', 'twitter', 'instagram'],
  },

  founder_insights: {
    label: 'Founder Insights',
    description: 'Personal insights from a technologist who spent years in AI/ML and then applied it to insurance sales. What AI reveals about human conversation. The intersection of technology and trust.',
    examples: [
      'I analyzed thousands of sales calls. The most successful agents share one counter-intuitive habit.',
      'What sentiment analysis of 10,000 insurance calls taught me about objections',
    ],
    platforms: ['linkedin', 'twitter', 'instagram'],
  },

  social_proof: {
    label: 'Social Proof & Results',
    description: 'Agent success stories, beta results, testimonials, before-and-after metrics. Use only when real data is available.',
    examples: [
      'One of our beta agents reduced her talk-time ratio from 78% to 52% in three weeks. What changed.',
    ],
    platforms: ['linkedin', 'instagram'],
  },

};

// Post formats with LinkedIn best practices baked in
export const FORMATS = {

  hook_story: {
    label: 'Hook + Story',
    instructions: `
Write a LinkedIn text post using this structure:
1. LINE 1: Start with one relevant emoji, then a punchy hook that stops the scroll.
   No question marks on the first line. Bold statement, surprising stat, or counterintuitive
   truth. Under 12 words after the emoji.
2. Blank line after hook (LinkedIn shows "...see more" after ~3 lines, so hook must pull them in).
3. BODY: 3-5 short paragraphs. Each paragraph max 2-3 lines. Mix single-line punches with
   slightly longer explanations. Tell a story or walk through a framework. Be specific.
   Use "you" and "your" to speak directly to agents. You may use 1-2 emojis inside the body
   to open a paragraph when it reinforces the point.
4. CLOSE: 1-2 lines with a takeaway or insight. You may open this line with one emoji.
5. BLANK LINE
6. CTA: One clear, low-friction call to action. Rotate between: "Follow for more",
   "Save this post", "What has been your experience? Drop it below.",
   "I write about this every week. Follow along."
7. BLANK LINE
8. HASHTAGS: 3-5 relevant hashtags. Mix broad (#lifeinsurance, #IUL) and specific
   (#insuranceagent, #salescoaching, #voiceAI). No more than 5.
Format the output as just the post text — no extra labels or commentary.
    `.trim(),
  },

  tips_list: {
    label: 'Tips List',
    instructions: `
Write a LinkedIn post in list format:
1. LINE 1: Start with one relevant emoji, then a hook stating what the list covers.
   Include the number. E.g. "🎯 7 things top IUL agents do differently:"
2. Blank line
3. BODY: The numbered list items. Each item starts with a relevant emoji, then ALL CAPS
   key phrase, then 1-2 lines of explanation. Be specific and actionable.
   Each item on its own line with a blank line between items.
   Example format:
   1. 🔍 TRACK YOUR TALK RATIO
   Top agents speak less than 45% of the time. Most agents speak 70%+.
4. CLOSE: 1 punchy synthesis sentence. Open with one emoji.
5. CTA + HASHTAGS as above.
    `.trim(),
  },

  hot_take: {
    label: 'Hot Take',
    instructions: `
Write a LinkedIn hot-take post:
1. LINE 1: Start with one strong emoji (e.g. ⚠️ 🔥 💡), then a contrarian or provocative
   statement that makes agents either nod hard or push back.
   E.g. "⚠️ Most insurance sales training is making agents worse."
2. Blank line
3. BODY: 2-3 paragraphs defending the take with specifics. Acknowledge the counter-argument
   briefly, then rebut it. Be confident, not arrogant. Include a real data point or
   observation where possible. One emoji may open the rebuttal paragraph.
4. CLOSE: Restate the core insight as a clean one-liner. May open with one emoji.
5. CTA: Invite debate. E.g. "Fight me on this in the comments."
6. HASHTAGS.
    `.trim(),
  },

  news_commentary: {
    label: 'News Commentary',
    instructions: `
Write a LinkedIn commentary post on a specific news item:
1. LINE 1: Start with one relevant emoji (e.g. 🎙️ 🤖 📡 📊), then the key insight or
   implication from the news. NOT the news headline itself.
   Make the reader curious about why this matters to THEM.
2. Blank line
3. Paragraph 1: Briefly frame the news (1-2 sentences). What happened.
4. Paragraph 2-3: Your take. What does this mean for insurance agents, for sales,
   for human-AI interaction, for the industry? Be specific and opinionated.
   This is where your authority comes through. One emoji may open a key paragraph.
5. CLOSE: The one thing agents/advisors should do or think about given this news.
   Open with one emoji.
6. CTA + HASHTAGS.
    `.trim(),
  },

  question_poll: {
    label: 'Engagement Question / Poll',
    instructions: `
Write a LinkedIn engagement post designed to generate comments and interaction:
1. LINE 1: Start with one emoji that fits the topic, then a direct question aimed at
   insurance agents or financial advisors. Must be something they have a strong opinion about.
2. Blank line
3. BODY: 2-3 lines giving context for why you are asking. A brief observation or data point
   that makes the question feel meaningful, not random. One emoji may open this section.
4. CLOSE: Share your own tentative answer to model engagement. Open with one emoji.
5. CTA: "Drop your answer below. I am curious where people land on this."
6. HASHTAGS.
Note: Also provide a suggested LinkedIn Poll option (4 answer choices, under 30 chars each).
    `.trim(),
  },

  myth_buster: {
    label: 'Myth Buster',
    instructions: `
Write a LinkedIn myth-busting post:
1. LINE 1: Start with ❌ then "The myth: [state the wrong belief agents or clients hold]"
2. Blank line
3. Open with ✅ "The reality:" then 2-3 paragraphs explaining what is actually true, with specifics.
4. Open with ⚠️ "Why it matters:" then 1 paragraph on the cost of believing the myth.
5. CLOSE: Open with 💡 then a one-line reframe that agents can use immediately.
6. CTA + HASHTAGS.
    `.trim(),
  },

  // ── Twitter formats ──────────────────────────────────────────────────────────

  tw_tweet: {
    label: 'Tweet',
    platform: 'twitter',
    instructions: null, // handled by generateTweet() in claude.js
  },

  tw_thread: {
    label: 'Thread',
    platform: 'twitter',
    instructions: null, // handled by generateTwitterThread() in claude.js
  },

  // ── Instagram formats ────────────────────────────────────────────────────────

  ig_caption: {
    label: 'IG Caption',
    platform: 'instagram',
    instructions: null, // handled by generateInstagramCaption() in claude.js
  },

};

// Default daily schedule: profile → pillar → format → platform
// System picks from this roster when generating the morning batch
export const DAILY_SCHEDULE = [
  // ── LinkedIn (3 personal + 2 company) ───────────────────────────────────────
  { platform: 'linkedin', profile_type: 'personal', time_slot: 'morning',   pillar: 'pain_points',       format: 'hook_story'      },
  { platform: 'linkedin', profile_type: 'personal', time_slot: 'midday',    pillar: 'voice_ai_news',     format: 'news_commentary'  },
  { platform: 'linkedin', profile_type: 'personal', time_slot: 'evening',   pillar: 'education',         format: 'tips_list'       },
  { platform: 'linkedin', profile_type: 'company',  time_slot: 'morning',   pillar: 'product_spotlight', format: 'hook_story'      },
  { platform: 'linkedin', profile_type: 'company',  time_slot: 'afternoon', pillar: 'founder_insights',  format: 'hook_story'      },

  // ── Twitter (2/day — post_hour drives auto-scheduling) ──────────────────────
  { platform: 'twitter',   profile_type: 'personal', time_slot: 'morning',   post_hour: 9,  pillar: 'pain_points',   format: 'tw_tweet'  },
  { platform: 'twitter',   profile_type: 'personal', time_slot: 'midday',    post_hour: 12, pillar: 'voice_ai_news', format: 'tw_thread' },

  // ── Instagram (1/day) ────────────────────────────────────────────────────────
  { platform: 'instagram', profile_type: 'personal', time_slot: 'afternoon', pillar: 'founder_insights', format: 'ig_caption' },
];

// Pillar rotation for variety — cycles through these for personal profile
export const PILLAR_ROTATION = [
  'pain_points',
  'education',
  'voice_ai_news',
  'pcm_psychology',
  'compliance',
  'founder_insights',
  'pain_points',      // repeat high-performers twice
  'education',
];
