import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AdminOverview {
  ai: { configured: boolean; provider: string; model: string };
  counts: {
    documents: number;
    chunks: number;
    tokens_used: number;
  };
  jobs: Array<{
    id: string;
    job_type: string;
    status: string;
    provider: string;
    tokens_used: number;
    error_message?: string;
    created_at: string;
  }>;
}

interface AdminTopicRow {
  id: string;
  title_ru: string;
  section_title: string;
  status: string;
  lesson_id?: string;
  lesson_status?: string;
  quality_score?: number;
  question_count: number;
}

interface AdminQuestionRow {
  id: string;
  topic_title: string;
  prompt: string;
  difficulty: string;
  status: string;
  verified: number;
}

export const AdminPage: React.FC = () => {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [topics, setTopics] = useState<AdminTopicRow[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionRow[]>([]);
  const [tab, setTab] = useState<'topics' | 'questions' | 'jobs'>('topics');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const [ov, content] = await Promise.all([
        apiRequest<AdminOverview>('/admin/overview'),
        apiRequest<{ topics: AdminTopicRow[]; questions: AdminQuestionRow[] }>('/admin/content'),
      ]);
      setOverview(ov);
      setTopics(content.topics);
      setQuestions(content.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Нет доступа к админ-панели');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const generateLesson = async (topicId: string) => {
    setBusyId(topicId);
    setError('');
    setMsg('');
    try {
      const res = await apiRequest<{ quality: { score: number }; provider: string }>(
        `/admin/topics/${topicId}/generate-lesson`,
        { method: 'POST' }
      );
      setMsg(`Урок перегенерирован (${res.provider}), оценка качества: ${res.quality.score}%.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка генерации урока');
    } finally {
      setBusyId(null);
    }
  };

  const generateQuestions = async (topicId: string) => {
    setBusyId(topicId);
    setError('');
    setMsg('');
    try {
      const res = await apiRequest<{ count: number }>(`/admin/topics/${topicId}/generate-questions`, {
        method: 'POST',
        body: JSON.stringify({ count: 3 }),
      });
      setMsg(`Сгенерировано и отправлено на проверку вопросов: ${res.count}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка генерации вопросов');
    } finally {
      setBusyId(null);
    }
  };

  const updateLessonStatus = async (lessonId: string, status: string) => {
    setError('');
    await apiRequest(`/admin/lessons/${lessonId}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    setMsg(`Статус урока обновлён: ${status}.`);
    await loadAll();
  };

  const updateQuestionStatus = async (qId: string, status: string) => {
    setError('');
    try {
      await apiRequest(`/admin/questions/${qId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить статус');
    }
  };

  const batchPublishReviewed = async () => {
    const lessonIds = topics
      .filter((t) => t.lesson_id && t.lesson_status === 'APPROVED')
      .map((t) => t.lesson_id!);
    const questionIds = questions.filter((q) => q.status === 'APPROVED').map((q) => q.id);
    if (lessonIds.length === 0 && questionIds.length === 0) {
      setMsg('Нет одобренных материалов (APPROVED) для пакетной публикации.');
      return;
    }
    const res = await apiRequest<{ approved_lessons: number; approved_questions: number }>('/admin/batch-approve', {
      method: 'POST',
      body: JSON.stringify({ lesson_ids: lessonIds, question_ids: questionIds, publish: true }),
    });
    setMsg(`Опубликовано: уроков — ${res.approved_lessons}, вопросов — ${res.approved_questions}.`);
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            Административная панель
          </h1>
          <p className="text-sm text-muted">
            Контроль качества, модерация и публикация (DRAFT → GENERATED → REVIEW_REQUIRED → APPROVED → PUBLISHED).
          </p>
        </div>
        <button type="button" onClick={() => void batchPublishReviewed()} className="btn-primary text-xs">
          <CheckCircle2 className="h-4 w-4" /> Опубликовать одобренные
        </button>
      </div>

      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="card p-4 space-y-1">
            <div className="text-xs text-muted flex items-center gap-1">
              <Cpu className="h-3.5 w-3.5" /> AI-провайдер
            </div>
            <div className="text-sm font-bold text-ink">
              {overview.ai.configured ? `Gemini (${overview.ai.model})` : 'Локальный режим (без ключа)'}
            </div>
            {!overview.ai.configured && (
              <div className="text-[11px] text-warning">Добавьте GEMINI_API_KEY в .env</div>
            )}
          </div>
          <div className="card p-4 space-y-1">
            <div className="text-xs text-muted">Документов</div>
            <div className="text-xl font-bold text-ink">{overview.counts.documents}</div>
          </div>
          <div className="card p-4 space-y-1">
            <div className="text-xs text-muted">Фрагментов (chunks)</div>
            <div className="text-xl font-bold text-ink">{overview.counts.chunks}</div>
          </div>
          <div className="card p-4 space-y-1">
            <div className="text-xs text-muted">Токенов использовано</div>
            <div className="text-xl font-bold text-ink">{overview.counts.tokens_used}</div>
          </div>
        </div>
      )}

      {msg && <div className="rounded-lg bg-success-soft p-3 text-xs text-success">{msg}</div>}
      {error && <div className="rounded-lg bg-danger-soft p-3 text-xs text-danger">{error}</div>}

      <div className="flex gap-2 border-b border-line pb-2 overflow-x-auto">
        {[
          { id: 'topics', label: `Темы и уроки (${topics.length})` },
          { id: 'questions', label: `Тестовые вопросы (${questions.length})` },
          { id: 'jobs', label: `Журнал AI-задач` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === t.id ? 'bg-primary text-white' : 'text-muted hover:bg-surface-2'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'topics' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-surface-2 text-muted text-xs">
              <tr>
                <th className="px-4 py-3 font-medium">Тема</th>
                <th className="px-4 py-3 font-medium">Статус</th>
                <th className="px-4 py-3 font-medium">Качество</th>
                <th className="px-4 py-3 font-medium">Вопросы</th>
                <th className="px-4 py-3 font-medium text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {topics.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{t.title_ru}</div>
                    <div className="text-[11px] text-muted">{t.section_title}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-surface-2 px-2 py-0.5 text-[11px] font-medium">
                      {t.lesson_status || t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium">{t.quality_score ? `${t.quality_score}%` : '—'}</td>
                  <td className="px-4 py-3">{t.question_count}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void generateLesson(t.id)}
                        className="btn-secondary py-1 px-2.5 text-[11px]"
                      >
                        <Wand2 className="h-3 w-3" /> Урок
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void generateQuestions(t.id)}
                        className="btn-secondary py-1 px-2.5 text-[11px]"
                      >
                        <Sparkles className="h-3 w-3" /> Тест
                      </button>
                      {t.lesson_id && t.lesson_status !== 'PUBLISHED' && (
                        <button
                          type="button"
                          onClick={() => void updateLessonStatus(t.lesson_id!, 'PUBLISHED')}
                          className="btn-primary py-1 px-2.5 text-[11px]"
                        >
                          Опубликовать
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'questions' && (
        <div className="space-y-2.5">
          {questions.map((q) => (
            <div key={q.id} className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] text-muted">
                  {q.topic_title} • {q.difficulty} • {q.verified ? 'Проверен' : 'Требует проверки'}
                </div>
                <div className="text-sm font-medium text-ink">{q.prompt}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="rounded bg-surface-2 px-2 py-0.5 text-[11px] font-medium">{q.status}</span>
                {q.status !== 'PUBLISHED' && (
                  <button
                    type="button"
                    onClick={() => void updateQuestionStatus(q.id, 'PUBLISHED')}
                    className="btn-primary py-1 px-2.5 text-[11px]"
                  >
                    Опубликовать
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'jobs' && overview && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-4 py-2.5">Тип</th>
                <th className="px-4 py-2.5">Провайдер</th>
                <th className="px-4 py-2.5">Статус</th>
                <th className="px-4 py-2.5">Токены</th>
                <th className="px-4 py-2.5">Время</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {overview.jobs.map((j) => (
                <tr key={j.id}>
                  <td className="px-4 py-2.5 font-medium text-ink">{j.job_type}</td>
                  <td className="px-4 py-2.5 text-muted">{j.provider}</td>
                  <td className="px-4 py-2.5">
                    <span className={j.status === 'failed' ? 'text-danger' : 'text-success'}>{j.status}</span>
                    {j.error_message && <div className="text-[11px] text-danger">{j.error_message}</div>}
                  </td>
                  <td className="px-4 py-2.5">{j.tokens_used}</td>
                  <td className="px-4 py-2.5 text-muted">{new Date(j.created_at).toLocaleString('ru-RU')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
