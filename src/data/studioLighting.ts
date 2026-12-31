import type {
  StudioLightChannel,
  StudioLightingConfig,
  StudioLightingPresetId,
} from '../types/studio';

export interface StudioLightingPresetSpec {
  id: Exclude<StudioLightingPresetId, 'custom'>;
  label: string;
  shortLabel: string;
  description: string;
  exposure: number;
  ambientIntensity: number;
  key: StudioLightChannel;
  fill: StudioLightChannel;
  rim: StudioLightChannel;
}

export const STUDIO_LIGHTING_PRESETS: StudioLightingPresetSpec[] = [
  {
    id: 'three_point',
    label: '3-Point Classic',
    shortLabel: '3-Point',
    description: 'Balanced warm key, soft cool fill, and crisp separation rim',
    exposure: 1.02,
    ambientIntensity: 0.52,
    key: { color: '#FFF3E0', intensity: 1.65, azimuthDeg: 32, elevationDeg: 34 },
    fill: { color: '#C8DCF8', intensity: 0.72, azimuthDeg: -42, elevationDeg: 22 },
    rim: { color: '#9CC8FF', intensity: 1.75, azimuthDeg: -148, elevationDeg: 38 },
  },
  {
    id: 'rembrandt',
    label: 'Rembrandt',
    shortLabel: 'Rembrandt',
    description: 'High side key sculpting a dramatic triangle of light across the cheek',
    exposure: 1.04,
    ambientIntensity: 0.28,
    key: { color: '#FFE7C4', intensity: 2.15, azimuthDeg: 58, elevationDeg: 46 },
    fill: { color: '#7D92B2', intensity: 0.32, azimuthDeg: -52, elevationDeg: 18 },
    rim: { color: '#BFD8FF', intensity: 1.55, azimuthDeg: -136, elevationDeg: 42 },
  },
  {
    id: 'butterfly',
    label: 'Butterfly Beauty',
    shortLabel: 'Butterfly',
    description: 'Centered high key with soft front bounce for sculpted cheekbones',
    exposure: 1.0,
    ambientIntensity: 0.68,
    key: { color: '#FFF7ED', intensity: 1.8, azimuthDeg: 4, elevationDeg: 48 },
    fill: { color: '#FDEEE0', intensity: 0.96, azimuthDeg: -8, elevationDeg: -4 },
    rim: { color: '#E2E8F0', intensity: 1.28, azimuthDeg: 168, elevationDeg: 44 },
  },
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    shortLabel: 'Golden',
    description: 'Low amber sunlight paired with peach bounce and glowing gold edge rim',
    exposure: 1.05,
    ambientIntensity: 0.48,
    key: { color: '#FFBC6E', intensity: 2.05, azimuthDeg: 48, elevationDeg: 20 },
    fill: { color: '#FFD9B3', intensity: 0.68, azimuthDeg: -48, elevationDeg: 14 },
    rim: { color: '#FFA048', intensity: 2.25, azimuthDeg: -132, elevationDeg: 26 },
  },
  {
    id: 'cyber_neon',
    label: 'Cyber Neon',
    shortLabel: 'Cyber',
    description: 'Editorial magenta key against electric cyan rim and indigo fill',
    exposure: 1.08,
    ambientIntensity: 0.44,
    key: { color: '#F472B6', intensity: 1.72, azimuthDeg: 42, elevationDeg: 28 },
    fill: { color: '#818CF8', intensity: 0.88, azimuthDeg: -50, elevationDeg: 18 },
    rim: { color: '#22D3EE', intensity: 2.55, azimuthDeg: -144, elevationDeg: 34 },
  },
  {
    id: 'moonlit_noir',
    label: 'Moonlit Noir',
    shortLabel: 'Noir',
    description: 'Cold silver-blue side key, deep shadows, and razor-sharp backlight',
    exposure: 0.96,
    ambientIntensity: 0.18,
    key: { color: '#CDE6FF', intensity: 2.1, azimuthDeg: 72, elevationDeg: 38 },
    fill: { color: '#334155', intensity: 0.22, azimuthDeg: -60, elevationDeg: 15 },
    rim: { color: '#60A5FA', intensity: 2.35, azimuthDeg: -152, elevationDeg: 44 },
  },
  {
    id: 'soft_beauty',
    label: 'Soft Studio',
    shortLabel: 'Soft',
    description: 'Even, flattering commercial wrap light with crisp bright catchlights',
    exposure: 0.98,
    ambientIntensity: 0.86,
    key: { color: '#FFFFFF', intensity: 1.48, azimuthDeg: 24, elevationDeg: 28 },
    fill: { color: '#EEF4FF', intensity: 1.15, azimuthDeg: -32, elevationDeg: 24 },
    rim: { color: '#FFF4DF', intensity: 1.2, azimuthDeg: 152, elevationDeg: 40 },
  },
  {
    id: 'sunset_rim',
    label: 'Sunset Rim',
    shortLabel: 'Sunset',
    description: 'Cool slate key contrasted by a fiery coral-orange rim halo',
    exposure: 1.03,
    ambientIntensity: 0.36,
    key: { color: '#B8D4F8', intensity: 1.45, azimuthDeg: -34, elevationDeg: 30 },
    fill: { color: '#64748B', intensity: 0.44, azimuthDeg: 38, elevationDeg: 16 },
    rim: { color: '#FB7185', intensity: 2.65, azimuthDeg: 138, elevationDeg: 30 },
  },
];

export const LIGHT_COLOR_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Daylight', hex: '#FFFFFF' },
  { label: 'Warm Key', hex: '#FFF0D6' },
  { label: 'Tungsten', hex: '#FFBE73' },
  { label: 'Sunset', hex: '#FB7185' },
  { label: 'Cool Sky', hex: '#C8DCF8' },
  { label: 'Moonlight', hex: '#7DD3FC' },
  { label: 'Cyan Gel', hex: '#22D3EE' },
  { label: 'Magenta Gel', hex: '#F472B6' },
  { label: 'Violet', hex: '#A78BFA' },
  { label: 'Emerald', hex: '#34D399' },
];

export function createStudioLightingFromPreset(
  presetId: Exclude<StudioLightingPresetId, 'custom'>,
  enabled = true
): StudioLightingConfig {
  const preset =
    STUDIO_LIGHTING_PRESETS.find((p) => p.id === presetId) || STUDIO_LIGHTING_PRESETS[0];
  return {
    enabled,
    presetId: preset.id,
    exposure: preset.exposure,
    ambientIntensity: preset.ambientIntensity,
    key: { ...preset.key },
    fill: { ...preset.fill },
    rim: { ...preset.rim },
  };
}

export const DEFAULT_STUDIO_LIGHTING: StudioLightingConfig =
  createStudioLightingFromPreset('three_point', false);

export function getStudioLightingPresetSpec(
  presetId?: StudioLightingPresetId
): StudioLightingPresetSpec | undefined {
  if (!presetId || presetId === 'custom') return undefined;
  return STUDIO_LIGHTING_PRESETS.find((p) => p.id === presetId);
}

/**
 * Converts photographer spherical angles around the avatar's head/chest center
 * (0° azimuth = directly in front on +Z, +90° = camera right +X, -90° = left -X)
 * into a world-space Three.js light position vector.
 */
export function sphericalLightToPosition(
  azimuthDeg: number,
  elevationDeg: number,
  radius: number,
  targetY = 1.2
): [number, number, number] {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  const cosEl = Math.cos(el);
  const x = Math.sin(az) * cosEl * radius;
  const z = Math.cos(az) * cosEl * radius;
  const y = Math.max(0.18, targetY + Math.sin(el) * radius);
  return [x, y, z];
}

export function buildStudioLightingCacheKey(cfg?: StudioLightingConfig): string {
  if (!cfg || !cfg.enabled) return 'auto';
  return [
    'on',
    cfg.presetId,
    cfg.exposure.toFixed(2),
    cfg.ambientIntensity.toFixed(2),
    cfg.key.color,
    cfg.key.intensity.toFixed(2),
    cfg.key.azimuthDeg.toFixed(0),
    cfg.key.elevationDeg.toFixed(0),
    cfg.fill.color,
    cfg.fill.intensity.toFixed(2),
    cfg.fill.azimuthDeg.toFixed(0),
    cfg.fill.elevationDeg.toFixed(0),
    cfg.rim.color,
    cfg.rim.intensity.toFixed(2),
    cfg.rim.azimuthDeg.toFixed(0),
    cfg.rim.elevationDeg.toFixed(0),
  ].join('|');
}
