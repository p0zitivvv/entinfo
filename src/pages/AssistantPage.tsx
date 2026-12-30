import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Bot, Send, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CurriculumSection, Topic } from '../types';
import { RichText } from '../components/RichText';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  sources?: string[];
  mode?: string;
}

const SUGGESTIONS = [
  'Объясни разницу между RAM и ROM простыми словами',
  'Как переводить числа из десятичной в двоичную систему?',
  'Чем отличается INNER JOIN от LEFT JOIN в SQL?',
  'Почему в Python range(1, 5) не включает число 5?',
  'Что такое Box Model в CSS и чем padding отличается от margin?',
  'Какие типичные ошибки делают на ЕНТ в задачах на объём информации?',
];

export const AssistantPage: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [topicId, setTopicId] = useState('');
  const [topics, setTopics] = useState<Topic[]>([]);
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; provider: string; model: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiRequest<{ configured: boolean; provider: string; model: string }>('/assistant/status')
      .then(setAiStatus)
      .catch(() => {});

    apiRequest<{ sections: CurriculumSection[] }>('/curriculum')
      .then((res) => {
        const list: Topic[] = [];
        res.sections.forEach((s) => s.topics.forEach((t) => list.push(t)));
        setTopics(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const res = await apiRequest<{ answer: string; sources?: string[]; mode?: string }>('/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({
          topic_id: topicId || undefined,
          question: trimmed,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.answer, sources: res.sources, mode: res.mode },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Не удалось получить ответ от AI-помощника.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-ink">AI-помощник по информатике</h1>
            <p className="text-xs sm:text-sm text-muted">
              Задай любой вопрос по темам ЕНТ, формулам, коду или учебникам Educon.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
              aiStatus?.configured
                ? 'border-accent/40 bg-accent/10 text-accent'
                : 'border-line bg-surface-2 text-muted'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                aiStatus?.configured ? 'bg-accent' : 'bg-amber-400'
              }`}
            />
            {aiStatus?.configured ? `Gemini (${aiStatus.model})` : 'Режим базы знаний'}
          </span>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="btn-secondary py-1.5 px-3 text-xs"
              title="Очистить диалог"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mode info when GEMINI_API_KEY is not set */}
      {aiStatus && !aiStatus.configured && (
        <div className="rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-xs text-muted leading-relaxed">
          Сейчас помощник отвечает на основе проверенной базы знаний (13 тем + 540 фрагментов учебников Educon).
          Чтобы включить полноценные свободные ответы ИИ, добавьте{' '}
          <code className="rounded bg-surface border border-line px-1.5 py-0.5 font-mono text-accent">
            GEMINI_API_KEY
          </code>{' '}
          в файл <code className="rounded bg-surface border border-line px-1.5 py-0.5 font-mono text-ink">.env</code> и перезапустите сервер.
        </div>
      )}

      {/* Topic Selector */}
      <div className="card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-muted shrink-0">
          <BookOpen className="h-4 w-4 text-accent" />
          Контекст темы:
        </div>
        <select
          value={topicId}
          onChange={(e) => setTopicId(e.target.value)}
          className="input-field py-2 text-xs sm:text-sm"
        >
          <option value="">Вся база знаний (автопоиск по всем 13 темам)</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title_ru}
            </option>
          ))}
        </select>
      </div>

      {/* Chat Panel */}
      <div className="card flex flex-col min-h-[420px] max-h-[65vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-6 space-y-5">
              <div className="text-center space-y-1.5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-accent">
                  <Bot className="h-6 w-6" />
                </div>
                <div className="text-sm font-semibold text-ink">Что хочешь разобрать?</div>
                <p className="text-xs text-muted">Выбери готовый вопрос или напиши свой ниже.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void ask(s)}
                    className="rounded-xl border border-line bg-surface-2/60 p-3.5 text-left text-xs text-ink hover:border-accent/50 hover:text-accent transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-accent text-[#06180d] font-medium'
                      : 'border border-line bg-surface-2 text-ink'
                  }`}
                >
                  {m.role === 'user' ? (
                    m.text
                  ) : (
                    <RichText text={m.text} className="text-sm space-y-2" />
                  )}
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-line text-[11px] text-muted">
                      Источники: {m.sources.join(' • ')}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-muted">
                Думаю и ищу ответ по базе знаний...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
          className="border-t border-line bg-surface p-3 sm:p-4 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Например: объясни простыми словами, что такое рекурсия..."
            className="input-field flex-1 rounded-full px-4"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="btn-primary px-4 py-2.5 shrink-0"
            aria-label="Отправить вопрос"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Спросить</span>
          </button>
        </form>
      </div>
    </div>
  );
};
