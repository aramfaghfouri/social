# Omnix LI — Setup Guide

## Prerequisites
- Node.js 18+
- Docker Desktop running

---

## 1. Configure Environment

Edit `.env` with your values:

```
# Choose ONE of these:

# Option A — Direct Anthropic API
ANTHROPIC_API_KEY=sk-ant-...

# Option B — Azure AI Foundry (recommended, your Azure credits)
AZURE_API_KEY=<your-azure-key>
AZURE_ENDPOINT=https://<your-resource-name>.inference.ai.azure.com
AZURE_DEPLOYMENT=claude-sonnet-4-5

# Required
DATABASE_URL=postgresql://omnix:omnix_secret@localhost:5432/omnix_li
CLAUDE_MODEL=claude-sonnet-4-5

# Telegram (get token from @BotFather, get your ID from @userinfobot)
TELEGRAM_BOT_TOKEN=
TELEGRAM_ADMIN_ID=

# Your info
FOUNDER_NAME=<your name>
COMPANY_NAME=Omnix

# Twitter/X (get from developer.twitter.com → your app → OAuth 2.0 settings)
TW_CLIENT_ID=
TW_CLIENT_SECRET=
# Auto-post Twitter drafts without manual approval (true/false, default: false)
TW_AUTO_POST=true
```

### Azure AI Foundry endpoint format
Your endpoint is in Azure AI Foundry → your project → "Use this model" → the base URL
before `/models/`. Example: `https://omnix-ai.inference.ai.azure.com`

---

## 2. Start the Database

```bash
npm run db:start
```

Wait ~5 seconds for Postgres to initialize, then verify:
```bash
docker ps   # should show omnix_li_db running
```

---

## 3. Start the App

```bash
npm run dev
```

Open: **http://localhost:3000**

---

## 4. Set Up Telegram Bot

1. Message [@BotFather](https://t.me/BotFather) on Telegram
2. Send `/newbot`, follow prompts, copy the token into `.env` as `TELEGRAM_BOT_TOKEN`
3. Message [@userinfobot](https://t.me/userinfobot) to get your numeric user ID → `TELEGRAM_ADMIN_ID`
4. Restart the app

Test: Send `/help` to your new bot.

---

## 5. First Run — Ingest News

Click **"📡 Fetch News Now"** in the dashboard sidebar (or send `/generate` in Telegram).

This fetches all 33 RSS feeds and scores articles with Claude. Takes ~2-3 minutes.

---

## 6. First Run — Generate Drafts

Click **"🔄 Generate Today's Batch"** — this generates 5 posts (3 personal + 2 company).

Drafts will appear:
- In the **Pending** tab of the dashboard
- As Telegram messages with approve/reject buttons

---

## 7. Daily Workflow (30-60 min)

| Time | Action |
|---|---|
| **Morning** | Review overnight drafts in Telegram or dashboard |
| **Review** | Approve, edit, or regenerate each post |
| **Copy** | Hit "📋 Copy" → open LinkedIn → paste → schedule |
| **Schedule** | LinkedIn native scheduler (free, up to 3 months) |
| **Mark posted** | Hit "📤 Mark as Posted" to track what went live |

**Keyboard shortcuts in the modal:**
- `A` — Approve
- `R` — Reject
- `Esc` — Close

---

## 8. Automated Schedule

The system runs automatically:
| Time | Task |
|---|---|
| 6:00 AM | Ingest news feeds |
| 7:00 AM | Generate daily batch (5 posts) |
| 1:00 PM | Ingest news (midday refresh) |
| 6:00 PM | Ingest news (evening refresh) |

---

## Cost Estimate

- **News scoring**: ~100 articles/day × ~50 tokens = ~5,000 tokens/day
- **Post generation**: 5 posts × ~800 tokens = ~4,000 tokens/day
- **Total**: ~9,000 tokens/day ≈ **$0.45–1.00/day** (Claude Sonnet 4.5 pricing)

Well within Azure credits.

---

## Troubleshooting

**DB connection refused**: Make sure Docker is running — `npm run db:start`

**Telegram bot not responding**: Check `TELEGRAM_ADMIN_ID` matches your actual Telegram ID (numeric, not username)

**Azure API errors**: Verify your endpoint URL has no trailing slash and matches the format in Azure AI Foundry

**No news items appearing**: Some RSS feeds may be temporarily down — Google News feeds are the most reliable fallback
