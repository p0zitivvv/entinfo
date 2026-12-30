import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const userId = req.user!.id;

  const totalTopics = (
    db.prepare(`SELECT COUNT(*) as c FROM topics WHERE status = 'PUBLISHED'`).get() as { c: number }
  ).c;

  const completedTopics = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM learning_progress lp
         JOIN topics t ON t.id = lp.topic_id
         WHERE lp.user_id = ? AND lp.status = 'completed' AND t.status = 'PUBLISHED'`
      )
      .get(userId) as { c: number }
  ).c;

  const completedTests = (
    db.prepare(`SELECT COUNT(*) as c FROM test_sessions WHERE user_id = ? AND status = 'completed'`).get(userId) as {
      c: number;
    }
  ).c;

  const avgScoreRow = db
    .prepare(`SELECT AVG(percentage) as avg_pct FROM test_sessions WHERE user_id = ? AND status = 'completed'`)
    .get(userId) as { avg_pct: number | null };

  const totalStudySeconds = (
    db.prepare(`SELECT COALESCE(SUM(time_spent_seconds), 0) as s FROM learning_progress WHERE user_id = ?`).get(userId) as {
      s: number;
    }
  ).s;

  const recentSessions = db
    .prepare(
      `SELECT id, mode, title, score, max_score, percentage, elapsed_seconds, completed_at
       FROM test_sessions
       WHERE user_id = ? AND status = 'completed'
       ORDER BY completed_at DESC
       LIMIT 5`
    )
    .all(userId);

  const lastTopic = db
    .prepare(
      `SELECT t.id, t.slug, t.title_ru, s.title_ru as section_title, lp.status, lp.last_accessed_at
       FROM learning_progress lp
       JOIN topics t ON t.id = lp.topic_id
       JOIN curriculum_sections s ON s.id = t.section_id
       WHERE lp.user_id = ? AND t.status = 'PUBLISHED'
       ORDER BY lp.last_accessed_at DESC
       LIMIT 1`
    )
    .get(userId) as Record<string, unknown> | undefined;

  const weakTopics = db
    .prepare(
      `SELECT t.id, t.slug, t.title_ru,
              COUNT(ua.id) as attempts,
              SUM(CASE WHEN ua.is_correct = 0 THEN 1 ELSE 0 END) as mistakes
       FROM user_answers ua
       JOIN test_sessions ts ON ts.id = ua.session_id
       JOIN questions q ON q.id = ua.question_id
       JOIN topics t ON t.id = q.topic_id
       WHERE ts.user_id = ?
       GROUP BY t.id
       HAVING mistakes > 0
       ORDER BY (CAST(mistakes AS REAL) / COUNT(ua.id)) DESC, mistakes DESC
       LIMIT 4`
    )
    .all(userId) as Array<{ id: string; slug: string; title_ru: string; attempts: number; mistakes: number }>;

  const bookmarks = db
    .prepare(
      `SELECT t.id, t.slug, t.title_ru, s.title_ru as section_title
       FROM bookmarks b
       JOIN topics t ON t.id = b.topic_id
       JOIN curriculum_sections s ON s.id = t.section_id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC
       LIMIT 6`
    )
    .all(userId);

  const recommended = db
    .prepare(
      `SELECT t.id, t.slug, t.title_ru, t.difficulty, s.title_ru as section_title
       FROM topics t
       JOIN curriculum_sections s ON s.id = t.section_id
       WHERE t.status = 'PUBLISHED'
         AND t.id NOT IN (SELECT topic_id FROM learning_progress WHERE user_id = ? AND status = 'completed')
       ORDER BY s.order_index ASC, t.order_index ASC
       LIMIT 3`
    )
    .all(userId);

  res.json({
    has_activity: completedTopics > 0 || completedTests > 0 || Boolean(lastTopic),
    stats: {
      total_topics: totalTopics,
      completed_topics: completedTopics,
      progress_percent: totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0,
      completed_tests: completedTests,
      average_score: avgScoreRow.avg_pct !== null ? Math.round(avgScoreRow.avg_pct) : null,
      study_minutes: Math.round(totalStudySeconds / 60),
    },
    last_topic: lastTopic || null,
    recent_sessions: recentSessions,
    weak_topics: weakTopics.map((w) => ({
      ...w,
      accuracy: Math.round(((w.attempts - w.mistakes) / w.attempts) * 100),
    })),
    bookmarks,
    recommended,
  });
});

export default router;
