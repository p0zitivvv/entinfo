-- INFO ENT — Full PostgreSQL / Supabase Schema with Row Level Security (RLS)
-- Covers all 22 core entities for production deployment.

create extension if not exists "pgcrypto";

-- 1. users (mirrors Supabase auth.users or standalone)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. profiles
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.users(id) on delete cascade,
  full_name text not null,
  locale text not null default 'ru' check (locale in ('ru', 'kk')),
  target_score integer default 40,
  grade text default '11',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. documents
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid references public.users(id) on delete set null,
  title text not null,
  filename text not null,
  file_type text not null check (file_type in ('pdf', 'docx', 'pptx', 'txt', 'image')),
  doc_kind text not null default 'textbook' check (doc_kind in ('textbook', 'specification', 'supplement')),
  file_size bigint not null default 0,
  storage_path text not null,
  content_hash text unique not null,
  page_count integer not null default 0,
  status text not null default 'uploaded' check (status in ('uploaded', 'processing', 'completed', 'needs_review', 'failed')),
  ocr_pages_count integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  analysis_report jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. document_pages
create table if not exists public.document_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  page_number integer not null,
  raw_text text not null default '',
  char_count integer not null default 0,
  has_images boolean not null default false,
  has_tables boolean not null default false,
  has_formulas boolean not null default false,
  needs_ocr boolean not null default false,
  detected_headings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique(document_id, page_number)
);

-- 5. document_chunks
create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  page_number integer not null,
  chunk_index integer not null,
  heading text,
  content text not null,
  token_estimate integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_chunks_doc_page on public.document_chunks(document_id, page_number);

-- 6. curriculum_sections
create table if not exists public.curriculum_sections (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title_ru text not null,
  title_kk text,
  description_ru text not null default '',
  description_kk text,
  order_index integer not null default 0,
  ent_weight integer not null default 0,
  spec_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. topics
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.curriculum_sections(id) on delete cascade,
  slug text unique not null,
  title_ru text not null,
  title_kk text,
  summary_ru text not null default '',
  difficulty text not null default 'medium' check (difficulty in ('basic', 'medium', 'hard')),
  order_index integer not null default 0,
  in_ent_spec boolean not null default true,
  needs_source boolean not null default false,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED')),
  related_topic_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_topics_section on public.topics(section_id, order_index);

-- 8. subtopics
create table if not exists public.subtopics (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  title_ru text not null,
  title_kk text,
  order_index integer not null default 0,
  source_pages text,
  created_at timestamptz not null default now()
);

-- 9. lessons
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid unique not null references public.topics(id) on delete cascade,
  simple_explanation text not null default '',
  key_concepts jsonb not null default '[]'::jsonb,
  examples jsonb not null default '[]'::jsonb,
  formulas_section jsonb not null default '[]'::jsonb,
  interesting_facts jsonb not null default '[]'::jsonb,
  common_mistakes jsonb not null default '[]'::jsonb,
  summary text not null default '',
  estimated_minutes integer not null default 15,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED')),
  version integer not null default 1,
  quality_score integer,
  generated_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 10. lesson_sources
create table if not exists public.lesson_sources (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  source_title text not null,
  page_range text,
  excerpt text,
  created_at timestamptz not null default now()
);

-- 11. lesson_visuals
create table if not exists public.lesson_visuals (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  visual_type text not null check (visual_type in ('mermaid', 'svg', 'table', 'comparison', 'code', 'steps')),
  title text not null,
  caption text,
  content text not null,
  order_index integer not null default 0,
  created_at timestamptz not null default now()
);

-- 12. glossary_terms
create table if not exists public.glossary_terms (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete set null,
  term_ru text not null,
  term_kk text,
  definition_ru text not null,
  definition_kk text,
  example text,
  source_ref text,
  created_at timestamptz not null default now()
);

-- 13. formulas
create table if not exists public.formulas (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete set null,
  name_ru text not null,
  latex text not null,
  variables jsonb not null default '[]'::jsonb,
  conditions text,
  example text,
  common_mistake text,
  created_at timestamptz not null default now()
);

-- 14. questions
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  question_type text not null check (question_type in ('single', 'multiple', 'matching', 'analysis', 'code', 'table')),
  prompt text not null,
  code_snippet text,
  explanation text not null,
  difficulty text not null default 'medium' check (difficulty in ('basic', 'medium', 'hard')),
  source_ref text,
  verified boolean not null default false,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'GENERATED', 'REVIEW_REQUIRED', 'APPROVED', 'PUBLISHED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_questions_topic on public.questions(topic_id, status);

-- 15. answer_options
create table if not exists public.answer_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null,
  text text not null,
  is_correct boolean not null default false,
  match_target text,
  explanation_why_wrong text,
  order_index integer not null default 0
);

-- 16. test_sessions
create table if not exists public.test_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  mode text not null check (mode in ('quick', 'topic', 'section', 'random', 'hard', 'ent', 'mistakes')),
  title text not null,
  topic_id uuid references public.topics(id) on delete set null,
  section_id uuid references public.curriculum_sections(id) on delete set null,
  question_ids jsonb not null default '[]'::jsonb,
  flagged_ids jsonb not null default '[]'::jsonb,
  time_limit_seconds integer,
  elapsed_seconds integer not null default 0,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  score integer not null default 0,
  max_score integer not null default 0,
  percentage numeric(5,2) not null default 0,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 17. user_answers
create table if not exists public.user_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.test_sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option_ids jsonb not null default '[]'::jsonb,
  matching_answer jsonb,
  is_correct boolean not null default false,
  answered_at timestamptz not null default now(),
  unique(session_id, question_id)
);

-- 18. learning_progress
create table if not exists public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('not_started', 'in_progress', 'completed')),
  time_spent_seconds integer not null default 0,
  mastery_score numeric(5,2) not null default 0,
  last_accessed_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(user_id, topic_id)
);

-- 19. bookmarks
create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, topic_id)
);

-- 20. notes
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  content text not null default '',
  updated_at timestamptz not null default now(),
  unique(user_id, topic_id)
);

-- 21. ai_jobs
create table if not exists public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed')),
  target_type text,
  target_id uuid,
  provider text not null default 'local',
  model text,
  tokens_used integer not null default 0,
  result jsonb,
  error_message text,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 22. content_reviews
create table if not exists public.content_reviews (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('topic', 'lesson', 'question')),
  entity_id uuid not null,
  reviewer_id uuid references public.users(id) on delete set null,
  previous_status text,
  new_status text not null,
  checks jsonb not null default '{}'::jsonb,
  passed boolean not null default false,
  comment text,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.curriculum_sections enable row level security;
alter table public.topics enable row level security;
alter table public.lessons enable row level security;
alter table public.questions enable row level security;
alter table public.test_sessions enable row level security;
alter table public.user_answers enable row level security;
alter table public.learning_progress enable row level security;
alter table public.bookmarks enable row level security;
alter table public.notes enable row level security;

-- Example RLS policies (apply with Supabase Auth)
create policy "Public read published topics" on public.topics for select using (status = 'PUBLISHED');
create policy "Public read published lessons" on public.lessons for select using (status = 'PUBLISHED');
create policy "Public read published questions" on public.questions for select using (status = 'PUBLISHED');
create policy "Users manage own progress" on public.learning_progress for all using (auth.uid() = user_id);
create policy "Users manage own bookmarks" on public.bookmarks for all using (auth.uid() = user_id);
create policy "Users manage own notes" on public.notes for all using (auth.uid() = user_id);
create policy "Users manage own test sessions" on public.test_sessions for all using (auth.uid() = user_id);
