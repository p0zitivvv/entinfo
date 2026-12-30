import { db, newId, nowIso } from '../db.js';
import { aiProvider, logAiJob } from './aiProvider.js';
import { verifyLessonQuality } from './qualityControl.js';

interface GeneratedLessonPayload {
  simple_explanation: string;
  key_concepts: Array<{ term: string; definition: string }>;
  examples: Array<{ title: string; steps: string[] }>;
  formulas_section: Array<{ name: string; latex: string; explanation: string; example: string; mistake?: string }>;
  interesting_facts: string[];
  common_mistakes: Array<{ mistake: string; how_to_avoid: string }>;
  summary: string;
  visuals: Array<{ visual_type: 'mermaid' | 'table' | 'steps'; title: string; content: string; caption?: string }>;
}

function findRelevantChunks(topicTitle: string, limit = 6) {
  const words = topicTitle
    .toLowerCase()
    .replace(/[^а-яёa-z0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  if (words.length === 0) return [];

  const allChunks = db
    .prepare(
      `SELECT c.id, c.document_id, c.page_number, c.heading, c.content, d.title as doc_title
       FROM document_chunks c
       JOIN documents d ON d.id = c.document_id
       LIMIT 400`
    )
    .all() as Array<{
    id: string;
    document_id: string;
    page_number: number;
    heading: string | null;
    content: string;
    doc_title: string;
  }>;

  const scored = allChunks
    .map((c) => {
      const hay = `${c.heading || ''} ${c.content}`.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (hay.includes(w)) score += 1;
      }
      return { ...c, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}

export async function generateLessonForTopic(topicId: string, userId?: string) {
  const topic = db
    .prepare(
      `SELECT t.*, s.title_ru as section_title
       FROM topics t
       JOIN curriculum_sections s ON s.id = t.section_id
       WHERE t.id = ?`
    )
    .get(topicId) as { id: string; title_ru: string; summary_ru: string; section_title: string } | undefined;

  if (!topic) {
    throw new Error('Тема не найдена');
  }

  const chunks = findRelevantChunks(topic.title_ru, 6);
  const contextText = chunks
    .map((c) => `[${c.doc_title}, стр. ${c.page_number}]\n${c.content}`)
    .join('\n\n---\n\n');

  let generated: GeneratedLessonPayload;
  let providerName = 'local-textbook';
  let modelName = 'chunk-extractor';
  let tokensUsed = 0;

  if (aiProvider.isConfigured() && chunks.length > 0) {
    const systemPrompt =
      'Ты — методист ЕНТ по информатике в Казахстане. Опирайся ТОЛЬКО на переданные фрагменты учебника. Не выдумывай факты, формулы и определения. Пиши максимально просто и понятно для новичка на русском языке.';
    const prompt = `Создай структурированный урок по теме "${topic.title_ru}" (раздел: "${topic.section_title}") строго на основе фрагментов учебника:\n\n${contextText}\n\nВерни JSON со структурой:
{
  "simple_explanation": "понятное объяснение с аналогиями",
  "key_concepts": [{"term": "...", "definition": "..."}],
  "examples": [{"title": "...", "steps": ["шаг 1", "шаг 2"]}],
  "formulas_section": [{"name": "...", "latex": "...", "explanation": "...", "example": "...", "mistake": "..."}],
  "interesting_facts": ["..."],
  "common_mistakes": [{"mistake": "...", "how_to_avoid": "..."}],
  "summary": "краткий конспект",
  "visuals": [{"visual_type": "mermaid", "title": "...", "content": "flowchart TD\\n  A-->B", "caption": "..."}]
}`;
    try {
      const res = await aiProvider.generateJson<GeneratedLessonPayload>(prompt, systemPrompt);
      generated = res.data;
      providerName = res.meta.provider;
      modelName = res.meta.model;
      tokensUsed = res.meta.tokensUsed;
    } catch (err) {
      logAiJob({
        jobType: 'lesson_generate',
        status: 'failed',
        targetType: 'topic',
        targetId: topicId,
        provider: 'gemini',
        errorMessage: err instanceof Error ? err.message : String(err),
        userId,
      });
      throw err;
    }
  } else {
    // Honest deterministic extraction from real textbook chunks (no invented content)
    const excerptLines = chunks.slice(0, 3).map((c) => c.content.slice(0, 500));
    generated = {
      simple_explanation:
        excerptLines.length > 0
          ? `Черновик урока собран из загруженных фрагментов учебника по теме «${topic.title_ru}» (подключите GEMINI_API_KEY в .env для автоматической педагогической переработки).\n\n${excerptLines.join('\n\n')}`
          : `По теме «${topic.title_ru}» пока не найдены фрагменты в загруженных документах. Загрузите учебник или подключите дополнительный источник.`,
      key_concepts: chunks.slice(0, 2).map((c) => ({
        term: c.heading || topic.title_ru,
        definition: `Фрагмент из «${c.doc_title}» (стр. ${c.page_number}): ${c.content.slice(0, 220)}…`,
      })),
      examples: [],
      formulas_section: [],
      interesting_facts: [],
      common_mistakes: [
        {
          mistake: 'Требуется проверка методистом после подключения AI-ключа.',
          how_to_avoid: 'Сверьте определения со страницей-источником учебника.',
        },
      ],
      summary: `Основа конспекта извлечена из ${chunks.length} фрагментов загруженных документов.`,
      visuals: [],
    };
  }

  const existing = db.prepare('SELECT id, version FROM lessons WHERE topic_id = ?').get(topicId) as
    | { id: string; version: number }
    | undefined;
  const lessonId = existing?.id || newId();
  const version = (existing?.version || 0) + 1;
  const ts = nowIso();

  if (existing) {
    db.prepare(
      `UPDATE lessons
       SET simple_explanation = ?, key_concepts = ?, examples = ?, formulas_section = ?,
           interesting_facts = ?, common_mistakes = ?, summary = ?, status = 'REVIEW_REQUIRED',
           version = ?, generated_by = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      generated.simple_explanation || '',
      JSON.stringify(generated.key_concepts || []),
      JSON.stringify(generated.examples || []),
      JSON.stringify(generated.formulas_section || []),
      JSON.stringify(generated.interesting_facts || []),
      JSON.stringify(generated.common_mistakes || []),
      generated.summary || '',
      version,
      providerName,
      ts,
      lessonId
    );
  } else {
    db.prepare(
      `INSERT INTO lessons (
        id, topic_id, simple_explanation, key_concepts, examples, formulas_section,
        interesting_facts, common_mistakes, summary, status, version, generated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'REVIEW_REQUIRED', ?, ?, ?, ?)`
    ).run(
      lessonId,
      topicId,
      generated.simple_explanation || '',
      JSON.stringify(generated.key_concepts || []),
      JSON.stringify(generated.examples || []),
      JSON.stringify(generated.formulas_section || []),
      JSON.stringify(generated.interesting_facts || []),
      JSON.stringify(generated.common_mistakes || []),
      generated.summary || '',
      version,
      providerName,
      ts,
      ts
    );
  }

  // Update sources
  db.prepare('DELETE FROM lesson_sources WHERE lesson_id = ?').run(lessonId);
  const insertSource = db.prepare(
    `INSERT INTO lesson_sources (id, lesson_id, document_id, source_title, page_range, excerpt, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of chunks.slice(0, 4)) {
    insertSource.run(newId(), lessonId, c.document_id, c.doc_title, `стр. ${c.page_number}`, c.content.slice(0, 260), ts);
  }

  // Update visuals if provided
  if (generated.visuals && generated.visuals.length > 0) {
    db.prepare('DELETE FROM lesson_visuals WHERE lesson_id = ?').run(lessonId);
    const insertVisual = db.prepare(
      `INSERT INTO lesson_visuals (id, lesson_id, visual_type, title, caption, content, order_index, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    generated.visuals.forEach((v, idx) => {
      insertVisual.run(newId(), lessonId, v.visual_type, v.title, v.caption || null, v.content, idx, ts);
    });
  }

  db.prepare(`UPDATE topics SET status = 'REVIEW_REQUIRED', updated_at = ? WHERE id = ?`).run(ts, topicId);

  const quality = verifyLessonQuality(lessonId, userId);

  logAiJob({
    jobType: 'lesson_generate',
    status: 'completed',
    targetType: 'lesson',
    targetId: lessonId,
    provider: providerName,
    model: modelName,
    tokensUsed,
    result: { version, quality_score: quality.score, sources: chunks.length },
    userId,
  });

  return { lessonId, quality, provider: providerName, sourcesFound: chunks.length };
}
