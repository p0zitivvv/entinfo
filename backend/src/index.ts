import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { initDatabase } from './db.js';
import { attachUser } from './auth.js';
import { getAiStatus } from './services/aiProvider.js';
import { loadCompleteKnowledgeBase } from './seed/kb/loader.js';
import { db } from './db.js';

import authRoutes from './routes/auth.js';
import curriculumRoutes from './routes/curriculum.js';
import documentsRoutes from './routes/documents.js';
import testsRoutes from './routes/tests.js';
import dashboardRoutes from './routes/dashboard.js';
import searchRoutes from './routes/search.js';
import assistantRoutes from './routes/assistant.js';
import adminRoutes from './routes/admin.js';

initDatabase();

const app = express();

// Basic security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (_req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Simple in-memory rate limiter for API routes
const hits = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const ip = req.ip || 'local';
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 240) {
    res.status(429).json({ error: 'Слишком много запросов. Повторите через минуту.' });
    return;
  }
  next();
});

app.use(express.json({ limit: '2mb' }));
app.use(attachUser);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'INFO ENT API',
    ai: getAiStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/curriculum', curriculumRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/tests', testsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/admin', adminRoutes);

// Serve built frontend in production
const distDir = path.join(config.rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'API endpoint not found' });
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : 'Внутренняя ошибка сервера';
  res.status(400).json({ error: message });
});

app.listen(config.port, () => {
  console.log(`INFO ENT Backend running on http://localhost:${config.port}`);
  try {
    const cnt = (db.prepare(`SELECT COUNT(*) as c FROM topics WHERE topic_code IS NOT NULL`).get() as { c: number }).c;
    if (cnt < 13) {
      loadCompleteKnowledgeBase();
    }
  } catch (err) {
    console.error('KB init error:', err);
  }
});
