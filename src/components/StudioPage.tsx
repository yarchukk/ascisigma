import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Download,
  Maximize,
  Minimize,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
  AlertCircle,
} from 'lucide-react';
import { convertPixelsToAscii } from '../engine/asciiEngine';
import { WorkerRequest, WorkerResponse } from '../engine/asciiWorker';
import { DecodedImageData, decodeCanvasDirectly, decodeImageFile } from '../engine/exif';
import { GALLERY_ARTWORKS } from '../engine/proceduralArt';
import {
  AsciiConversionResult,
  CHARSET_OPTIONS,
  CONVERSION_PRESETS,
  ConversionPresetId,
  ConversionSettings,
  DEFAULT_SETTINGS,
  StudioViewMode,
  ThemeMode,
} from '../types/ascii';
import {
  copyAsciiToClipboard,
  downloadHtml,
  downloadPng,
  downloadSvg,
  downloadTxt,
} from '../utils/exportHelpers';

interface StudioPageProps {
  theme: ThemeMode;
  charAspect: number;
  initialSource?: {
    decoded: DecodedImageData;
    title: string;
    suggestedSettings?: Partial<ConversionSettings>;
  } | null;
}

export const StudioPage: React.FC<StudioPageProps> = ({
  theme,
  charAspect,
  initialSource,
}) => {
  const [source, setSource] = useState<{
    decoded: DecodedImageData;
    title: string;
  } | null>(() =>
    initialSource ? { decoded: initialSource.decoded, title: initialSource.title } : null
  );

  const [settings, setSettings] = useState<ConversionSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...(initialSource?.suggestedSettings || {}),
  }));
  const [activePreset, setActivePreset] = useState<ConversionPresetId | null>(null);

  const [asciiResult, setAsciiResult] = useState<AsciiConversionResult | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<StudioViewMode>('ascii');
  const [splitPercent, setSplitPercent] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Webcam state
  const [webcamActive, setWebcamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Export UI state
  const [copied, setCopied] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const splitBoxRef = useRef<HTMLDivElement | null>(null);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);

  // Sync incoming artwork from Gallery -> Open in Studio
  useEffect(() => {
    if (initialSource) {
      setSource({ decoded: initialSource.decoded, title: initialSource.title });
      setSettings({
        ...DEFAULT_SETTINGS,
        ...(initialSource.suggestedSettings || {}),
      });
      setActivePreset(null);
      setErrorMsg(null);
      setPan({ x: 0, y: 0 });
    }
  }, [initialSource]);

  // Initialize Web Worker once
  useEffect(() => {
    try {
      const worker = new Worker(
        new URL('../engine/asciiWorker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const { id, result, error } = event.data;
        if (id !== requestIdRef.current) return;
        setIsConverting(false);
        if (error) {
          setErrorMsg(error);
        } else if (result) {
          setAsciiResult(result);
        }
      };
      worker.onerror = () => {
        setIsConverting(false);
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
    }
  }, []);

  // Debounced conversion triggered on source, settings, or theme changes
  useEffect(() => {
    if (!source) {
      setAsciiResult(null);
      return;
    }

    setIsConverting(true);
    const currentId = ++requestIdRef.current;

    const timer = window.setTimeout(() => {
      const { imageData, width, height } = source.decoded;
      if (workerRef.current) {
        // Copy buffer slice so we can safely transfer or post without mutating source
        const copy = imageData.data.slice().buffer;
        const payload: WorkerRequest = {
          id: currentId,
          rgbaBuffer: copy,
          width,
          height,
          settings,
          theme,
          charAspect,
        };
        workerRef.current.postMessage(payload, [copy]);
      } else {
        const res = convertPixelsToAscii(
          imageData.data,
          width,
          height,
          settings,
          theme,
          charAspect
        );
        if (currentId === requestIdRef.current) {
          setAsciiResult(res);
          setIsConverting(false);
        }
      }
    }, 35);

    return () => window.clearTimeout(timer);
  }, [source, settings, theme, charAspect]);

  // Fit-to-screen calculation
  const asciiBoxSize = useMemo(() => {
    if (!asciiResult) return { width: 640, height: 400 };
    const charW = settings.fontSize * charAspect;
    const stepY = settings.fontSize * settings.lineHeight;
    return {
      width: Math.max(1, asciiResult.cols * charW),
      height: Math.max(1, asciiResult.rows * stepY),
    };
  }, [asciiResult, settings.fontSize, settings.lineHeight, charAspect]);

  const fitToScreen = useCallback(() => {
    const container = stageContainerRef.current;
    if (!container || !asciiResult) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const pad = 48;
    const availW = Math.max(160, container.clientWidth - pad);
    const availH = Math.max(160, container.clientHeight - pad);
    const scaleW = availW / asciiBoxSize.width;
    const scaleH = availH / asciiBoxSize.height;
    const nextZoom = Math.min(2.5, Math.max(0.2, +(Math.min(scaleW, scaleH)).toFixed(2)));
    setZoom(nextZoom);
    setPan({ x: 0, y: 0 });
  }, [asciiResult, asciiBoxSize.width, asciiBoxSize.height]);

  // Auto-fit when a brand new image finishes its initial conversion
  const prevTitleRef = useRef<string | null>(null);
  useEffect(() => {
    if (source && asciiResult && prevTitleRef.current !== source.title) {
      prevTitleRef.current = source.title;
      fitToScreen();
    }
  }, [source, asciiResult, fitToScreen]);

  // Re-fit smoothly on responsive viewport changes
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastW = el.clientWidth;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? lastW;
      if (Math.abs(w - lastW) > 80) {
        lastW = w;
        fitToScreen();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitToScreen]);

  // Load file helper
  const handleFile = useCallback(async (file: File | Blob, name = 'image') => {
    if (file.type && !file.type.startsWith('image/')) {
      setErrorMsg(`Unsupported file format "${file.type}". Please choose a PNG, JPG, WebP, or GIF image.`);
      return;
    }
    setErrorMsg(null);
    setIsLoadingFile(true);
    try {
      const decoded = await decodeImageFile(file);
      const cleanTitle = name.replace(/\.[^/.]+$/, '') || 'untitled';
      prevTitleRef.current = null;
      setSource({ decoded, title: cleanTitle });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to read image file.'
      );
    } finally {
      setIsLoadingFile(false);
    }
  }, []);

  // Load quick sample helper
  const loadSampleArtwork = (index: number) => {
    const art = GALLERY_ARTWORKS[index];
    if (!art) return;
    setErrorMsg(null);
    const w = 520;
    const h = Math.round(w / art.aspectRatio);
    const canvas = document.createElement('canvas');
    art.renderSource(canvas, w, h);
    const decoded = decodeCanvasDirectly(canvas);
    prevTitleRef.current = null;
    setSource({ decoded, title: art.title });
    setSettings({ ...DEFAULT_SETTINGS, ...art.suggestedSettings });
    setActivePreset(null);
  };

  // Clipboard paste listener
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            handleFile(blob, 'clipboard-image');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFile]);

  // Webcam handlers
  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  useEffect(() => {
    return () => stopWebcam();
  }, [stopWebcam]);

  const startWebcam = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Webcam capture is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Camera unavailable: ${err.message}`
          : 'Camera permission was denied or no camera was detected.'
      );
    }
  };

  const captureWebcamFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setErrorMsg('Camera stream is not ready yet.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const decoded = decodeCanvasDirectly(canvas);
    prevTitleRef.current = null;
    setSource({ decoded, title: 'webcam-capture' });
    stopWebcam();
  };

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = viewportRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else {
          setIsFullscreen((f) => !f);
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((f) => !f);
    }
  };

  // Drag & Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file, file.name);
    }
  };

  // Viewport Pan & Split Slider drag handlers
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).dataset.splitHandle) return;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingSplit && splitBoxRef.current) {
      const rect = splitBoxRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitPercent(Math.min(100, Math.max(0, Math.round(pct))));
      return;
    }
    if (!isPanning) return;
    setPan({
      x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
    });
  };

  const handleStagePointerUp = () => {
    setIsPanning(false);
    setIsDraggingSplit(false);
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!source) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom((z) => Math.min(3.5, Math.max(0.2, +(z + delta).toFixed(2))));
  };

  const applyPreset = (presetId: ConversionPresetId) => {
    const found = CONVERSION_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePreset(presetId);
    setSettings((prev) => ({ ...prev, ...found.settings }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    setActivePreset(null);
  };

  const updateSetting = <K extends keyof ConversionSettings>(
    key: K,
    value: ConversionSettings[K]
  ) => {
    setActivePreset(null);
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const baseFileName = (source?.title || 'ascii-studio').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');

  const handleCopy = async () => {
    if (!asciiResult) return;
    const ok = await copyAsciiToClipboard(asciiResult.text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      setErrorMsg('Clipboard access failed. Try downloading as TXT instead.');
    }
  };

  const controlsContent = (
    <div className="space-y-6">
      {/* Presets + Reset */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Presets
          </h2>
          <button
            type="button"
            onClick={resetSettings}
            className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {CONVERSION_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`border px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer whitespace-nowrap truncate ${
                  active
                    ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-950 dark:hover:border-white text-neutral-800 dark:text-neutral-200'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      <hr className="border-neutral-200 dark:border-neutral-800" />

      {/* Output Width */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="ctrl-width" className="font-medium text-neutral-900 dark:text-neutral-100">
            Output Width
          </label>
          <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
            {settings.width} chars
          </span>
        </div>
        <input
          id="ctrl-width"
          type="range"
          min={40}
          max={300}
          step={2}
          value={settings.width}
          onChange={(e) => updateSetting('width', Number(e.target.value))}
        />
        <div className="flex justify-between text-[11px] text-neutral-400 tabular-nums">
          <span>40</span>
          <span>300</span>
        </div>
      </section>

      <hr className="border-neutral-200 dark:border-neutral-800" />

      {/* Character Set */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Character Set
        </h2>
        <div className="grid grid-cols-3 gap-1.5">
          {CHARSET_OPTIONS.map((opt) => {
            const active = settings.charsetId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateSetting('charsetId', opt.id)}
                title={opt.description}
                className={`border px-2.5 py-2 text-xs transition-colors cursor-pointer whitespace-nowrap truncate ${
                  active
                    ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-medium'
                    : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-neutral-950 dark:hover:border-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {settings.charsetId === 'custom' && (
          <div className="space-y-1.5 pt-1">
            <label htmlFor="ctrl-custom-charset" className="block text-xs text-neutral-500 dark:text-neutral-400">
              Sparse to dense characters (min 2)
            </label>
            <input
              id="ctrl-custom-charset"
              type="text"
              value={settings.customCharset}
              onChange={(e) => updateSetting('customCharset', e.target.value)}
              placeholder=" .:-=+*#%@"
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#050505] px-3 py-2 text-xs text-neutral-950 dark:text-white focus:border-neutral-950 dark:focus:border-white focus:outline-none"
            />
          </div>
        )}
      </section>

      <hr className="border-neutral-200 dark:border-neutral-800" />

      {/* Tone Adjustments */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Tone & Detail
        </h2>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="ctrl-brightness">Brightness</label>
            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
              {settings.brightness > 0 ? `+${settings.brightness}` : settings.brightness}
            </span>
          </div>
          <input
            id="ctrl-brightness"
            type="range"
            min={-100}
            max={100}
            step={1}
            value={settings.brightness}
            onChange={(e) => updateSetting('brightness', Number(e.target.value))}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="ctrl-contrast">Contrast</label>
            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
              {settings.contrast > 0 ? `+${settings.contrast}` : settings.contrast}
            </span>
          </div>
          <input
            id="ctrl-contrast"
            type="range"
            min={-100}
            max={100}
            step={1}
            value={settings.contrast}
            onChange={(e) => updateSetting('contrast', Number(e.target.value))}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="ctrl-gamma">Gamma</label>
            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
              {settings.gamma.toFixed(2)}
            </span>
          </div>
          <input
            id="ctrl-gamma"
            type="range"
            min={0.2}
            max={3.0}
            step={0.05}
            value={settings.gamma}
            onChange={(e) => updateSetting('gamma', Number(e.target.value))}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="ctrl-sharpness">Sharpness</label>
            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
              {settings.sharpness}%
            </span>
          </div>
          <input
            id="ctrl-sharpness"
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.sharpness}
            onChange={(e) => updateSetting('sharpness', Number(e.target.value))}
          />
        </div>
      </section>

      <hr className="border-neutral-200 dark:border-neutral-800" />

      {/* Processing Modes */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
          Modes
        </h2>

        {[
          {
            id: 'ctrl-invert',
            key: 'invert' as const,
            label: 'Invert Polarity',
          },
          {
            id: 'ctrl-edges',
            key: 'edgeDetection' as const,
            label: 'Edge Detection (Sobel)',
          },
          {
            id: 'ctrl-dither',
            key: 'dithering' as const,
            label: 'Floyd-Steinberg Dithering',
          },
        ].map((toggle) => {
          const checked = settings[toggle.key];
          return (
            <button
              key={toggle.id}
              id={toggle.id}
              type="button"
              role="switch"
              aria-checked={checked}
              onClick={() => updateSetting(toggle.key, !checked)}
              className="w-full flex items-center justify-between border border-neutral-200 dark:border-neutral-800 px-3 py-2.5 text-xs hover:border-neutral-950 dark:hover:border-white transition-colors cursor-pointer"
            >
              <span>{toggle.label}</span>
              <span
                className={`inline-block w-8 h-4 border transition-colors relative ${
                  checked
                    ? 'bg-neutral-950 dark:bg-white border-neutral-950 dark:border-white'
                    : 'bg-transparent border-neutral-400 dark:border-neutral-600'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-2.5 h-2.5 transition-transform ${
                    checked
                      ? 'translate-x-4 bg-white dark:bg-neutral-950'
                      : 'translate-x-0.5 bg-neutral-600 dark:bg-neutral-400'
                  }`}
                />
              </span>
            </button>
          );
        })}
      </section>

      <hr className="border-neutral-200 dark:border-neutral-800" />

      {/* Typography Controls */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Typography
        </h2>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="ctrl-fontsize">Font Size</label>
            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
              {settings.fontSize}px
            </span>
          </div>
          <input
            id="ctrl-fontsize"
            type="range"
            min={4}
            max={20}
            step={1}
            value={settings.fontSize}
            onChange={(e) => updateSetting('fontSize', Number(e.target.value))}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="ctrl-lineheight">Line Height</label>
            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
              {settings.lineHeight.toFixed(2)}
            </span>
          </div>
          <input
            id="ctrl-lineheight"
            type="range"
            min={0.8}
            max={1.6}
            step={0.05}
            value={settings.lineHeight}
            onChange={(e) => updateSetting('lineHeight', Number(e.target.value))}
          />
        </div>
      </section>
    </div>
  );

  return (
    <div
      ref={viewportRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex flex-col lg:flex-row bg-white dark:bg-[#050505] text-neutral-950 dark:text-neutral-100 ${
        isFullscreen ? 'fixed inset-0 z-50 h-screen' : 'h-[calc(100vh-3.5rem)]'
      }`}
    >
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Choose image file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f, f.name);
          e.target.value = '';
        }}
      />

      {/* Center Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {/* Studio Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 px-3 sm:px-5 py-2.5 bg-white dark:bg-[#050505] z-20">
          {/* Source Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-950 hover:text-white hover:border-neutral-950 dark:hover:bg-white dark:hover:text-neutral-950 dark:hover:border-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={webcamActive ? stopWebcam : startWebcam}
              aria-label={webcamActive ? 'Close camera' : 'Open webcam'}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                webcamActive
                  ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                  : 'border-neutral-300 dark:border-neutral-700 hover:bg-neutral-950 hover:text-white hover:border-neutral-950 dark:hover:bg-white dark:hover:text-neutral-950 dark:hover:border-white'
              }`}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{webcamActive ? 'Close Camera' : 'Webcam'}</span>
            </button>

            {asciiResult && (
              <span className="hidden xl:inline text-xs text-neutral-500 dark:text-neutral-400 tabular-nums pl-2">
                {asciiResult.cols}×{asciiResult.rows}
                {isConverting ? ' · Updating...' : ''}
              </span>
            )}
          </div>

          {/* View Mode Segmented Switch */}
          {source && !webcamActive && (
            <div
              role="group"
              aria-label="Preview mode"
              className="flex items-center border border-neutral-200 dark:border-neutral-800"
            >
              {(['ascii', 'original', 'split'] as StudioViewMode[]).map((mode) => {
                const active = viewMode === mode;
                const label = mode === 'ascii' ? 'ASCII' : mode === 'original' ? 'Original' : 'Split';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Zoom + Export Controls */}
          <div className="flex items-center gap-2">
            {source && !webcamActive && (
              <div className="flex items-center border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.2, +(z - 0.15).toFixed(2)))}
                  aria-label="Zoom out"
                  className="hidden sm:inline-flex p-1.5 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="hidden sm:inline px-2 text-xs tabular-nums min-w-[46px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3.5, +(z + 0.15).toFixed(2)))}
                  aria-label="Zoom in"
                  className="hidden sm:inline-flex p-1.5 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={fitToScreen}
                  className="px-2.5 py-1.5 text-xs sm:border-l border-neutral-200 dark:border-neutral-800 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Fit
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="p-1.5 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {asciiResult && (
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-950 hover:text-white hover:border-neutral-950 dark:hover:bg-white dark:hover:text-neutral-950 dark:hover:border-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((o) => !o)}
                    aria-expanded={exportMenuOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1.5 border border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 px-3 py-1.5 text-xs font-medium hover:bg-transparent hover:text-neutral-950 dark:hover:bg-transparent dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Export</span>
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  </button>

                  {exportMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1 w-44 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#080808] shadow-sm z-40 divide-y divide-neutral-200 dark:divide-neutral-800"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadTxt(asciiResult.text, baseFileName);
                          setExportMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                      >
                        Download TXT
                      </button>
                      {([1, 2, 4] as const).map((scale) => (
                        <button
                          key={scale}
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                            setExportMenuOpen(false);
                            try {
                              await downloadPng(
                                asciiResult.lines,
                                asciiResult.cols,
                                asciiResult.rows,
                                settings.fontSize,
                                settings.lineHeight,
                                theme,
                                scale,
                                baseFileName,
                                charAspect
                              );
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error ? err.message : 'PNG export failed.'
                              );
                            }
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                        >
                          Download PNG ({scale}x)
                        </button>
                      ))}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadSvg(
                            asciiResult.lines,
                            asciiResult.cols,
                            asciiResult.rows,
                            settings.fontSize,
                            settings.lineHeight,
                            theme,
                            baseFileName,
                            charAspect
                          );
                          setExportMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                      >
                        Download SVG
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadHtml(
                            asciiResult.text,
                            source?.title || 'ASCII Studio Artwork',
                            settings.fontSize,
                            settings.lineHeight,
                            theme,
                            baseFileName
                          );
                          setExportMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors cursor-pointer"
                      >
                        Download HTML
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="border-b border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-900 px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="p-1 hover:opacity-70 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Center Canvas Stage */}
        <div
          ref={stageContainerRef}
          onWheel={handleStageWheel}
          onPointerDown={source && !webcamActive ? handleStagePointerDown : undefined}
          onPointerMove={source && !webcamActive ? handleStagePointerMove : undefined}
          onPointerUp={source && !webcamActive ? handleStagePointerUp : undefined}
          onPointerCancel={source && !webcamActive ? handleStagePointerUp : undefined}
          className={`flex-1 relative overflow-hidden flex items-center justify-center bg-neutral-50 dark:bg-[#050505] ${
            source && !webcamActive ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
          }`}
          data-testid="studio-stage"
        >
          {/* Drag Over Overlay */}
          {isDragOver && (
            <div className="absolute inset-4 z-30 border border-dashed border-neutral-950 dark:border-white bg-white/90 dark:bg-[#050505]/90 flex flex-col items-center justify-center gap-2 pointer-events-none">
              <Upload className="h-6 w-6" aria-hidden="true" />
              <p className="text-sm font-medium">Drop image to convert</p>
            </div>
          )}

          {/* Loading State */}
          {isLoadingFile && (
            <div
              role="status"
              className="z-20 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#080808] px-6 py-4 text-xs"
            >
              Decoding image and normalizing orientation...
            </div>
          )}

          {/* Webcam Live Stream State */}
          {webcamActive && (
            <div className="flex flex-col items-center justify-center gap-4 p-6 max-w-2xl w-full">
              <div className="w-full border border-neutral-300 dark:border-neutral-700 bg-black aspect-video overflow-hidden">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={captureWebcamFrame}
                  className="border border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 px-5 py-2.5 text-xs font-medium hover:bg-transparent hover:text-neutral-950 dark:hover:bg-transparent dark:hover:text-white transition-colors cursor-pointer"
                >
                  Capture Frame
                </button>
                <button
                  type="button"
                  onClick={stopWebcam}
                  className="border border-neutral-300 dark:border-neutral-700 px-5 py-2.5 text-xs font-medium hover:border-neutral-950 dark:hover:border-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Empty State */}
          {!source && !webcamActive && !isLoadingFile && (
            <div
              className="max-w-lg w-full mx-4 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#080808] p-6 sm:p-10 text-center space-y-6"
              data-testid="studio-empty-state"
            >
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  Local Image Input
                </p>
                <h1 className="text-lg sm:text-xl font-semibold text-neutral-950 dark:text-white">
                  Drop an image to begin
                </h1>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Drag and drop a file here, choose from disk, paste from clipboard, or capture directly from your webcam.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 border border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 px-4 py-2.5 text-xs font-medium hover:bg-transparent hover:text-neutral-950 dark:hover:bg-transparent dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Choose File</span>
                </button>

                <button
                  type="button"
                  onClick={startWebcam}
                  className="inline-flex items-center gap-2 border border-neutral-300 dark:border-neutral-700 px-4 py-2.5 text-xs font-medium hover:bg-neutral-950 hover:text-white hover:border-neutral-950 dark:hover:bg-white dark:hover:text-neutral-950 dark:hover:border-white transition-colors cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Use Webcam</span>
                </button>
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Or press Ctrl/Cmd+V to paste an image</span>
              </div>

              <div className="pt-5 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
                <p className="text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  Or load a procedural study
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {[
                    { idx: 0, label: 'Orbital Sphere' },
                    { idx: 1, label: 'Alpine Ridges' },
                    { idx: 3, label: 'Chiaroscuro Profile' },
                  ].map((sample) => (
                    <button
                      key={sample.idx}
                      type="button"
                      onClick={() => loadSampleArtwork(sample.idx)}
                      className="border border-neutral-200 dark:border-neutral-800 px-3 py-1.5 text-xs hover:border-neutral-950 dark:hover:border-white transition-colors cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Active Artwork Preview (ASCII / Original / Split) */}
          {source && !webcamActive && asciiResult && (
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className="select-none transition-transform duration-75 ease-out"
            >
              {viewMode === 'ascii' && (
                <pre
                  data-testid="studio-ascii-output"
                  style={{
                    fontSize: `${settings.fontSize}px`,
                    lineHeight: settings.lineHeight,
                  }}
                  className="whitespace-pre text-neutral-950 dark:text-neutral-100 bg-white dark:bg-[#050505] border border-neutral-200 dark:border-neutral-800 p-4 select-text"
                >
                  {asciiResult.text}
                </pre>
              )}

              {viewMode === 'original' && (
                <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#050505] p-4">
                  <img
                    src={source.decoded.previewDataUrl}
                    alt={source.title}
                    draggable={false}
                    style={{
                      width: `${asciiBoxSize.width}px`,
                      height: `${asciiBoxSize.height}px`,
                    }}
                    className="block object-fill pointer-events-none"
                  />
                </div>
              )}

              {viewMode === 'split' && (
                <div
                  ref={splitBoxRef}
                  className="relative w-fit h-fit border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#050505] overflow-hidden"
                  data-testid="studio-split-view"
                >
                  {/* Base layer in normal flow so container matches exact glyph grid */}
                  <pre
                    style={{
                      fontSize: `${settings.fontSize}px`,
                      lineHeight: settings.lineHeight,
                    }}
                    className="relative m-0 whitespace-pre text-neutral-950 dark:text-neutral-100 pointer-events-none"
                  >
                    {asciiResult.text}
                  </pre>

                  {/* Top clipped layer: Original */}
                  <div
                    style={{
                      clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                    }}
                    className="absolute inset-0 pointer-events-none"
                  >
                    <img
                      src={source.decoded.previewDataUrl}
                      alt={`${source.title} original comparison`}
                      draggable={false}
                      className="w-full h-full object-fill block"
                    />
                  </div>

                  {/* Draggable Split Divider */}
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label="Before and after split slider"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={splitPercent}
                    data-split-handle="true"
                    data-testid="split-slider-handle"
                    style={{ left: `${splitPercent}%` }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setIsDraggingSplit(true);
                      stageContainerRef.current?.setPointerCapture(e.pointerId);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowLeft') setSplitPercent((p) => Math.max(0, p - 4));
                      if (e.key === 'ArrowRight') setSplitPercent((p) => Math.min(100, p + 4));
                    }}
                    className="absolute inset-y-0 -translate-x-1/2 w-6 flex items-center justify-center cursor-ew-resize z-10 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
                  >
                    <div className="w-[1px] h-full bg-neutral-950 dark:bg-white shadow-[0_0_0_1px_rgba(255,255,255,0.5)]" />
                    <div
                      data-split-handle="true"
                      className="absolute w-5 h-7 border border-neutral-950 dark:border-white bg-white dark:bg-[#050505] flex items-center justify-center text-[10px] font-bold"
                    >
                      ↔
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mobile Bottom Bar Spacer */}
          <div className="lg:hidden h-12 shrink-0" />
        </div>
      </div>

      {/* Desktop Side Panel */}
      <aside
        aria-label="Conversion controls"
        className="hidden lg:block w-[340px] shrink-0 border-l border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#080808] overflow-y-auto p-6"
      >
        {controlsContent}
      </aside>

      {/* Mobile Bottom Sheet */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#080808]">
        <button
          type="button"
          onClick={() => setMobileSheetOpen((o) => !o)}
          aria-expanded={mobileSheetOpen}
          className="w-full h-12 px-4 flex items-center justify-between text-xs font-medium cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Conversion Controls</span>
          </span>
          {mobileSheetOpen ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {mobileSheetOpen && (
          <div className="max-h-[60vh] overflow-y-auto border-t border-neutral-200 dark:border-neutral-800 p-4">
            {controlsContent}
          </div>
        )}
      </div>
    </div>
  );
};
