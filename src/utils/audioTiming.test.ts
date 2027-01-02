import test from 'node:test';
import assert from 'node:assert/strict';
import {
  measureWavDurationSec,
  SCENE_GAP_SEC,
  tightenScenesToAudio,
  trimWavSilenceBase64,
} from './audioTiming';
import type { MovieScene } from '../types/studio';

function makePcmWavBase64(sampleRate: number, samples: number[]): string {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = samples.length * blockAlign;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(pos + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767))), true);
  }
  return Buffer.from(buf).toString('base64');
}

test('trimWavSilenceBase64 removes long leading and trailing dead air while keeping speech intact', () => {
  const sr = 8000;
  // 0.6s silence + 1.0s tone + 0.9s silence = 2.5s total
  const samples: number[] = [];
  for (let i = 0; i < sr * 0.6; i++) samples.push(0);
  for (let i = 0; i < sr * 1.0; i++) samples.push(0.5 * Math.sin((2 * Math.PI * 440 * i) / sr));
  for (let i = 0; i < sr * 0.9; i++) samples.push(0);

  const rawB64 = makePcmWavBase64(sr, samples);
  const rawDur = measureWavDurationSec(rawB64);
  assert.ok(rawDur !== null && Math.abs(rawDur - 2.5) < 0.02);

  const trimmed = trimWavSilenceBase64(rawB64);
  assert.equal(trimmed.trimmed, true);
  assert.ok(trimmed.durationSec !== null);
  // 1.0s speech + 0.02s lead pad + 0.04s trail pad ~= 1.06s
  assert.ok(trimmed.durationSec! > 1.03 && trimmed.durationSec! < 1.12, `got ${trimmed.durationSec}`);
  const reMeasured = measureWavDurationSec(trimmed.audioBase64);
  assert.ok(reMeasured !== null && Math.abs(reMeasured - trimmed.durationSec!) < 0.005);
});

test('tightenScenesToAudio shrinks padded scene durationSec to match trimmed voiceover plus micro-gap', () => {
  const sr = 8000;
  const samples: number[] = [];
  for (let i = 0; i < sr * 0.5; i++) samples.push(0);
  for (let i = 0; i < sr * 1.2; i++) samples.push(0.4 * Math.sin((2 * Math.PI * 330 * i) / sr));
  for (let i = 0; i < sr * 0.8; i++) samples.push(0);
  const audioBase64 = makePcmWavBase64(sr, samples);

  const scenes: MovieScene[] = [
    {
      id: 's1',
      title: 'Scene 1',
      dialogue: 'Hello there',
      stageDirection: '',
      characterId: 'nova',
      voice: 'Puck',
      stage: 'obsidian',
      camera: 'portrait',
      cameraMove: 'static',
      mood: 'confident',
      durationSec: 8,
      audioBase64,
    },
    {
      id: 's2',
      title: 'Scene 2',
      dialogue: 'Unvoiced line',
      stageDirection: '',
      characterId: 'kai',
      voice: 'Fenrir',
      stage: 'obsidian',
      camera: 'portrait',
      cameraMove: 'static',
      mood: 'warm',
      durationSec: 4,
    },
  ];

  const tightened = tightenScenesToAudio(scenes, () => 1.0);
  assert.ok(tightened[0].durationSec < 1.7, `expected tight scene duration < 1.7s, got ${tightened[0].durationSec}`);
  assert.ok(tightened[0].durationSec >= 1.2 + SCENE_GAP_SEC);
  assert.equal(tightened[1].durationSec, 4);
});
