import React, { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';

interface MermaidDiagramProps {
  chart: string;
  dark?: boolean;
}

export const MermaidDiagram: React.FC<MermaidDiagramProps> = ({ chart, dark = false }) => {
  const rawId = useId().replace(/:/g, '');
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let active = true;
    mermaid.initialize({
      startOnLoad: false,
      theme: dark ? 'dark' : 'default',
      securityLevel: 'strict',
      fontFamily: 'Inter, system-ui, sans-serif',
    });

    const renderDiagram = async () => {
      try {
        const { svg: rendered } = await mermaid.render(`m-${rawId}-${Date.now()}`, chart);
        if (active) {
          setSvg(rendered);
          setError('');
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : 'Не удалось отобразить схему');
        }
      }
    };

    void renderDiagram();
    return () => {
      active = false;
    };
  }, [chart, dark, rawId]);

  if (error) {
    return (
      <pre className="overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs font-mono text-muted">
        {chart}
      </pre>
    );
  }

  return (
    <div
      className="overflow-x-auto rounded-lg border border-line bg-surface p-3 [&_svg]:mx-auto [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};
