import type {
  CameraPreset,
  SceneCameraKeyframe,
  SceneLightingConfig,
  SceneLightingMood,
} from '../types/studio';

export interface SceneLightingPresetSpec {
  id: SceneLightingMood;
  label: string;
  keyColor: string;
  rimColor: string;
  fillColor: string;
  hemiSky: string;
  hemiGround: string;
  keyScale: number;
  rimScale: number;
  fillScale: number;
  hemiScale: number;
}

export const SCENE_LIGHTING_PRESETS: SceneLightingPresetSpec[] = [
  {
    id: 'stage_default',
    label: 'Stage Default',
    keyColor: '#FFF8EE',
    rimColor: '#93C5FD',
    fillColor: '#CBD9F4',
    hemiSky: '#C8DCFF',
    hemiGround: '#3A261A',
    keyScale: 1,
    rimScale: 1,
    fillScale: 1,
    hemiScale: 1,
  },
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    keyColor: '#FFCF8B',
    rimColor: '#FF9E5E',
    fillColor: '#FCE0BE',
    hemiSky: '#FFE8C2',
    hemiGround: '#4A2B18',
    keyScale: 1.24,
    rimScale: 1.22,
    fillScale: 0.78,
    hemiScale: 0.92,
  },
  {
    id: 'noir_dramatic',
    label: 'Noir Dramatic',
    keyColor: '#F1F5F9',
    rimColor: '#94A3B8',
    fillColor: '#334155',
    hemiSky: '#475569',
    hemiGround: '#0F172A',
    keyScale: 1.38,
    rimScale: 1.45,
    fillScale: 0.28,
    hemiScale: 0.36,
  },
  {
    id: 'neon_cyber',
    label: 'Neon Cyber',
    keyColor: '#F472B6',
    rimColor: '#22D3EE',
    fillColor: '#818CF8',
    hemiSky: '#67E8F9',
    hemiGround: '#3B0764',
    keyScale: 1.05,
    rimScale: 1.55,
    fillScale: 0.92,
    hemiScale: 0.85,
  },
  {
    id: 'studio_bright',
    label: 'Studio Bright',
    keyColor: '#FFFFFF',
    rimColor: '#E2E8F0',
    fillColor: '#F1F5F9',
    hemiSky: '#FFFFFF',
    hemiGround: '#CBD5E1',
    keyScale: 1.22,
    rimScale: 0.95,
    fillScale: 1.28,
    hemiScale: 1.25,
  },
  {
    id: 'moonlight',
    label: 'Moonlight',
    keyColor: '#BAE6FD',
    rimColor: '#60A5FA',
    fillColor: '#1E3A8A',
    hemiSky: '#93C5FD',
    hemiGround: '#0B1120',
    keyScale: 0.9,
    rimScale: 1.4,
    fillScale: 0.56,
    hemiScale: 0.52,
  },
];

export function getSceneLightingPreset(mood?: SceneLightingMood): SceneLightingPresetSpec {
  return (
    SCENE_LIGHTING_PRESETS.find((item) => item.id === mood) || SCENE_LIGHTING_PRESETS[0]
  );
}

export function hasCustomSceneLighting(lighting?: SceneLightingConfig): boolean {
  if (!lighting) return false;
  return (
    lighting.mood !== 'stage_default' ||
    Math.abs((lighting.intensity ?? 1) - 1) > 0.02 ||
    Boolean(lighting.keyColor) ||
    Boolean(lighting.rimColor)
  );
}

export function createDefaultCameraKeyframe(camera: CameraPreset): SceneCameraKeyframe {
  return {
    camera,
    zoomOffset: 0,
    heightOffset: 0,
    panOffset: 0,
    fovOffset: 0,
  };
}

export interface CameraPresetCoords {
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface InterpolatedCameraFrame {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export function interpolateCameraKeyframes(
  presets: Record<CameraPreset, CameraPresetCoords>,
  fallbackCamera: CameraPreset,
  startKf: SceneCameraKeyframe | undefined,
  endKf: SceneCameraKeyframe | undefined,
  easedProgress: number,
  cinemaDistMult: number
): InterpolatedCameraFrame | null {
  if (!startKf && !endKf) return null;
  const t = Math.max(0, Math.min(1, easedProgress));
  const a = startKf || createDefaultCameraKeyframe(endKf?.camera || fallbackCamera);
  const b = endKf || createDefaultCameraKeyframe(startKf?.camera || fallbackCamera);

  const presetA = presets[a.camera] || presets[fallbackCamera];
  const presetB = presets[b.camera] || presets[fallbackCamera];

  const posAX = presetA.pos[0] + a.panOffset;
  const posAY = presetA.pos[1] + a.heightOffset;
  const posAZ = Math.max(0.75, presetA.pos[2] * cinemaDistMult + a.zoomOffset);
  const tgtAX = presetA.target[0] + a.panOffset * 0.72;
  const tgtAY = presetA.target[1] + a.heightOffset * 0.55;
  const tgtAZ = presetA.target[2];
  const fovA = Math.max(20, Math.min(58, (presetA.fov ?? 32) + (a.fovOffset ?? 0)));

  const posBX = presetB.pos[0] + b.panOffset;
  const posBY = presetB.pos[1] + b.heightOffset;
  const posBZ = Math.max(0.75, presetB.pos[2] * cinemaDistMult + b.zoomOffset);
  const tgtBX = presetB.target[0] + b.panOffset * 0.72;
  const tgtBY = presetB.target[1] + b.heightOffset * 0.55;
  const tgtBZ = presetB.target[2];
  const fovB = Math.max(20, Math.min(58, (presetB.fov ?? 32) + (b.fovOffset ?? 0)));

  const lerp = (x: number, y: number) => x + (y - x) * t;
  return {
    pos: [lerp(posAX, posBX), lerp(posAY, posBY), lerp(posAZ, posBZ)],
    target: [lerp(tgtAX, tgtBX), lerp(tgtAY, tgtBY), lerp(tgtAZ, tgtBZ)],
    fov: lerp(fovA, fovB),
  };
}
