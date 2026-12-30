import React, { useEffect, useState } from 'react';
import { Bookmark, CheckCircle2, ChevronRight, Circle, FileQuestion } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CurriculumSection, Locale } from '../types';
import { getT } from '../i18n';

interface CurriculumPageProps {
  locale: Locale;
  onOpenLesson: (slug: string) => void;
}

export const CurriculumPage: React.FC<CurriculumPageProps> = ({ locale, onOpenLesson }) => {
  const t = getT(locale);
  const [sections, setSections] = useState<CurriculumSection[]>([]);
  const [completeness, setCompleteness] = useState<{
    sections: number;
    topics: number;
    published_topics: number;
    subtopics: number;
    questions: number;
    visuals: number;
    completeness_percent: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest<{ sections: CurriculumSection[] }>('/curriculum'),
      apiRequest<{ summary: NonNullable<typeof completeness> }>('/curriculum/completeness').catch(() => null),
    ])
      .then(([curr, comp]) => {
        setSections(curr.sections);
        if (comp?.summary) setCompleteness(comp.summary);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки программы'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-sm text-muted py-12 text-center">Загрузка учебной программы...</div>;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-ink">Учебная программа ЕНТ</h1>
        <p className="text-sm text-muted">
          Последовательное обучение: Раздел → Тема → Урок → Практика → Тест → Результат.
        </p>
      </div>

      {completeness && (
        <div className="card p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-5 gap-3 bg-surface-2/40">
          <div>
            <div className="text-[11px] text-muted">Разделов</div>
            <div className="text-lg font-bold text-ink">{completeness.sections}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Готовность тем</div>
            <div className="text-lg font-bold text-success">
              {completeness.published_topics}/{completeness.topics} ({completeness.completeness_percent}%)
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Подтем</div>
            <div className="text-lg font-bold text-ink">{completeness.subtopics}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Схем / таблиц / кода</div>
            <div className="text-lg font-bold text-primary">{completeness.visuals}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Вопросов ЕНТ</div>
            <div className="text-lg font-bold text-ink">{completeness.questions}</div>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {sections.map((sec) => (
          <section key={sec.id} className="card overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-line bg-surface-2/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  {sec.spec_code && (
                    <span className="rounded bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
                      {sec.spec_code}
                    </span>
                  )}
                  <h2 className="text-base font-semibold text-ink">
                    {locale === 'kk' && sec.title_kk ? sec.title_kk : sec.title_ru}
                  </h2>
                </div>
                <p className="text-xs text-muted">{sec.description_ru}</p>
              </div>
              <div className="text-xs font-medium text-muted shrink-0">
                {sec.topics.length > 0
                  ? `${sec.completed_count}/${sec.topic_count} тем пройдено`
                  : 'Ожидает генерации уроков'}
              </div>
            </div>

            {sec.topics.length > 0 ? (
              <div className="divide-y divide-line">
                {sec.topics.map((topic) => {
                  const done = topic.progress_status === 'completed';
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => onOpenLesson(topic.slug)}
                      className="w-full p-4 sm:px-5 flex items-center justify-between gap-4 text-left hover:bg-surface-2/60 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="h-5 w-5 text-line shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink">
                              {locale === 'kk' && topic.title_kk ? topic.title_kk : topic.title_ru}
                            </span>
                            {topic.bookmarked && <Bookmark className="h-3.5 w-3.5 text-primary fill-primary" />}
                          </div>
                          <p className="text-xs text-muted line-clamp-2">{topic.summary_ru}</p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted pt-0.5">
                            <span className="rounded bg-surface-2 px-2 py-0.5 font-medium">
                              {t.difficulty[topic.difficulty]}
                            </span>
                            {typeof topic.question_count === 'number' && topic.question_count > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <FileQuestion className="h-3 w-3" />
                                {topic.question_count} вопр.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="h-5 w-5 text-muted shrink-0" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 sm:px-5 text-xs text-muted">
                Раздел включён в спецификацию ЕНТ. Администратор может сгенерировать уроки из загруженных учебников Educon.
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};
