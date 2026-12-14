import React, { useEffect, useState } from 'react';

interface DecodeTextProps {
  text: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'span' | 'p';
  durationMs?: number;
}

const GLYPHS = '.:-=+*#%@01/\\|[]{}';

export const DecodeText: React.FC<DecodeTextProps> = ({
  text,
  className = '',
  as: Tag = 'span',
  durationMs = 420,
}) => {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplay(text);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const revealedCount = Math.floor(progress * text.length);

      let next = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ' || ch === '\n' || i < revealedCount) {
          next += ch;
        } else if (i < revealedCount + 4) {
          const idx = Math.floor((now * 0.04 + i * 7) % GLYPHS.length);
          next += GLYPHS[idx];
        } else {
          next += ch === '.' ? '.' : '·';
        }
      }

      setDisplay(next);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(text);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [text, durationMs]);

  return <Tag className={className}>{display}</Tag>;
};
