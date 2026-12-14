import { buildAsciiHtml, buildAsciiSvg, DEFAULT_CHAR_ASPECT } from '../engine/asciiEngine';
import { ThemeMode } from '../types/ascii';

export function measureMonospaceAspect(): number {
  if (typeof document === 'undefined') return DEFAULT_CHAR_ASPECT;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return DEFAULT_CHAR_ASPECT;
  const fontSize = 20;
  ctx.font = `${fontSize}px 'JetBrains Mono', ui-monospace, monospace`;
  const width = ctx.measureText('MMMMMMMMMM').width / 10;
  const ratio = width / fontSize;
  return ratio > 0.35 && ratio < 1.0 ? ratio : DEFAULT_CHAR_ASPECT;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyAsciiToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}

export function downloadTxt(text: string, baseName: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, `${baseName}.txt`);
}

export function downloadSvg(
  lines: string[],
  cols: number,
  rows: number,
  fontSize: number,
  lineHeight: number,
  theme: ThemeMode,
  baseName: string,
  charAspect: number
) {
  const svg = buildAsciiSvg(lines, cols, rows, fontSize, lineHeight, theme, charAspect);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, `${baseName}.svg`);
}

export function downloadHtml(
  text: string,
  title: string,
  fontSize: number,
  lineHeight: number,
  theme: ThemeMode,
  baseName: string
) {
  const html = buildAsciiHtml(text, title, fontSize, lineHeight, theme);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, `${baseName}.html`);
}

export async function downloadPng(
  lines: string[],
  cols: number,
  rows: number,
  fontSize: number,
  lineHeight: number,
  theme: ThemeMode,
  scale: 1 | 2 | 4,
  baseName: string,
  charAspect: number
): Promise<void> {
  const pad = Math.max(16, fontSize * 2);
  const charW = fontSize * charAspect;
  const stepY = fontSize * lineHeight;
  const logicalW = Math.ceil(cols * charW + pad * 2);
  const logicalH = Math.ceil(rows * stepY + pad * 2);

  // Guard against extreme canvas dimensions on 4x high-col exports
  const maxDim = 8192;
  const effectiveScale = Math.min(
    scale,
    maxDim / Math.max(logicalW, logicalH, 1)
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(logicalW * effectiveScale));
  canvas.height = Math.max(1, Math.round(logicalH * effectiveScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create PNG canvas context');

  ctx.scale(effectiveScale, effectiveScale);
  ctx.fillStyle = theme === 'dark' ? '#050505' : '#ffffff';
  ctx.fillRect(0, 0, logicalW, logicalH);

  ctx.fillStyle = theme === 'dark' ? '#f5f5f5' : '#0a0a0a';
  ctx.font = `${fontSize}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.textBaseline = 'top';

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], pad, pad + i * stepY);
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('PNG encoding failed');
  triggerBlobDownload(blob, `${baseName}-${scale}x.png`);
}
