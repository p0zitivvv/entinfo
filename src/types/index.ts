export type Locale = 'ru' | 'kk';

export interface User {
  id: string;
  email: string;
  role: 'student' | 'admin';
  full_name: string;
  locale: Locale;
}

export interface Subtopic {
  id: string;
  topic_id: string;
  title_ru: string;
  title_kk?: string;
  order_index: number;
  source_pages?: string;
}

export interface Topic {
  id: string;
  section_id: string;
  slug: string;
  title_ru: string;
  title_kk?: string;
  summary_ru: string;
  difficulty: 'basic' | 'medium' | 'hard';
  order_index: number;
  in_ent_spec: number;
  needs_source: number;
  status: ContentStatus;
  subtopics?: Subtopic[];
  question_count?: number;
  progress_status?: 'not_started' | 'in_progress' | 'completed';
  mastery_score?: number;
  bookmarked?: boolean;
  section_title?: string;
  section_slug?: string;
  spec_code?: string;
}

export type ContentStatus = 'DRAFT' | 'GENERATED' | 'REVIEW_REQUIRED' | 'APPROVED' | 'PUBLISHED';

export interface CurriculumSection {
  id: string;
  slug: string;
  title_ru: string;
  title_kk?: string;
  description_ru: string;
  order_index: number;
  ent_weight: number;
  spec_code?: string;
  topics: Topic[];
  topic_count: number;
  completed_count: number;
}

export interface LessonVisual {
  id: string;
  visual_type: 'mermaid' | 'svg' | 'table' | 'comparison' | 'code' | 'steps';
  title: string;
  caption?: string;
  content: string;
}

export interface LessonSource {
  id: string;
  source_title: string;
  page_range?: string;
  excerpt?: string;
  source_url?: string | null;
  source_group?: 'A' | 'B' | 'C' | null;
  notes?: string | null;
}

export interface LessonData {
  id: string;
  topic_id: string;
  objectives?: string[];
  prerequisites?: string[];
  introduction?: string;
  formal_explanation?: string;
  simple_explanation: string;
  key_concepts: Array<{ term: string; definition: string; simple?: string }>;
  examples: Array<{ title: string; steps: string[] }>;
  formulas_section: Array<{ name: string; latex: string; explanation: string; example: string; mistake?: string }>;
  practical_cases?: Array<{ title: string; scenario: string; solution: string }>;
  interesting_facts: string[];
  common_mistakes: Array<{ mistake: string; how_to_avoid: string }>;
  ent_walkthroughs?: Array<{ task: string; solution: string; answer: string }>;
  practice_tasks?: Array<{ level: string; task: string; hint: string }>;
  summary: string;
  estimated_minutes: number;
  status: ContentStatus;
  quality_score?: number;
  version: number;
  generated_by: string;
}

export interface AnswerOption {
  id: string;
  label: string;
  text: string;
  is_correct?: number;
  match_target?: string | null;
  explanation_why_wrong?: string | null;
}

export interface Question {
  id: string;
  topic_id?: string;
  topic_title?: string;
  section_title?: string;
  question_type: 'single' | 'multiple' | 'matching' | 'analysis' | 'code' | 'table';
  prompt: string;
  code_snippet?: string | null;
  difficulty: 'basic' | 'medium' | 'hard';
  explanation?: string;
  source_ref?: string | null;
  verified?: number;
  status?: ContentStatus;
  options: AnswerOption[];
}

export interface DocumentItem {
  id: string;
  title: string;
  filename: string;
  file_type: 'pdf' | 'docx' | 'pptx' | 'txt' | 'image';
  doc_kind: 'textbook' | 'specification' | 'supplement';
  file_size: number;
  page_count: number;
  status: 'uploaded' | 'processing' | 'completed' | 'needs_review' | 'failed';
  ocr_pages_count: number;
  metadata: Record<string, unknown>;
  analysis_report: {
    page_count?: number;
    total_chars?: number;
    total_chunks?: number;
    ocr_pages_count?: number;
    ocr_pages?: number[];
    image_pages?: number;
    table_pages?: number;
    formula_pages?: number;
    extracted_terms_count?: number;
    detected_headings?: Array<{ heading: string; page: number }>;
    detected_formulas?: string[];
    duplicate_topics?: Array<{ heading: string; pages: number[] }>;
    spec_mapping?: Array<{
      slug: string;
      title: string;
      covered: boolean;
      keyword_hits: number;
      total_keywords: number;
      sample_pages: number[];
    }>;
    missing_sections?: string[];
  };
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export type AppPage =
  | 'dashboard'
  | 'curriculum'
  | 'lesson'
  | 'tests'
  | 'exam'
  | 'search'
  | 'assistant'
  | 'documents'
  | 'admin'
  | 'auth';
