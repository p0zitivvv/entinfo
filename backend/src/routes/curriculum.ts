import { Router } from 'express';
import { z } from 'zod';
import { db, newId, nowIso, safeJsonParse } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

router.get('/', (req, res) => {
  const userId = req.user?.id || null;
  const isAdmin = req.user?.role === 'admin';

  const sections = db
    .prepare('SELECT * FROM curriculum_sections ORDER BY order_index ASC')
    .all() as Array<Record<string, unknown>>;

  const topicsQuery = isAdmin
    ? 'SELECT * FROM topics ORDER BY order_index ASC'
    : `SELECT * FROM topics WHERE status = 'PUBLISHED' ORDER BY order_index ASC`;
  const topics = db.prepare(topicsQuery).all() as Array<Record<string, unknown>>;

  const subtopics = db.prepare('SELECT * FROM subtopics ORDER BY order_index ASC').all() as Array<Record<string, unknown>>;

  const progressMap = new Map<string, { status: string; mastery_score: number; last_accessed_at: string }>();
  const bookmarkSet = new Set<string>();

  if (userId) {
    const progs = db
      .prepare('SELECT topic_id, status, mastery_score, last_accessed_at FROM learning_progress WHERE user_id = ?')
      .all(userId) as Array<{ topic_id: string; status: string; mastery_score: number; last_accessed_at: string }>;
    for (const p of progs) progressMap.set(p.topic_id, p);

    const bms = db.prepare('SELECT topic_id FROM bookmarks WHERE user_id = ?').all(userId) as Array<{
      topic_id: string;
    }>;
    for (const b of bms) bookmarkSet.add(b.topic_id);
  }

  const questionCounts = db
    .prepare(`SELECT topic_id, COUNT(*) as cnt FROM questions WHERE status = 'PUBLISHED' GROUP BY topic_id`)
    .all() as Array<{ topic_id: string; cnt: number }>;
  const qCountMap = new Map(questionCounts.map((q) => [q.topic_id, q.cnt]));

  const payload = sections.map((sec) => {
    const secTopics = topics
      .filter((t) => t.section_id === sec.id)
      .map((t) => {
        const tid = String(t.id);
        const prog = progressMap.get(tid);
        return {
          ...t,
          subtopics: subtopics.filter((s) => s.topic_id === tid),
          question_count: qCountMap.get(tid) || 0,
          progress_status: prog?.status || 'not_started',
          mastery_score: prog?.mastery_score || 0,
          bookmarked: bookmarkSet.has(tid),
        };
      });

    return {
      ...sec,
      topics: secTopics,
      topic_count: secTopics.length,
      completed_count: secTopics.filter((t) => t.progress_status === 'completed').length,
    };
  });

  res.json({ sections: payload });
});

router.get('/topics/:slugOrId', (req, res) => {
  const param = req.params.slugOrId;
  const isAdmin = req.user?.role === 'admin';

  const topic = db
    .prepare(
      `SELECT t.*, s.title_ru as section_title, s.slug as section_slug, s.spec_code
       FROM topics t
       JOIN curriculum_sections s ON s.id = t.section_id
       WHERE (t.slug = ? OR t.id = ?)`
    )
    .get(param, param) as Record<string, unknown> | undefined;

  if (!topic || (!isAdmin && topic.status !== 'PUBLISHED')) {
    res.status(404).json({ error: 'Тема не найдена' });
    return;
  }

  const topicId = String(topic.id);
  const lesson = db.prepare('SELECT * FROM lessons WHERE topic_id = ?').get(topicId) as
    | Record<string, unknown>
    | undefined;

  const subtopics = db.prepare('SELECT * FROM subtopics WHERE topic_id = ? ORDER BY order_index ASC').all(topicId);
  const sources = lesson
    ? db.prepare('SELECT * FROM lesson_sources WHERE lesson_id = ?').all(String(lesson.id))
    : [];
  const visuals = lesson
    ? db.prepare('SELECT * FROM lesson_visuals WHERE lesson_id = ? ORDER BY order_index ASC').all(String(lesson.id))
    : [];
  const terms = db.prepare('SELECT * FROM glossary_terms WHERE topic_id = ?').all(topicId);
  const formulas = db.prepare('SELECT * FROM formulas WHERE topic_id = ?').all(topicId);

  const questions = db
    .prepare(
      isAdmin
        ? 'SELECT id, question_type, prompt, code_snippet, difficulty, explanation, status, verified FROM questions WHERE topic_id = ?'
        : `SELECT id, question_type, prompt, code_snippet, difficulty, explanation, status, verified FROM questions WHERE topic_id = ? AND status = 'PUBLISHED'`
    )
    .all(topicId) as Array<Record<string, unknown>>;

  const questionsWithOptions = questions.map((q) => ({
    ...q,
    options: db
      .prepare('SELECT id, label, text, is_correct, match_target, explanation_why_wrong FROM answer_options WHERE question_id = ? ORDER BY order_index ASC')
      .all(String(q.id)),
  }));

  let userState = {
    progress_status: 'not_started',
    mastery_score: 0,
    bookmarked: false,
    note: '',
  };

  if (req.user) {
    const prog = db
      .prepare('SELECT status, mastery_score FROM learning_progress WHERE user_id = ? AND topic_id = ?')
      .get(req.user.id, topicId) as { status: string; mastery_score: number } | undefined;
    const bm = db
      .prepare('SELECT id FROM bookmarks WHERE user_id = ? AND topic_id = ?')
      .get(req.user.id, topicId);
    const note = db
      .prepare('SELECT content FROM notes WHERE user_id = ? AND topic_id = ?')
      .get(req.user.id, topicId) as { content: string } | undefined;

    userState = {
      progress_status: prog?.status || 'in_progress',
      mastery_score: prog?.mastery_score || 0,
      bookmarked: Boolean(bm),
      note: note?.content || '',
    };

    // Track last accessed
    const ts = nowIso();
    if (!prog) {
      db.prepare(
        `INSERT INTO learning_progress (id, user_id, topic_id, status, last_accessed_at)
         VALUES (?, ?, ?, 'in_progress', ?)`
      ).run(newId(), req.user.id, topicId, ts);
    } else {
      db.prepare('UPDATE learning_progress SET last_accessed_at = ? WHERE user_id = ? AND topic_id = ?').run(
        ts,
        req.user.id,
        topicId
      );
    }
  }

  res.json({
    topic,
    subtopics,
    lesson: lesson
      ? {
          ...lesson,
          objectives: safeJsonParse(lesson.objectives, []),
          prerequisites: safeJsonParse(lesson.prerequisites, []),
          key_concepts: safeJsonParse(lesson.key_concepts, []),
          examples: safeJsonParse(lesson.examples, []),
          formulas_section: safeJsonParse(lesson.formulas_section, []),
          practical_cases: safeJsonParse(lesson.practical_cases, []),
          interesting_facts: safeJsonParse(lesson.interesting_facts, []),
          common_mistakes: safeJsonParse(lesson.common_mistakes, []),
          ent_walkthroughs: safeJsonParse(lesson.ent_walkthroughs, []),
          practice_tasks: safeJsonParse(lesson.practice_tasks, []),
        }
      : null,
    sources,
    visuals,
    terms,
    formulas: formulas.map((f: any) => ({
      ...f,
      variables: safeJsonParse(f.variables, []),
    })),
    questions: questionsWithOptions,
    user_state: userState,
  });
});

router.post('/topics/:id/progress', requireAuth, (req, res) => {
  const schema = z.object({
    status: z.enum(['not_started', 'in_progress', 'completed']),
    time_spent_seconds: z.number().int().min(0).max(36000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректный статус прогресса' });
    return;
  }

  const topicId = String(req.params.id);
  const userId = req.user!.id;
  const ts = nowIso();
  const existing = db
    .prepare('SELECT id, time_spent_seconds FROM learning_progress WHERE user_id = ? AND topic_id = ?')
    .get(userId, topicId) as { id: string; time_spent_seconds: number } | undefined;

  const added = parsed.data.time_spent_seconds || 0;
  if (existing) {
    db.prepare(
      `UPDATE learning_progress
       SET status = ?, time_spent_seconds = ?, last_accessed_at = ?, completed_at = ?
       WHERE id = ?`
    ).run(
      parsed.data.status,
      existing.time_spent_seconds + added,
      ts,
      parsed.data.status === 'completed' ? ts : null,
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO learning_progress (id, user_id, topic_id, status, time_spent_seconds, last_accessed_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(newId(), userId, topicId, parsed.data.status, added, ts, parsed.data.status === 'completed' ? ts : null);
  }

  res.json({ ok: true, status: parsed.data.status });
});

router.post('/topics/:id/bookmark', requireAuth, (req, res) => {
  const topicId = String(req.params.id);
  const userId = req.user!.id;
  const existing = db
    .prepare('SELECT id FROM bookmarks WHERE user_id = ? AND topic_id = ?')
    .get(userId, topicId) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM bookmarks WHERE id = ?').run(existing.id);
    res.json({ bookmarked: false });
  } else {
    db.prepare('INSERT INTO bookmarks (id, user_id, topic_id, created_at) VALUES (?, ?, ?, ?)').run(
      newId(),
      userId,
      topicId,
      nowIso()
    );
    res.json({ bookmarked: true });
  }
});

router.put('/topics/:id/note', requireAuth, (req, res) => {
  const schema = z.object({ content: z.string().max(10000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Слишком длинная заметка' });
    return;
  }

  const topicId = String(req.params.id);
  const userId = req.user!.id;
  const ts = nowIso();
  const existing = db
    .prepare('SELECT id FROM notes WHERE user_id = ? AND topic_id = ?')
    .get(userId, topicId) as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE notes SET content = ?, updated_at = ? WHERE id = ?').run(parsed.data.content, ts, existing.id);
  } else {
    db.prepare('INSERT INTO notes (id, user_id, topic_id, content, updated_at) VALUES (?, ?, ?, ?, ?)').run(
      newId(),
      userId,
      topicId,
      parsed.data.content,
      ts
    );
  }

  res.json({ ok: true, updated_at: ts });
});

router.get('/completeness', (_req, res) => {
  const sections = db
    .prepare('SELECT id, spec_code, title_ru, order_index FROM curriculum_sections ORDER BY order_index ASC')
    .all() as Array<{ id: string; spec_code: string; title_ru: string; order_index: number }>;

  const rows = db
    .prepare(
      `SELECT t.id, t.section_id, t.topic_code, t.slug, t.title_ru, t.status, t.needs_source,
              (SELECT COUNT(*) FROM subtopics st WHERE st.topic_id = t.id) as subtopic_count,
              (SELECT COUNT(*) FROM lessons l WHERE l.topic_id = t.id) as lesson_count,
              (SELECT COUNT(*) FROM lessons l WHERE l.topic_id = t.id AND l.status = 'PUBLISHED') as published_lesson_count,
              (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id) as question_count,
              (SELECT COUNT(*) FROM lesson_sources ls JOIN lessons l ON l.id = ls.lesson_id WHERE l.topic_id = t.id) as source_count,
              (SELECT COUNT(*) FROM lesson_visuals lv JOIN lessons l ON l.id = lv.lesson_id WHERE l.topic_id = t.id) as visual_count
       FROM topics t
       ORDER BY t.topic_code ASC, t.order_index ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const totalTopics = rows.length;
  const publishedTopics = rows.filter((r) => r.status === 'PUBLISHED').length;
  const totalSubtopics = rows.reduce((s, r) => s + Number(r.subtopic_count || 0), 0);
  const totalQuestions = rows.reduce((s, r) => s + Number(r.question_count || 0), 0);
  const totalVisuals = rows.reduce((s, r) => s + Number(r.visual_count || 0), 0);

  res.json({
    summary: {
      sections: sections.length,
      topics: totalTopics,
      published_topics: publishedTopics,
      subtopics: totalSubtopics,
      questions: totalQuestions,
      visuals: totalVisuals,
      completeness_percent: totalTopics > 0 ? Math.round((publishedTopics / totalTopics) * 100) : 0,
    },
    sections: sections.map((sec) => ({
      ...sec,
      topics: rows.filter((r) => r.section_id === sec.id),
    })),
  });
});

export default router;
