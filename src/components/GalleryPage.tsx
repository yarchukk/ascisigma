import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
  ArrowUpRight,
} from 'lucide-react';
import { GALLERY_ARTWORKS } from '../engine/proceduralArt';
import { convertPixelsToAscii } from '../engine/asciiEngine';
import { DecodedImageData, decodeCanvasDirectly } from '../engine/exif';
import {
  AsciiConversionResult,
  ConversionSettings,
  DEFAULT_SETTINGS,
  GalleryArtwork,
  ThemeMode,
} from '../types/ascii';
import { DecodeText } from './DecodeText';

interface GalleryPageProps {
  theme: ThemeMode;
  charAspect: number;
  onOpenInStudio: (
    decoded: DecodedImageData,
    title: string,
    suggestedSettings: Partial<ConversionSettings>
  ) => void;
}

interface RenderedArtwork {
  artwork: GalleryArtwork;
  decoded: DecodedImageData;
  ascii: AsciiConversionResult;
  thumbAscii: AsciiConversionResult;
}

export const GalleryPage: React.FC<GalleryPageProps> = ({
  theme,
  charAspect,
  onOpenInStudio,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const viewerStageRef = useRef<HTMLDivElement | null>(null);

  const renderedItems: RenderedArtwork[] = useMemo(() => {
    return GALLERY_ARTWORKS.map((artwork) => {
      const w = 480;
      const h = Math.round(w / artwork.aspectRatio);
      const canvas = document.createElement('canvas');
      artwork.renderSource(canvas, w, h);
      const decoded = decodeCanvasDirectly(canvas);

      // Thumbnail ASCII (balanced cols by aspect ratio for grid legibility)
      const thumbCols = artwork.aspectRatio < 1 ? 58 : 74;
      const thumbSettings: ConversionSettings = {
        ...DEFAULT_SETTINGS,
        ...artwork.suggestedSettings,
        width: thumbCols,
      };
      const thumbAscii = convertPixelsToAscii(
        decoded.imageData.data,
        decoded.width,
        decoded.height,
        thumbSettings,
        theme,
        charAspect
      );

      // Fullscreen viewer ASCII (using artwork's full suggested width)
      const fullSettings: ConversionSettings = {
        ...DEFAULT_SETTINGS,
        ...artwork.suggestedSettings,
      };
      const ascii = convertPixelsToAscii(
        decoded.imageData.data,
        decoded.width,
        decoded.height,
        fullSettings,
        theme,
        charAspect
      );

      return { artwork, decoded, ascii, thumbAscii };
    });
  }, [theme, charAspect]);

  const activeItem = selectedIndex !== null ? renderedItems[selectedIndex] : null;

  const computeFitZoom = useCallback(
    (item: RenderedArtwork) => {
      if (typeof window === 'undefined') return 1;
      const baseFont = window.innerWidth >= 640 ? 9 : 7;
      const naturalW = item.ascii.cols * baseFont * charAspect + 48;
      const naturalH = item.ascii.rows * baseFont + 48;
      const availW = Math.max(240, window.innerWidth - 64);
      const availH = Math.max(240, window.innerHeight - 160);
      return Math.min(2.2, Math.max(0.4, +(Math.min(availW / naturalW, availH / naturalH)).toFixed(2)));
    },
    [charAspect]
  );

  const resetView = useCallback(() => {
    setZoom(activeItem ? computeFitZoom(activeItem) : 1);
    setPan({ x: 0, y: 0 });
  }, [activeItem, computeFitZoom]);

  const openModal = (index: number) => {
    setSelectedIndex(index);
    setZoom(computeFitZoom(renderedItems[index]));
    setPan({ x: 0, y: 0 });
  };

  const closeModal = useCallback(() => {
    setSelectedIndex(null);
  }, []);

  const goPrev = useCallback(() => {
    setSelectedIndex((idx) => {
      if (idx === null) return null;
      const next = (idx - 1 + renderedItems.length) % renderedItems.length;
      setZoom(computeFitZoom(renderedItems[next]));
      setPan({ x: 0, y: 0 });
      return next;
    });
  }, [renderedItems, computeFitZoom]);

  const goNext = useCallback(() => {
    setSelectedIndex((idx) => {
      if (idx === null) return null;
      const next = (idx + 1) % renderedItems.length;
      setZoom(computeFitZoom(renderedItems[next]));
      setPan({ x: 0, y: 0 });
      return next;
    });
  }, [renderedItems, computeFitZoom]);

  useEffect(() => {
    if (selectedIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)));
      else if (e.key === '-') setZoom((z) => Math.max(0.4, +(z - 0.25).toFixed(2)));
      else if (e.key === '0') resetView();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIndex, closeModal, goPrev, goNext, resetView]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((z) => Math.min(4, Math.max(0.4, +(z + delta).toFixed(2))));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 sm:px-8 py-10 sm:py-14 animate-fade-in">
      <header className="border-b border-neutral-200 dark:border-neutral-800 pb-8 mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-widest uppercase text-neutral-500 dark:text-neutral-400 mb-3">
            Procedural Archive · {renderedItems.length} Studies
          </p>
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            <DecodeText text="ASCII Exhibition Gallery" />
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 max-w-md leading-relaxed">
          Each piece is synthesized mathematically on an offscreen canvas and converted live through the Studio engine. Select any work to inspect or edit.
        </p>
      </header>

      {/* 3-Column Monochrome Exhibition Grid */}
      <div
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        data-testid="gallery-grid"
      >
        {renderedItems.map((item, idx) => (
          <button
            key={item.artwork.id}
            type="button"
            onClick={() => openModal(idx)}
            data-testid={`gallery-card-${item.artwork.id}`}
            className="group text-left border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#080808] hover:border-neutral-950 dark:hover:border-white transition-colors duration-150 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] flex items-center justify-center p-4">
              <pre
                aria-hidden="true"
                style={{
                  fontSize: `${Math.min(6.4, Math.max(4.4, 215 / Math.max(item.thumbAscii.rows, 30))).toFixed(2)}px`,
                }}
                className="leading-[1.0] tracking-normal text-neutral-950 dark:text-neutral-100 whitespace-pre select-none pointer-events-none"
              >
                {item.thumbAscii.text}
              </pre>
              <span className="absolute top-3 right-3 inline-flex items-center justify-center h-7 w-7 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#050505] text-neutral-950 dark:text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150">
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-neutral-950 dark:text-white group-hover:underline underline-offset-4">
                  {String(idx + 1).padStart(2, '0')}. {item.artwork.title}
                </h2>
                <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                  {item.artwork.description}
                </p>
              </div>
              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                <span>
                  {item.artwork.category} · {item.artwork.year}
                </span>
                <span>
                  {item.ascii.cols}×{item.ascii.rows}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Fullscreen Lightbox Viewer */}
      {activeItem && selectedIndex !== null && typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeItem.artwork.title} fullscreen viewer`}
            data-testid="gallery-lightbox"
            className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#050505] text-neutral-950 dark:text-neutral-100"
          >
            {/* Top Viewer Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-6 py-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold truncate">
                  {String(selectedIndex + 1).padStart(2, '0')}. {activeItem.artwork.title}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                  {activeItem.artwork.category} · {activeItem.ascii.cols}×{activeItem.ascii.rows} chars
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center border border-neutral-200 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.25).toFixed(2)))}
                    aria-label="Zoom out"
                    className="p-2 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                  >
                    <ZoomOut className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="px-2.5 text-xs tabular-nums min-w-[52px] text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
                    aria-label="Zoom in"
                    className="p-2 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={resetView}
                    aria-label="Reset zoom and pan"
                    className="p-2 border-l border-neutral-200 dark:border-neutral-800 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center border border-neutral-200 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous artwork"
                    className="p-2 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next artwork"
                    className="p-2 border-l border-neutral-200 dark:border-neutral-800 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const target = activeItem;
                    closeModal();
                    onOpenInStudio(
                      target.decoded,
                      target.artwork.title,
                      target.artwork.suggestedSettings
                    );
                  }}
                  className="inline-flex items-center gap-2 border border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 px-3.5 py-2 text-xs font-medium hover:bg-transparent hover:text-neutral-950 dark:hover:bg-transparent dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Open in Studio</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close viewer"
                  className="p-2 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Interactive Pan & Zoom Canvas */}
            <div
              ref={viewerStageRef}
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`flex-1 min-h-0 overflow-hidden flex items-center justify-center bg-neutral-50 dark:bg-[#050505] select-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="transition-transform duration-75 ease-out p-6"
              >
                <pre
                  data-testid="gallery-lightbox-pre"
                  className="text-[7px] sm:text-[9px] leading-[1.0] tracking-normal whitespace-pre text-neutral-950 dark:text-neutral-100"
                >
                  {activeItem.ascii.text}
                </pre>
              </div>
            </div>

            {/* Subtle bottom caption bar */}
            <div className="border-t border-neutral-200 dark:border-neutral-800 px-4 sm:px-6 py-2.5 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 shrink-0">
              <span className="truncate">{activeItem.artwork.description}</span>
              <span className="hidden sm:inline shrink-0 ml-4">
                Drag to pan · Scroll to zoom · Left/Right keys to navigate
              </span>
            </div>
          </div>,
          document.body
        )}
    </main>
  );
};
