import type { MovieScene } from '../types/studio';

/**
 * Tiny natural micro-gap between consecutive scenes (seconds).
 * Keeps scene cuts crisp and continuous with zero awkward dead air while avoiding harsh syllable clipping.
 */
export const SCENE_GAP_SEC = 0.06;

const DEFAULT_SILENCE_THRESHOLD = 0.012; // ~ -38 dBFS
const DEFAULT_LEAD_PAD_SEC = 0.03;
const DEFAULT_TRAIL_PAD_SEC = 0.05;

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^;]+;base64,/, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(clean, 'base64'));
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

interface ParsedWavInfo {
  audioFormat: number;
  numChannels: number;
  sampleRate: number;
  bitsPerSample: number;
  blockAlign: number;
  dataOffset: number;
  dataSize: number;
  totalFrames: number;
  durationSec: number;
}

function readAscii4(view: DataView, offset: number): string {
  return (
    String.fromCharCode(view.getUint8(offset)) +
    String.fromCharCode(view.getUint8(offset + 1)) +
    String.fromCharCode(view.getUint8(offset + 2)) +
    String.fromCharCode(view.getUint8(offset + 3))
  );
}

function parseWavHeader(bytes: Uint8Array): ParsedWavInfo | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readAscii4(view, 0) !== 'RIFF' || readAscii4(view, 8) !== 'WAVE') return null;

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let blockAlign = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = readAscii4(view, offset);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;
    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkDataStart + 16 <= bytes.byteLength) {
      audioFormat = view.getUint16(chunkDataStart, true);
      numChannels = view.getUint16(chunkDataStart + 2, true);
      sampleRate = view.getUint32(chunkDataStart + 4, true);
      blockAlign = view.getUint16(chunkDataStart + 12, true);
      bitsPerSample = view.getUint16(chunkDataStart + 14, true);
    } else if (chunkId === 'data') {
      dataOffset = chunkDataStart;
      dataSize = Math.min(chunkSize, bytes.byteLength - chunkDataStart);
      break;
    }
    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || !numChannels || !sampleRate || !blockAlign) return null;
  const totalFrames = Math.floor(dataSize / blockAlign);
  if (totalFrames <= 0) return null;

  return {
    audioFormat,
    numChannels,
    sampleRate,
    bitsPerSample,
    blockAlign,
    dataOffset,
    dataSize,
    totalFrames,
    durationSec: totalFrames / sampleRate,
  };
}

/**
 * Measures duration in seconds directly from a base64-encoded PCM WAV header.
 * Returns null if the data is empty or not a standard RIFF WAVE file.
 */
export function measureWavDurationSec(audioBase64?: string | null): number | null {
  if (!audioBase64) return null;
  try {
    const bytes = base64ToBytes(audioBase64);
    const info = parseWavHeader(bytes);
    return info ? info.durationSec : null;
  } catch {
    return null;
  }
}

export interface TrimWavOptions {
  threshold?: number;
  leadPadSec?: number;
  trailPadSec?: number;
}

export interface TrimWavResult {
  audioBase64: string;
  durationSec: number | null;
  trimmed: boolean;
}

/**
 * Trims leading and trailing dead silence from a 16-bit PCM WAV base64 clip,
 * leaving only a tiny micro-breath so scenes flow continuously without long pauses.
 */
export function trimWavSilenceBase64(
  audioBase64: string,
  opts: TrimWavOptions = {}
): TrimWavResult {
  if (!audioBase64) return { audioBase64, durationSec: null, trimmed: false };
  try {
    const bytes = base64ToBytes(audioBase64);
    const info = parseWavHeader(bytes);
    if (!info) return { audioBase64, durationSec: null, trimmed: false };

    // Only rewrite standard 16-bit uncompressed PCM; otherwise return original with measured duration
    if (info.audioFormat !== 1 || info.bitsPerSample !== 16) {
      return { audioBase64, durationSec: info.durationSec, trimmed: false };
    }

    const threshold = opts.threshold ?? DEFAULT_SILENCE_THRESHOLD;
    const thresholdInt = Math.round(threshold * 32767);
    const leadPadFrames = Math.round((opts.leadPadSec ?? DEFAULT_LEAD_PAD_SEC) * info.sampleRate);
    const trailPadFrames = Math.round((opts.trailPadSec ?? DEFAULT_TRAIL_PAD_SEC) * info.sampleRate);

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let firstActive = -1;
    let lastActive = -1;

    for (let f = 0; f < info.totalFrames; f++) {
      const frameByte = info.dataOffset + f * info.blockAlign;
      let peak = 0;
      for (let ch = 0; ch < info.numChannels; ch++) {
        const s = Math.abs(view.getInt16(frameByte + ch * 2, true));
        if (s > peak) peak = s;
      }
      if (peak >= thresholdInt) {
        firstActive = f;
        break;
      }
    }

    if (firstActive < 0) {
      return { audioBase64, durationSec: info.durationSec, trimmed: false };
    }

    for (let f = info.totalFrames - 1; f >= firstActive; f--) {
      const frameByte = info.dataOffset + f * info.blockAlign;
      let peak = 0;
      for (let ch = 0; ch < info.numChannels; ch++) {
        const s = Math.abs(view.getInt16(frameByte + ch * 2, true));
        if (s > peak) peak = s;
      }
      if (peak >= thresholdInt) {
        lastActive = f;
        break;
      }
    }

    const startFrame = Math.max(0, firstActive - leadPadFrames);
    const endFrame = Math.min(info.totalFrames, lastActive + 1 + trailPadFrames);
    const trimmedFrames = endFrame - startFrame;

    // Skip rewrite if trimming saves less than 40ms
    if (info.totalFrames - trimmedFrames < Math.floor(info.sampleRate * 0.04) || trimmedFrames <= 0) {
      return { audioBase64, durationSec: info.durationSec, trimmed: false };
    }

    const trimmedDataSize = trimmedFrames * info.blockAlign;
    const out = new Uint8Array(44 + trimmedDataSize);
    const outView = new DataView(out.buffer);
    const writeStr = (pos: number, s: string) => {
      for (let i = 0; i < s.length; i++) outView.setUint8(pos + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    outView.setUint32(4, 36 + trimmedDataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    outView.setUint32(16, 16, true);
    outView.setUint16(20, 1, true); // PCM
    outView.setUint16(22, info.numChannels, true);
    outView.setUint32(24, info.sampleRate, true);
    outView.setUint32(28, info.sampleRate * info.blockAlign, true);
    outView.setUint16(32, info.blockAlign, true);
    outView.setUint16(34, info.bitsPerSample, true);
    writeStr(36, 'data');
    outView.setUint32(40, trimmedDataSize, true);

    const srcStartByte = info.dataOffset + startFrame * info.blockAlign;
    out.set(bytes.subarray(srcStartByte, srcStartByte + trimmedDataSize), 44);

    return {
      audioBase64: bytesToBase64(out),
      durationSec: trimmedFrames / info.sampleRate,
      trimmed: true,
    };
  } catch {
    return { audioBase64, durationSec: null, trimmed: false };
  }
}

export interface AudioBufferTrimBounds {
  startSec: number;
  endSec: number;
  durationSec: number;
}

/**
 * Finds the active speech region of a decoded Web Audio AudioBuffer so offline exports
 * never leave leading or trailing dead silence between consecutive scenes.
 */
export function detectAudioBufferTrimBounds(
  buffer: AudioBuffer,
  opts: TrimWavOptions = {}
): AudioBufferTrimBounds {
  const sr = buffer.sampleRate;
  const totalLen = buffer.length;
  if (totalLen <= 0 || sr <= 0) {
    return { startSec: 0, endSec: buffer.duration, durationSec: buffer.duration };
  }
  const threshold = opts.threshold ?? DEFAULT_SILENCE_THRESHOLD;
  const leadPad = Math.round((opts.leadPadSec ?? DEFAULT_LEAD_PAD_SEC) * sr);
  const trailPad = Math.round((opts.trailPadSec ?? DEFAULT_TRAIL_PAD_SEC) * sr);
  const channels = buffer.numberOfChannels;
  const dataList: Float32Array[] = [];
  for (let c = 0; c < channels; c++) dataList.push(buffer.getChannelData(c));

  let first = -1;
  for (let i = 0; i < totalLen; i++) {
    let peak = 0;
    for (let c = 0; c < channels; c++) {
      const a = Math.abs(dataList[c][i]);
      if (a > peak) peak = a;
    }
    if (peak >= threshold) {
      first = i;
      break;
    }
  }
  if (first < 0) {
    return { startSec: 0, endSec: buffer.duration, durationSec: buffer.duration };
  }

  let last = first;
  for (let i = totalLen - 1; i >= first; i--) {
    let peak = 0;
    for (let c = 0; c < channels; c++) {
      const a = Math.abs(dataList[c][i]);
      if (a > peak) peak = a;
    }
    if (peak >= threshold) {
      last = i;
      break;
    }
  }

  const startFrame = Math.max(0, first - leadPad);
  const endFrame = Math.min(totalLen, last + 1 + trailPad);
  const startSec = startFrame / sr;
  const endSec = endFrame / sr;
  return {
    startSec,
    endSec,
    durationSec: Math.max(0.25, endSec - startSec),
  };
}

/**
 * Tightens a list of movie scenes to match their actual trimmed WAV voiceover lengths
 * so both scene visual cuts and audio tracks flow seamlessly with only a micro-gap.
 */
export function tightenScenesToAudio(
  scenes: MovieScene[],
  getSpeed: (scene: MovieScene) => number = () => 1.0,
  gapSec = SCENE_GAP_SEC
): MovieScene[] {
  return scenes.map((sc) => {
    if (!sc.audioBase64) return sc;
    const trimmed = trimWavSilenceBase64(sc.audioBase64);
    if (!trimmed.durationSec || trimmed.durationSec <= 0.15) return sc;
    const speed = Math.max(0.5, Math.min(2.0, getSpeed(sc) || 1.0));
    const tightDur = Math.max(0.8, Math.round((trimmed.durationSec / speed + gapSec) * 100) / 100);
    return {
      ...sc,
      audioBase64: trimmed.trimmed ? trimmed.audioBase64 : sc.audioBase64,
      durationSec: tightDur,
    };
  });
}
