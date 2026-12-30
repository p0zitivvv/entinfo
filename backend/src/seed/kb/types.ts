export interface KbSource {
  title: string;
  group: 'A' | 'B' | 'C';
  pageRange?: string;
  url?: string;
  notes?: string;
}

export interface KbVisual {
  type: 'mermaid' | 'table' | 'code' | 'steps';
  title: string;
  caption?: string;
  content: string;
}

export interface KbQuestion {
  type: 'single' | 'multiple' | 'code' | 'analysis';
  difficulty: 'basic' | 'medium' | 'hard';
  prompt: string;
  code?: string;
  explanation: string;
  options: Array<{ label: string; text: string; isCorrect: boolean; whyWrong?: string }>;
}

export interface KbLessonTopic {
  sectionSlug: string;
  topicCode: string; // e.g. '01', '02', ... '13'
  slug: string;
  titleRu: string;
  titleKk: string;
  summaryRu: string;
  difficulty: 'basic' | 'medium' | 'hard';
  orderIndex: number;
  subtopics: string[];
  estimatedMinutes: number;
  objectives: string[];
  prerequisites: string[];
  introduction: string;
  formalExplanation?: string;
  simpleExplanation: string;
  keyConcepts: Array<{ term: string; definition: string; simple?: string }>;
  formulas: Array<{
    name: string;
    latex: string;
    explanation: string;
    example: string;
    mistake?: string;
    variables?: string[];
  }>;
  visuals: KbVisual[];
  examples: Array<{ title: string; steps: string[] }>;
  practicalCases: Array<{ title: string; scenario: string; solution: string }>;
  interestingFacts: string[];
  commonMistakes: Array<{ mistake: string; how_to_avoid: string }>;
  entWalkthroughs: Array<{ task: string; solution: string; answer: string }>;
  practiceTasks: Array<{ level: 'Начальный' | 'Средний' | 'Продвинутый'; task: string; hint: string }>;
  summary: string;
  sources: KbSource[];
  questions: KbQuestion[];
}

export interface KbSectionDef {
  slug: string;
  specCode: string;
  titleRu: string;
  titleKk: string;
  desc: string;
  weight: number;
  orderIndex: number;
}
