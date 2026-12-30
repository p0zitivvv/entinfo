import { Router } from 'express';
import { z } from 'zod';
import { db, newId, nowIso, safeJsonParse } from '../db.js';
import { requireAdmin } from '../auth.js';
import { getAiStatus } from '../services/aiProvider.js';
import { generateLessonForTopic } from '../services/lessonGenerator.js';
import { generateQuestionsForTopic } from '../services/testGenerator.js';
import { verifyLessonQuality, verifyQuestionQuality } from '../services/qualityControl.js';

const router = Router();

router.use(requireAdmin);

router.get('/overview', (_req, res) => {
  const aiStatus = getAiStatus();
  const docs = db.prepare('SELECT COUNT(*) as c FROM documents').get() as { c: number };
  const chunks = db.prepare('SELECT COUNT(*) as c FROM document_chunks').get() as { c: number };
  const topics = db.prepare('SELECT status, COUNT(*) as c FROM topics GROUP BY status').all();
  const lessons = db.prepare('SELECT status, COUNT(*) as c FROM lessons GROUP BY status').all();
  const questions = db.prepare('SELECT status, COUNT(*) as c FROM questions GROUP BY status').all();
  const tokensRow = db.prepare('SELECT COALESCE(SUM(tokens_used), 0) as total FROM ai_jobs').get() as { total: number };
  const recentJobs = db
    .prepare('SELECT * FROM ai_jobs ORDER BY created_at DESC LIMIT 20')
    .all() as Array<Record<string, unknown>>;

  res.json({
    ai: aiStatus,
    counts: {
      documents: docs.c,
      chunks: chunks.c,
      tokens_used: tokensRow.total,
      topics_by_status: topics,
      lessons_by_status: lessons,
      questions_by_status: questions,
    },
    jobs: recentJobs.map((j) => ({ ...j, result: safeJsonParse(j.result, null) })),
  });
});

router.get('/content', (_req, res) => {
  const topics = db
    .prepare(
      `SELECT t.*, s.title_ru as section_title,
              l.id as lesson_id, l.status as lesson_status, l.quality_score, l.version, l.generated_by,
              (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id) as question_count
       FROM topics t
       JOIN curriculum_sections s ON s.id = t.section_id
       LEFT JOIN lessons l ON l.topic_id = t.id
       ORDER BY s.order_index ASC, t.order_index ASC`
    )
    .all();

  const questions = db
    .prepare(
      `SELECT q.id, q.topic_id, q.question_type, q.prompt, q.difficulty, q.status, q.verified, q.source_ref,
              t.title_ru as topic_title
       FROM questions q
       JOIN topics t ON t.id = q.topic_id
       ORDER BY q.updated_at DESC
       LIMIT 60`
    )
    .all();

  res.json({ topics, questions });
});

router.post('/topics', (req, res) => {
  const schema = z.object({
    section_id: z.string(),
    title_ru: z.string().min(3),
    summary_ru: z.string().default(''),
    difficulty: z.enum(['basic', 'medium', 'hard']).default('medium'),
    in_ent_spec: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Проверьте данные темы' });
    return;
  }

  const slug =
    parsed.data.title_ru
      .toLowerCase()
      .replace(/[^a-zа-яё0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) +
    '-' +
    Math.random().toString(36).slice(2, 6);

  const id = newId();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO topics (id, section_id, slug, title_ru, summary_ru, difficulty, in_ent_spec, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?)`
  ).run(
    id,
    parsed.data.section_id,
    slug,
    parsed.data.title_ru,
    parsed.data.summary_ru,
    parsed.data.difficulty,
    parsed.data.in_ent_spec ? 1 : 0,
    ts,
    ts
  );
  res.status(201).json({ id, slug });
});

router.post('/topics/:id/generate-lesson', async (req, res) => {
  try {
    const result = await generateLessonForTopic(String(req.params.id), req.user!.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Ошибка генерации урока' });
  }
});

router.post('/topics/:id/generate-questions', async (req, res) => {
  try {
    const count = Number(req.body.count || 3);
    const result = await generateQuestionsForTopic(String(req.params.id), count, req.user!.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ошибка генерации тестов' });
  }
});

router.put('/lessons/:id', (req, res) => {
  const schema = z.object({
    simple_explanation: z.string().optional(),
    summary: z.string().optional(),
    status: z.enum(['DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные урока' });
    return;
  }

  const lesson = db.prepare('SELECT id, topic_id, status FROM lessons WHERE id = ?').get(req.params.id) as
    | { id: string; topic_id: string; status: string }
    | undefined;
  if (!lesson) {
    res.status(404).json({ error: 'Урок не найден' });
    return;
  }

  const ts = nowIso();
  if (parsed.data.simple_explanation !== undefined) {
    db.prepare('UPDATE lessons SET simple_explanation = ?, updated_at = ? WHERE id = ?').run(
      parsed.data.simple_explanation,
      ts,
      lesson.id
    );
  }
  if (parsed.data.summary !== undefined) {
    db.prepare('UPDATE lessons SET summary = ?, updated_at = ? WHERE id = ?').run(parsed.data.summary, ts, lesson.id);
  }
  if (parsed.data.status) {
    db.prepare('UPDATE lessons SET status = ?, updated_at = ? WHERE id = ?').run(parsed.data.status, ts, lesson.id);
    db.prepare('UPDATE topics SET status = ?, updated_at = ? WHERE id = ?').run(parsed.data.status, ts, lesson.topic_id);
    db.prepare(
      `INSERT INTO content_reviews (id, entity_type, entity_id, reviewer_id, previous_status, new_status, passed, comment, created_at)
       VALUES (?, 'lesson', ?, ?, ?, ?, 1, ?, ?)`
    ).run(newId(), lesson.id, req.user!.id, lesson.status, parsed.data.status, 'Ручное обновление статуса администратором', ts);
  }

  res.json({ ok: true });
});

router.post('/lessons/:id/verify', (req, res) => {
  try {
    const report = verifyLessonQuality(String(req.params.id), req.user!.id);
    res.json(report);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Ошибка проверки' });
  }
});

router.post('/questions/:id/status', (req, res) => {
  const status = String(req.body.status || '');
  if (!['DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED'].includes(status)) {
    res.status(400).json({ error: 'Некорректный статус' });
    return;
  }
  const qId = String(req.params.id);
  const report = verifyQuestionQuality(qId);
  if (status === 'PUBLISHED' && !report.passed) {
    res.status(400).json({ error: 'Нельзя опубликовать вопрос, не прошедший проверку качества', report });
    return;
  }
  db.prepare('UPDATE questions SET status = ?, updated_at = ? WHERE id = ?').run(status, nowIso(), qId);
  res.json({ ok: true, report });
});

router.post('/batch-approve', (req, res) => {
  const schema = z.object({
    lesson_ids: z.array(z.string()).default([]),
    question_ids: z.array(z.string()).default([]),
    publish: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректный список ID' });
    return;
  }

  const targetStatus = parsed.data.publish ? 'PUBLISHED' : 'APPROVED';
  let approvedLessons = 0;
  let approvedQuestions = 0;
  const ts = nowIso();

  for (const id of parsed.data.lesson_ids) {
    const report = verifyLessonQuality(id, req.user!.id);
    if (report.passed) {
      db.prepare('UPDATE lessons SET status = ?, updated_at = ? WHERE id = ?').run(targetStatus, ts, id);
      const l = db.prepare('SELECT topic_id FROM lessons WHERE id = ?').get(id) as { topic_id: string } | undefined;
      if (l) db.prepare('UPDATE topics SET status = ?, updated_at = ? WHERE id = ?').run(targetStatus, ts, l.topic_id);
      approvedLessons += 1;
    }
  }

  for (const id of parsed.data.question_ids) {
    const report = verifyQuestionQuality(id);
    if (report.passed) {
      db.prepare('UPDATE questions SET status = ?, updated_at = ? WHERE id = ?').run(targetStatus, ts, id);
      approvedQuestions += 1;
    }
  }

  res.json({ ok: true, approved_lessons: approvedLessons, approved_questions: approvedQuestions, status: targetStatus });
});

export default router;
