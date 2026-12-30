import { Router } from 'express';
import { z } from 'zod';
import { db, newId, nowIso, safeJsonParse } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

const startSchema = z.object({
  mode: z.enum(['quick', 'topic', 'section', 'random', 'hard', 'ent', 'mistakes']),
  topic_id: z.string().optional(),
  section_id: z.string().optional(),
  count: z.number().int().min(1).max(40).optional(),
});

function loadQuestionsWithOptions(questionIds: string[], includeAnswers: boolean) {
  if (questionIds.length === 0) return [];
  return questionIds
    .map((id) => {
      const q = db
        .prepare(
          `SELECT q.id, q.topic_id, q.question_type, q.prompt, q.code_snippet, q.difficulty, q.source_ref, q.explanation,
                  t.title_ru as topic_title, s.title_ru as section_title, s.id as section_id
           FROM questions q
           JOIN topics t ON t.id = q.topic_id
           JOIN curriculum_sections s ON s.id = t.section_id
           WHERE q.id = ?`
        )
        .get(id) as Record<string, unknown> | undefined;
      if (!q) return null;

      const options = db
        .prepare(
          includeAnswers
            ? 'SELECT id, label, text, is_correct, match_target, explanation_why_wrong FROM answer_options WHERE question_id = ? ORDER BY order_index ASC'
            : 'SELECT id, label, text, match_target FROM answer_options WHERE question_id = ? ORDER BY order_index ASC'
        )
        .all(id);

      const out: Record<string, unknown> = {
        id: q.id,
        topic_id: q.topic_id,
        topic_title: q.topic_title,
        section_id: q.section_id,
        section_title: q.section_title,
        question_type: q.question_type,
        prompt: q.prompt,
        code_snippet: q.code_snippet,
        difficulty: q.difficulty,
        source_ref: q.source_ref,
        options,
      };
      if (includeAnswers) {
        out.explanation = q.explanation;
      }
      return out;
    })
    .filter(Boolean);
}

router.get('/history', requireAuth, (req, res) => {
  const sessions = db
    .prepare(
      `SELECT id, mode, title, status, score, max_score, percentage, elapsed_seconds, time_limit_seconds, started_at, completed_at
       FROM test_sessions
       WHERE user_id = ?
       ORDER BY started_at DESC
       LIMIT 20`
    )
    .all(req.user!.id);
  res.json({ sessions });
});

router.post('/sessions', requireAuth, (req, res) => {
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные параметры теста' });
    return;
  }

  const { mode, topic_id, section_id } = parsed.data;
  let desiredCount = parsed.data.count || 10;
  let timeLimitSeconds: number | null = null;
  let title = 'Тест по информатике';
  let rows: Array<{ id: string }> = [];

  if (mode === 'quick') {
    desiredCount = 5;
    title = 'Быстрый тест (5 вопросов)';
    rows = db
      .prepare(`SELECT id FROM questions WHERE status = 'PUBLISHED' ORDER BY RANDOM() LIMIT ?`)
      .all(desiredCount) as Array<{ id: string }>;
  } else if (mode === 'topic' && topic_id) {
    desiredCount = parsed.data.count || 15;
    const t = db.prepare('SELECT title_ru FROM topics WHERE id = ?').get(topic_id) as { title_ru: string } | undefined;
    title = t ? `Тест по теме: ${t.title_ru}` : 'Тест по теме';
    rows = db
      .prepare(`SELECT id FROM questions WHERE status = 'PUBLISHED' AND topic_id = ? ORDER BY RANDOM() LIMIT ?`)
      .all(topic_id, desiredCount) as Array<{ id: string }>;
  } else if (mode === 'section' && section_id) {
    desiredCount = parsed.data.count || 20;
    const s = db.prepare('SELECT title_ru FROM curriculum_sections WHERE id = ?').get(section_id) as
      | { title_ru: string }
      | undefined;
    title = s ? `Тест по разделу: ${s.title_ru}` : 'Тест по разделу';
    rows = db
      .prepare(
        `SELECT q.id FROM questions q
         JOIN topics t ON t.id = q.topic_id
         WHERE q.status = 'PUBLISHED' AND t.section_id = ?
         ORDER BY RANDOM() LIMIT ?`
      )
      .all(section_id, desiredCount) as Array<{ id: string }>;
  } else if (mode === 'hard') {
    desiredCount = parsed.data.count || 10;
    title = 'Сложный уровень';
    rows = db
      .prepare(`SELECT id FROM questions WHERE status = 'PUBLISHED' AND difficulty IN ('hard', 'medium') ORDER BY RANDOM() LIMIT ?`)
      .all(desiredCount) as Array<{ id: string }>;
  } else if (mode === 'ent') {
    desiredCount = 40;
    timeLimitSeconds = 60 * 60; // 60 minutes exam simulator
    title = 'Симулятор ЕНТ — Информатика';
    rows = db
      .prepare(`SELECT id FROM questions WHERE status = 'PUBLISHED' ORDER BY RANDOM() LIMIT ?`)
      .all(desiredCount) as Array<{ id: string }>;
  } else if (mode === 'mistakes') {
    title = 'Работа над ошибками';
    rows = db
      .prepare(
        `SELECT DISTINCT ua.question_id as id
         FROM user_answers ua
         JOIN test_sessions ts ON ts.id = ua.session_id
         WHERE ts.user_id = ? AND ua.is_correct = 0
         ORDER BY ua.answered_at DESC
         LIMIT 20`
      )
      .all(req.user!.id) as Array<{ id: string }>;
  } else {
    desiredCount = parsed.data.count || 10;
    title = 'Случайный тест';
    rows = db
      .prepare(`SELECT id FROM questions WHERE status = 'PUBLISHED' ORDER BY RANDOM() LIMIT ?`)
      .all(desiredCount) as Array<{ id: string }>;
  }

  if (rows.length === 0) {
    res.status(404).json({
      error:
        mode === 'mistakes'
          ? 'У вас пока нет ошибок для повторения. Пройдите любой тест!'
          : 'В выбранном режиме пока нет опубликованных вопросов.',
    });
    return;
  }

  const questionIds = rows.map((r) => r.id);
  const sessionId = newId();
  db.prepare(
    `INSERT INTO test_sessions (
      id, user_id, mode, title, topic_id, section_id, question_ids, flagged_ids, time_limit_seconds, max_score, status, started_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, 'in_progress', ?)`
  ).run(
    sessionId,
    req.user!.id,
    mode,
    title,
    topic_id || null,
    section_id || null,
    JSON.stringify(questionIds),
    timeLimitSeconds,
    questionIds.length,
    nowIso()
  );

  res.status(201).json({
    session: {
      id: sessionId,
      mode,
      title,
      status: 'in_progress',
      time_limit_seconds: timeLimitSeconds,
      question_ids: questionIds,
      flagged_ids: [],
      max_score: questionIds.length,
    },
    questions: loadQuestionsWithOptions(questionIds, false),
  });
});

router.get('/sessions/:id', requireAuth, (req, res) => {
  const session = db
    .prepare('SELECT * FROM test_sessions WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id) as Record<string, unknown> | undefined;

  if (!session) {
    res.status(404).json({ error: 'Сессия теста не найдена' });
    return;
  }

  const questionIds = safeJsonParse<string[]>(session.question_ids, []);
  const includeAnswers = session.status === 'completed';

  const savedAnswers = db
    .prepare('SELECT question_id, selected_option_ids, is_correct FROM user_answers WHERE session_id = ?')
    .all(String(session.id)) as Array<{ question_id: string; selected_option_ids: string; is_correct: number }>;

  const answersMap: Record<string, { selected_option_ids: string[]; is_correct?: boolean }> = {};
  for (const a of savedAnswers) {
    answersMap[a.question_id] = {
      selected_option_ids: safeJsonParse<string[]>(a.selected_option_ids, []),
      ...(includeAnswers ? { is_correct: a.is_correct === 1 } : {}),
    };
  }

  let sectionBreakdown: Array<{ section_title: string; total: number; correct: number; percent: number }> = [];
  if (includeAnswers) {
    const qs = loadQuestionsWithOptions(questionIds, true) as Array<{ id: string; section_title: string }>;
    const map = new Map<string, { total: number; correct: number }>();
    for (const q of qs) {
      const entry = map.get(q.section_title) || { total: 0, correct: 0 };
      entry.total += 1;
      if (answersMap[q.id]?.is_correct) entry.correct += 1;
      map.set(q.section_title, entry);
    }
    sectionBreakdown = Array.from(map.entries()).map(([section_title, v]) => ({
      section_title,
      total: v.total,
      correct: v.correct,
      percent: Math.round((v.correct / v.total) * 100),
    }));
  }

  res.json({
    session: {
      ...session,
      question_ids: questionIds,
      flagged_ids: safeJsonParse<string[]>(session.flagged_ids, []),
    },
    questions: loadQuestionsWithOptions(questionIds, includeAnswers),
    answers: answersMap,
    section_breakdown: sectionBreakdown,
  });
});

router.post('/sessions/:id/answer', requireAuth, (req, res) => {
  const schema = z.object({
    question_id: z.string(),
    selected_option_ids: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректный формат ответа' });
    return;
  }

  const session = db
    .prepare('SELECT id, status FROM test_sessions WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id) as { id: string; status: string } | undefined;
  if (!session || session.status !== 'in_progress') {
    res.status(400).json({ error: 'Сессия не найдена или уже завершена' });
    return;
  }

  const correctOpts = db
    .prepare('SELECT id FROM answer_options WHERE question_id = ? AND is_correct = 1')
    .all(parsed.data.question_id) as Array<{ id: string }>;

  const correctSet = new Set(correctOpts.map((o) => o.id));
  const selectedSet = new Set(parsed.data.selected_option_ids);
  const isCorrect =
    correctSet.size > 0 &&
    correctSet.size === selectedSet.size &&
    Array.from(correctSet).every((id) => selectedSet.has(id));

  const existing = db
    .prepare('SELECT id FROM user_answers WHERE session_id = ? AND question_id = ?')
    .get(session.id, parsed.data.question_id) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      'UPDATE user_answers SET selected_option_ids = ?, is_correct = ?, answered_at = ? WHERE id = ?'
    ).run(JSON.stringify(parsed.data.selected_option_ids), isCorrect ? 1 : 0, nowIso(), existing.id);
  } else {
    db.prepare(
      `INSERT INTO user_answers (id, session_id, question_id, selected_option_ids, is_correct, answered_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(newId(), session.id, parsed.data.question_id, JSON.stringify(parsed.data.selected_option_ids), isCorrect ? 1 : 0, nowIso());
  }

  res.json({ ok: true });
});

router.post('/sessions/:id/flag', requireAuth, (req, res) => {
  const questionId = String(req.body.question_id || '');
  const session = db
    .prepare('SELECT id, flagged_ids FROM test_sessions WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id) as { id: string; flagged_ids: string } | undefined;
  if (!session) {
    res.status(404).json({ error: 'Сессия не найдена' });
    return;
  }

  const flagged = new Set(safeJsonParse<string[]>(session.flagged_ids, []));
  if (flagged.has(questionId)) flagged.delete(questionId);
  else flagged.add(questionId);

  const list = Array.from(flagged);
  db.prepare('UPDATE test_sessions SET flagged_ids = ? WHERE id = ?').run(JSON.stringify(list), session.id);
  res.json({ flagged_ids: list });
});

router.post('/sessions/:id/finish', requireAuth, (req, res) => {
  const elapsedSeconds = Number(req.body.elapsed_seconds || 0);
  const session = db
    .prepare('SELECT * FROM test_sessions WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id) as Record<string, unknown> | undefined;

  if (!session) {
    res.status(404).json({ error: 'Сессия не найдена' });
    return;
  }

  const questionIds = safeJsonParse<string[]>(session.question_ids, []);
  const scoreRow = db
    .prepare('SELECT COALESCE(SUM(is_correct), 0) as score FROM user_answers WHERE session_id = ?')
    .get(String(session.id)) as { score: number };

  const score = scoreRow.score || 0;
  const maxScore = questionIds.length;
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;

  db.prepare(
    `UPDATE test_sessions
     SET status = 'completed', score = ?, max_score = ?, percentage = ?, elapsed_seconds = ?, completed_at = ?
     WHERE id = ?`
  ).run(score, maxScore, percentage, Math.max(0, Math.round(elapsedSeconds)), nowIso(), String(session.id));

  // Update mastery score if topic test
  if (session.topic_id) {
    const existingProg = db
      .prepare('SELECT id, mastery_score FROM learning_progress WHERE user_id = ? AND topic_id = ?')
      .get(req.user!.id, String(session.topic_id)) as { id: string; mastery_score: number } | undefined;
    const best = Math.max(existingProg?.mastery_score || 0, percentage);
    if (existingProg) {
      db.prepare('UPDATE learning_progress SET mastery_score = ?, last_accessed_at = ? WHERE id = ?').run(
        best,
        nowIso(),
        existingProg.id
      );
    } else {
      db.prepare(
        `INSERT INTO learning_progress (id, user_id, topic_id, status, mastery_score, last_accessed_at)
         VALUES (?, ?, ?, 'in_progress', ?, ?)`
      ).run(newId(), req.user!.id, String(session.topic_id), best, nowIso());
    }
  }

  res.json({ ok: true, score, max_score: maxScore, percentage });
});

export default router;
