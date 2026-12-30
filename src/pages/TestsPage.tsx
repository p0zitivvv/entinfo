import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flag,
  Play,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  Target,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CurriculumSection, Question, Topic, User } from '../types';
import { CodeBlock } from '../components/CodeBlock';

interface TestSessionView {
  session: {
    id: string;
    mode: string;
    title: string;
    status: 'in_progress' | 'completed';
    time_limit_seconds: number | null;
    flagged_ids: string[];
    score?: number;
    max_score: number;
    percentage?: number;
  };
  questions: Question[];
  answers: Record<string, { selected_option_ids: string[]; is_correct?: boolean }>;
  section_breakdown: Array<{ section_title: string; total: number; correct: number; percent: number }>;
}

interface TestsPageProps {
  user: User | null;
  initialTopicId?: string | null;
  examModeOnly?: boolean;
  onRequireAuth: () => void;
  onClearInitialTopic?: () => void;
}

export const TestsPage: React.FC<TestsPageProps> = ({
  user,
  initialTopicId,
  examModeOnly = false,
  onRequireAuth,
  onClearInitialTopic,
}) => {
  const [active, setActive] = useState<TestSessionView | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [allTopics, setAllTopics] = useState<Topic[]>([]);
  const [history, setHistory] = useState<Array<{ id: string; title: string; score: number; max_score: number; percentage: number; completed_at: string }>>([]);

  useEffect(() => {
    apiRequest<{ sections: CurriculumSection[] }>('/curriculum')
      .then((res) => {
        const flat: Topic[] = [];
        res.sections.forEach((s) => s.topics.forEach((t) => flat.push(t)));
        setAllTopics(flat);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ sessions: typeof history }>('/tests/history')
      .then((res) => setHistory(res.sessions.filter((s: any) => s.status === 'completed')))
      .catch(() => {});
  }, [user, active?.session.status]);

  useEffect(() => {
    if (user && initialTopicId) {
      void startTest('topic', initialTopicId);
      onClearInitialTopic?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTopicId, user]);

  useEffect(() => {
    if (!active || active.session.status !== 'in_progress') return;
    const timer = setInterval(() => {
      setElapsed((e) => e + 1);
      setSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          void finishTest();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.session.id, active?.session.status]);

  const startTest = async (
    mode: 'quick' | 'topic' | 'section' | 'random' | 'hard' | 'ent' | 'mistakes',
    topicId?: string
  ) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<TestSessionView>('/tests/sessions', {
        method: 'POST',
        body: JSON.stringify({ mode, topic_id: topicId }),
      });
      setActive({ ...res, answers: {}, section_breakdown: [] });
      setCurrentIdx(0);
      setAnswers({});
      setFlagged([]);
      setElapsed(0);
      setSecondsLeft(res.session.time_limit_seconds ?? null);
      setConfirmFinish(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось запустить тест');
    } finally {
      setLoading(false);
    }
  };

  const selectOption = async (q: Question, optionId: string) => {
    if (!active || active.session.status !== 'in_progress') return;
    const current = answers[q.id] || [];
    const next =
      q.question_type === 'multiple'
        ? current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId]
        : [optionId];

    setAnswers((prev) => ({ ...prev, [q.id]: next }));
    await apiRequest(`/tests/sessions/${active.session.id}/answer`, {
      method: 'POST',
      body: JSON.stringify({ question_id: q.id, selected_option_ids: next }),
    });
  };

  const toggleFlag = async (questionId: string) => {
    if (!active || active.session.status !== 'in_progress') return;
    const res = await apiRequest<{ flagged_ids: string[] }>(`/tests/sessions/${active.session.id}/flag`, {
      method: 'POST',
      body: JSON.stringify({ question_id: questionId }),
    });
    setFlagged(res.flagged_ids);
  };

  const finishTest = async () => {
    if (!active) return;
    setLoading(true);
    setConfirmFinish(false);
    try {
      await apiRequest(`/tests/sessions/${active.session.id}/finish`, {
        method: 'POST',
        body: JSON.stringify({ elapsed_seconds: elapsed }),
      });
      const full = await apiRequest<TestSessionView>(`/tests/sessions/${active.session.id}`);
      setActive(full);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка завершения теста');
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Active Test Runner
  if (active && active.session.status === 'in_progress') {
    const q = active.questions[currentIdx];
    const selectedIds = q ? answers[q.id] || [] : [];
    const isFlagged = q ? flagged.includes(q.id) : false;

    return (
      <div className="space-y-5 max-w-4xl">
        <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-ink">{active.session.title}</div>
            <div className="text-xs text-muted">
              Вопрос {currentIdx + 1} из {active.questions.length}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {secondsLeft !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-surface-2 border border-line px-3 py-1.5 text-sm font-mono font-semibold text-ink">
                <Clock className="h-4 w-4 text-primary" />
                {formatTime(secondsLeft)}
              </div>
            )}
            <button
              type="button"
              onClick={() => setConfirmFinish(true)}
              className="btn-primary py-2 px-3.5 text-xs"
            >
              Завершить
            </button>
          </div>
        </div>

        {/* Navigator */}
        <div className="flex flex-wrap gap-1.5">
          {active.questions.map((item, idx) => {
            const answered = (answers[item.id] || []).length > 0;
            const flag = flagged.includes(item.id);
            const cur = idx === currentIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`h-9 min-w-[2.25rem] rounded-lg border text-xs font-semibold transition-colors ${
                  cur
                    ? 'border-primary bg-primary text-white'
                    : flag
                      ? 'border-warning bg-warning-soft text-warning'
                      : answered
                        ? 'border-success/40 bg-success-soft text-success'
                        : 'border-line bg-surface text-muted'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {q && (
          <div className="card p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-muted">
                  {q.topic_title} •{' '}
                  {q.question_type === 'multiple' ? 'Несколько правильных ответов' : 'Один правильный ответ'}
                </div>
                <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">{q.prompt}</h2>
              </div>
              <button
                type="button"
                onClick={() => void toggleFlag(q.id)}
                className={`rounded-lg border p-2 shrink-0 ${
                  isFlagged ? 'border-warning bg-warning-soft text-warning' : 'border-line text-muted'
                }`}
                title="Отметить сложный вопрос"
              >
                <Flag className="h-4 w-4" />
              </button>
            </div>

            {q.code_snippet && <CodeBlock code={q.code_snippet} title="Фрагмент кода" />}

            <div className="space-y-2.5">
              {q.options.map((opt) => {
                const selected = selectedIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void selectOption(q, opt.id)}
                    className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                      selected
                        ? 'border-primary bg-primary-soft text-primary font-medium'
                        : 'border-line bg-surface text-ink hover:border-primary/60'
                    }`}
                  >
                    <span className="font-semibold mr-2">{opt.label})</span>
                    {opt.text}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="btn-secondary py-2 px-3.5 text-xs"
              >
                Назад
              </button>
              {currentIdx < active.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  className="btn-primary py-2 px-4 text-xs"
                >
                  Далее
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmFinish(true)}
                  className="btn-primary py-2 px-4 text-xs"
                >
                  Завершить и проверить
                </button>
              )}
            </div>
          </div>
        )}

        {confirmFinish && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="card max-w-sm w-full p-6 space-y-4">
              <h3 className="text-base font-semibold text-ink">Завершить тестирование?</h3>
              <p className="text-sm text-muted">
                Дано ответов: {Object.keys(answers).length} из {active.questions.length}. После завершения
                вы увидите подробный разбор.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmFinish(false)} className="btn-secondary">
                  Вернуться
                </button>
                <button type="button" onClick={() => void finishTest()} className="btn-primary">
                  Подтвердить
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Completed Test Results
  if (active && active.session.status === 'completed') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-muted">Результат теста</div>
              <h1 className="text-2xl font-bold text-ink">{active.session.title}</h1>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-primary">{Math.round(active.session.percentage || 0)}%</div>
              <div className="text-xs text-muted">
                {active.session.score} из {active.session.max_score} верно
              </div>
            </div>
          </div>

          {active.section_breakdown.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-line">
              <div className="text-xs font-semibold text-ink">Результаты по разделам</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {active.section_breakdown.map((sb) => (
                  <div key={sb.section_title} className="rounded-lg bg-surface-2 p-3 flex items-center justify-between text-xs">
                    <span className="truncate pr-2 text-ink">{sb.section_title}</span>
                    <span className="font-semibold text-primary shrink-0">
                      {sb.correct}/{sb.total} ({sb.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={() => setActive(null)} className="btn-primary">
              <RotateCcw className="h-4 w-4" />
              Выбрать другой тест
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-base font-semibold text-ink">Подробный разбор вопросов</h2>
          {active.questions.map((q, idx) => {
            const ans = active.answers[q.id];
            const ok = Boolean(ans?.is_correct);
            return (
              <div key={q.id} className="card p-5 space-y-3">
                <div className="flex items-start gap-2.5">
                  {ok ? (
                    <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-5 w-5 text-danger shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="text-sm font-semibold text-ink">
                      {idx + 1}. {q.prompt}
                    </div>
                    {q.code_snippet && <CodeBlock code={q.code_snippet} />}
                  </div>
                </div>

                <div className="space-y-1.5 pl-7">
                  {q.options.map((opt) => {
                    const isCorrect = opt.is_correct === 1;
                    const wasSelected = ans?.selected_option_ids?.includes(opt.id);
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          isCorrect
                            ? 'border-success bg-success-soft text-success'
                            : wasSelected
                              ? 'border-danger bg-danger-soft text-danger'
                              : 'border-line text-muted'
                        }`}
                      >
                        <div>
                          <span className="font-semibold">{opt.label})</span> {opt.text}
                          {isCorrect && <span className="ml-2 font-semibold">(Правильно)</span>}
                          {wasSelected && !isCorrect && <span className="ml-2 font-semibold">(Ваш ответ)</span>}
                        </div>
                        {!isCorrect && opt.explanation_why_wrong && (
                          <div className="mt-1 text-[11px] opacity-90">{opt.explanation_why_wrong}</div>
                        )}
                      </div>
                    );
                  })}
                  {q.explanation && (
                    <div className="rounded-lg bg-surface-2 p-3 text-xs text-ink mt-2">
                      <span className="font-semibold">Объяснение:</span> {q.explanation}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Launcher
  const modes: Array<{
    mode: 'quick' | 'random' | 'hard' | 'ent' | 'mistakes';
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = examModeOnly
    ? [
        {
          mode: 'ent',
          title: 'Симулятор ЕНТ — Информатика',
          desc: 'Таймер 60 минут, навигация по заданиям, отметка сложных вопросов, автосохранение и разбор по разделам.',
          icon: Clock,
        },
      ]
    : [
        { mode: 'quick', title: 'Быстрый тест', desc: '5 случайных проверенных вопросов для разминки.', icon: Zap },
        { mode: 'random', title: 'Случайный тест', desc: 'Смешанный набор вопросов из разных разделов.', icon: Shuffle },
        { mode: 'hard', title: 'Сложный уровень', desc: 'Вопросы средней и повышенной сложности.', icon: Target },
        { mode: 'ent', title: 'Режим ЕНТ', desc: 'Симулятор с таймером и полной аналитикой.', icon: Clock },
        { mode: 'mistakes', title: 'Работа над ошибками', desc: 'Повторение вопросов, в которых вы ошиблись.', icon: ShieldAlert },
      ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-ink">
          {examModeOnly ? 'Симулятор ЕНТ' : 'Тестирование'}
        </h1>
        <p className="text-sm text-muted">
          Все вопросы проходят проверку качества и содержат подробные объяснения правильного и неправильных вариантов.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
          {error}
        </div>
      )}

      <div className={`grid grid-cols-1 ${examModeOnly ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-4`}>
        {modes.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.mode} className="card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold text-ink">{m.title}</h2>
                <p className="text-xs text-muted leading-relaxed">{m.desc}</p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void startTest(m.mode)}
                className="btn-primary w-full"
              >
                <Play className="h-4 w-4" />
                Начать
              </button>
            </div>
          );
        })}
      </div>

      {!examModeOnly && allTopics.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-accent" />
            Тесты по темам ({allTopics.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {allTopics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                disabled={loading}
                onClick={() => void startTest('topic', topic.id)}
                className="card p-4 text-left hover:border-accent/50 transition-colors flex flex-col justify-between gap-2"
              >
                <div className="text-sm font-semibold text-ink leading-snug">{topic.title_ru}</div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">{topic.question_count || 0} вопр.</span>
                  <span className="text-accent font-medium">Пройти →</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">История попыток</h2>
          <div className="divide-y divide-line">
            {history.slice(0, 6).map((h) => (
              <div key={h.id} className="py-2.5 flex items-center justify-between text-xs sm:text-sm">
                <div className="min-w-0 pr-3">
                  <div className="font-medium text-ink truncate">{h.title}</div>
                  <div className="text-xs text-muted">
                    {new Date(h.completed_at).toLocaleString('ru-RU')}
                  </div>
                </div>
                <div className="font-semibold text-primary shrink-0">
                  {h.score}/{h.max_score} ({Math.round(h.percentage)}%)
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
