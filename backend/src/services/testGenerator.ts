import { db, newId, nowIso } from '../db.js';
import { aiProvider, logAiJob } from './aiProvider.js';
import { verifyQuestionQuality } from './qualityControl.js';

interface GeneratedQuestion {
  question_type: 'single' | 'multiple' | 'code';
  prompt: string;
  code_snippet?: string;
  difficulty: 'basic' | 'medium' | 'hard';
  explanation: string;
  options: Array<{
    label: string;
    text: string;
    is_correct: boolean;
    explanation_why_wrong?: string;
  }>;
}

export async function generateQuestionsForTopic(topicId: string, count = 3, userId?: string) {
  if (!aiProvider.isConfigured()) {
    throw new Error(
      'Для автоматической генерации новых тестовых вопросов укажите GEMINI_API_KEY в файле .env.'
    );
  }

  const topic = db.prepare('SELECT id, title_ru FROM topics WHERE id = ?').get(topicId) as
    | { id: string; title_ru: string }
    | undefined;
  if (!topic) throw new Error('Тема не найдена');

  const lesson = db.prepare('SELECT simple_explanation, key_concepts, summary FROM lessons WHERE topic_id = ?').get(topicId) as
    | { simple_explanation: string; key_concepts: string; summary: string }
    | undefined;

  const context = lesson
    ? `${lesson.simple_explanation}\n${lesson.key_concepts}\n${lesson.summary}`
    : topic.title_ru;

  const systemPrompt =
    'Ты — эксперт по составлению тестовых заданий ЕНТ по информатике в Казахстане. Самостоятельно реши каждый вопрос и убедись, что в вопросе типа single ровно 1 правильный ответ, нет двусмысленности и код синтаксически верен.';
  const prompt = `Составь ${Math.min(count, 5)} проверенных тестовых вопросов по теме "${topic.title_ru}" на основе материала:\n\n${context.slice(0, 5000)}\n\nВерни JSON-массив:
[{
  "question_type": "single",
  "prompt": "...",
  "code_snippet": null,
  "difficulty": "medium",
  "explanation": "подробное решение",
  "options": [
    {"label": "A", "text": "...", "is_correct": true, "explanation_why_wrong": ""},
    {"label": "B", "text": "...", "is_correct": false, "explanation_why_wrong": "..."},
    {"label": "C", "text": "...", "is_correct": false, "explanation_why_wrong": "..."},
    {"label": "D", "text": "...", "is_correct": false, "explanation_why_wrong": "..."}
  ]
}]`;

  const res = await aiProvider.generateJson<GeneratedQuestion[]>(prompt, systemPrompt);
  const createdIds: string[] = [];
  const ts = nowIso();

  for (const q of res.data || []) {
    if (!q.prompt || !Array.isArray(q.options) || q.options.length < 3) continue;
    const qId = newId();
    db.prepare(
      `INSERT INTO questions (
        id, topic_id, question_type, prompt, code_snippet, explanation, difficulty, source_ref, verified, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'REVIEW_REQUIRED', ?, ?)`
    ).run(
      qId,
      topicId,
      q.question_type || 'single',
      q.prompt,
      q.code_snippet || null,
      q.explanation || '',
      q.difficulty || 'medium',
      `AI (${res.meta.model}) по материалу «${topic.title_ru}»`,
      ts,
      ts
    );

    const insertOpt = db.prepare(
      `INSERT INTO answer_options (id, question_id, label, text, is_correct, explanation_why_wrong, order_index)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    q.options.forEach((opt, idx) => {
      insertOpt.run(
        newId(),
        qId,
        opt.label || String.fromCharCode(65 + idx),
        opt.text,
        opt.is_correct ? 1 : 0,
        opt.explanation_why_wrong || null,
        idx
      );
    });

    verifyQuestionQuality(qId);
    createdIds.push(qId);
  }

  logAiJob({
    jobType: 'test_generate',
    status: 'completed',
    targetType: 'topic',
    targetId: topicId,
    provider: res.meta.provider,
    model: res.meta.model,
    tokensUsed: res.meta.tokensUsed,
    result: { created: createdIds.length },
    userId,
  });

  return { createdIds, count: createdIds.length };
}
