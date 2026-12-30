import { db, newId, nowIso, safeJsonParse } from '../db.js';

export interface QualityCheckItem {
  code: string;
  label: string;
  passed: boolean;
  note: string;
}

export interface QualityReport {
  score: number;
  passed: boolean;
  checks: QualityCheckItem[];
}

export function verifyLessonQuality(lessonId: string, reviewerId?: string): QualityReport {
  const lesson = db
    .prepare(
      `SELECT l.*, t.title_ru, t.in_ent_spec, t.needs_source
       FROM lessons l
       JOIN topics t ON t.id = l.topic_id
       WHERE l.id = ?`
    )
    .get(lessonId) as
    | {
        id: string;
        topic_id: string;
        simple_explanation: string;
        key_concepts: string;
        examples: string;
        formulas_section: string;
        common_mistakes: string;
        summary: string;
        status: string;
        in_ent_spec: number;
        needs_source: number;
      }
    | undefined;

  if (!lesson) {
    throw new Error('Урок не найден');
  }

  const sourcesCount = (
    db.prepare('SELECT COUNT(*) as c FROM lesson_sources WHERE lesson_id = ?').get(lessonId) as { c: number }
  ).c;
  const visualsCount = (
    db.prepare('SELECT COUNT(*) as c FROM lesson_visuals WHERE lesson_id = ?').get(lessonId) as { c: number }
  ).c;
  const questionsCount = (
    db.prepare('SELECT COUNT(*) as c FROM questions WHERE topic_id = ?').get(lesson.topic_id) as { c: number }
  ).c;

  const concepts = safeJsonParse<unknown[]>(lesson.key_concepts, []);
  const examples = safeJsonParse<unknown[]>(lesson.examples, []);
  const mistakes = safeJsonParse<unknown[]>(lesson.common_mistakes, []);

  const checks: QualityCheckItem[] = [
    {
      code: 'spec_alignment',
      label: 'Соответствие спецификации ЕНТ',
      passed: Boolean(lesson.in_ent_spec),
      note: lesson.in_ent_spec ? 'Тема входит в официальную структуру ЕНТ.' : 'Тема не отмечена в спецификации.',
    },
    {
      code: 'source_traceability',
      label: 'Наличие ссылок на источники',
      passed: sourcesCount > 0,
      note: sourcesCount > 0 ? `Привязано источников: ${sourcesCount}.` : 'Необходимо добавить ссылку на учебник.',
    },
    {
      code: 'simple_explanation',
      label: 'Понятность объяснения',
      passed: lesson.simple_explanation.trim().length >= 120,
      note:
        lesson.simple_explanation.trim().length >= 120
          ? 'Есть развёрнутое объяснение простым языком.'
          : 'Объяснение слишком короткое.',
    },
    {
      code: 'terminology',
      label: 'Основные понятия и терминология',
      passed: concepts.length >= 2,
      note: concepts.length >= 2 ? `Терминов выделено: ${concepts.length}.` : 'Недостаточно ключевых понятий.',
    },
    {
      code: 'examples',
      label: 'Наличие разобранных примеров',
      passed: examples.length >= 1,
      note: examples.length >= 1 ? `Примеров: ${examples.length}.` : 'Рекомендуется добавить 2–3 примера.',
    },
    {
      code: 'visuals',
      label: 'Схемы, таблицы или визуализации',
      passed: visualsCount >= 1,
      note: visualsCount >= 1 ? `Визуальных элементов: ${visualsCount}.` : 'Добавьте схему или таблицу.',
    },
    {
      code: 'common_mistakes',
      label: 'Типичные ошибки на ЕНТ',
      passed: mistakes.length >= 1,
      note: mistakes.length >= 1 ? `Разобрано ошибок: ${mistakes.length}.` : 'Не указаны типичные ошибки.',
    },
    {
      code: 'summary',
      label: 'Краткий конспект',
      passed: lesson.summary.trim().length >= 40,
      note: lesson.summary.trim().length >= 40 ? 'Конспект сформирован.' : 'Конспект отсутствует или слишком короткий.',
    },
    {
      code: 'practice_questions',
      label: 'Проверка знаний (тест)',
      passed: questionsCount >= 1,
      note: questionsCount >= 1 ? `Вопросов по теме: ${questionsCount}.` : 'К уроку не привязаны тестовые вопросы.',
    },
    {
      code: 'no_missing_source_flag',
      label: 'Полнота источников',
      passed: !lesson.needs_source,
      note: !lesson.needs_source ? 'Источник подтверждён.' : 'Тема требует дополнительного источника.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  const passed = score >= 70 && sourcesCount > 0;

  db.prepare('UPDATE lessons SET quality_score = ?, updated_at = ? WHERE id = ?').run(score, nowIso(), lessonId);

  db.prepare(
    `INSERT INTO content_reviews (id, entity_type, entity_id, reviewer_id, previous_status, new_status, checks, passed, comment, created_at)
     VALUES (?, 'lesson', ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    lessonId,
    reviewerId || null,
    lesson.status,
    lesson.status,
    JSON.stringify(checks),
    passed ? 1 : 0,
    `Автоматическая проверка качества: ${score}% (${passedCount}/${checks.length})`,
    nowIso()
  );

  return { score, passed, checks };
}

export function verifyQuestionQuality(questionId: string): QualityReport {
  const q = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId) as
    | {
        id: string;
        question_type: string;
        prompt: string;
        explanation: string;
        source_ref: string | null;
        code_snippet: string | null;
      }
    | undefined;
  if (!q) throw new Error('Вопрос не найден');

  const options = db
    .prepare('SELECT * FROM answer_options WHERE question_id = ? ORDER BY order_index ASC')
    .all(questionId) as Array<{ id: string; text: string; is_correct: number; match_target: string | null }>;

  const correctCount = options.filter((o) => o.is_correct === 1).length;
  const answerRuleOk =
    q.question_type === 'single' || q.question_type === 'code' || q.question_type === 'analysis' || q.question_type === 'table'
      ? correctCount === 1
      : q.question_type === 'multiple'
        ? correctCount >= 1
        : options.every((o) => Boolean(o.match_target));

  const checks: QualityCheckItem[] = [
    {
      code: 'prompt',
      label: 'Формулировка задания',
      passed: q.prompt.trim().length >= 15,
      note: q.prompt.trim().length >= 15 ? 'Формулировка полная.' : 'Текст вопроса слишком короткий.',
    },
    {
      code: 'options_count',
      label: 'Достаточно вариантов ответа',
      passed: options.length >= 3,
      note: `Вариантов ответа: ${options.length}.`,
    },
    {
      code: 'correct_answer_rule',
      label: 'Корректность правильных ответов',
      passed: answerRuleOk,
      note: answerRuleOk
        ? `Найдено правильных ответов: ${correctCount}.`
        : `Нарушено правило для типа "${q.question_type}" (правильных: ${correctCount}).`,
    },
    {
      code: 'explanation',
      label: 'Подробное объяснение решения',
      passed: q.explanation.trim().length >= 25,
      note: q.explanation.trim().length >= 25 ? 'Объяснение присутствует.' : 'Добавьте объяснение ответа.',
    },
    {
      code: 'source_ref',
      label: 'Ссылка на источник',
      passed: Boolean(q.source_ref && q.source_ref.trim().length > 0),
      note: q.source_ref ? `Источник: ${q.source_ref}.` : 'Источник не указан.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  const passed = checks.slice(0, 4).every((c) => c.passed);

  db.prepare('UPDATE questions SET verified = ?, updated_at = ? WHERE id = ?').run(passed ? 1 : 0, nowIso(), questionId);
  return { score, passed, checks };
}
