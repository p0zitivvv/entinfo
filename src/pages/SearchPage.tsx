import React, { useState } from 'react';
import { BookOpen, ExternalLink, FileText, Globe, Hash, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MathRenderer } from '../components/MathRenderer';

interface SearchResults {
  query: string;
  expanded_keywords?: string[];
  topics: Array<{ id: string; slug: string; title_ru: string; summary_ru: string; section_title: string }>;
  terms: Array<{ id: string; term_ru: string; definition_ru: string; source_ref?: string }>;
  formulas: Array<{ id: string; name_ru: string; latex: string; example?: string; topic_slug?: string }>;
  chunks: Array<{ id: string; page_number: number; heading?: string; excerpt: string; document_title: string }>;
  questions: Array<{ id: string; prompt: string; topic_slug: string; topic_title: string }>;
}

interface WebResult {
  title: string;
  snippet: string;
  url: string;
  source: string;
}

interface SearchPageProps {
  onOpenLesson: (slug: string) => void;
}

export const SearchPage: React.FC<SearchPageProps> = ({ onOpenLesson }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [webResults, setWebResults] = useState<WebResult[]>([]);
  const [webLoading, setWebLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  const runSearch = async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setWebLoading(true);
    setWebResults([]);

    try {
      const [kbRes, webRes] = await Promise.all([
        apiRequest<SearchResults>(`/search?q=${encodeURIComponent(trimmed)}`),
        apiRequest<{ results: WebResult[] }>(`/search/web?q=${encodeURIComponent(trimmed)}`).catch(() => ({
          results: [],
        })),
      ]);
      setResults(kbRes);
      setWebResults(webRes.results || []);
    } finally {
      setLoading(false);
      setWebLoading(false);
    }
  };

  const activeQuery = (results?.query || query).trim();
  const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(`${activeQuery} информатика ЕНТ`)}`;
  const googleTrustedUrl = `https://www.google.com/search?q=${encodeURIComponent(
    `${activeQuery} (site:developer.mozilla.org OR site:docs.python.org OR site:ru.wikipedia.org OR site:postgresql.org)`
  )}`;
  const mdnUrl = `https://developer.mozilla.org/ru/search?q=${encodeURIComponent(activeQuery)}`;
  const pythonUrl = `https://docs.python.org/3/search.html?q=${encodeURIComponent(activeQuery)}`;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-ink">Поиск по базе знаний и интернету</h1>
        <p className="text-sm text-muted">
          Ищи одновременно в 13 темах, учебниках Educon, Википедии и открывай поиск в Google одним кликом.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Например: двоичная система, SQL JOIN, рекурсия, HTML формы"
            className="input-field pl-10 rounded-full"
          />
        </div>
        <button type="submit" disabled={loading || query.trim().length < 2} className="btn-primary shrink-0">
          Найти
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {['двоичная система', 'Unicode', 'IP-адрес', 'SQL SELECT', 'цикл Python', 'ЭЦП', 'Blender'].map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setQuery(ex);
              void runSearch(ex);
            }}
            className="rounded-full border border-line bg-surface-2 px-3.5 py-1.5 text-xs text-muted hover:border-accent hover:text-accent transition-colors"
          >
            {ex}
          </button>
        ))}
      </div>

      {/* Direct Google / Trusted Docs Search Bar */}
      {activeQuery.length >= 2 && (
        <section className="card p-4 sm:p-5 space-y-3 border-accent/25 bg-accent/5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Globe className="h-4 w-4 text-accent" />
            Искать «{activeQuery}» в Google и документации
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={googleUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-primary py-2 px-4 text-xs"
            >
              Google <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={googleTrustedUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary py-2 px-3.5 text-xs"
            >
              Google (проверенные источники) <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={mdnUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary py-2 px-3.5 text-xs"
            >
              MDN Web Docs <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={pythonUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary py-2 px-3.5 text-xs"
            >
              Python Docs <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      )}

      {loading && <div className="text-sm text-muted">Поиск по базе знаний и интернету...</div>}

      {results && !loading && (
        <div className="space-y-6">
          {results.topics.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-accent" /> Темы и уроки ({results.topics.length})
              </h2>
              <div className="grid gap-2.5">
                {results.topics.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onOpenLesson(t.slug)}
                    className="card p-4 text-left hover:border-accent/50 transition-colors space-y-1"
                  >
                    <div className="text-[11px] text-accent font-medium">{t.section_title}</div>
                    <div className="text-sm font-semibold text-ink">{t.title_ru}</div>
                    <div className="text-xs text-muted">{t.summary_ru}</div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {results.formulas.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Hash className="h-4 w-4 text-accent" /> Формулы ({results.formulas.length})
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {results.formulas.map((f) => (
                  <div key={f.id} className="card p-4 space-y-2">
                    <div className="text-xs font-semibold text-ink">{f.name_ru}</div>
                    <MathRenderer latex={f.latex} displayMode />
                    {f.example && <div className="text-xs text-muted">{f.example}</div>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {results.terms.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold text-ink">Глоссарий ({results.terms.length})</h2>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {results.terms.map((t) => (
                  <div key={t.id} className="card p-3.5 space-y-1">
                    <div className="text-sm font-semibold text-accent">{t.term_ru}</div>
                    <div className="text-xs text-ink">{t.definition_ru}</div>
                    {t.source_ref && <div className="text-[11px] text-muted">{t.source_ref}</div>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {results.chunks.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                <FileText className="h-4 w-4 text-accent" /> Найденные страницы в учебниках ({results.chunks.length})
              </h2>
              <div className="space-y-2.5">
                {results.chunks.map((c) => (
                  <div key={c.id} className="card p-4 space-y-1">
                    <div className="text-[11px] font-medium text-muted">
                      {c.document_title} • стр. {c.page_number}
                      {c.heading ? ` • ${c.heading}` : ''}
                    </div>
                    <p className="text-xs text-ink leading-relaxed">{c.excerpt}...</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Live Web Results (Wikipedia RU) */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Globe className="h-4 w-4 text-sky-400" /> Результаты из интернета (Wikipedia RU)
            </h2>
            {webLoading ? (
              <div className="text-xs text-muted">Поиск в интернете...</div>
            ) : webResults.length > 0 ? (
              <div className="space-y-2.5">
                {webResults.map((w) => (
                  <a
                    key={w.url}
                    href={w.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block card p-4 hover:border-accent/50 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-accent">{w.title}</div>
                      <ExternalLink className="h-3.5 w-3.5 text-muted shrink-0" />
                    </div>
                    <div className="text-xs text-ink/90 leading-relaxed">{w.snippet}...</div>
                    <div className="text-[11px] text-muted">{w.source}</div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="card p-4 text-xs text-muted">
                Внешние результаты не найдены — используй кнопку «Google» выше для прямого поиска в браузере.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
