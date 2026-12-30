import React, { useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RichText } from './RichText';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  sources?: string[];
  mode?: string;
}

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  topicId?: string;
  topicTitle?: string;
}

const QUICK_PROMPTS = [
  'Объясни ещё проще',
  'Приведи пример по шагам',
  'Почему здесь эта формула?',
  'Какие типичные ошибки на ЕНТ?',
];

export const AssistantDrawer: React.FC<AssistantDrawerProps> = ({
  open,
  onClose,
  topicId,
  topicTitle,
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const sendQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const res = await apiRequest<{ answer: string; sources?: string[]; mode?: string }>('/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({ topic_id: topicId, question: trimmed }),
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
          text: err instanceof Error ? err.message : 'Не удалось получить ответ.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col bg-surface border-l border-line shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink truncate">AI-помощник</h3>
              <p className="text-xs text-muted truncate">{topicTitle || 'База знаний INFO ENT'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Закрыть помощника"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 && (
            <div className="space-y-3 py-4">
              <div className="flex items-center gap-2 text-sm text-muted">
                <Bot className="h-4 w-4 text-primary" />
                <span>Задайте любой вопрос по текущей теме:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void sendQuestion(p)}
                    className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary transition-colors text-left"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'ml-8 bg-accent text-[#06180d] font-medium'
                  : 'mr-4 border border-line bg-surface-2 text-ink'
              }`}
            >
              {m.role === 'user' ? m.text : <RichText text={m.text} className="text-sm space-y-2" />}
              {m.sources && m.sources.length > 0 && (
                <div className="mt-2 pt-2 border-t border-line text-[11px] text-muted">
                  Источники: {m.sources.join(' • ')}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="mr-8 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm text-muted">
              Анализирую базу знаний...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="border-t border-line p-3 safe-bottom flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Спросите о теме..."
            className="input-field flex-1"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="btn-primary px-3 py-2.5"
            aria-label="Отправить"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
