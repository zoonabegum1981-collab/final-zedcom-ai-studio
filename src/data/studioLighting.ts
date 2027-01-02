import type {
  NeonRimPresetId,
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
  colorTempKelvin: number;
  shadowSoftness: number;
  shadowStrength: number;
  neonRimPresetId: NeonRimPresetId;
  key: StudioLightChannel;
  fill: StudioLightChannel;
  rim: StudioLightChannel;
}

export interface NeonRimPresetSpec {
  id: NeonRimPresetId;
  label: string;
  shortLabel: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  rim: StudioLightChannel | null;
  secondaryRim: StudioLightChannel | null;
}

export const COLOR_TEMP_MIN = 2200;
export const COLOR_TEMP_MAX = 10000;
export const COLOR_TEMP_NEUTRAL = 5600;

export const COLOR_TEMP_PRESETS: Array<{ label: string; kelvin: number }> = [
  { label: '2700K', kelvin: 2700 },
  { label: '3500K', kelvin: 3500 },
  { label: '5600K', kelvin: 5600 },
  { label: '6800K', kelvin: 6800 },
  { label: '8500K', kelvin: 8500 },
];

export const NEON_RIM_PRESETS: NeonRimPresetSpec[] = [
  {
    id: 'none',
    label: 'Off',
    shortLabel: 'Off',
    description: 'Use the base studio preset rim light',
    primaryColor: '#475569',
    secondaryColor: '#334155',
    rim: null,
    secondaryRim: null,
  },
  {
    id: 'cyber_cyan',
    label: 'Cyber Cyan',
    shortLabel: 'Cyan',
    description: 'Razor-sharp electric cyan silhouette with ice-teal shoulder kicker',
    primaryColor: '#22D3EE',
    secondaryColor: '#06B6D4',
    rim: { color: '#22D3EE', intensity: 2.6, azimuthDeg: -144, elevationDeg: 32 },
    secondaryRim: { color: '#67E8F9', intensity: 1.85, azimuthDeg: 146, elevationDeg: 38 },
  },
  {
    id: 'magenta_pulse',
    label: 'Magenta Pulse',
    shortLabel: 'Magenta',
    description: 'Vibrant neon magenta rim paired with soft hot-pink hair wrap',
    primaryColor: '#F472B6',
    secondaryColor: '#EC4899',
    rim: { color: '#EC4899', intensity: 2.65, azimuthDeg: 142, elevationDeg: 32 },
    secondaryRim: { color: '#F9A8D4', intensity: 1.75, azimuthDeg: -148, elevationDeg: 40 },
  },
  {
    id: 'electric_violet',
    label: 'Electric Violet',
    shortLabel: 'Violet',
    description: 'Deep ultraviolet rim glow with crisp indigo shoulder edge',
    primaryColor: '#A78BFA',
    secondaryColor: '#6366F1',
    rim: { color: '#A78BFA', intensity: 2.6, azimuthDeg: -140, elevationDeg: 36 },
    secondaryRim: { color: '#818CF8', intensity: 1.9, azimuthDeg: 142, elevationDeg: 34 },
  },
  {
    id: 'emerald_synth',
    label: 'Emerald Synth',
    shortLabel: 'Emerald',
    description: 'Matrix-inspired emerald green edge halo with cool mint counter-rim',
    primaryColor: '#34D399',
    secondaryColor: '#10B981',
    rim: { color: '#10B981', intensity: 2.55, azimuthDeg: -146, elevationDeg: 30 },
    secondaryRim: { color: '#6EE7B7', intensity: 1.8, azimuthDeg: 144, elevationDeg: 38 },
  },
  {
    id: 'solar_coral',
    label: 'Solar Coral',
    shortLabel: 'Coral',
    description: 'Blazing coral-red backlight balanced by warm amber crown edge',
    primaryColor: '#FB7185',
    secondaryColor: '#F59E0B',
    rim: { color: '#FB7185', intensity: 2.65, azimuthDeg: 138, elevationDeg: 30 },
    secondaryRim: { color: '#FBBF24', intensity: 1.9, azimuthDeg: -144, elevationDeg: 38 },
  },
  {
    id: 'dual_synthwave',
    label: 'Dual Synthwave',
    shortLabel: 'Dual',
    description: 'Signature dual cyan left rim and hot magenta right rim split',
    primaryColor: '#22D3EE',
    secondaryColor: '#F472B6',
    rim: { color: '#22D3EE', intensity: 2.75, azimuthDeg: -136, elevationDeg: 32 },
    secondaryRim: { color: '#F472B6', intensity: 2.65, azimuthDeg: 136, elevationDeg: 32 },
  },
];

export const STUDIO_LIGHTING_PRESETS: StudioLightingPresetSpec[] = [
  {
    id: 'three_point',
    label: '3-Point Classic',
    shortLabel: '3-Point',
    description: 'Balanced warm key, soft cool fill, and crisp separation rim',
    exposure: 1.02,
    ambientIntensity: 0.52,
    colorTempKelvin: 5600,
    shadowSoftness: 2.4,
    shadowStrength: 0.65,
    neonRimPresetId: 'none',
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
    colorTempKelvin: 4600,
    shadowSoftness: 1.8,
    shadowStrength: 0.82,
    neonRimPresetId: 'none',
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
    colorTempKelvin: 5400,
    shadowSoftness: 4.0,
    shadowStrength: 0.45,
    neonRimPresetId: 'none',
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
    colorTempKelvin: 3400,
    shadowSoftness: 3.4,
    shadowStrength: 0.62,
    neonRimPresetId: 'none',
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
    colorTempKelvin: 6800,
    shadowSoftness: 2.0,
    shadowStrength: 0.78,
    neonRimPresetId: 'dual_synthwave',
    key: { color: '#F472B6', intensity: 1.72, azimuthDeg: 42, elevationDeg: 28 },
    fill: { color: '#818CF8', intensity: 0.88, azimuthDeg: -50, elevationDeg: 18 },
    rim: { color: '#22D3EE', intensity: 2.75, azimuthDeg: -136, elevationDeg: 32 },
  },
  {
    id: 'moonlit_noir',
    label: 'Moonlit Noir',
    shortLabel: 'Noir',
    description: 'Cold silver-blue side key, deep shadows, and razor-sharp backlight',
    exposure: 0.96,
    ambientIntensity: 0.18,
    colorTempKelvin: 8200,
    shadowSoftness: 1.2,
    shadowStrength: 0.92,
    neonRimPresetId: 'none',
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
    colorTempKelvin: 5800,
    shadowSoftness: 6.2,
    shadowStrength: 0.36,
    neonRimPresetId: 'none',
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
    colorTempKelvin: 4900,
    shadowSoftness: 2.8,
    shadowStrength: 0.72,
    neonRimPresetId: 'solar_coral',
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

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function byteToHex(v: number): string {
  return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [isNaN(r) ? 255 : r, isNaN(g) ? 255 : g, isNaN(b) ? 255 : b];
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Converts a blackbody color temperature in Kelvin (2200K–10000K)
 * to a linear-approximated sRGB hex string (Tanner Helland algorithm).
 */
export function kelvinToHex(kelvin: number): string {
  const temp = clamp(kelvin, COLOR_TEMP_MIN, COLOR_TEMP_MAX) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`.toUpperCase();
}

/**
 * Applies a color temperature shift relative to neutral daylight (5600K)
 * by multiplying the base light color by the normalized Kelvin tint ratio.
 * At 5600K the original hex color is returned unchanged.
 */
export function applyColorTemperature(
  baseHex: string,
  kelvin: number = COLOR_TEMP_NEUTRAL,
  strength = 0.72
): string {
  const k = clamp(kelvin, COLOR_TEMP_MIN, COLOR_TEMP_MAX);
  if (Math.abs(k - COLOR_TEMP_NEUTRAL) < 60) return baseHex;

  const [br, bg, bb] = parseHexRgb(baseHex);
  const [tr, tg, tb] = parseHexRgb(kelvinToHex(k));
  const [nr, ng, nb] = parseHexRgb(kelvinToHex(COLOR_TEMP_NEUTRAL));

  // Relative chromaticity multiplier normalized around neutral daylight
  const gainR = tr / Math.max(1, nr);
  const gainG = tg / Math.max(1, ng);
  const gainB = tb / Math.max(1, nb);

  const w = clamp(strength, 0, 1);
  const mr = 1 + (gainR - 1) * w;
  const mg = 1 + (gainG - 1) * w;
  const mb = 1 + (gainB - 1) * w;

  // Preserve rough brightness while shifting warmth/coolness
  const r = br * mr;
  const g = bg * mg;
  const b = bb * mb;
  const peak = Math.max(r, g, b, 1);
  const norm = peak > 255 ? 255 / peak : 1;

  return `#${byteToHex(r * norm)}${byteToHex(g * norm)}${byteToHex(b * norm)}`.toUpperCase();
}

export function getNeonRimPresetSpec(
  presetId?: NeonRimPresetId
): NeonRimPresetSpec {
  return (
    NEON_RIM_PRESETS.find((p) => p.id === (presetId || 'none')) ||
    NEON_RIM_PRESETS[0]
  );
}

export function applyNeonRimPreset(
  current: StudioLightingConfig,
  presetId: NeonRimPresetId
): StudioLightingConfig {
  const spec = getNeonRimPresetSpec(presetId);
  if (presetId === 'none' || !spec.rim) {
    return {
      ...current,
      enabled: true,
      neonRimPresetId: 'none',
      secondaryRim: undefined,
    };
  }
  return {
    ...current,
    enabled: true,
    presetId: 'custom',
    neonRimPresetId: presetId,
    rim: { ...spec.rim },
    secondaryRim: spec.secondaryRim ? { ...spec.secondaryRim } : undefined,
  };
}

export function createStudioLightingFromPreset(
  presetId: Exclude<StudioLightingPresetId, 'custom'>,
  enabled = true
): StudioLightingConfig {
  const preset =
    STUDIO_LIGHTING_PRESETS.find((p) => p.id === presetId) || STUDIO_LIGHTING_PRESETS[0];
  const neonSpec = getNeonRimPresetSpec(preset.neonRimPresetId);
  return {
    enabled,
    presetId: preset.id,
    exposure: preset.exposure,
    ambientIntensity: preset.ambientIntensity,
    colorTempKelvin: preset.colorTempKelvin,
    shadowsEnabled: true,
    shadowSoftness: preset.shadowSoftness,
    shadowStrength: preset.shadowStrength,
    neonRimPresetId: preset.neonRimPresetId,
    secondaryRim: neonSpec.secondaryRim ? { ...neonSpec.secondaryRim } : undefined,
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
  const kelvin = cfg.colorTempKelvin ?? COLOR_TEMP_NEUTRAL;
  const shadowsOn = cfg.shadowsEnabled ?? true;
  const softness = cfg.shadowSoftness ?? 2.4;
  const strength = cfg.shadowStrength ?? 0.65;
  const neonId = cfg.neonRimPresetId ?? 'none';
  const sec = cfg.secondaryRim
    ? `${cfg.secondaryRim.color}:${cfg.secondaryRim.intensity.toFixed(2)}:${cfg.secondaryRim.azimuthDeg.toFixed(0)}:${cfg.secondaryRim.elevationDeg.toFixed(0)}`
    : 'none';
  return [
    'on',
    cfg.presetId,
    cfg.exposure.toFixed(2),
    cfg.ambientIntensity.toFixed(2),
    kelvin.toFixed(0),
    shadowsOn ? 's1' : 's0',
    softness.toFixed(1),
    strength.toFixed(2),
    neonId,
    sec,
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
