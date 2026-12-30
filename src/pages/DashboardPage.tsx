import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart2,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Database,
  Globe,
  Info,
  Laptop,
  Play,
  Settings,
  Star,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AppPage, CurriculumSection, User } from '../types';

interface DashboardData {
  has_activity: boolean;
  stats: {
    total_topics: number;
    completed_topics: number;
    progress_percent: number;
    completed_tests: number;
    average_score: number | null;
    study_minutes: number;
  };
  last_topic: { id: string; slug: string; title_ru: string; section_title: string } | null;
  recent_sessions: Array<{
    id: string;
    title: string;
    score: number;
    max_score: number;
    percentage: number;
    completed_at: string;
  }>;
  recommended: Array<{ id: string; slug: string; title_ru: string; section_title: string; difficulty: string }>;
}

interface DashboardPageProps {
  user: User | null;
  onNavigate: (page: AppPage) => void;
  onOpenLesson: (slug: string) => void;
}

const SECTION_VISUALS: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; bg: string; fg: string; shortSub: string }
> = {
  '01': { icon: Laptop, bg: 'bg-sky-500/15', fg: 'text-sky-400', shortSub: 'Устройства, сети, безопасность' },
  '02': { icon: Cpu, bg: 'bg-emerald-500/15', fg: 'text-emerald-400', shortSub: 'Кодирование, системы счисления' },
  '03': { icon: Code2, bg: 'bg-violet-500/15', fg: 'text-violet-400', shortSub: 'Python, алгоритмы, графы' },
  '04': { icon: Settings, bg: 'bg-indigo-500/15', fg: 'text-indigo-400', shortSub: 'Компоненты, ОС, программы' },
  '05': { icon: Database, bg: 'bg-teal-500/15', fg: 'text-teal-400', shortSub: 'Базы данных, SQL, IT' },
  '06': { icon: Globe, bg: 'bg-cyan-500/15', fg: 'text-cyan-400', shortSub: 'Документы, таблицы, веб' },
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, onNavigate, onOpenLesson }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [sections, setSections] = useState<CurriculumSection[]>([]);

  useEffect(() => {
    apiRequest<{ sections: CurriculumSection[] }>('/curriculum')
      .then((res) => setSections(res.sections))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setData(null);
      return;
    }
    apiRequest<DashboardData>('/dashboard')
      .then(setData)
      .catch(() => setData(null));
  }, [user]);

  const pct = data?.stats.progress_percent ?? 0;
  const completedTopics = data?.stats.completed_topics ?? 0;
  const totalTopics = data?.stats.total_topics ?? 13;
  const completedTests = data?.stats.completed_tests ?? 0;
  const studyHours = ((data?.stats.study_minutes ?? 0) / 60).toFixed(1);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(100, Math.max(0, pct)) / 100) * circumference;

  const firstRecommended =
    data?.recommended?.[0] ||
    (sections[1]?.topics?.[1]
      ? {
          slug: sections[1].topics[1].slug,
          title_ru: sections[1].topics[1].title_ru,
          section_title: sections[1].title_ru,
        }
      : sections[0]?.topics?.[0]
        ? {
            slug: sections[0].topics[0].slug,
            title_ru: sections[0].topics[0].title_ru,
            section_title: sections[0].title_ru,
          }
        : null);

  const latestTest = data?.recent_sessions?.[0] || null;

  return (
    <div className="space-y-6">
      {/* Top Row: Hero Banner + Progress Ring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 card relative overflow-hidden p-6 sm:p-8 flex flex-col justify-between bg-gradient-to-br from-surface via-surface to-accent/10">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
          <div className="relative z-10 space-y-4 max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
              <Zap className="h-3.5 w-3.5" />
              Подготовка к ЕНТ 2026
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink leading-[1.15]">
              Изучи информатику и сдай ЕНТ на{' '}
              <span className="text-accent">высокий балл!</span>
            </h1>

            <p className="text-sm sm:text-base text-muted leading-relaxed">
              Понятные уроки, схемы, практика и проверенные тесты на базе учебников Educon для
              уверенной подготовки с нуля.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  data?.last_topic
                    ? onOpenLesson(data.last_topic.slug)
                    : onNavigate('curriculum')
                }
                className="btn-primary"
              >
                <Play className="h-4 w-4 fill-current" />
                {data?.last_topic ? 'Продолжить обучение' : 'Начать обучение'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="btn-secondary"
              >
                <Info className="h-4 w-4" />
                Узнать больше
              </button>
            </div>
          </div>
        </section>

        {/* Progress Card */}
        <section className="lg:col-span-4 card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <BarChart2 className="h-4 w-4 text-accent" />
            Твой прогресс
          </div>

          <div className="flex items-center gap-5">
            <div className="relative h-28 w-28 shrink-0">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="var(--color-border)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold text-ink">{pct}%</span>
                <span className="text-[10px] text-muted leading-tight text-center">
                  Общий
                  <br />
                  прогресс
                </span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
                <div>
                  <div className="font-semibold text-ink">
                    {completedTopics} / {totalTopics}
                  </div>
                  <div className="text-[11px] text-muted">Тем изучено</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-sky-400 shrink-0" />
                <div>
                  <div className="font-semibold text-ink">{completedTests}</div>
                  <div className="text-[11px] text-muted">Тестов пройдено</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-indigo-400 shrink-0" />
                <div>
                  <div className="font-semibold text-ink">{studyHours} ч</div>
                  <div className="text-[11px] text-muted">Время обучения</div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (user ? onNavigate('tests') : onNavigate('auth'))}
            className="flex items-center justify-between gap-3 rounded-xl border border-accent/25 bg-accent/10 px-3.5 py-2.5 text-left hover:border-accent/50 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Trophy className="h-5 w-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">
                  {user
                    ? data?.has_activity
                      ? 'Отличный результат!'
                      : 'Начни с первого теста'
                    : 'Войди для сохранения'}
                </div>
                <div className="text-[11px] text-muted truncate">
                  {user
                    ? 'Ты на шаг ближе к ЕНТ.'
                    : 'Прогресс считается автоматически.'}
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-accent shrink-0" />
          </button>
        </section>
      </div>

      {/* Main 6 Sections Grid */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2.5 text-base font-bold text-ink">
            <span className="h-4 w-1 rounded-full bg-accent" />
            Основные разделы
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
          >
            Посмотреть все
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sections.slice(0, 6).map((sec) => {
            const code = sec.spec_code || String(sec.order_index).padStart(2, '0');
            const vis = SECTION_VISUALS[code] || SECTION_VISUALS['01'];
            const Icon = vis.icon;
            const cleanTitle = sec.title_ru.replace(/^\d+\.\s*/, '');
            const formattedTitle =
              cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1).toLowerCase();

            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onNavigate('curriculum')}
                className="card group p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:border-accent/50 transition-all"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${vis.bg} ${vis.fg}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-mono text-muted">{code}</div>
                    <div className="text-sm font-semibold text-ink leading-snug line-clamp-2">
                      {formattedTitle}
                    </div>
                    <div className="text-[11px] text-muted truncate">{vis.shortSub}</div>
                  </div>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-muted group-hover:border-accent/50 group-hover:text-accent transition-colors">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom 3 Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recommended */}
        <div className="lg:col-span-5 card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Star className="h-4 w-4 text-accent fill-accent" />
            Рекомендуем для тебя
          </div>
          {firstRecommended ? (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-2/60 p-4">
              <div className="min-w-0 space-y-1">
                <span className="inline-block rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">
                  Урок
                </span>
                <div className="text-sm font-semibold text-ink truncate">
                  {firstRecommended.title_ru}
                </div>
                <div className="text-xs text-muted truncate">{firstRecommended.section_title}</div>
              </div>
              <button
                type="button"
                onClick={() => onOpenLesson(firstRecommended.slug)}
                className="btn-secondary py-2 px-3.5 text-xs shrink-0 hover:text-accent"
              >
                Начать <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="text-xs text-muted">Все рекомендованные уроки пройдены!</div>
          )}
        </div>

        {/* Latest Results */}
        <div className="lg:col-span-4 card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Trophy className="h-4 w-4 text-amber-400" />
            Последние результаты
          </div>
          {latestTest ? (
            <button
              type="button"
              onClick={() => onNavigate('tests')}
              className="w-full flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/60 p-4 text-left hover:border-accent/40"
            >
              <div className="min-w-0 space-y-1">
                <div className="text-xs text-muted truncate">{latestTest.title}</div>
                <div className="text-base font-bold text-ink">
                  {latestTest.score} / {latestTest.max_score} • {Math.round(latestTest.percentage)}%
                </div>
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    latestTest.percentage >= 70
                      ? 'bg-success-soft text-accent'
                      : 'bg-danger-soft text-danger'
                  }`}
                >
                  {latestTest.percentage >= 70 ? 'Отлично!' : 'Стоит повторить'}
                </span>
              </div>
              <ArrowRight className="h-4 w-4 text-muted shrink-0" />
            </button>
          ) : (
            <div className="rounded-xl border border-line bg-surface-2/60 p-4 text-xs text-muted">
              Завершённых тестов пока нет. Пройдите быстрый тест, чтобы увидеть реальный результат.
            </div>
          )}
        </div>

        {/* Motivation Card */}
        <div className="lg:col-span-3 card p-5 flex flex-col justify-between bg-gradient-to-br from-surface-2 via-surface to-accent/15">
          <div className="text-xl font-bold leading-tight text-ink">
            Ты можешь
            <br />
            <span className="text-accent">больше</span>
          </div>
          <div className="h-1 w-10 rounded-full bg-accent mt-4" />
        </div>
      </section>
    </div>
  );
};
