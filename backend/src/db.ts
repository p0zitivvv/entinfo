import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { config } from './config.js';

export const db = new DatabaseSync(config.dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      locale TEXT NOT NULL DEFAULT 'ru' CHECK (locale IN ('ru', 'kk')),
      target_score INTEGER DEFAULT 40,
      grade TEXT DEFAULT '11',
      avatar_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      filename TEXT NOT NULL,
      file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx', 'pptx', 'txt', 'image')),
      doc_kind TEXT NOT NULL DEFAULT 'textbook' CHECK (doc_kind IN ('textbook', 'specification', 'supplement')),
      file_size INTEGER NOT NULL DEFAULT 0,
      storage_path TEXT NOT NULL,
      content_hash TEXT UNIQUE NOT NULL,
      page_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded', 'processing', 'completed', 'needs_review', 'failed')),
      ocr_pages_count INTEGER NOT NULL DEFAULT 0,
      metadata TEXT NOT NULL DEFAULT '{}',
      analysis_report TEXT NOT NULL DEFAULT '{}',
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_pages (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL,
      raw_text TEXT NOT NULL DEFAULT '',
      char_count INTEGER NOT NULL DEFAULT 0,
      has_images INTEGER NOT NULL DEFAULT 0,
      has_tables INTEGER NOT NULL DEFAULT 0,
      has_formulas INTEGER NOT NULL DEFAULT 0,
      needs_ocr INTEGER NOT NULL DEFAULT 0,
      detected_headings TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      UNIQUE(document_id, page_number)
    );

    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL,
      chunk_index INTEGER NOT NULL,
      heading TEXT,
      content TEXT NOT NULL,
      token_estimate INTEGER NOT NULL DEFAULT 0,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_doc_page ON document_chunks(document_id, page_number);

    CREATE TABLE IF NOT EXISTS curriculum_sections (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title_ru TEXT NOT NULL,
      title_kk TEXT,
      description_ru TEXT NOT NULL DEFAULT '',
      description_kk TEXT,
      order_index INTEGER NOT NULL DEFAULT 0,
      ent_weight INTEGER NOT NULL DEFAULT 0,
      spec_code TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      section_id TEXT NOT NULL REFERENCES curriculum_sections(id) ON DELETE CASCADE,
      slug TEXT UNIQUE NOT NULL,
      title_ru TEXT NOT NULL,
      title_kk TEXT,
      summary_ru TEXT NOT NULL DEFAULT '',
      difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('basic', 'medium', 'hard')),
      order_index INTEGER NOT NULL DEFAULT 0,
      in_ent_spec INTEGER NOT NULL DEFAULT 1,
      needs_source INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED')),
      related_topic_ids TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_topics_section ON topics(section_id, order_index);

    CREATE TABLE IF NOT EXISTS subtopics (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      title_ru TEXT NOT NULL,
      title_kk TEXT,
      order_index INTEGER NOT NULL DEFAULT 0,
      source_pages TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      topic_id TEXT UNIQUE NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      simple_explanation TEXT NOT NULL DEFAULT '',
      key_concepts TEXT NOT NULL DEFAULT '[]',
      examples TEXT NOT NULL DEFAULT '[]',
      formulas_section TEXT NOT NULL DEFAULT '[]',
      interesting_facts TEXT NOT NULL DEFAULT '[]',
      common_mistakes TEXT NOT NULL DEFAULT '[]',
      summary TEXT NOT NULL DEFAULT '',
      estimated_minutes INTEGER NOT NULL DEFAULT 15,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED')),
      version INTEGER NOT NULL DEFAULT 1,
      quality_score INTEGER,
      generated_by TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lesson_sources (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
      source_title TEXT NOT NULL,
      page_range TEXT,
      excerpt TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lesson_visuals (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      visual_type TEXT NOT NULL CHECK (visual_type IN ('mermaid', 'svg', 'table', 'comparison', 'code', 'steps')),
      title TEXT NOT NULL,
      caption TEXT,
      content TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS glossary_terms (
      id TEXT PRIMARY KEY,
      topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
      term_ru TEXT NOT NULL,
      term_kk TEXT,
      definition_ru TEXT NOT NULL,
      definition_kk TEXT,
      example TEXT,
      source_ref TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS formulas (
      id TEXT PRIMARY KEY,
      topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
      name_ru TEXT NOT NULL,
      latex TEXT NOT NULL,
      variables TEXT NOT NULL DEFAULT '[]',
      conditions TEXT,
      example TEXT,
      common_mistake TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      question_type TEXT NOT NULL CHECK (question_type IN ('single', 'multiple', 'matching', 'analysis', 'code', 'table')),
      prompt TEXT NOT NULL,
      code_snippet TEXT,
      explanation TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('basic', 'medium', 'hard')),
      source_ref TEXT,
      verified INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_questions_topic ON questions(topic_id, status);

    CREATE TABLE IF NOT EXISTS answer_options (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      text TEXT NOT NULL,
      is_correct INTEGER NOT NULL DEFAULT 0,
      match_target TEXT,
      explanation_why_wrong TEXT,
      order_index INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS test_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL CHECK (mode IN ('quick', 'topic', 'section', 'random', 'hard', 'ent', 'mistakes')),
      title TEXT NOT NULL,
      topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
      section_id TEXT REFERENCES curriculum_sections(id) ON DELETE SET NULL,
      question_ids TEXT NOT NULL DEFAULT '[]',
      flagged_ids TEXT NOT NULL DEFAULT '[]',
      time_limit_seconds INTEGER,
      elapsed_seconds INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
      score INTEGER NOT NULL DEFAULT 0,
      max_score INTEGER NOT NULL DEFAULT 0,
      percentage REAL NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS user_answers (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES test_sessions(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      selected_option_ids TEXT NOT NULL DEFAULT '[]',
      matching_answer TEXT,
      is_correct INTEGER NOT NULL DEFAULT 0,
      answered_at TEXT NOT NULL,
      UNIQUE(session_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS learning_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('not_started', 'in_progress', 'completed')),
      time_spent_seconds INTEGER NOT NULL DEFAULT 0,
      mastery_score REAL NOT NULL DEFAULT 0,
      last_accessed_at TEXT NOT NULL,
      completed_at TEXT,
      UNIQUE(user_id, topic_id)
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, topic_id)
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      content TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, topic_id)
    );

    CREATE TABLE IF NOT EXISTS ai_jobs (
      id TEXT PRIMARY KEY,
      job_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
      target_type TEXT,
      target_id TEXT,
      provider TEXT NOT NULL DEFAULT 'local',
      model TEXT,
      tokens_used INTEGER NOT NULL DEFAULT 0,
      result TEXT,
      error_message TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS content_reviews (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL CHECK (entity_type IN ('topic', 'lesson', 'question')),
      entity_id TEXT NOT NULL,
      reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      checks TEXT NOT NULL DEFAULT '{}',
      passed INTEGER NOT NULL DEFAULT 0,
      comment TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Non-destructive column migrations for extended 20-section lessons & source URLs
  const safeAddColumn = (table: string, col: string, def: string) => {
    try {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === col)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
      }
    } catch {
      // Ignore if already exists
    }
  };

  safeAddColumn('lessons', 'objectives', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('lessons', 'prerequisites', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('lessons', 'introduction', `TEXT NOT NULL DEFAULT ''`);
  safeAddColumn('lessons', 'formal_explanation', `TEXT NOT NULL DEFAULT ''`);
  safeAddColumn('lessons', 'practical_cases', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('lessons', 'ent_walkthroughs', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('lessons', 'practice_tasks', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('lesson_sources', 'source_url', `TEXT`);
  safeAddColumn('lesson_sources', 'source_group', `TEXT`);
  safeAddColumn('lesson_sources', 'notes', `TEXT`);
  safeAddColumn('topics', 'topic_code', `TEXT`);
}

export function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
