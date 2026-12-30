import { Router } from 'express';
import { z } from 'zod';
import { db, safeJsonParse } from '../db.js';
import { aiProvider, getAiStatus, logAiJob } from '../services/aiProvider.js';

const router = Router();

router.get('/status', (_req, res) => {
  res.json(getAiStatus());
});

const askSchema = z.object({
  topic_id: z.string().optional(),
  question: z.string().min(2).max(1000),
});

router.post('/ask', async (req, res) => {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Введите вопрос (минимум 2 символа).' });
    return;
  }

  const { topic_id, question } = parsed.data;
  let topicContext = '';
  let topicTitle = 'Информатика ЕНТ';
  let lessonData: {
    simple_explanation?: string;
    key_concepts?: Array<{ term: string; definition: string }>;
    examples?: Array<{ title: string; steps: string[] }>;
    formulas_section?: Array<{ name: string; latex: string; explanation: string; example: string }>;
    common_mistakes?: Array<{ mistake: string; how_to_avoid: string }>;
    summary?: string;
  } | null = null;

  if (topic_id) {
    const topic = db.prepare('SELECT id, title_ru, summary_ru FROM topics WHERE id = ?').get(topic_id) as
      | { id: string; title_ru: string; summary_ru: string }
      | undefined;
    if (topic) {
      topicTitle = topic.title_ru;
      const lesson = db.prepare('SELECT * FROM lessons WHERE topic_id = ?').get(topic.id) as
        | Record<string, unknown>
        | undefined;
      if (lesson) {
        lessonData = {
          simple_explanation: String(lesson.simple_explanation || ''),
          key_concepts: safeJsonParse(lesson.key_concepts, []),
          examples: safeJsonParse(lesson.examples, []),
          formulas_section: safeJsonParse(lesson.formulas_section, []),
          common_mistakes: safeJsonParse(lesson.common_mistakes, []),
          summary: String(lesson.summary || ''),
        };
        topicContext = `Тема: ${topic.title_ru}\nОбъяснение: ${lessonData.simple_explanation}\nКонспект: ${lessonData.summary}\nПонятия: ${JSON.stringify(
          lessonData.key_concepts
        )}\nФормулы: ${JSON.stringify(lessonData.formulas_section)}`;
      }
    }
  }

  // Also retrieve matching textbook chunks and topics/terms for grounding (Cyrillic-safe JS filter)
  const words = question
    .toLowerCase()
    .replace(/[^а-яёa-z0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .map((w) => (w.length >= 6 ? w.slice(0, w.length - 2) : w))
    .slice(0, 5);

  let chunks: Array<{ page_number: number; content: string; title: string }> = [];
  let matchedTopic: { id: string; title_ru: string; summary_ru: string; simple_explanation: string; summary: string } | undefined;

  if (words.length > 0) {
    const allChunks = db
      .prepare(
        `SELECT c.page_number, substr(c.content, 1, 500) as content, d.title
         FROM document_chunks c
         JOIN documents d ON d.id = c.document_id`
      )
      .all() as Array<{ page_number: number; content: string; title: string }>;

    chunks = allChunks
      .map((c) => {
        const low = c.content.toLowerCase();
        const score = words.reduce((acc, w) => acc + (low.includes(w) ? 1 : 0), 0);
        return { ...c, score };
      })
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ score: _s, ...rest }) => rest);

    if (!topic_id) {
      const allTopics = db
        .prepare(
          `SELECT t.id, t.title_ru, t.summary_ru, l.simple_explanation, l.summary
           FROM topics t
           JOIN lessons l ON l.topic_id = t.id
           WHERE t.status = 'PUBLISHED'`
        )
        .all() as Array<{ id: string; title_ru: string; summary_ru: string; simple_explanation: string; summary: string }>;
      matchedTopic = allTopics
        .map((t) => {
          const hay = `${t.title_ru} ${t.summary_ru} ${t.simple_explanation}`.toLowerCase();
          const score = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
          return { ...t, score };
        })
        .filter((t) => t.score > 0)
        .sort((a, b) => b.score - a.score)[0];
    }
  }

  if (aiProvider.isConfigured()) {
    try {
      const system =
        'Ты — дружелюбный AI-репетитор по информатике для подготовки к ЕНТ в Казахстане. Отвечай ТОЛЬКО на основе переданного урока и фрагментов учебников. Если ответа нет в источниках — честно скажи об этом. Не выдумывай факты.';
      const chunkText = chunks.map((c) => `[${c.title}, стр. ${c.page_number}]: ${c.content}`).join('\n\n');
      const prompt = `Контекст урока:\n${topicContext}\n\nФрагменты учебников:\n${chunkText || 'нет'}\n\nВопрос ученика: ${question}\n\nДай краткий, очень понятный ответ с примером.`;
      const result = await aiProvider.generateText(prompt, system);
      logAiJob({
        jobType: 'assistant_qa',
        status: 'completed',
        targetType: 'topic',
        targetId: topic_id,
        provider: result.provider,
        model: result.model,
        tokensUsed: result.tokensUsed,
        userId: req.user?.id,
      });
      res.json({
        answer: result.text,
        mode: 'gemini',
        sources: chunks.map((c) => `${c.title}, стр. ${c.page_number}`),
      });
      return;
    } catch (err) {
      logAiJob({
        jobType: 'assistant_qa',
        status: 'failed',
        targetType: 'topic',
        targetId: topic_id,
        provider: 'gemini',
        errorMessage: err instanceof Error ? err.message : String(err),
        userId: req.user?.id,
      });
      res.status(502).json({
        error: `Ошибка Gemini API: ${err instanceof Error ? err.message : 'неизвестная ошибка'}`,
      });
      return;
    }
  }

  // Honest offline mode grounded in verified lesson + textbook chunks
  const ql = question.toLowerCase();
  const parts: string[] = [];

  if (lessonData) {
    if (ql.includes('прощ') || ql.includes('суть') || ql.includes('объясн')) {
      parts.push(`**Простое объяснение темы «${topicTitle}»:**\n\n${lessonData.simple_explanation}`);
    } else if (ql.includes('пример') || ql.includes('шаг')) {
      const ex = lessonData.examples?.[0];
      if (ex) {
        parts.push(`**${ex.title}:**\n${ex.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`);
      } else {
        parts.push(`К теме «${topicTitle}» пока нет пошагового примера.`);
      }
    } else if (ql.includes('формул')) {
      if (lessonData.formulas_section && lessonData.formulas_section.length > 0) {
        parts.push(
          lessonData.formulas_section
            .map((f) => `**${f.name}**: \`${f.latex}\`\n${f.explanation}\nПример: ${f.example}`)
            .join('\n\n')
        );
      } else {
        parts.push(`В уроке «${topicTitle}» нет отдельных математических формул.`);
      }
    } else if (ql.includes('ошибк')) {
      if (lessonData.common_mistakes && lessonData.common_mistakes.length > 0) {
        parts.push(
          lessonData.common_mistakes
            .map((m) => `• **Ошибка:** ${m.mistake}\n  **Как избежать:** ${m.how_to_avoid}`)
            .join('\n\n')
        );
      }
    } else {
      parts.push(`**Краткий ответ по уроку «${topicTitle}»:**\n${lessonData.summary}`);
    }
  } else if (matchedTopic) {
    parts.push(`**Найдено по теме «${matchedTopic.title_ru}»:**\n\n${matchedTopic.summary}`);
  }

  if (chunks.length > 0) {
    parts.push(
      `\n**Найденный фрагмент в учебнике (${chunks[0].title}, стр. ${chunks[0].page_number}):**\n${chunks[0].content}`
    );
  }

  parts.push(
    `\n_Примечание: сейчас работает локальный режим поиска по проверенной базе знаний. Для свободных диалогов подключите \`GEMINI_API_KEY\` в файле \`.env\`._`
  );

  res.json({
    answer: parts.join('\n\n'),
    mode: 'local-kb',
    sources: chunks.map((c) => `${c.title}, стр. ${c.page_number}`),
  });
});

export default router;
