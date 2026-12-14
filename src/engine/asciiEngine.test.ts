import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustTone,
  applySharpen,
  applySobelEdgeDetection,
  buildAsciiHtml,
  buildAsciiSvg,
  computeAsciiDimensions,
  computeLuminance,
  convertPixelsToAscii,
  resolveCharset,
} from './asciiEngine';
import { computeDownscaledDimensions, parseExifOrientation } from './exif';
import { DEFAULT_SETTINGS } from '../types/ascii';

test('computeLuminance uses exact ITU-R BT.709 coefficients', () => {
  assert.equal(computeLuminance(0, 0, 0), 0);
  assert.ok(Math.abs(computeLuminance(255, 255, 255) - 255) < 1e-6);
  assert.ok(Math.abs(computeLuminance(100, 0, 0) - 21.26) < 1e-6);
  assert.ok(Math.abs(computeLuminance(0, 100, 0) - 71.52) < 1e-6);
  assert.ok(Math.abs(computeLuminance(0, 0, 100) - 7.22) < 1e-6);
});

test('computeAsciiDimensions preserves image aspect ratio and clamps width 40..300', () => {
  // Square image with 0.6 char aspect and 1.0 line height -> 100 cols => 60 rows
  const square = computeAsciiDimensions(500, 500, 100, 1.0, 0.6);
  assert.equal(square.cols, 100);
  assert.equal(square.rows, 60);

  // Clamping boundaries
  assert.equal(computeAsciiDimensions(500, 500, 10, 1.0).cols, 40);
  assert.equal(computeAsciiDimensions(500, 500, 999, 1.0).cols, 300);
});

test('convertPixelsToAscii maps brightness polarity properly in dark and light themes', () => {
  // 40x40 split image: top half black (0,0,0), bottom half white (255,255,255)
  const w = 40;
  const h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const val = y < h / 2 ? 0 : 255;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = val;
      rgba[idx + 1] = val;
      rgba[idx + 2] = val;
      rgba[idx + 3] = 255;
    }
  }

  const settings = { ...DEFAULT_SETTINGS, width: 40, charsetId: 'classic' as const };

  // Dark theme: black top -> spaces, white bottom -> '@'
  const darkRes = convertPixelsToAscii(rgba, w, h, settings, 'dark');
  assert.equal(darkRes.lines[0][0], ' ');
  assert.equal(darkRes.lines[darkRes.lines.length - 1][0], '@');

  // Light theme: black top -> '@', white bottom -> spaces
  const lightRes = convertPixelsToAscii(rgba, w, h, settings, 'light');
  assert.equal(lightRes.lines[0][0], '@');
  assert.equal(lightRes.lines[lightRes.lines.length - 1][0], ' ');

  // Inverted dark theme flips back
  const invertedDark = convertPixelsToAscii(
    rgba,
    w,
    h,
    { ...settings, invert: true },
    'dark'
  );
  assert.equal(invertedDark.lines[0][0], '@');
  assert.equal(invertedDark.lines[invertedDark.lines.length - 1][0], ' ');
});

test('transparent pixels render as blank space in both themes', () => {
  const w = 40;
  const h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4); // All zeros including alpha = 0
  const settings = { ...DEFAULT_SETTINGS, width: 40, charsetId: 'classic' as const };

  const darkRes = convertPixelsToAscii(rgba, w, h, settings, 'dark');
  const lightRes = convertPixelsToAscii(rgba, w, h, settings, 'light');

  assert.equal(darkRes.lines[0].trim(), '');
  assert.equal(lightRes.lines[0].trim(), '');
});

test('adjustTone applies brightness, contrast, and gamma within [0, 1]', () => {
  assert.equal(adjustTone(0.5, 0, 0, 1.0), 0.5);
  assert.ok(adjustTone(0.5, 50, 0, 1.0) > 0.5);
  assert.ok(adjustTone(0.5, -50, 0, 1.0) < 0.5);
  assert.ok(adjustTone(0.7, 0, 50, 1.0) > 0.7);
  assert.ok(adjustTone(0.3, 0, 50, 1.0) < 0.3);
  assert.ok(adjustTone(0.5, 0, 0, 2.0) > 0.5);
  assert.equal(adjustTone(1.5, 100, 100, 3.0), 1);
  assert.equal(adjustTone(-0.5, -100, 0, 1.0), 0);
});

test('applySharpen and applySobelEdgeDetection highlight transitions', () => {
  const cols = 5;
  const rows = 5;
  const grid = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      grid[y * cols + x] = x >= 2 ? 1 : 0;
    }
  }
  const edges = applySobelEdgeDetection(grid, cols, rows);
  // Center column (x=2) lies on step edge -> high magnitude; far right (x=4) interior = 0
  assert.ok(edges[2 * cols + 2] > 0.8);
  assert.equal(edges[2 * cols + 3], 0);

  const sharpened = applySharpen(grid, cols, rows, 50);
  assert.equal(sharpened.length, grid.length);
});

test('Floyd-Steinberg dithering distributes quantization error across binary charset', () => {
  const w = 40;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 128;
    rgba[i * 4 + 1] = 128;
    rgba[i * 4 + 2] = 128;
    rgba[i * 4 + 3] = 255;
  }
  const dithered = convertPixelsToAscii(
    rgba,
    w,
    h,
    { ...DEFAULT_SETTINGS, width: 40, charsetId: 'custom', customCharset: ' #', dithering: true },
    'dark'
  );
  const chars = dithered.text.replace(/\n/g, '');
  const spaceCount = chars.split('').filter((c) => c === ' ').length;
  const hashCount = chars.split('').filter((c) => c === '#').length;
  assert.ok(spaceCount > 0 && hashCount > 0, 'Dithering mid-gray produces mixed # and space');
});

test('resolveCharset uses custom charset and falls back if fewer than 2 chars', () => {
  assert.equal(
    resolveCharset({ charsetId: 'custom', customCharset: ' .X' }),
    ' .X'
  );
  assert.equal(
    resolveCharset({ charsetId: 'custom', customCharset: 'X' }),
    ' .:+*#@'
  );
});

test('parseExifOrientation reads JPEG APP1 TIFF orientation tag', () => {
  // Minimal JPEG + APP1 EXIF big-endian header with Orientation = 6
  const buf = new ArrayBuffer(44);
  const view = new DataView(buf);
  view.setUint16(0, 0xffd8, false); // SOI
  view.setUint16(2, 0xffe1, false); // APP1
  view.setUint16(4, 38, false); // segment length
  view.setUint32(6, 0x45786966, false); // "Exif"
  view.setUint16(10, 0x0000, false); // padding
  // TIFF header starts at byte 12
  view.setUint16(12, 0x4d4d, false); // 'MM' big-endian
  view.setUint16(14, 0x002a, false); // 42
  view.setUint32(16, 8, false); // IFD0 offset from TIFF start -> byte 20
  view.setUint16(20, 1, false); // 1 directory entry
  view.setUint16(22, 0x0112, false); // Orientation tag
  view.setUint16(24, 3, false); // SHORT
  view.setUint32(26, 1, false); // count 1
  view.setUint16(30, 6, false); // value 6

  assert.equal(parseExifOrientation(buf), 6);

  // Non-JPEG returns 1
  const pngBuf = new ArrayBuffer(16);
  assert.equal(parseExifOrientation(pngBuf), 1);
});

test('computeDownscaledDimensions preserves ratio when above maxSide', () => {
  const small = computeDownscaledDimensions(800, 600, 1400);
  assert.deepEqual(small, { width: 800, height: 600 });

  const huge = computeDownscaledDimensions(4200, 2800, 1400);
  assert.deepEqual(huge, { width: 1400, height: 933 });
});

test('buildAsciiSvg and buildAsciiHtml escape special characters and include theme polarity', () => {
  const svg = buildAsciiSvg(['<@#&>'], 5, 1, 10, 1.0, 'dark');
  assert.ok(svg.includes('&lt;@#&amp;&gt;'));
  assert.ok(svg.includes('#050505'));

  const html = buildAsciiHtml('<@#>', 'Test <Art>', 12, 1.1, 'light');
  assert.ok(html.includes('&lt;@#&gt;'));
  assert.ok(html.includes('#ffffff'));
});
