import { convertPixelsToAscii } from './asciiEngine';
import { AsciiConversionResult, ConversionSettings, ThemeMode } from '../types/ascii';

export interface WorkerRequest {
  id: number;
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
  settings: ConversionSettings;
  theme: ThemeMode;
  charAspect: number;
}

export interface WorkerResponse {
  id: number;
  result?: AsciiConversionResult;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, rgbaBuffer, width, height, settings, theme, charAspect } = event.data;
  try {
    const rgba = new Uint8ClampedArray(rgbaBuffer);
    const result = convertPixelsToAscii(rgba, width, height, settings, theme, charAspect);
    const response: WorkerResponse = { id, result };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerResponse = {
      id,
      error: err instanceof Error ? err.message : 'ASCII conversion failed',
    };
    self.postMessage(response);
  }
};
