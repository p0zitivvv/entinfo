import React from 'react';
import { MathRenderer } from './MathRenderer';

interface RichTextProps {
  text: string;
  className?: string;
}

/**
 * Renders markdown-like educational text cleanly WITHOUT raw **, *, `, $, $$ symbols:
 * - Display math blocks $$...$$
 * - Section headings (**Heading:**)
 * - Numbered items (1. **Title** — ...)
 * - Bullet & nested bullet lists (- item,   - subitem)
 * - Inline **bold**, *italic*, `code`, and $math$
 */
function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Tokenize: inline code `...`, bold **...**, italic *...*, inline math $...$
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\$[^$]+\$|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="mx-0.5 inline-block rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[0.84em] text-accent"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(<MathRenderer key={key} latex={token.slice(1, -1)} className="mx-0.5 inline-block" />);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-ink/90">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

export const RichText: React.FC<RichTextProps> = ({ text, className = '' }) => {
  if (!text) return null;

  // Split by display math blocks first: $$...$$
  const segments = text.split(/(\$\$[\s\S]+?\$\$)/g);

  return (
    <div className={`space-y-3 text-sm sm:text-[15px] leading-relaxed text-ink/90 ${className}`}>
      {segments.map((seg, sIdx) => {
        if (seg.startsWith('$$') && seg.endsWith('$$')) {
          return (
            <div
              key={`math-${sIdx}`}
              className="my-2 overflow-x-auto rounded-xl border border-line bg-surface-2/70 px-4 py-3 text-center"
            >
              <MathRenderer latex={seg.slice(2, -2).trim()} displayMode />
            </div>
          );
        }

        const rawLines = seg.split('\n');
        const blocks: React.ReactNode[] = [];
        let listItems: Array<{ indent: number; ordered: boolean; num?: string; content: string }> = [];

        const flushList = (keySuffix: string) => {
          if (listItems.length === 0) return;
          blocks.push(
            <div key={`list-${sIdx}-${keySuffix}`} className="space-y-2.5">
              {listItems.map((item, idx) => {
                const isSub = item.indent >= 2;
                return (
                  <div
                    key={idx}
                    className={`flex items-start gap-3 ${
                      isSub
                        ? 'ml-6 sm:ml-8 rounded-lg border border-line/70 bg-surface-2/40 px-3.5 py-2.5'
                        : 'rounded-xl border border-line/80 bg-surface-2/60 px-4 py-3'
                    }`}
                  >
                    {item.ordered ? (
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-accent/15 text-xs font-bold text-accent">
                        {item.num}
                      </span>
                    ) : (
                      <span
                        className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                          isSub ? 'bg-muted' : 'bg-accent'
                        }`}
                      />
                    )}
                    <div className="min-w-0 flex-1 leading-relaxed">
                      {renderInline(item.content, `li-${sIdx}-${keySuffix}-${idx}`)}
                    </div>
                  </div>
                );
              })}
            </div>
          );
          listItems = [];
        };

        rawLines.forEach((rawLine, lIdx) => {
          const trimmed = rawLine.trim();
          if (!trimmed) {
            flushList(`br-${lIdx}`);
            return;
          }

          const indent = rawLine.match(/^\s*/)?.[0].length || 0;
          const orderedMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
          const bulletMatch = trimmed.match(/^[-•*]\s+(.*)$/);

          if (orderedMatch) {
            listItems.push({
              indent,
              ordered: true,
              num: orderedMatch[1],
              content: orderedMatch[2],
            });
            return;
          }

          if (bulletMatch) {
            listItems.push({
              indent,
              ordered: false,
              content: bulletMatch[1],
            });
            return;
          }

          flushList(`p-${lIdx}`);

          // Standalone bold heading line, e.g. "**Три кита фронтенда:**"
          if (/^\*\*[^*]+:?\*\*$/.test(trimmed)) {
            blocks.push(
              <h3
                key={`h-${sIdx}-${lIdx}`}
                className="pt-2 text-sm sm:text-base font-semibold text-ink tracking-tight"
              >
                {trimmed.replace(/^\*\*|\*\*$/g, '')}
              </h3>
            );
            return;
          }

          blocks.push(
            <p key={`p-${sIdx}-${lIdx}`} className="leading-relaxed">
              {renderInline(trimmed, `p-${sIdx}-${lIdx}`)}
            </p>
          );
        });

        flushList('end');
        return <React.Fragment key={`seg-${sIdx}`}>{blocks}</React.Fragment>;
      })}
    </div>
  );
};
