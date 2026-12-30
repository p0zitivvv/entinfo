import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

// Lightweight Russian semantic synonym groups for intent-aware search without requiring external embeddings
const SYNONYM_MAP: Array<[RegExp, string[]]> = [
  [/двоичн|перевод.*чисел|счислен|шестнадцатерич|восьмерич/i, ['системы счисления', 'двоичн', 'тетрад', 'триад']],
  [/объем|объём|бит|байт|килобайт|кодирован|алфавит|unicode|ascii/i, ['единицы измерения', 'кодирование', 'бит', 'байт', 'unicode']],
  [/цикл|массив|список|питон|python|range|while|for/i, ['python', 'цикл', 'спис', 'range', 'while']],
  [/баз.*данн|таблиц|sql|ключ|select|where/i, ['база данных', 'sql', 'первичный ключ', 'запись', 'поле']],
  [/сет|ip|dns|интернет|роутер|домен/i, ['ip-адрес', 'dns', 'сеть', 'пропускная способность']],
  [/безопасност|эцп|подпис|парол|фишинг/i, ['эцп', 'безопасность', 'фишинг', 'аутентификация']],
  [/памят|озу|пзу|процессор|алу|ram|rom|cpu/i, ['процессор', 'озу', 'пзу', 'алу', 'память']],
  [/html|css|тег|веб|сайт/i, ['html', 'css', 'тег', 'веб-страниц']],
  [/логик|истинност|конъюнкц|дизъюнкц|инверси/i, ['логические операции', 'таблица истинности', 'конъюнкц', 'дизъюнкц']],
];

function expandQuery(q: string): string[] {
  const base = q
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const expanded = new Set(base);
  for (const [rx, syns] of SYNONYM_MAP) {
    if (rx.test(q)) {
      syns.forEach((s) => expanded.add(s));
    }
  }
  return Array.from(expanded).slice(0, 8);
}

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    res.json({ query: q, topics: [], terms: [], formulas: [], chunks: [], questions: [] });
    return;
  }

  const ql = q.toLowerCase();
  const keywords = expandQuery(q);
  // Also include short stems so Russian case endings match (e.g. "двоичная" -> "двоичн")
  const stems = new Set<string>(keywords.map((k) => (k.length >= 6 ? k.slice(0, k.length - 2) : k)));
  stems.add(ql.length >= 6 ? ql.slice(0, ql.length - 2) : ql);
  const termsToMatch = Array.from(stems).filter((s) => s.length >= 2);

  const matches = (text: string | null | undefined) => {
    if (!text) return false;
    const low = text.toLowerCase();
    return low.includes(ql) || termsToMatch.some((t) => low.includes(t));
  };

  const allTopics = db
    .prepare(
      `SELECT t.id, t.slug, t.title_ru, t.summary_ru, s.title_ru as section_title
       FROM topics t
       JOIN curriculum_sections s ON s.id = t.section_id
       WHERE t.status = 'PUBLISHED'`
    )
    .all() as Array<{ id: string; slug: string; title_ru: string; summary_ru: string; section_title: string }>;

  const topics = allTopics
    .filter((t) => matches(t.title_ru) || matches(t.summary_ru) || matches(t.section_title))
    .slice(0, 10);

  const allTerms = db
    .prepare(`SELECT id, topic_id, term_ru, definition_ru, source_ref FROM glossary_terms`)
    .all() as Array<{ id: string; topic_id: string | null; term_ru: string; definition_ru: string; source_ref: string | null }>;

  const terms = allTerms
    .filter((t) => matches(t.term_ru) || matches(t.definition_ru))
    .slice(0, 12);

  const allFormulas = db
    .prepare(
      `SELECT f.id, f.topic_id, f.name_ru, f.latex, f.example, t.slug as topic_slug, t.title_ru as topic_title
       FROM formulas f
       LEFT JOIN topics t ON t.id = f.topic_id`
    )
    .all() as Array<{ id: string; name_ru: string; latex: string; example: string | null; topic_title: string | null }>;

  const formulas = allFormulas
    .filter((f) => matches(f.name_ru) || matches(f.latex) || matches(f.example) || matches(f.topic_title))
    .slice(0, 10);

  const allChunks = db
    .prepare(
      `SELECT c.id, c.page_number, c.heading, substr(c.content, 1, 320) as excerpt, c.content, d.title as document_title, d.id as document_id
       FROM document_chunks c
       JOIN documents d ON d.id = c.document_id`
    )
    .all() as Array<{ id: string; page_number: number; heading: string | null; excerpt: string; content: string; document_title: string; document_id: string }>;

  const chunks = allChunks
    .filter((c) => c.content.toLowerCase().includes(ql) || (c.heading && c.heading.toLowerCase().includes(ql)) || matches(c.content))
    .slice(0, 10)
    .map(({ content: _c, ...rest }) => rest);

  const allQuestions = db
    .prepare(
      `SELECT q.id, q.prompt, q.difficulty, t.slug as topic_slug, t.title_ru as topic_title
       FROM questions q
       JOIN topics t ON t.id = q.topic_id
       WHERE q.status = 'PUBLISHED'`
    )
    .all() as Array<{ id: string; prompt: string; difficulty: string; topic_slug: string; topic_title: string }>;

  const questions = allQuestions
    .filter((qItem) => matches(qItem.prompt) || matches(qItem.topic_title))
    .slice(0, 8);

  res.json({
    query: q,
    expanded_keywords: keywords,
    topics,
    terms,
    formulas,
    chunks,
    questions,
  });
});

// Live web lookup via public Russian Wikipedia API (no key, no scraping)
router.get('/web', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    res.json({ query: q, results: [] });
    return;
  }

  try {
    const apiUrl =
      `https://ru.wikipedia.org/w/api.php?action=query&list=search&format=json&utf8=1&srlimit=5&srsearch=` +
      encodeURIComponent(q);
    const resp = await fetch(apiUrl, {
      headers: { 'User-Agent': 'INFO-ENT-EduPlatform/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) {
      res.json({ query: q, results: [], error: `HTTP ${resp.status}` });
      return;
    }
    const json = (await resp.json()) as {
      query?: {
        search?: Array<{ pageid: number; title: string; snippet: string }>;
      };
    };
    const results = (json.query?.search || []).map((item) => ({
      title: item.title,
      snippet: item.snippet.replace(/<[^>]+>/g, ''),
      url: `https://ru.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
      source: 'Wikipedia (RU)',
    }));
    res.json({ query: q, results });
  } catch {
    res.json({ query: q, results: [], error: 'Веб-поиск временно недоступен' });
  }
});

export default router;
