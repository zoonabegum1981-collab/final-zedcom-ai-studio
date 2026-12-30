import assert from 'node:assert/strict';
import test from 'node:test';
import {
  containsRtlText,
  isRtlLanguage,
  shouldUseRtlCaptions,
  wrapRtlBidiLine,
} from '../data/languages';
import {
  createDefaultCameraKeyframe,
  getSceneLightingPreset,
  hasCustomSceneLighting,
  interpolateCameraKeyframes,
} from '../data/sceneDirecting';
import { buildSrtArtifact, buildVttArtifact } from './artifacts';
import type { CameraPreset, ReelProject } from '../types/studio';

const TEST_CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number]; fov: number }
> = {
  waist: { pos: [0, 1.15, 2.8], target: [0, 1.0, 0], fov: 32 },
  portrait: { pos: [0, 1.38, 1.9], target: [0, 1.32, 0], fov: 30 },
  dynamic: { pos: [0.6, 1.25, 2.4], target: [0, 1.15, 0], fov: 34 },
  closeup: { pos: [0, 1.48, 1.2], target: [0, 1.45, 0], fov: 28 },
  wide: { pos: [0, 1.3, 4.1], target: [0, 1.0, 0], fov: 38 },
  pov: { pos: [0, 1.5, 1.05], target: [0, 1.45, 0], fov: 42 },
};

test('RTL detection identifies Urdu and Kashmiri scripts and languages accurately', () => {
  assert.equal(isRtlLanguage('ur-IN'), true);
  assert.equal(isRtlLanguage('ks-IN'), true);
  assert.equal(isRtlLanguage('pa-IN'), false);
  assert.equal(isRtlLanguage('hi-IN'), false);
  assert.equal(isRtlLanguage('en-US'), false);

  assert.equal(containsRtlText('السلام علیکم دنیا'), true);
  assert.equal(containsRtlText('سلام! بہٕ چھُس'), true);
  assert.equal(containsRtlText('नमस्ते दुनिया'), false);
  assert.equal(containsRtlText('Hello World'), false);

  assert.equal(shouldUseRtlCaptions('Hello', 'ur-IN'), true);
  assert.equal(shouldUseRtlCaptions('یہ اردو ہے', 'en-US'), true);
  assert.equal(shouldUseRtlCaptions('Hello', 'en-US'), false);
  assert.equal(wrapRtlBidiLine('اردو 2026'), '\u202Bاردو 2026\u202C');
});

test('SRT and VTT exports apply RTL bidi embedding for Urdu/Kashmiri reels', () => {
  const urduReel: ReelProject = {
    id: 'ur-test',
    title: 'اردو ٹیسٹ ریل',
    hook: 'السلام علیکم دوستو',
    script: 'السلام علیکم دوستو۔ یہ ہماری نئی تھری ڈی ویڈیو ہے۔',
    description: '',
    tags: [],
    niche: 'tech',
    platforms: ['youtube'],
    status: 'draft',
    scheduledAt: new Date().toISOString(),
    durationSec: 8,
    language: 'ur-IN',
    avatar: {
      id: 'nova',
      primaryColor: '#E5484D',
      accentColor: '#38BDF8',
      skinTone: '#D4A582',
      hairColor: '#1E1A18',
      gestureIntensity: 1,
      stage: 'obsidian',
      camera: 'waist',
      voice: 'Kore',
      voiceStyle: 'Warm',
      language: 'ur-IN',
    },
    brand: {
      channelName: 'ZEDCOM',
      handle: '@zedcom',
      tagline: '',
      accentColor: '#E5484D',
      watermarkPosition: 'top-right',
      captionStyle: 'karaoke',
      showLowerThird: false,
    },
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    subscribersGained: 0,
    avgRetentionPct: 0,
    viralScore: 90,
    createdAt: new Date().toISOString(),
  };

  const srt = buildSrtArtifact(urduReel);
  const vtt = buildVttArtifact(urduReel);
  assert.ok(srt.content.includes('\u202B') && srt.content.includes('\u202C'));
  assert.ok(vtt.content.includes('align:center'));
  assert.ok(vtt.content.includes('\u202B') && vtt.content.includes('\u202C'));
});

test('scene lighting presets and camera keyframe interpolation compute expected frames', () => {
  assert.equal(hasCustomSceneLighting(undefined), false);
  assert.equal(hasCustomSceneLighting({ mood: 'stage_default', intensity: 1 }), false);
  assert.equal(hasCustomSceneLighting({ mood: 'golden_hour', intensity: 1 }), true);
  assert.equal(getSceneLightingPreset('noir_dramatic').fillScale < 0.5, true);

  assert.equal(
    interpolateCameraKeyframes(TEST_CAMERA_PRESETS, 'waist', undefined, undefined, 0.5, 1),
    null
  );

  const start = createDefaultCameraKeyframe('wide');
  const end = {
    camera: 'closeup' as CameraPreset,
    zoomOffset: -0.2,
    heightOffset: 0.1,
    panOffset: 0.25,
    fovOffset: -2,
  };
  const mid = interpolateCameraKeyframes(TEST_CAMERA_PRESETS, 'waist', start, end, 0.5, 1);
  assert.ok(mid !== null);
  assert.ok(Math.abs(mid.pos[0] - 0.125) < 1e-6);
  assert.ok(Math.abs(mid.fov - (38 + (28 - 2)) / 2) < 1e-6);
  assert.ok(mid.pos[2] < TEST_CAMERA_PRESETS.wide.pos[2] && mid.pos[2] > 1.0);
});
