import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

import draftsRouter   from './routes/drafts.js';
import newsRouter     from './routes/news.js';
import generateRouter from './routes/generate.js';
import linkedinRouter from './routes/linkedin.js';
import twitterRouter  from './routes/twitter.js';
import { initTelegramBot } from './services/telegram.js';
import { startScheduler }  from './services/scheduler.js';
import { runMigrations }   from './db/migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve static frontend
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// API routes
app.use('/api/drafts',   draftsRouter);
app.use('/api/news',     newsRouter);
app.use('/api/generate', generateRouter);
app.use('/api/linkedin', linkedinRouter);
app.use('/api/twitter',  twitterRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Identity config — exposes non-sensitive env vars to the frontend
app.get('/api/config', (req, res) => {
  res.json({
    company:    process.env.COMPANY_NAME   || 'Talkscriber',
    product:    process.env.PRODUCT_NAME   || 'Omnix',
    founder1:   process.env.FOUNDER_1_NAME || 'Aram Faghfouri',
    founder2:   process.env.FOUNDER_2_NAME || 'Aidin Faghfouri',
    li: {
      founder1: process.env.LI_PERSONAL_FOUNDER_1_URL || '',
      founder2: process.env.LI_PERSONAL_FOUNDER_2_URL || '',
      company:  process.env.LI_COMPANY_URL            || '',
    },
  });
});

// SPA fallback — serve index.html for any non-API route
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
  }
});

app.listen(PORT, async () => {
  console.log(`\n🚀 Omnix LI running at http://localhost:${PORT}\n`);

  // Apply any pending DB migrations
  await runMigrations();

  // Start Telegram bot
  initTelegramBot();

  // Start cron scheduler
  startScheduler();
});
