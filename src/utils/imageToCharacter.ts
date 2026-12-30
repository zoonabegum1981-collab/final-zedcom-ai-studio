import type {
  AvatarConfig,
  AvatarId,
  AvatarPortraitConfig,
  CharacterRealismMode,
  SkinFinishPreset,
  VoiceId,
} from '../types/studio';

export interface ImageCharacterDna {
  source: 'ai_vision' | 'local_palette';
  characterLabel: string;
  baseAvatarId: AvatarId;
  skinTone: string;
  hairColor: string;
  eyeColor: string;
  primaryColor: string;
  accentColor: string;
  facialHair: 'none' | 'stubble';
  realismMode: CharacterRealismMode;
  skinFinish: SkinFinishPreset;
  skinWarmth: number;
  skinDetail: number;
  hairGloss: number;
  eyeSparkle: number;
  gestureIntensity: number;
  recommendedVoice: VoiceId;
  framing: {
    zoom: number;
    offsetX: number;
    offsetY: number;
  };
}

export interface SavedCustomAvatar {
  id: string;
  label: string;
  baseAvatarId: AvatarId;
  source: 'ai_vision' | 'local_palette';
  createdAt: string;
  patch: Partial<AvatarConfig>;
}

const CUSTOM_AVATARS_STORAGE_KEY = 'zedcom_custom_avatars_v1';
const MAX_SAVED_CUSTOM_AVATARS = 8;

export function loadSavedCustomAvatars(): SavedCustomAvatar[] {
  try {
    const raw = localStorage.getItem(CUSTOM_AVATARS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedCustomAvatar =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.label === 'string' &&
            typeof item.baseAvatarId === 'string' &&
            item.patch &&
            typeof item.patch === 'object'
        )
    );
  } catch {
    return [];
  }
}

export function saveCustomAvatars(items: SavedCustomAvatar[]): void {
  try {
    localStorage.setItem(
      CUSTOM_AVATARS_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_SAVED_CUSTOM_AVATARS))
    );
  } catch {
    // Storage quota full — silently keep in-memory state
  }
}

export async function convertImageFileToCharacterDna(
  file: File,
  preferredMode: AvatarPortraitConfig['mode'] = 'photo_face'
): Promise<{ dna: ImageCharacterDna; portrait: AvatarPortraitConfig; patch: Partial<AvatarConfig> }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, or WebP still image.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image must be under 15 MB.');
  }

  const resized = await resizeImageFileToDataUrl(file, 512);
  let dna: ImageCharacterDna | null = null;

  try {
    const res = await fetch('/api/ai/image-to-character', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: resized.base64,
        mimeType: resized.mimeType,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.skinTone && data?.primaryColor) {
        dna = data as ImageCharacterDna;
      }
    }
  } catch {
    // Offline or API unavailable — fall back cleanly to local pixel DNA extraction
  }

  if (!dna) {
    dna = await extractLocalCharacterDna(resized.dataUrl, file.name);
  }

  const portrait: AvatarPortraitConfig = {
    ...createDefaultPortraitConfig(resized.dataUrl, dna.characterLabel),
    mode: preferredMode,
    zoom: dna.framing?.zoom ?? 1.08,
    offsetX: dna.framing?.offsetX ?? 0,
    offsetY: dna.framing?.offsetY ?? 0.04,
  };

  const patch: Partial<AvatarConfig> = {
    id: dna.baseAvatarId,
    skinTone: dna.skinTone,
    hairColor: dna.hairColor,
    eyeColor: dna.eyeColor,
    primaryColor: dna.primaryColor,
    accentColor: dna.accentColor,
    facialHair: dna.facialHair,
    realismMode: dna.realismMode,
    skinFinish: dna.skinFinish,
    skinWarmth: dna.skinWarmth,
    skinDetail: dna.skinDetail,
    hairGloss: dna.hairGloss,
    eyeSparkle: dna.eyeSparkle,
    gestureIntensity: dna.gestureIntensity,
    voice: dna.recommendedVoice,
    portrait,
  };

  return { dna, portrait, patch };
}

export function createDefaultPortraitConfig(
  dataUrl: string,
  label?: string
): AvatarPortraitConfig {
  return {
    dataUrl,
    mode: 'photo_face',
    zoom: 1.08,
    offsetX: 0,
    offsetY: 0.04,
    blend: 0.96,
    label,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#d4a582').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '8').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 212, g: 165, b: 130 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function sampleRegionAverage(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x0Frac: number,
  y0Frac: number,
  x1Frac: number,
  y1Frac: number,
  options?: { preferSkin?: boolean; preferSaturated?: boolean; preferDark?: boolean }
): { r: number; g: number; b: number } {
  const x0 = Math.max(0, Math.floor(width * x0Frac));
  const y0 = Math.max(0, Math.floor(height * y0Frac));
  const x1 = Math.min(width - 1, Math.floor(width * x1Frac));
  const y1 = Math.min(height - 1, Math.floor(height * y1Frac));

  let sr = 0;
  let sg = 0;
  let sb = 0;
  let sw = 0;

  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (a < 180) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      let weight = 1;
      if (options?.preferSkin) {
        // Favor warm midtone pixels typical of skin
        const warm = r >= g * 0.96 && g >= b * 0.85 && lum > 0.22 && lum < 0.88;
        weight = warm ? 4.5 : 0.35;
      } else if (options?.preferDark) {
        weight = lum < 0.42 ? 3.5 : 0.4;
      } else if (options?.preferSaturated) {
        weight = 0.4 + sat * 4.5;
      }

      sr += r * weight;
      sg += g * weight;
      sb += b * weight;
      sw += weight;
    }
  }

  if (sw <= 0) return { r: 196, g: 152, b: 122 };
  return { r: sr / sw, g: sg / sw, b: sb / sw };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode selected image.'));
    img.src = src;
  });
}

export async function resizeImageFileToDataUrl(
  file: File,
  maxDim = 640
): Promise<{ dataUrl: string; base64: string; mimeType: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(64, Math.round((img.naturalWidth || 512) * scale));
    const height = Math.max(64, Math.round((img.naturalHeight || 512) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const mimeType = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, 0.88);
    const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
    return { dataUrl, base64, mimeType, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractLocalCharacterDna(dataUrl: string, label?: string): Promise<ImageCharacterDna> {
  const img = await loadImage(dataUrl);
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not inspect image colors.');
  }
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const skin = sampleRegionAverage(data, w, h, 0.34, 0.28, 0.66, 0.56, { preferSkin: true });
  const hair = sampleRegionAverage(data, w, h, 0.28, 0.06, 0.72, 0.26, { preferDark: true });
  const outfit = sampleRegionAverage(data, w, h, 0.24, 0.68, 0.76, 0.96, { preferSaturated: true });
  const accent = sampleRegionAverage(data, w, h, 0.38, 0.62, 0.62, 0.82, { preferSaturated: true });

  const skinLum = (0.299 * skin.r + 0.587 * skin.g + 0.114 * skin.b) / 255;
  const hairLum = (0.299 * hair.r + 0.587 * hair.g + 0.114 * hair.b) / 255;
  const outfitLum = (0.299 * outfit.r + 0.587 * outfit.g + 0.114 * outfit.b) / 255;

  // Slightly nudge near-pure-black hair so 3D specular highlights remain visible
  const safeHair = rgbToHex(
    Math.max(24, hair.r),
    Math.max(20, hair.g),
    Math.max(20, hair.b)
  );
  const safeAccent =
    Math.abs(outfitLum - (0.299 * accent.r + 0.587 * accent.g + 0.114 * accent.b) / 255) < 0.08
      ? '#38BDF8'
      : rgbToHex(accent.r, accent.g, accent.b);

  // Estimate skin-tone centroid in upper-middle band to auto-center portraits with headroom
  let cxSum = 0;
  let cySum = 0;
  let cWeight = 0;
  for (let y = Math.floor(h * 0.14); y <= Math.floor(h * 0.62); y += 2) {
    for (let x = Math.floor(w * 0.18); x <= Math.floor(w * 0.82); x += 2) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const warmSkin = r > 70 && r >= g * 1.02 && g >= b * 0.88 && lum > 0.24 && lum < 0.88;
      if (warmSkin) {
        const weight = 1 - Math.abs(x / w - 0.5) * 0.6;
        cxSum += (x / w) * weight;
        cySum += (y / h) * weight;
        cWeight += weight;
      }
    }
  }
  const autoOffsetX =
    cWeight > 12 ? Math.max(-0.22, Math.min(0.22, Math.round((0.5 - cxSum / cWeight) * 100) / 100)) : 0;
  const autoOffsetY =
    cWeight > 12 ? Math.max(-0.18, Math.min(0.24, Math.round((0.46 - cySum / cWeight) * 100) / 100)) : 0.04;
  const aspect = (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1);
  const autoZoom = aspect < 0.82 ? 1.24 : aspect > 1.28 ? 1.18 : 1.08;

  const cleanName = label
    ? label.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 28)
    : 'Photo Character';

  return {
    source: 'local_palette',
    characterLabel: cleanName || 'Photo Character',
    baseAvatarId: skinLum > 0.64 ? 'nova' : 'kai',
    skinTone: rgbToHex(skin.r, skin.g, skin.b),
    hairColor: safeHair,
    eyeColor: hairLum < 0.25 ? '#4B3222' : '#5B6E7D',
    primaryColor: rgbToHex(outfit.r, outfit.g, outfit.b),
    accentColor: safeAccent,
    facialHair: 'none',
    realismMode: 'human',
    skinFinish: 'natural',
    skinWarmth: 0.52,
    skinDetail: 0.68,
    hairGloss: 0.55,
    eyeSparkle: 0.72,
    gestureIntensity: 1.0,
    recommendedVoice: skinLum > 0.64 ? 'Kore' : 'Puck',
    framing: { zoom: autoZoom, offsetX: autoOffsetX, offsetY: autoOffsetY },
  };
}

export async function buildPortraitTextureCanvas(
  dataUrl: string,
  portrait: AvatarPortraitConfig,
  skinToneHex: string
): Promise<{ colorCanvas: HTMLCanvasElement; bumpCanvas: HTMLCanvasElement }> {
  const img = await loadImage(dataUrl);
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const skinRgb = hexToRgb(skinToneHex);

  // Fill with base skin tone so transparent feathering never shows black fringe halos
  ctx.fillStyle = `rgb(${skinRgb.r}, ${skinRgb.g}, ${skinRgb.b})`;
  ctx.fillRect(0, 0, size, size);

  const iw = img.naturalWidth || size;
  const ih = img.naturalHeight || size;
  const aspect = iw / Math.max(1, ih);
  const baseScale = aspect >= 1 ? size / ih : size / iw;
  const zoom = Math.max(0.65, Math.min(2.4, portrait.zoom || 1));
  const drawW = iw * baseScale * zoom;
  const drawH = ih * baseScale * zoom;

  const shiftX = (portrait.offsetX || 0) * size * 0.65;
  const shiftY = (portrait.offsetY || 0) * size * 0.65;
  const drawX = (size - drawW) / 2 + shiftX;
  const drawY = (size - drawH) / 2 + shiftY;

  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  // Build matching subtle luminance bump map for 3D key/rim lighting wrap
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  if (bCtx) {
    const imgData = ctx.getImageData(0, 0, size, size);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
      px[i] = lum;
      px[i + 1] = lum;
      px[i + 2] = lum;
      px[i + 3] = 255;
    }
    bCtx.putImageData(imgData, 0, 0);
  }

  // Apply smooth feathered elliptical alpha mask so the photo face melts organically into the 3D head
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = size;
  maskCanvas.height = size;
  const mCtx = maskCanvas.getContext('2d');
  if (mCtx) {
    mCtx.save();
    mCtx.translate(size / 2, size * 0.5);
    mCtx.scale(0.86, 1.0);
    const grad = mCtx.createRadialGradient(0, 0, size * 0.25, 0, 0, size * 0.52);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.97)');
    grad.addColorStop(0.86, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    mCtx.fillStyle = grad;
    mCtx.fillRect(-size, -size, size * 2, size * 2);
    mCtx.restore();

    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  return { colorCanvas, bumpCanvas };
}
