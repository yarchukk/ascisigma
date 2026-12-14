import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { DecodeText } from './DecodeText';
import { ThemeMode } from '../types/ascii';

interface HomePageProps {
  theme: ThemeMode;
  onConvertImage: () => void;
  onExploreGallery: () => void;
}

const HERO_RAMP = ' .:-=+*#%@';

function generateHeroAsciiFrame(
  cols: number,
  rows: number,
  t: number,
  lightX: number,
  lightY: number,
  theme: ThemeMode
): string {
  const lines: string[] = new Array(rows);
  const aspect = 0.56; // character width/height ratio

  // Normalize light vector
  const lz = 0.72;
  const lLen = Math.hypot(lightX, lightY, lz) || 1;
  const lx = lightX / lLen;
  const ly = lightY / lLen;
  const lzn = lz / lLen;

  const rotAngle = t * 0.65;
  const cosR = Math.cos(rotAngle);
  const sinR = Math.sin(rotAngle);

  for (let r = 0; r < rows; r++) {
    let rowStr = '';
    const ny = ((r / rows) * 2 - 1) * 1.15;

    for (let c = 0; c < cols; c++) {
      const nx = (((c / cols) * 2 - 1) / aspect) * 0.62;
      const distSq = nx * nx + ny * ny;

      let val = 0;

      // Central shaded sphere
      if (distSq <= 0.56) {
        const radius = Math.sqrt(0.56);
        const sx = nx / radius;
        const sy = ny / radius;
        const sz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));

        // Subtle longitudinal surface bands rotated over time
        const rx = sx * cosR - sz * sinR;
        const rz = sx * sinR + sz * cosR;
        const latBand = Math.sin(sy * 12.0 + t * 0.8) * 0.08 + Math.cos(rx * 10.0) * 0.06;

        const diff = Math.max(0, sx * lx + sy * ly + sz * lzn);
        const spec = Math.pow(Math.max(0, rz * 0.25 + diff * 0.9), 18) * 0.45;
        const rim = Math.pow(1 - sz, 2.8) * 0.35;
        val = Math.min(1, Math.max(0.05, 0.1 + diff * 0.78 + spec + rim + latBand));
      } else {
        // Outer concentric harmonic wave & orbital ring
        const dist = Math.sqrt(distSq);
        const tiltY = ny * 2.4 + nx * 0.35 * Math.sin(t * 0.4);
        const ringDist = Math.abs(Math.hypot(nx, tiltY) - 0.98);
        const ring = Math.exp(-ringDist * ringDist * 160) * 0.85;

        const wave =
          Math.sin(dist * 14 - t * 2.1 + Math.atan2(ny, nx) * 2) * 0.5 + 0.5;
        const fade = Math.exp(-Math.pow(Math.max(0, dist - 0.7) / 0.42, 2));
        val = Math.max(ring * Math.exp(-Math.pow(Math.max(0, dist - 0.9) / 0.35, 2)), wave * fade * 0.55);
      }

      const ink = theme === 'dark' ? val : 1 - val;
      // Leave pure dark/light background clear below threshold
      if (theme === 'dark' && val < 0.08) {
        rowStr += ' ';
      } else if (theme === 'light' && val < 0.08) {
        rowStr += ' ';
      } else {
        const idx = Math.min(
          HERO_RAMP.length - 1,
          Math.max(0, Math.round((theme === 'dark' ? ink : val) * (HERO_RAMP.length - 1)))
        );
        rowStr += HERO_RAMP[idx];
      }
    }
    lines[r] = rowStr;
  }

  return lines.join('\n');
}

export const HomePage: React.FC<HomePageProps> = ({
  theme,
  onConvertImage,
  onExploreGallery,
}) => {
  const [paused, setPaused] = useState(false);
  const [frame, setFrame] = useState(() =>
    generateHeroAsciiFrame(74, 34, 0.4, -0.5, -0.45, theme)
  );
  const pointerRef = useRef({ x: -0.5, y: -0.45 });
  const timeRef = useRef(0.4);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || paused) {
      setFrame(
        generateHeroAsciiFrame(
          74,
          34,
          timeRef.current,
          pointerRef.current.x,
          pointerRef.current.y,
          theme
        )
      );
      return;
    }

    let rafId = 0;
    let lastTick = 0;

    const loop = (now: number) => {
      if (now - lastTick >= 45) {
        lastTick = now;
        timeRef.current += 0.045;
        setFrame(
          generateHeroAsciiFrame(
            74,
            34,
            timeRef.current,
            pointerRef.current.x,
            pointerRef.current.y,
            theme
          )
        );
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [paused, theme]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current = { x: nx * 0.9, y: ny * 0.9 };
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 sm:px-8 py-10 sm:py-16 animate-fade-in">
      {/* Split Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-between py-2">
          <div>
            <p className="text-xs tracking-widest uppercase text-neutral-500 dark:text-neutral-400 mb-5">
              Client-Side Character Synthesis
            </p>
            <h1 className="text-3xl sm:text-4xl xl:text-5xl font-semibold tracking-tight leading-[1.12] text-neutral-950 dark:text-white [text-wrap:balance]">
              <DecodeText text="Images reduced to pure typography." />
            </h1>
            <p className="mt-6 text-sm sm:text-base leading-relaxed text-neutral-600 dark:text-neutral-400 max-w-prose">
              Convert photographs, portraits, and architectural studies into crisp monochrome ASCII art. Every luminance calculation, Sobel edge pass, and export runs locally in your browser.
            </p>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onConvertImage}
              className="inline-flex items-center gap-3 border border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 px-6 py-3.5 text-xs sm:text-sm font-medium hover:bg-transparent hover:text-neutral-950 dark:hover:bg-transparent dark:hover:text-white transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
            >
              <span>Convert my image</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onExploreGallery}
              className="inline-flex items-center gap-3 border border-neutral-300 dark:border-neutral-700 bg-transparent text-neutral-950 dark:text-neutral-100 px-6 py-3.5 text-xs sm:text-sm font-medium hover:bg-neutral-950 hover:text-white hover:border-neutral-950 dark:hover:bg-white dark:hover:text-neutral-950 dark:hover:border-white transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
            >
              <span>Explore gallery</span>
            </button>
          </div>
        </div>

        {/* Animated ASCII Hero Stage */}
        <div
          className="lg:col-span-7 relative border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#080808] flex flex-col justify-between overflow-hidden min-h-[320px] sm:min-h-[420px]"
          onPointerMove={handlePointerMove}
          data-testid="hero-ascii-stage"
        >
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 px-4 py-2.5 text-xs text-neutral-500 dark:text-neutral-400">
            <span>Procedural Field · 74×34</span>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Play hero animation' : 'Pause hero animation'}
              className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {paused ? (
                <>
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span>Play</span>
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center p-3 sm:p-6 overflow-hidden select-none">
            <pre
              aria-label="Animated ASCII shaded sphere and interference field"
              className="text-[7px] sm:text-[9px] md:text-[10.5px] leading-[1.08] tracking-normal text-neutral-950 dark:text-neutral-100 whitespace-pre text-center"
            >
              {frame}
            </pre>
          </div>

          <div className="border-t border-neutral-200 dark:border-neutral-800 px-4 py-2.5 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Move pointer to shift key light</span>
            <span>BT.709 Luminance</span>
          </div>
        </div>
      </section>

      {/* Editorial Architectural Index Strip */}
      <section className="mt-16 sm:mt-24 border-t border-neutral-200 dark:border-neutral-800 pt-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border border-neutral-200 dark:border-neutral-800 divide-y md:divide-y-0 md:divide-x divide-neutral-200 dark:divide-neutral-800">
          <div className="p-6 sm:p-8">
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">01. Browser-Native Engine</p>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white mb-2">
              Zero Server Uploads
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Images stay on your device. EXIF orientation, alpha compositing, and Web Worker sampling run directly in local memory.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">02. Tonal Precision</p>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white mb-2">
              Dithering & Edge Filters
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Adjust width from 40 to 300 columns, tune gamma and sharpness, apply Sobel edge detection, or enable Floyd-Steinberg dithering.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">03. Archival Exports</p>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white mb-2">
              TXT, PNG, SVG & HTML
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Copy raw text in one click or export crisp vector SVGs, standalone HTML pages, and high-DPI 1x, 2x, or 4x PNG prints.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
};
