export type ThemeMode = 'dark' | 'light';

export type CharsetPresetId =
  | 'classic'
  | 'detailed'
  | 'blocks'
  | 'binary'
  | 'dots'
  | 'custom';

export type ConversionPresetId =
  | 'portrait'
  | 'landscape'
  | 'sketch'
  | 'high-contrast';

export type StudioViewMode = 'ascii' | 'original' | 'split';

export interface ConversionSettings {
  width: number; // 40 to 300 characters
  charsetId: CharsetPresetId;
  customCharset: string;
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  gamma: number; // 0.2 to 3.0
  sharpness: number; // 0 to 100
  invert: boolean;
  edgeDetection: boolean;
  dithering: boolean;
  fontSize: number; // 4 to 20 px
  lineHeight: number; // 0.8 to 1.6
}

export interface CharsetOption {
  id: CharsetPresetId;
  label: string;
  chars: string;
  description: string;
}

export const CHARSET_OPTIONS: CharsetOption[] = [
  {
    id: 'classic',
    label: 'Classic',
    chars: ' .:-=+*#%@',
    description: '10-step balanced ramp',
  },
  {
    id: 'detailed',
    label: 'Detailed',
    chars: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/*tfjrxnuvczXYUJCLQ0OZmwqpdbkhao#MW&8%B@$",
    description: '70-step tonal range',
  },
  {
    id: 'blocks',
    label: 'Blocks',
    chars: ' ░▒▓█',
    description: 'Unicode shade blocks',
  },
  {
    id: 'binary',
    label: 'Binary',
    chars: ' 10',
    description: 'Sparse binary glyphs',
  },
  {
    id: 'dots',
    label: 'Dots',
    chars: ' .·•●',
    description: 'Circular halftone dots',
  },
  {
    id: 'custom',
    label: 'Custom',
    chars: ' .:+*#',
    description: 'Define your own sequence',
  },
];

export const DEFAULT_SETTINGS: ConversionSettings = {
  width: 110,
  charsetId: 'classic',
  customCharset: ' .:-=+*#%@',
  brightness: 0,
  contrast: 0,
  gamma: 1.0,
  sharpness: 0,
  invert: false,
  edgeDetection: false,
  dithering: false,
  fontSize: 10,
  lineHeight: 1.0,
};

export interface ConversionPreset {
  id: ConversionPresetId;
  label: string;
  settings: Partial<ConversionSettings>;
}

export const CONVERSION_PRESETS: ConversionPreset[] = [
  {
    id: 'portrait',
    label: 'Portrait',
    settings: {
      width: 110,
      charsetId: 'detailed',
      brightness: 5,
      contrast: 15,
      gamma: 1.05,
      sharpness: 15,
      invert: false,
      edgeDetection: false,
      dithering: false,
      lineHeight: 1.0,
    },
  },
  {
    id: 'landscape',
    label: 'Landscape',
    settings: {
      width: 150,
      charsetId: 'classic',
      brightness: 0,
      contrast: 20,
      gamma: 1.0,
      sharpness: 25,
      invert: false,
      edgeDetection: false,
      dithering: true,
      lineHeight: 1.0,
    },
  },
  {
    id: 'sketch',
    label: 'Sketch',
    settings: {
      width: 120,
      charsetId: 'classic',
      brightness: 0,
      contrast: 35,
      gamma: 0.9,
      sharpness: 20,
      invert: false,
      edgeDetection: true,
      dithering: false,
      lineHeight: 1.0,
    },
  },
  {
    id: 'high-contrast',
    label: 'High Contrast',
    settings: {
      width: 100,
      charsetId: 'blocks',
      brightness: 0,
      contrast: 65,
      gamma: 0.95,
      sharpness: 30,
      invert: false,
      edgeDetection: false,
      dithering: true,
      lineHeight: 1.0,
    },
  },
];

export interface AsciiConversionResult {
  text: string;
  lines: string[];
  cols: number;
  rows: number;
  durationMs: number;
}

export interface GalleryArtwork {
  id: string;
  title: string;
  category: string;
  year: string;
  description: string;
  aspectRatio: number; // width / height
  suggestedSettings: Partial<ConversionSettings>;
  renderSource: (canvas: HTMLCanvasElement, width: number, height: number) => void;
}
