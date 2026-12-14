import {
  AsciiConversionResult,
  CHARSET_OPTIONS,
  ConversionSettings,
  ThemeMode,
} from '../types/ascii';

export const DEFAULT_CHAR_ASPECT = 0.6; // JetBrains Mono advance width / font size

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function resolveCharset(settings: Pick<ConversionSettings, 'charsetId' | 'customCharset'>): string {
  if (settings.charsetId === 'custom') {
    const trimmed = settings.customCharset;
    return trimmed.length >= 2 ? trimmed : ' .:+*#@';
  }
  const found = CHARSET_OPTIONS.find((c) => c.id === settings.charsetId);
  return found ? found.chars : ' .:-=+*#%@';
}

/**
 * Computes the output ASCII grid dimensions (cols x rows),
 * compensating for monospace glyph aspect ratio and line-height so
 * rendered ASCII matches the source image's proportions.
 */
export function computeAsciiDimensions(
  imageWidth: number,
  imageHeight: number,
  targetCols: number,
  lineHeight: number,
  charAspect: number = DEFAULT_CHAR_ASPECT
): { cols: number; rows: number } {
  const cols = clamp(Math.round(targetCols), 40, 300);
  if (imageWidth <= 0 || imageHeight <= 0) {
    return { cols, rows: cols };
  }
  const safeLineHeight = clamp(lineHeight, 0.5, 2.5);
  const safeCharAspect = clamp(charAspect, 0.3, 1.2);
  const rows = Math.max(
    1,
    Math.round(cols * (imageHeight / imageWidth) * (safeCharAspect / safeLineHeight))
  );
  return { cols, rows };
}

/**
 * Exact ITU-R BT.709 luminance formula requested:
 * luminance = 0.2126R + 0.7152G + 0.0722B
 */
export function computeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Applies brightness, contrast, and gamma to a normalized [0, 1] luminance value.
 */
export function adjustTone(
  normalizedLum: number,
  brightness: number,
  contrast: number,
  gamma: number
): number {
  let v = clamp(normalizedLum, 0, 1);

  // Brightness shift (-100..100)
  if (brightness !== 0) {
    v = clamp(v + brightness / 150, 0, 1);
  }

  // Contrast (-100..100)
  if (contrast !== 0) {
    const c = clamp(contrast, -100, 100) * 2.55;
    const factor = (259 * (c + 255)) / (255 * (259 - c));
    v = clamp(factor * (v - 0.5) + 0.5, 0, 1);
  }

  // Gamma (0.2..3.0)
  if (gamma !== 1.0 && gamma > 0) {
    v = clamp(Math.pow(v, 1 / gamma), 0, 1);
  }

  return v;
}

/**
 * Samples RGBA buffer down to cols x rows grayscale values [0, 1],
 * blending transparent pixels against the active theme background so
 * transparent regions render cleanly as background spaces.
 */
export function sampleGrayscaleGrid(
  rgba: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  cols: number,
  rows: number,
  theme: ThemeMode
): Float32Array {
  const grid = new Float32Array(cols * rows);
  const bgVal = theme === 'dark' ? 0 : 255;

  const cellW = srcWidth / cols;
  const cellH = srcHeight / rows;

  for (let row = 0; row < rows; row++) {
    const yStart = Math.floor(row * cellH);
    const yEnd = Math.min(srcHeight, Math.max(yStart + 1, Math.floor((row + 1) * cellH)));

    for (let col = 0; col < cols; col++) {
      const xStart = Math.floor(col * cellW);
      const xEnd = Math.min(srcWidth, Math.max(xStart + 1, Math.floor((col + 1) * cellW)));

      let lumSum = 0;
      let count = 0;

      for (let y = yStart; y < yEnd; y++) {
        const rowOffset = y * srcWidth * 4;
        for (let x = xStart; x < xEnd; x++) {
          const idx = rowOffset + x * 4;
          const alpha = rgba[idx + 3] / 255;
          const r = rgba[idx] * alpha + bgVal * (1 - alpha);
          const g = rgba[idx + 1] * alpha + bgVal * (1 - alpha);
          const b = rgba[idx + 2] * alpha + bgVal * (1 - alpha);
          lumSum += computeLuminance(r, g, b);
          count++;
        }
      }

      grid[row * cols + col] = count > 0 ? lumSum / (count * 255) : bgVal / 255;
    }
  }

  return grid;
}

/**
 * Applies a 3x3 sharpen convolution kernel to a grayscale [0, 1] grid.
 */
export function applySharpen(
  grid: Float32Array,
  cols: number,
  rows: number,
  sharpness: number
): Float32Array {
  if (sharpness <= 0 || cols < 3 || rows < 3) {
    return grid;
  }
  const amount = clamp(sharpness, 0, 100) / 100; // 0..1
  const out = new Float32Array(grid.length);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) {
        out[idx] = grid[idx];
        continue;
      }
      const center = grid[idx];
      const neighbors =
        grid[idx - 1] +
        grid[idx + 1] +
        grid[idx - cols] +
        grid[idx + cols];
      const laplacian = 4 * center - neighbors;
      out[idx] = clamp(center + amount * 0.75 * laplacian, 0, 1);
    }
  }

  return out;
}

/**
 * Applies 3x3 Sobel edge detection to a grayscale [0, 1] grid.
 * Returns normalized edge magnitude [0, 1] where 1 is a sharp edge.
 */
export function applySobelEdgeDetection(
  grid: Float32Array,
  cols: number,
  rows: number
): Float32Array {
  const out = new Float32Array(grid.length);
  if (cols < 3 || rows < 3) return out;

  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const tl = grid[(y - 1) * cols + (x - 1)];
      const tc = grid[(y - 1) * cols + x];
      const tr = grid[(y - 1) * cols + (x + 1)];
      const ml = grid[y * cols + (x - 1)];
      const mr = grid[y * cols + (x + 1)];
      const bl = grid[(y + 1) * cols + (x - 1)];
      const bc = grid[(y + 1) * cols + x];
      const br = grid[(y + 1) * cols + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.sqrt(gx * gx + gy * gy) / 1.8;
      out[y * cols + x] = clamp(mag, 0, 1);
    }
  }

  return out;
}

/**
 * Maps brightness / ink intensity to character index with optional Floyd-Steinberg dithering.
 *
 * Theme mapping rule:
 * - Dark theme (white ink on black): bright areas get dense characters (index -> max), dark areas get sparse.
 * - Light theme (black ink on white): dark areas get dense characters (index -> max), bright areas get sparse.
 * - Edge detection: edges always receive dense characters in both themes unless inverted.
 */
export function convertPixelsToAscii(
  rgba: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  settings: ConversionSettings,
  theme: ThemeMode,
  charAspect: number = DEFAULT_CHAR_ASPECT
): AsciiConversionResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { cols, rows } = computeAsciiDimensions(
    srcWidth,
    srcHeight,
    settings.width,
    settings.lineHeight,
    charAspect
  );

  const charset = resolveCharset(settings);
  const maxIndex = charset.length - 1;

  // 1. Sample pixel luminance grid
  let grid = sampleGrayscaleGrid(rgba, srcWidth, srcHeight, cols, rows, theme);

  // 2. Tone adjustment (brightness, contrast, gamma)
  for (let i = 0; i < grid.length; i++) {
    grid[i] = adjustTone(grid[i], settings.brightness, settings.contrast, settings.gamma);
  }

  // 3. Sharpening
  if (settings.sharpness > 0) {
    grid = applySharpen(grid, cols, rows, settings.sharpness);
  }

  // 4. Edge detection or direct brightness mapping
  const inkGrid = new Float32Array(grid.length);
  if (settings.edgeDetection) {
    const edges = applySobelEdgeDetection(grid, cols, rows);
    for (let i = 0; i < edges.length; i++) {
      inkGrid[i] = settings.invert ? 1 - edges[i] : edges[i];
    }
  } else {
    for (let i = 0; i < grid.length; i++) {
      // On dark theme: bright pixels -> high ink density.
      // On light theme: dark pixels -> high ink density.
      let ink = theme === 'dark' ? grid[i] : 1 - grid[i];
      if (settings.invert) {
        ink = 1 - ink;
      }
      inkGrid[i] = ink;
    }
  }

  // 5. Quantize to character ramp (with optional Floyd-Steinberg dithering)
  const lines: string[] = new Array(rows);

  if (settings.dithering) {
    const work = new Float32Array(inkGrid);
    for (let y = 0; y < rows; y++) {
      let line = '';
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const oldVal = clamp(work[idx], 0, 1);
        const charIdx = Math.round(oldVal * maxIndex);
        const newVal = charIdx / maxIndex;
        const err = oldVal - newVal;

        line += charset[charIdx];

        if (x + 1 < cols) {
          work[idx + 1] += err * (7 / 16);
        }
        if (y + 1 < rows) {
          if (x - 1 >= 0) {
            work[idx + cols - 1] += err * (3 / 16);
          }
          work[idx + cols] += err * (5 / 16);
          if (x + 1 < cols) {
            work[idx + cols + 1] += err * (1 / 16);
          }
        }
      }
      lines[y] = line;
    }
  } else {
    for (let y = 0; y < rows; y++) {
      let line = '';
      const rowOffset = y * cols;
      for (let x = 0; x < cols; x++) {
        const val = clamp(inkGrid[rowOffset + x], 0, 1);
        const charIdx = Math.round(val * maxIndex);
        line += charset[charIdx];
      }
      lines[y] = line;
    }
  }

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    text: lines.join('\n'),
    lines,
    cols,
    rows,
    durationMs: Math.round((end - start) * 100) / 100,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildAsciiSvg(
  lines: string[],
  cols: number,
  rows: number,
  fontSize: number,
  lineHeight: number,
  theme: ThemeMode,
  charAspect: number = DEFAULT_CHAR_ASPECT
): string {
  const bg = theme === 'dark' ? '#050505' : '#ffffff';
  const fg = theme === 'dark' ? '#f5f5f5' : '#0a0a0a';
  const pad = Math.max(16, fontSize * 2);
  const charW = fontSize * charAspect;
  const stepY = fontSize * lineHeight;
  const width = Math.ceil(cols * charW + pad * 2);
  const height = Math.ceil(rows * stepY + pad * 2);

  const textNodes = lines
    .map((line, i) => {
      const y = (pad + fontSize + i * stepY).toFixed(2);
      return `<text x="${pad}" y="${y}" xml:space="preserve">${escapeXml(line)}</text>`;
    })
    .join('\n    ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${bg}" />
  <g font-family="'JetBrains Mono', 'IBM Plex Mono', ui-monospace, monospace" font-size="${fontSize}" fill="${fg}">
    ${textNodes}
  </g>
</svg>`;
}

export function buildAsciiHtml(
  text: string,
  title: string,
  fontSize: number,
  lineHeight: number,
  theme: ThemeMode
): string {
  const bg = theme === 'dark' ? '#050505' : '#ffffff';
  const fg = theme === 'dark' ? '#f5f5f5' : '#0a0a0a';
  const safeTitle = escapeXml(title || 'ASCII Studio Artwork');
  const safeText = escapeXml(text);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: ${bg};
      color: ${fg};
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      padding: 32px;
      display: flex;
      justify-content: center;
      min-height: 100vh;
    }
    pre {
      font-size: ${fontSize}px;
      line-height: ${lineHeight};
      white-space: pre;
      letter-spacing: 0;
    }
  </style>
</head>
<body>
  <pre>${safeText}</pre>
</body>
</html>`;
}
