import { db, newId, nowIso } from '../../db.js';
import type { KbLessonTopic, KbSectionDef } from './types.js';
import { SEC01_DEF, SEC01_TOPICS } from './sec01_computer_systems.js';
import { SEC02_DEF, SEC02_TOPICS } from './sec02_info_processes.js';
import { SEC03_DEF, SEC03_TOPICS } from './sec03_computational_thinking.js';
import { SEC04_DEF, SEC04_TOPICS } from './sec04_hw_sw.js';
import { SEC05_DEF, SEC05_TOPICS } from './sec05_info_systems.js';
import { SEC06_DEF, SEC06_TOPICS } from './sec06_info_objects.js';
import { EXTRA_QUESTIONS_BY_TOPIC_CODE } from './extra_questions.js';

export const ALL_SECTIONS: KbSectionDef[] = [
  SEC01_DEF,
  SEC02_DEF,
  SEC03_DEF,
  SEC04_DEF,
  SEC05_DEF,
  SEC06_DEF,
];

export const ALL_TOPICS: KbLessonTopic[] = [
  ...SEC01_TOPICS,
  ...SEC02_TOPICS,
  ...SEC03_TOPICS,
  ...SEC04_TOPICS,
  ...SEC05_TOPICS,
  ...SEC06_TOPICS,
];

export function loadCompleteKnowledgeBase(): {
  sections: number;
  topics: number;
  subtopics: number;
  questions: number;
  visuals: number;
} {
  const ts = nowIso();

  // Look up real parsed Educon document IDs so lesson_sources link directly to DB records
  const doc1 = db
    .prepare(`SELECT id FROM documents WHERE filename = 'ENT_Educon_1_txt.pdf' LIMIT 1`)
    .get() as { id: string } | undefined;
  const doc2 = db
    .prepare(`SELECT id FROM documents WHERE filename = 'ENT_Educon_2_txt.pdf' LIMIT 1`)
    .get() as { id: string } | undefined;

  // Cleanly reset curriculum/lessons/questions (never touches users, documents, document_pages, document_chunks!)
  db.exec(`
    DELETE FROM user_answers;
    DELETE FROM test_sessions;
    DELETE FROM answer_options;
    DELETE FROM questions;
    DELETE FROM lesson_visuals;
    DELETE FROM lesson_sources;
    DELETE FROM lessons;
    DELETE FROM glossary_terms WHERE topic_id IS NOT NULL;
    DELETE FROM formulas;
    DELETE FROM subtopics;
    DELETE FROM bookmarks;
    DELETE FROM notes;
    DELETE FROM learning_progress;
    DELETE FROM topics;
    DELETE FROM curriculum_sections;
  `);

  const sectionMap = new Map<string, string>();
  for (const s of ALL_SECTIONS) {
    const secId = newId();
    db.prepare(
      `INSERT INTO curriculum_sections (
        id, slug, title_ru, title_kk, description_ru, order_index, ent_weight, spec_code, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(secId, s.slug, s.titleRu, s.titleKk, s.desc, s.orderIndex, s.weight, s.specCode, ts, ts);
    sectionMap.set(s.slug, secId);
  }

  let subtopicTotal = 0;
  let questionTotal = 0;
  let visualTotal = 0;

  for (const item of ALL_TOPICS) {
    const sectionId = sectionMap.get(item.sectionSlug);
    if (!sectionId) continue;

    const topicId = newId();
    db.prepare(
      `INSERT INTO topics (
        id, section_id, topic_code, slug, title_ru, title_kk, summary_ru, difficulty, order_index,
        in_ent_spec, needs_source, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 'PUBLISHED', ?, ?)`
    ).run(
      topicId,
      sectionId,
      item.topicCode,
      item.slug,
      item.titleRu,
      item.titleKk,
      item.summaryRu,
      item.difficulty,
      item.orderIndex,
      ts,
      ts
    );

    item.subtopics.forEach((st, idx) => {
      db.prepare(
        `INSERT INTO subtopics (id, topic_id, title_ru, order_index, source_pages, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(newId(), topicId, st, idx + 1, item.sources.map((s) => s.pageRange).filter(Boolean).join('; ') || null, ts);
      subtopicTotal += 1;
    });

    const lessonId = newId();
    db.prepare(
      `INSERT INTO lessons (
        id, topic_id, objectives, prerequisites, introduction, simple_explanation,
        key_concepts, examples, formulas_section, practical_cases, interesting_facts,
        common_mistakes, ent_walkthroughs, practice_tasks, summary, estimated_minutes,
        status, version, quality_score, generated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', 2, 98, 'educon+verified-web', ?, ?)`
    ).run(
      lessonId,
      topicId,
      JSON.stringify(item.objectives),
      JSON.stringify(item.prerequisites),
      item.introduction,
      item.simpleExplanation,
      JSON.stringify(item.keyConcepts),
      JSON.stringify(item.examples),
      JSON.stringify(item.formulas),
      JSON.stringify(item.practicalCases),
      JSON.stringify(item.interestingFacts),
      JSON.stringify(item.commonMistakes),
      JSON.stringify(item.entWalkthroughs),
      JSON.stringify(item.practiceTasks),
      item.summary,
      item.estimatedMinutes,
      ts,
      ts
    );

    for (const src of item.sources) {
      const docId = src.group === 'A' ? doc1?.id || null : src.group === 'B' ? doc2?.id || null : null;
      db.prepare(
        `INSERT INTO lesson_sources (
          id, lesson_id, document_id, source_title, page_range, excerpt, source_url, source_group, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        lessonId,
        docId,
        src.title,
        src.pageRange || null,
        src.notes || null,
        src.url || null,
        src.group,
        src.notes || null,
        ts
      );
    }

    item.visuals.forEach((v, idx) => {
      db.prepare(
        `INSERT INTO lesson_visuals (id, lesson_id, visual_type, title, caption, content, order_index, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(newId(), lessonId, v.type, v.title, v.caption || null, v.content, idx, ts);
      visualTotal += 1;
    });

    for (const kc of item.keyConcepts) {
      db.prepare(
        `INSERT INTO glossary_terms (id, topic_id, term_ru, definition_ru, source_ref, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(newId(), topicId, kc.term, kc.definition, item.sources[0]?.title || null, ts);
    }

    for (const f of item.formulas) {
      db.prepare(
        `INSERT INTO formulas (id, topic_id, name_ru, latex, variables, example, common_mistake, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(newId(), topicId, f.name, f.latex, JSON.stringify(f.variables || []), f.example, f.mistake || null, ts);
    }

    const combinedQuestions = [
      ...item.questions,
      ...(EXTRA_QUESTIONS_BY_TOPIC_CODE[item.topicCode] || []),
    ];

    for (const q of combinedQuestions) {
      const qId = newId();
      db.prepare(
        `INSERT INTO questions (
          id, topic_id, question_type, prompt, code_snippet, explanation, difficulty, source_ref, verified, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'PUBLISHED', ?, ?)`
      ).run(
        qId,
        topicId,
        q.type,
        q.prompt,
        q.code || null,
        q.explanation,
        q.difficulty,
        item.sources[0]?.title || 'INFO ENT',
        ts,
        ts
      );

      q.options.forEach((opt, idx) => {
        db.prepare(
          `INSERT INTO answer_options (id, question_id, label, text, is_correct, explanation_why_wrong, order_index)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(newId(), qId, opt.label, opt.text, opt.isCorrect ? 1 : 0, opt.whyWrong || null, idx);
      });
      questionTotal += 1;
    }
  }

  return {
    sections: ALL_SECTIONS.length,
    topics: ALL_TOPICS.length,
    subtopics: subtopicTotal,
    questions: questionTotal,
    visuals: visualTotal,
  };
}
