// RSS feed sources for news ingestion
// Each feed is fetched daily; Claude scores relevance 0-10 before storing

export const FEEDS = [
  // ─── Voice AI / Speech AI ───────────────────────────────────────────────────
  {
    name: 'Voicebot.ai',
    url: 'https://voicebot.ai/feed/',
    category: 'voice_ai',
  },
  {
    name: 'Voicebot.ai – Voice Assistants',
    url: 'https://voicebot.ai/category/voice-assistant/feed/',
    category: 'voice_ai',
  },
  {
    name: 'TechCrunch – Voice AI',
    url: 'https://techcrunch.com/tag/voice-ai/feed/',
    category: 'voice_ai',
  },
  {
    name: 'TechCrunch – Speech Recognition',
    url: 'https://techcrunch.com/tag/speech-recognition/feed/',
    category: 'voice_ai',
  },
  {
    name: 'Google News – Voice AI & Speech',
    url: 'https://news.google.com/rss/search?q=voice+AI+speech+technology&hl=en-US&gl=US&ceid=US:en',
    category: 'voice_ai',
  },
  {
    name: 'Google News – Conversational AI / STT / TTS',
    url: 'https://news.google.com/rss/search?q=conversational+AI+STT+TTS&hl=en-US&gl=US&ceid=US:en',
    category: 'voice_ai',
  },
  {
    name: 'Google News – ElevenLabs / Deepgram / AssemblyAI',
    url: 'https://news.google.com/rss/search?q=ElevenLabs+Deepgram+AssemblyAI+speech+AI&hl=en-US&gl=US&ceid=US:en',
    category: 'voice_ai',
  },
  {
    name: 'Hugging Face Blog',
    url: 'https://huggingface.co/blog/feed.xml',
    category: 'voice_ai',
  },

  // ─── AI in Sales / Sales Enablement ─────────────────────────────────────────
  {
    name: 'HubSpot Sales Blog',
    url: 'https://blog.hubspot.com/sales/rss.xml',
    category: 'sales_ai',
  },
  {
    name: 'Salesforce Blog – Sales',
    url: 'https://www.salesforce.com/blog/category/sales/feed/',
    category: 'sales_ai',
  },
  {
    name: 'Google News – AI Sales Enablement',
    url: 'https://news.google.com/rss/search?q=AI+sales+enablement+technology&hl=en-US&gl=US&ceid=US:en',
    category: 'sales_ai',
  },
  {
    name: 'Google News – Gong / Clari / Chorus',
    url: 'https://news.google.com/rss/search?q=Gong+Chorus+Clari+sales+AI&hl=en-US&gl=US&ceid=US:en',
    category: 'sales_ai',
  },
  {
    name: 'Google News – AI Voice Agents for Sales',
    url: 'https://news.google.com/rss/search?q=AI+voice+agents+sales&hl=en-US&gl=US&ceid=US:en',
    category: 'sales_ai',
  },

  // ─── InsurTech ───────────────────────────────────────────────────────────────
  {
    name: 'Coverager',
    url: 'https://coverager.com/feed/',
    category: 'insurtech',
  },
  {
    name: 'Insurtech Insights',
    url: 'https://www.insurtechinsights.com/feed/',
    category: 'insurtech',
  },
  {
    name: 'Google News – InsurTech',
    url: 'https://news.google.com/rss/search?q=insurtech+insurance+technology&hl=en-US&gl=US&ceid=US:en',
    category: 'insurtech',
  },
  {
    name: 'Google News – InsurTech AI Startups',
    url: 'https://news.google.com/rss/search?q=insurtech+AI+insurance+technology+startup&hl=en-US&gl=US&ceid=US:en',
    category: 'insurtech',
  },
  {
    name: 'AI News',
    url: 'https://www.artificialintelligence-news.com/feed/',
    category: 'insurtech',
  },

  // ─── LLMs / AI Agents / GenAI ────────────────────────────────────────────────
  {
    name: 'TechCrunch – AI',
    url: 'https://techcrunch.com/category/artificial-intelligence/feed/',
    category: 'ai_agents',
  },
  {
    name: 'VentureBeat – AI',
    url: 'https://venturebeat.com/category/ai/feed/',
    category: 'ai_agents',
  },
  {
    name: 'Google News – LLMs / AI Agents',
    url: 'https://news.google.com/rss/search?q=LLM+AI+agents+generative+AI&hl=en-US&gl=US&ceid=US:en',
    category: 'ai_agents',
  },
  {
    name: 'Google News – AI Agent Enterprise',
    url: 'https://news.google.com/rss/search?q=AI+agent+automation+enterprise&hl=en-US&gl=US&ceid=US:en',
    category: 'ai_agents',
  },
  {
    name: "Ben's Bites",
    url: 'https://www.bensbites.com/feed',
    category: 'ai_agents',
  },
  {
    name: 'The AiEdge Newsletter',
    url: 'https://newsletter.theaiedge.io/feed',
    category: 'ai_agents',
  },
  {
    name: 'Gradient Flow',
    url: 'https://gradientflow.com/feed/',
    category: 'ai_agents',
  },
  {
    name: 'Microsoft AI Blog',
    url: 'https://blogs.microsoft.com/ai/feed/',
    category: 'ai_agents',
  },

  // ─── FinTech / Financial Planning ────────────────────────────────────────────
  {
    name: 'Finovate',
    url: 'https://finovate.com/feed/',
    category: 'fintech',
  },
  {
    name: 'PYMNTS',
    url: 'https://www.pymnts.com/feed/',
    category: 'fintech',
  },
  {
    name: 'Google News – FinTech / Financial Planning',
    url: 'https://news.google.com/rss/search?q=fintech+financial+planning+technology&hl=en-US&gl=US&ceid=US:en',
    category: 'fintech',
  },
  {
    name: 'Google News – WealthTech',
    url: 'https://news.google.com/rss/search?q=wealthtech+robo+advisor+fintech&hl=en-US&gl=US&ceid=US:en',
    category: 'fintech',
  },

  // ─── Reddit ───────────────────────────────────────────────────────────────────
  {
    name: 'Reddit – r/MachineLearning',
    url: 'https://www.reddit.com/r/MachineLearning/.rss?limit=20&sort=new',
    category: 'ai_agents',
  },
  {
    name: 'Reddit – r/speechtech',
    url: 'https://www.reddit.com/r/speechtech/.rss?limit=20&sort=new',
    category: 'voice_ai',
  },
  {
    name: 'Reddit – r/insurtech',
    url: 'https://www.reddit.com/r/insurtech/.rss?limit=20&sort=new',
    category: 'insurtech',
  },
];

// Minimum relevance score (0–10) to store a news item
export const RELEVANCE_THRESHOLD = 5;

// Max items to store per feed fetch (to avoid flooding)
export const MAX_ITEMS_PER_FEED = 5;
