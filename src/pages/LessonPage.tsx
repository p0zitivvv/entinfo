import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  Save,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { LessonData, LessonSource, LessonVisual, Question, Subtopic, Topic, User } from '../types';
import { MathRenderer } from '../components/MathRenderer';
import { MermaidDiagram } from '../components/MermaidDiagram';
import { CodeBlock } from '../components/CodeBlock';
import { AssistantDrawer } from '../components/AssistantDrawer';
import { RichText } from '../components/RichText';

interface LessonResponse {
  topic: Topic;
  subtopics: Subtopic[];
  lesson: LessonData | null;
  sources: LessonSource[];
  visuals: LessonVisual[];
  questions: Question[];
  user_state: {
    progress_status: 'not_started' | 'in_progress' | 'completed';
    mastery_score: number;
    bookmarked: boolean;
    note: string;
  };
}

interface LessonPageProps {
  slug: string;
  user: User | null;
  dark: boolean;
  onBack: () => void;
  onStartTopicTest: (topicId: string) => void;
}

export const LessonPage: React.FC<LessonPageProps> = ({ slug, user, dark, onBack, onStartTopicTest }) => {
  const [data, setData] = useState<LessonResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  // Section 1 & Section 2 display mode: show both by default, or filter
  const [explanationMode, setExplanationMode] = useState<'both' | 'definition' | 'simple'>('both');
  const [conceptMode, setConceptMode] = useState<'both' | 'definition' | 'simple'>('both');

  // Quick inline check state
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest<LessonResponse>(`/curriculum/topics/${slug}`)
      .then((res) => {
        setData(res);
        setNote(res.user_state.note || '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Урок не найден'))
      .finally(() => setLoading(false));
  }, [slug]);

  const toggleCompleted = async () => {
    if (!data || !user) return;
    const next = data.user_state.progress_status === 'completed' ? 'in_progress' : 'completed';
    await apiRequest(`/curriculum/topics/${data.topic.id}/progress`, {
      method: 'POST',
      body: JSON.stringify({ status: next, time_spent_seconds: 60 }),
    });
    setData({ ...data, user_state: { ...data.user_state, progress_status: next } });
  };

  const toggleBookmark = async () => {
    if (!data || !user) return;
    const res = await apiRequest<{ bookmarked: boolean }>(`/curriculum/topics/${data.topic.id}/bookmark`, {
      method: 'POST',
    });
    setData({ ...data, user_state: { ...data.user_state, bookmarked: res.bookmarked } });
  };

  const saveNote = async () => {
    if (!data || !user) return;
    await apiRequest(`/curriculum/topics/${data.topic.id}/note`, {
      method: 'PUT',
      body: JSON.stringify({ content: note }),
    });
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 1800);
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-muted">Загрузка урока...</div>;
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="btn-secondary">
          <ArrowLeft className="h-4 w-4" /> Назад к программе
        </button>
        <div className="rounded-xl border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
          {error || 'Урок не найден'}
        </div>
      </div>
    );
  }

  const { topic, lesson, visuals, sources, questions, subtopics } = data;
  const completed = data.user_state.progress_status === 'completed';

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="btn-secondary py-2 px-3 text-xs">
          <ArrowLeft className="h-4 w-4" /> Программа
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAssistantOpen(true)}
            className="btn-primary py-2 px-3 text-xs"
          >
            <Sparkles className="h-4 w-4" /> AI-помощник
          </button>
          {user && (
            <>
              <button
                type="button"
                onClick={toggleBookmark}
                className={`btn-secondary py-2 px-3 text-xs ${
                  data.user_state.bookmarked ? 'border-primary text-primary' : ''
                }`}
              >
                <Bookmark className={`h-4 w-4 ${data.user_state.bookmarked ? 'fill-primary' : ''}`} />
                В избранное
              </button>
              <button
                type="button"
                onClick={toggleCompleted}
                className={`btn-secondary py-2 px-3 text-xs ${
                  completed ? 'border-success text-success bg-success-soft' : ''
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                {completed ? 'Изучено' : 'Отметить изученным'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Header */}
      <header className="space-y-2">
        <div className="text-xs font-medium text-primary">{topic.section_title}</div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">{topic.title_ru}</h1>
        <p className="text-sm text-muted">{topic.summary_ru}</p>
        {subtopics.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2">
            {subtopics.map((s) => (
              <span key={s.id} className="rounded-md bg-surface-2 border border-line px-2.5 py-1 text-[11px] text-muted">
                {s.title_ru}
              </span>
            ))}
          </div>
        )}
      </header>

      {lesson && (
        <div className="space-y-6">
          {/* Objectives & Prerequisites */}
          {((lesson.objectives && lesson.objectives.length > 0) ||
            (lesson.prerequisites && lesson.prerequisites.length > 0)) && (
            <section className="card p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 bg-surface-2/40">
              {lesson.objectives && lesson.objectives.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-ink">Цели обучения</h2>
                  <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-muted">
                    {lesson.objectives.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>
              )}
              {lesson.prerequisites && lesson.prerequisites.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-ink">Предварительные знания</h2>
                  <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-muted">
                    {lesson.prerequisites.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Introduction */}
          {lesson.introduction && (
            <section className="rounded-xl border border-primary/20 bg-primary-soft/40 p-4 sm:p-5 text-sm leading-relaxed text-ink">
              {lesson.introduction}
            </section>
          )}

          {/* 1. Explanation: Formal Definition + Simple Words */}
          <section className="card p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-base sm:text-lg font-semibold text-ink flex items-center gap-2.5">
                  <span className="h-4 w-1 rounded-full bg-accent" />
                  1. Объяснение темы
                </h2>
                <p className="text-[11px] text-muted">
                  Сначала строгое определение как в учебнике, ниже — простое объяснение.
                </p>
              </div>

              <div
                className="inline-flex rounded-full border border-line bg-surface-2 p-1 self-start sm:self-auto"
                role="tablist"
                aria-label="Режим объяснения темы"
              >
                {(
                  [
                    { id: 'both', label: 'Оба' },
                    { id: 'definition', label: 'Определение' },
                    { id: 'simple', label: 'Просто' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={explanationMode === tab.id}
                    onClick={() => setExplanationMode(tab.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                      explanationMode === tab.id
                        ? 'bg-accent text-[#06180d] font-semibold shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {lesson.formal_explanation &&
              (explanationMode === 'both' || explanationMode === 'definition') && (
                <div className="rounded-xl border border-line bg-surface-2/60 p-4 sm:p-5 space-y-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                    По определению (как в учебнике)
                  </div>
                  <RichText text={lesson.formal_explanation} />
                </div>
              )}

            {(explanationMode === 'both' || explanationMode === 'simple') && (
              <div className="rounded-xl border border-accent/25 bg-accent/5 p-4 sm:p-5 space-y-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                  Простыми словами
                </div>
                <RichText text={lesson.simple_explanation} />
              </div>
            )}
          </section>

          {/* 2. Key Concepts */}
          {lesson.key_concepts.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h2 className="text-base sm:text-lg font-semibold text-ink flex items-center gap-2.5">
                    <span className="h-4 w-1 rounded-full bg-accent" />
                    2. Основные понятия
                  </h2>
                  <p className="text-[11px] text-muted">
                    Сначала строгое определение из учебника, ниже — объяснение простыми словами.
                  </p>
                </div>

                <div
                  className="inline-flex rounded-full border border-line bg-surface-2 p-1 self-start sm:self-auto"
                  role="tablist"
                  aria-label="Режим отображения терминов"
                >
                  {(
                    [
                      { id: 'both', label: 'Оба' },
                      { id: 'definition', label: 'Определение' },
                      { id: 'simple', label: 'Просто' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={conceptMode === tab.id}
                      onClick={() => setConceptMode(tab.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                        conceptMode === tab.id
                          ? 'bg-accent text-[#06180d] font-semibold shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {lesson.key_concepts.map((kc, idx) => {
                  const hasSimple = Boolean(kc.simple && kc.simple.trim().length > 0);
                  const showDef = conceptMode === 'both' || conceptMode === 'definition';
                  const showSimple = (conceptMode === 'both' || conceptMode === 'simple') && hasSimple;

                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-line bg-surface-2/50 p-4 space-y-3"
                    >
                      <div className="text-sm sm:text-[15px] font-semibold text-ink leading-snug">
                        {kc.term}
                      </div>

                      {showDef && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                            По определению
                          </div>
                          <RichText
                            text={kc.definition}
                            className="text-xs sm:text-[13px] leading-relaxed text-ink/90 space-y-1"
                          />
                        </div>
                      )}

                      {showSimple && (
                        <div className="rounded-lg border border-accent/25 bg-accent/10 p-3 space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                            Простыми словами
                          </div>
                          <RichText
                            text={kc.simple!}
                            className="text-xs sm:text-[13px] leading-relaxed text-ink space-y-1"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Visuals */}
          {visuals.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-semibold text-ink">3. Схемы и визуализации</h2>
              <div className="space-y-4">
                {visuals.map((v) => {
                  if (v.visual_type === 'mermaid') {
                    return (
                      <div key={v.id} className="space-y-2">
                        <div className="text-sm font-medium text-ink">{v.title}</div>
                        <MermaidDiagram chart={v.content} dark={dark} />
                        {v.caption && <div className="text-xs text-muted">{v.caption}</div>}
                      </div>
                    );
                  }
                  if (v.visual_type === 'code') {
                    return <CodeBlock key={v.id} code={v.content} title={v.title} />;
                  }
                  if (v.visual_type === 'table') {
                    try {
                      const table = JSON.parse(v.content) as { headers: string[]; rows: string[][] };
                      return (
                        <div key={v.id} className="space-y-2">
                          <div className="text-sm font-medium text-ink">{v.title}</div>
                          <div className="overflow-x-auto rounded-lg border border-line">
                            <table className="w-full text-xs sm:text-sm text-left">
                              <thead className="bg-surface-2 text-ink">
                                <tr>
                                  {table.headers.map((h, i) => (
                                    <th key={i} className="px-3.5 py-2.5 font-semibold border-b border-line whitespace-nowrap">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {table.rows.map((r, ri) => (
                                  <tr key={ri}>
                                    {r.map((cell, ci) => (
                                      <td key={ci} className="px-3.5 py-2.5 text-ink whitespace-nowrap">
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    } catch {
                      return null;
                    }
                  }
                  return null;
                })}
              </div>
            </section>
          )}

          {/* 4. Worked Examples */}
          {lesson.examples.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-semibold text-ink">4. Разбор примеров</h2>
              <div className="space-y-3">
                {lesson.examples.map((ex, idx) => (
                  <div key={idx} className="rounded-xl border border-line bg-surface-2/40 p-4 space-y-2.5">
                    <div className="text-sm font-semibold text-ink">{ex.title}</div>
                    <ol className="space-y-2 text-xs sm:text-sm text-ink/90">
                      {ex.steps.map((s, si) => (
                        <li key={si} className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-accent/15 text-[11px] font-bold text-accent">
                            {si + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <RichText text={s} className="text-xs sm:text-sm space-y-1" />
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5. Formulas */}
          {lesson.formulas_section.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-semibold text-ink">5. Формулы и правила</h2>
              <div className="space-y-3">
                {lesson.formulas_section.map((f, idx) => (
                  <div key={idx} className="rounded-lg border border-line bg-surface-2/40 p-4 space-y-2">
                    <div className="text-sm font-semibold text-ink">{f.name}</div>
                    <div className="rounded-lg bg-surface border border-line px-4 py-2 overflow-x-auto">
                      <MathRenderer latex={f.latex} displayMode />
                    </div>
                    <p className="text-xs sm:text-sm text-muted">{f.explanation}</p>
                    <p className="text-xs text-ink">
                      <span className="font-semibold">Пример:</span> {f.example}
                    </p>
                    {f.mistake && (
                      <p className="text-xs text-danger">
                        <span className="font-semibold">Частая ошибка:</span> {f.mistake}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 6. Interesting Facts */}
          {lesson.interesting_facts.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-warning" />
                6. Интересные факты
              </h2>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-muted">
                {lesson.interesting_facts.map((fact, idx) => (
                  <li key={idx}>{fact}</li>
                ))}
              </ul>
            </section>
          )}

          {/* 7. Common Mistakes */}
          {lesson.common_mistakes.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-3 border-danger/25">
              <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-danger" />
                7. Типичные ошибки на ЕНТ
              </h2>
              <div className="space-y-3">
                {lesson.common_mistakes.map((m, idx) => (
                  <div key={idx} className="rounded-lg bg-danger-soft p-3.5 text-xs sm:text-sm space-y-1">
                    <div className="font-semibold text-danger">Ошибка: {m.mistake}</div>
                    <div className="text-ink">Как избежать: {m.how_to_avoid}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Practical Cases */}
          {lesson.practical_cases && lesson.practical_cases.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-semibold text-ink">Практические ситуации</h2>
              <div className="space-y-3">
                {lesson.practical_cases.map((pc, idx) => (
                  <div key={idx} className="rounded-lg border border-line bg-surface-2/40 p-4 space-y-1.5 text-xs sm:text-sm">
                    <div className="font-semibold text-ink">{pc.title}</div>
                    <div className="text-muted">Ситуация: {pc.scenario}</div>
                    <div className="text-ink">Решение: {pc.solution}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ENT Walkthroughs */}
          {lesson.ent_walkthroughs && lesson.ent_walkthroughs.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-3 border-primary/25">
              <h2 className="text-base font-semibold text-ink">Разбор заданий уровня ЕНТ</h2>
              <div className="space-y-3">
                {lesson.ent_walkthroughs.map((ew, idx) => (
                  <div key={idx} className="rounded-lg bg-primary-soft/40 p-4 space-y-1.5 text-xs sm:text-sm">
                    <div className="font-semibold text-ink">{ew.task}</div>
                    <div className="text-muted">
                      <RichText text={`Решение: ${ew.solution}`} className="text-xs sm:text-sm space-y-1" />
                    </div>
                    <div className="font-semibold text-accent">
                      <RichText text={`Ответ: ${ew.answer}`} className="text-xs sm:text-sm space-y-1" />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Practice Tasks */}
          {lesson.practice_tasks && lesson.practice_tasks.length > 0 && (
            <section className="card p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-semibold text-ink">Практические задания (3 уровня)</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {lesson.practice_tasks.map((pt, idx) => (
                  <div key={idx} className="rounded-lg border border-line p-3.5 space-y-1.5 text-xs">
                    <span className="inline-block rounded bg-surface-2 px-2 py-0.5 font-semibold text-primary">
                      {pt.level}
                    </span>
                    <div className="text-ink leading-relaxed">
                      <RichText text={pt.task} className="text-xs space-y-1" />
                    </div>
                    <div className="text-muted">
                      <RichText text={`Подсказка: ${pt.hint}`} className="text-xs space-y-1" />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 8. Summary */}
          <section className="card p-5 sm:p-6 space-y-3 border-primary/25 bg-primary-soft/40">
            <h2 className="text-base font-semibold text-ink">8. Краткий конспект</h2>
            <RichText text={lesson.summary} />
          </section>

          {/* Sources */}
          {sources.length > 0 && (
            <section className="rounded-xl border border-line bg-surface-2/50 p-4 text-xs text-muted space-y-1.5">
              <div className="font-semibold text-ink flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-primary" />
                Источники материала (группы A/B — учебники, C — проверенные веб-ресурсы)
              </div>
              {sources.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center gap-1.5">
                  {s.source_group && (
                    <span className="rounded bg-surface border border-line px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      Группа {s.source_group}
                    </span>
                  )}
                  {s.source_url ? (
                    <a
                      href={s.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline font-medium"
                    >
                      {s.source_title}
                    </a>
                  ) : (
                    <span className="font-medium text-ink">{s.source_title}</span>
                  )}
                  {s.page_range && <span>({s.page_range})</span>}
                  {s.notes && <span>— {s.notes}</span>}
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* 9. Quick Knowledge Check */}
      {questions.length > 0 && (
        <section className="card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">9. Проверка знаний</h2>
            {user && (
              <button
                type="button"
                onClick={() => onStartTopicTest(topic.id)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                Открыть тест по теме
              </button>
            )}
          </div>

          <div className="space-y-4">
            {questions.slice(0, 2).map((q, idx) => {
              const sel = selected[q.id];
              const isChecked = checked[q.id];
              return (
                <div key={q.id} className="rounded-lg border border-line p-4 space-y-3">
                  <div className="text-sm font-medium text-ink">
                    {idx + 1}. {q.prompt}
                  </div>
                  {q.code_snippet && <CodeBlock code={q.code_snippet} title="Фрагмент кода" />}
                  <div className="space-y-2">
                    {q.options.map((opt) => {
                      const active = sel === opt.id;
                      const correct = opt.is_correct === 1;
                      let cls = 'border-line bg-surface hover:border-primary';
                      if (isChecked) {
                        if (correct) cls = 'border-success bg-success-soft text-success';
                        else if (active && !correct) cls = 'border-danger bg-danger-soft text-danger';
                      } else if (active) {
                        cls = 'border-primary bg-primary-soft text-primary';
                      }
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelected((prev) => ({ ...prev, [q.id]: opt.id }))}
                          className={`w-full rounded-lg border px-3.5 py-2.5 text-left text-xs sm:text-sm transition-colors ${cls}`}
                        >
                          <span className="font-semibold mr-2">{opt.label})</span>
                          {opt.text}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={!sel}
                      onClick={() => setChecked((prev) => ({ ...prev, [q.id]: true }))}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      Проверить ответ
                    </button>
                  </div>
                  {isChecked && q.explanation && (
                    <div className="rounded-lg bg-surface-2 p-3 text-xs text-ink">
                      <span className="font-semibold">Разбор:</span> {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Personal Notes */}
      {user && (
        <section className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Мои заметки к уроку</h2>
            <button type="button" onClick={saveNote} className="btn-secondary py-1.5 px-3 text-xs">
              <Save className="h-3.5 w-3.5" />
              {noteSaved ? 'Сохранено' : 'Сохранить'}
            </button>
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Запишите важные формулы, ассоциации или вопросы для повторения..."
            className="input-field resize-y"
          />
        </section>
      )}

      <AssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        topicId={topic.id}
        topicTitle={topic.title_ru}
      />
    </div>
  );
};
