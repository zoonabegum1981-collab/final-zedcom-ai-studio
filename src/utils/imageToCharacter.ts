import type {
  AvatarConfig,
  AvatarId,
  AvatarPortraitConfig,
  CharacterRealismMode,
  GeneratedAvatarAnimClip,
  GeneratedAvatarArchetype,
  GeneratedAvatarBackAttachment,
  GeneratedAvatarBobStyle,
  GeneratedAvatarBlueprint,
  GeneratedAvatarCollarStyle,
  GeneratedAvatarCompanion,
  GeneratedAvatarEyeStyle,
  GeneratedAvatarHairStyle,
  GeneratedAvatarHandProp,
  GeneratedAvatarHeadgear,
  GeneratedAvatarHeadShape,
  GeneratedAvatarPersonality,
  GeneratedAvatarSurfaceFinish,
  GeneratedAvatarTorsoStyle,
  GeneratedAvatarBottomStyle,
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
  generatedBlueprint?: GeneratedAvatarBlueprint;
}

export interface ExistingAvatarSignature {
  name: string;
  headShape?: string;
  hairStyle?: string;
  torso?: string;
  bottom?: string;
  primaryColor?: string;
  accentColor?: string;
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
const MAX_SAVED_CUSTOM_AVATARS = 24;

export function makeUniqueAvatarLabel(
  baseLabel: string,
  existing: SavedCustomAvatar[]
): string {
  const clean = (baseLabel || 'Human 3D Avatar').trim();
  const used = new Set(existing.map((item) => item.label.trim().toLowerCase()));
  if (!used.has(clean.toLowerCase())) return clean;
  let idx = 2;
  while (used.has(`${clean} ${idx}`.toLowerCase()) && idx < 200) {
    idx += 1;
  }
  return `${clean} ${idx}`;
}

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
  const capped = items.slice(0, MAX_SAVED_CUSTOM_AVATARS);
  for (let len = capped.length; len >= 1; len -= 1) {
    try {
      localStorage.setItem(CUSTOM_AVATARS_STORAGE_KEY, JSON.stringify(capped.slice(0, len)));
      return;
    } catch {
      // Storage quota full — trim oldest entries and retry
    }
  }
  try {
    localStorage.setItem(CUSTOM_AVATARS_STORAGE_KEY, '[]');
  } catch {
    // Ignore storage unavailability
  }
}

export async function convertImageFileToCharacterDna(
  file: File,
  _preferredMode: AvatarPortraitConfig['mode'] = 'sculpted_clone',
  existingAvatars: ExistingAvatarSignature[] = []
): Promise<{ dna: ImageCharacterDna; portrait: AvatarPortraitConfig; patch: Partial<AvatarConfig> }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, or WebP still image.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image must be under 15 MB.');
  }

  const [aiResized, hiRes] = await Promise.all([
    resizeImageFileToDataUrl(file, 512, 0.85),
    resizeImageFileToDataUrl(file, 1024, 0.91),
  ]);
  let dna: ImageCharacterDna | null = null;

  try {
    const res = await fetch('/api/ai/image-to-character', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: aiResized.base64,
        mimeType: aiResized.mimeType,
        existingAvatars: existingAvatars.slice(0, 20),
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
    dna = await extractLocalCharacterDna(aiResized.dataUrl, file.name);
  }

  const seedStr = `${file.name}-${Date.now()}-${hiRes.width}x${hiRes.height}-${dna.primaryColor}-${dna.accentColor}`;
  const rawBlueprint: GeneratedAvatarBlueprint = dna.generatedBlueprint
    ? {
        ...dna.generatedBlueprint,
        id: `gen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        faceOverlayMode: 'sculpted_3d',
      }
    : buildLocalBlueprintFromColors({
        label: dna.characterLabel,
        skin: dna.skinTone,
        hair: dna.hairColor,
        eyes: dna.eyeColor,
        primary: dna.primaryColor,
        accent: dna.accentColor,
        seedStr,
        faceOverlayMode: 'sculpted_3d',
      });

  const generatedBlueprint = ensureUniqueAvatarBlueprint(rawBlueprint, existingAvatars, seedStr);

  // Keep the imported image strictly as a reference thumbnail; never paste/overlap it on the 3D face.
  const portrait: AvatarPortraitConfig = {
    ...createDefaultPortraitConfig(hiRes.dataUrl, dna.characterLabel),
    mode: 'sculpted_clone',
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
    realismMode: 'human',
    skinFinish: dna.skinFinish || 'natural',
    skinWarmth: Math.max(0.45, dna.skinWarmth ?? 0.56),
    skinDetail: Math.max(0.68, dna.skinDetail ?? 0.78),
    hairGloss: dna.hairGloss ?? 0.54,
    eyeSparkle: Math.max(0.75, dna.eyeSparkle ?? 0.84),
    gestureIntensity: dna.gestureIntensity ?? 0.92,
    voice: dna.recommendedVoice,
    portrait,
    generatedBlueprint,
  };

  return { dna: { ...dna, generatedBlueprint }, portrait, patch };
}

export function createDefaultPortraitConfig(
  dataUrl: string,
  label?: string
): AvatarPortraitConfig {
  return {
    dataUrl,
    mode: 'sculpted_clone',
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
  maxDim = 1024,
  quality = 0.9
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
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const mimeType = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, quality);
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

  const skin = sampleRegionAverage(data, w, h, 0.34, 0.24, 0.66, 0.54, { preferSkin: true });
  const hair = sampleRegionAverage(data, w, h, 0.28, 0.04, 0.72, 0.24, { preferDark: true });
  const outfit = sampleRegionAverage(data, w, h, 0.22, 0.58, 0.78, 0.82, { preferSaturated: true });
  const accent = sampleRegionAverage(data, w, h, 0.26, 0.80, 0.74, 0.98, { preferSaturated: true });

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
): Promise<{ colorCanvas: HTMLCanvasElement; bumpCanvas: HTMLCanvasElement; normalCanvas: HTMLCanvasElement }> {
  const img = await loadImage(dataUrl);
  const size = 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const skinRgb = hexToRgb(skinToneHex);

  // Fill with calibrated base skin tone so feathered borders never show dark fringe halos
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

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  // Subtle unsharp / local micro-contrast pass to keep eyes, brows, lashes, and lips razor sharp
  const srcImg = ctx.getImageData(0, 0, size, size);
  const src = srcImg.data;
  const sharpBuf = new Uint8ClampedArray(src.length);
  sharpBuf.set(src);
  const lumArr = new Float32Array(size * size);
  for (let i = 0, p = 0; i < lumArr.length; i++, p += 4) {
    lumArr[i] = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
  }

  const sharpAmt = 0.34;
  for (let y = 1; y < size - 1; y++) {
    const row = y * size;
    for (let x = 1; x < size - 1; x++) {
      const idx = row + x;
      const centerL = lumArr[idx];
      const blurL =
        (lumArr[idx - 1] + lumArr[idx + 1] + lumArr[idx - size] + lumArr[idx + size]) * 0.25;
      const detail = (centerL - blurL) * sharpAmt;
      // Softly clamp edge boost so skin stays natural without crispy JPEG ringing
      const boost = Math.max(-18, Math.min(18, detail));
      const p = idx * 4;
      sharpBuf[p] = Math.max(0, Math.min(255, src[p] + boost));
      sharpBuf[p + 1] = Math.max(0, Math.min(255, src[p + 1] + boost));
      sharpBuf[p + 2] = Math.max(0, Math.min(255, src[p + 2] + boost));
    }
  }
  ctx.putImageData(new ImageData(sharpBuf, size, size), 0, 0);

  // Subtle outer-perimeter skin harmonization so photo cheeks melt seamlessly into the 3D head
  const edgeTint = ctx.createRadialGradient(
    size * 0.5,
    size * 0.49,
    size * 0.29,
    size * 0.5,
    size * 0.49,
    size * 0.52
  );
  edgeTint.addColorStop(0, `rgba(${skinRgb.r}, ${skinRgb.g}, ${skinRgb.b}, 0)`);
  edgeTint.addColorStop(0.7, `rgba(${skinRgb.r}, ${skinRgb.g}, ${skinRgb.b}, 0.12)`);
  edgeTint.addColorStop(1, `rgba(${skinRgb.r}, ${skinRgb.g}, ${skinRgb.b}, 0.52)`);
  ctx.fillStyle = edgeTint;
  ctx.fillRect(0, 0, size, size);

  // Build luminance bump canvas (legacy compat) AND true Sobel tangent-space normal map (1024x1024)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  if (bCtx) {
    const bImg = bCtx.createImageData(size, size);
    const bPx = bImg.data;
    for (let i = 0, p = 0; i < lumArr.length; i++, p += 4) {
      const l = Math.max(0, Math.min(255, Math.round(lumArr[i])));
      bPx[p] = l;
      bPx[p + 1] = l;
      bPx[p + 2] = l;
      bPx[p + 3] = 255;
    }
    bCtx.putImageData(bImg, 0, 0);
  }

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d');
  if (nCtx) {
    const nImg = nCtx.createImageData(size, size);
    const nPx = nImg.data;
    const strength = 1.65 / 255;
    for (let y = 0; y < size; y++) {
      const ym = Math.max(0, y - 1) * size;
      const y0 = y * size;
      const yp = Math.min(size - 1, y + 1) * size;
      for (let x = 0; x < size; x++) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(size - 1, x + 1);
        const tl = lumArr[ym + xm];
        const t = lumArr[ym + x];
        const tr = lumArr[ym + xp];
        const l = lumArr[y0 + xm];
        const r = lumArr[y0 + xp];
        const bl = lumArr[yp + xm];
        const b = lumArr[yp + x];
        const br = lumArr[yp + xp];
        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        let nx = -dX;
        let ny = -dY;
        let nz = 1.0;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        const p = (y0 + x) * 4;
        nPx[p] = Math.round((nx * 0.5 + 0.5) * 255);
        nPx[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        nPx[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        nPx[p + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
  }

  // Smooth elliptical alpha feather mask matched to the sculpted jaw & hairline contours
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = size;
  maskCanvas.height = size;
  const mCtx = maskCanvas.getContext('2d');
  if (mCtx) {
    mCtx.save();
    mCtx.translate(size / 2, size * 0.49);
    mCtx.scale(0.84, 1.0);
    const grad = mCtx.createRadialGradient(0, 0, size * 0.24, 0, 0, size * 0.52);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.98)');
    grad.addColorStop(0.8, 'rgba(255,255,255,0.52)');
    grad.addColorStop(0.92, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    mCtx.fillStyle = grad;
    mCtx.fillRect(-size, -size, size * 2, size * 2);
    mCtx.restore();

    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  return { colorCanvas, bumpCanvas, normalCanvas };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickFrom<T>(arr: readonly T[], seed: number, offset: number): T {
  return arr[Math.abs(hashSeed(`${seed}:${offset}`)) % arr.length];
}

function darkenHex(hex: string, factor = 0.56): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r * factor, g * factor, b * factor);
}

const ALL_ARCHETYPES: readonly GeneratedAvatarArchetype[] = [
  'stylized_hero',
  'cyber_mech',
  'chibi_mascot',
  'fantasy_mage',
  'royal_warrior',
  'forest_spirit',
  'street_artist',
  'humanoid',
];

const ALL_SURFACES: readonly GeneratedAvatarSurfaceFinish[] = [
  'organic_skin',
  'matte_vinyl',
  'porcelain',
  'brushed_metal',
  'carbon_mech',
  'velvet_fur',
  'crystal',
];

const ALL_HEAD_SHAPES: readonly GeneratedAvatarHeadShape[] = [
  'oval',
  'round',
  'sculpted_jaw',
  'mech_helmet',
  'visor_bot',
  'chibi_squish',
];

const ALL_HAIR_STYLES: readonly GeneratedAvatarHairStyle[] = [
  'spiky',
  'long_flow',
  'ponytail',
  'bob',
  'mohawk',
  'curly_afro',
  'twin_buns',
  'swept_hero',
];

const ALL_EYE_STYLES: readonly GeneratedAvatarEyeStyle[] = [
  'realistic',
  'anime_glow',
  'visor_bar',
  'cyclops_lens',
  'sparkle_round',
];

const ALL_HEADGEAR: readonly GeneratedAvatarHeadgear[] = [
  'none',
  'crown',
  'halo',
  'horns',
  'cat_ears',
  'rabbit_ears',
  'fox_ears',
  'antennae',
  'wizard_hat',
  'cyber_headphones',
  'sunglasses',
  'visor_glasses',
  'beanie',
  'samurai_crest',
];

const ALL_TORSOS: readonly GeneratedAvatarTorsoStyle[] = [
  'hoodie',
  'armor_plate',
  'long_coat',
  'robe_tunic',
  'sci_fi_suit',
  'sweater_vest',
  'kimono',
  'bomber_jacket',
];

const ALL_BOTTOMS: readonly GeneratedAvatarBottomStyle[] = [
  'shorts',
  'pants',
  'pleated_skirt',
  'trench_tails',
  'armored_greaves',
  'robe_hem',
];

const ALL_COLLARS: readonly GeneratedAvatarCollarStyle[] = [
  'none',
  'scarf',
  'high_collar',
  'cape_clasp',
  'bow_tie',
  'glow_ring',
];

const ALL_BACKS: readonly GeneratedAvatarBackAttachment[] = [
  'cape',
  'angel_wings',
  'bat_wings',
  'cyber_wings',
  'jetpack',
  'backpack',
  'tail_fluffy',
  'tail_cyber',
  'floating_halo_rings',
  'katana_sheath',
];

const ALL_PROPS: readonly GeneratedAvatarHandProp[] = [
  'none',
  'magic_staff',
  'energy_blade',
  'studio_mic',
  'holo_tablet',
  'floating_orb',
  'umbrella',
  'guitar',
];

const ALL_COMPANIONS: readonly GeneratedAvatarCompanion[] = [
  'none',
  'floating_drone',
  'glow_spirit',
  'orbit_crystals',
];

const ALL_CLIPS: readonly GeneratedAvatarAnimClip[] = [
  'idle_hero',
  'wave_greet',
  'walk_stride',
  'bounce_groove',
  'power_pose',
  'magic_cast',
  'fly_hover',
  'dance_pop',
  'martial_ready',
  'laugh_cheer',
  'think_nod',
  'look_scan',
];

const ALL_BOBS: readonly GeneratedAvatarBobStyle[] = [
  'calm',
  'bouncy',
  'heroic',
  'floaty',
  'robotic',
];

const ALL_PERSONALITIES: readonly GeneratedAvatarPersonality[] = [
  'heroic',
  'playful',
  'mystic',
  'robotic',
  'cool',
  'cheerful',
  'fierce',
];

const ARCHETYPE_LABELS: Record<GeneratedAvatarArchetype, string> = {
  humanoid: 'Studio Hero',
  stylized_hero: 'Action Icon',
  cyber_mech: 'Cyber Mech',
  chibi_mascot: 'Chibi Mascot',
  fantasy_mage: 'Arcane Mage',
  royal_warrior: 'Royal Warrior',
  forest_spirit: 'Forest Spirit',
  street_artist: 'Street Creator',
};

const HUMAN_HAIR_STYLES: readonly GeneratedAvatarHairStyle[] = [
  'swept_hero',
  'long_flow',
  'ponytail',
  'bob',
  'curly_afro',
  'spiky',
];

const HUMAN_TORSOS: readonly GeneratedAvatarTorsoStyle[] = [
  'hoodie',
  'bomber_jacket',
  'long_coat',
  'sweater_vest',
];

const HUMAN_BOTTOMS: readonly GeneratedAvatarBottomStyle[] = [
  'pants',
  'shorts',
  'pleated_skirt',
];

const HUMAN_CLIPS: readonly GeneratedAvatarAnimClip[] = [
  'idle_hero',
  'wave_greet',
  'think_nod',
  'walk_stride',
];

export function buildLocalBlueprintFromColors(opts: {
  label: string;
  skin: string;
  hair: string;
  eyes: string;
  primary: string;
  accent: string;
  seedStr: string;
  faceOverlayMode?: 'sculpted_3d' | 'photo_hybrid';
  style?: 'human' | 'stylized';
}): GeneratedAvatarBlueprint {
  const seed = hashSeed(opts.seedStr || `${opts.label}-${opts.primary}-${opts.accent}`);
  const style = opts.style || 'human';
  const secondary = darkenHex(opts.primary, 0.56);
  const footwear = darkenHex(opts.accent, 0.36);

  if (style === 'human') {
    const headShape: GeneratedAvatarHeadShape = pickFrom(
      ['oval', 'sculpted_jaw'] as const,
      seed,
      3
    );
    const hairStyle = pickFrom(HUMAN_HAIR_STYLES, seed, 5);
    const torso = pickFrom(HUMAN_TORSOS, seed, 7);
    const bottom = pickFrom(HUMAN_BOTTOMS, seed, 14);
    const defaultClip = pickFrom(HUMAN_CLIPS, seed, 11);

    return {
      id: `gen-${Date.now().toString(36)}-${(seed % 9999).toString(36)}`,
      name: opts.label || 'Realistic Human',
      description: `Lifelike 3D human avatar matching your image tones with natural ${torso.replace('_', ' ')} styling and ${defaultClip.replace('_', ' ')} motion.`,
      source: 'local_palette',
      archetype: 'humanoid',
      faceOverlayMode: opts.faceOverlayMode || 'sculpted_3d',
      proportions: {
        heightScale: 0.96 + ((seed % 10) / 100),
        headScale: 0.9 + (((seed >> 3) % 7) / 100),
        shoulderWidth: 0.96 + (((seed >> 5) % 12) / 100),
        torsoWidth: 0.93 + (((seed >> 7) % 10) / 100),
        limbThickness: 0.92 + (((seed >> 9) % 10) / 100),
        armLength: 0.98 + (((seed >> 11) % 6) / 100),
        legLength: 0.98 + (((seed >> 13) % 8) / 100),
      },
      surface: {
        finish: 'organic_skin',
        roughnessBias: 0.42,
        metalness: 0.02,
        emissiveColor: '#000000',
        emissiveStrength: 0,
      },
      palette: {
        skin: opts.skin,
        primary: opts.primary,
        secondary,
        accent: opts.accent,
        hair: opts.hair,
        eyes: opts.eyes,
        footwear,
      },
      headStyle: {
        shape: headShape,
        hairStyle,
        eyeStyle: 'realistic',
        headgear: 'none',
      },
      outfitStyle: {
        torso,
        bottom,
        collar: torso === 'long_coat' ? 'high_collar' : 'none',
      },
      backAttachment: 'none',
      handProp: 'none',
      companion: 'none',
      animationProfile: {
        defaultClip,
        energy: 0.78 + (((seed >> 4) % 24) / 100),
        swaySpeed: 0.85 + (((seed >> 6) % 20) / 100),
        hoverHeight: 0,
        wingBeat: false,
        capeBillow: false,
        tailWag: false,
        bobStyle: pickFrom(['calm', 'heroic'] as const, seed, 12),
        personality: pickFrom(['cool', 'cheerful', 'heroic'] as const, seed, 13),
      },
      signatureColors: [opts.primary, secondary, opts.accent, opts.hair, opts.skin],
    };
  }

  const archetype = pickFrom(ALL_ARCHETYPES, seed, 1);
  const isChibi = archetype === 'chibi_mascot';
  const isMech = archetype === 'cyber_mech';
  const isMage = archetype === 'fantasy_mage' || archetype === 'forest_spirit';

  const surface: GeneratedAvatarSurfaceFinish = isMech
    ? pickFrom(['brushed_metal', 'carbon_mech'] as const, seed, 2)
    : isMage
      ? pickFrom(['porcelain', 'crystal', 'organic_skin'] as const, seed, 2)
      : isChibi
        ? pickFrom(['matte_vinyl', 'velvet_fur'] as const, seed, 2)
        : pickFrom(ALL_SURFACES, seed, 2);

  const headShape: GeneratedAvatarHeadShape = isMech
    ? pickFrom(['mech_helmet', 'visor_bot'] as const, seed, 3)
    : isChibi
      ? 'chibi_squish'
      : pickFrom(['oval', 'round', 'sculpted_jaw'] as const, seed, 3);

  const eyeStyle: GeneratedAvatarEyeStyle = isMech
    ? pickFrom(['visor_bar', 'cyclops_lens', 'anime_glow'] as const, seed, 4)
    : isChibi
      ? 'sparkle_round'
      : pickFrom(['realistic', 'anime_glow', 'sparkle_round'] as const, seed, 4);

  const backAttachment = pickFrom(ALL_BACKS, seed, 8);
  const defaultClip: GeneratedAvatarAnimClip = isMage
    ? pickFrom(['magic_cast', 'fly_hover'] as const, seed, 11)
    : isMech
      ? pickFrom(['power_pose', 'look_scan', 'fly_hover'] as const, seed, 11)
      : isChibi
        ? pickFrom(['bounce_groove', 'dance_pop', 'laugh_cheer', 'wave_greet'] as const, seed, 11)
        : pickFrom(ALL_CLIPS, seed, 11);

  return {
    id: `gen-${Date.now().toString(36)}-${(seed % 9999).toString(36)}`,
    name: opts.label || ARCHETYPE_LABELS[archetype],
    description: `${ARCHETYPE_LABELS[archetype]} built from your image palette with ${defaultClip.replace('_', ' ')} animation.`,
    source: 'local_palette',
    archetype,
    faceOverlayMode: opts.faceOverlayMode || 'sculpted_3d',
    proportions: {
      heightScale: isChibi ? 0.88 : isMech ? 1.12 : 0.94 + ((seed % 18) / 100),
      headScale: isChibi ? 1.38 : isMech ? 0.96 : 0.96 + (((seed >> 3) % 16) / 100),
      shoulderWidth: isMech ? 1.24 : isChibi ? 0.88 : 0.94 + (((seed >> 5) % 22) / 100),
      torsoWidth: isChibi ? 1.1 : 0.92 + (((seed >> 7) % 16) / 100),
      limbThickness: isMech ? 1.18 : 0.92 + (((seed >> 9) % 16) / 100),
      armLength: 0.94 + (((seed >> 11) % 12) / 100),
      legLength: isChibi ? 0.84 : 0.94 + (((seed >> 13) % 16) / 100),
    },
    surface: {
      finish: surface,
      roughnessBias: 0.28 + (((seed >> 2) % 45) / 100),
      metalness: isMech ? 0.84 : surface === 'crystal' ? 0.22 : 0.14,
      emissiveColor: opts.accent,
      emissiveStrength: isMech || isMage ? 0.9 : 0.42,
    },
    palette: {
      skin: opts.skin,
      primary: opts.primary,
      secondary,
      accent: opts.accent,
      hair: opts.hair,
      eyes: opts.eyes,
      footwear,
    },
    headStyle: {
      shape: headShape,
      hairStyle: isMech ? 'none' : pickFrom(ALL_HAIR_STYLES, seed, 5),
      eyeStyle,
      headgear: pickFrom(ALL_HEADGEAR, seed, 6),
    },
    outfitStyle: {
      torso: pickFrom(ALL_TORSOS, seed, 7),
      bottom: pickFrom(ALL_BOTTOMS, seed, 14),
      collar: pickFrom(ALL_COLLARS, seed, 15),
    },
    backAttachment,
    handProp: pickFrom(ALL_PROPS, seed, 9),
    companion: pickFrom(ALL_COMPANIONS, seed, 10),
    animationProfile: {
      defaultClip,
      energy: 0.85 + (((seed >> 4) % 45) / 100),
      swaySpeed: 0.88 + (((seed >> 6) % 35) / 100),
      hoverHeight: isMage || backAttachment === 'cyber_wings' || backAttachment === 'angel_wings' ? 0.1 : 0,
      wingBeat:
        backAttachment === 'angel_wings' ||
        backAttachment === 'bat_wings' ||
        backAttachment === 'cyber_wings',
      capeBillow: backAttachment === 'cape',
      tailWag: backAttachment === 'tail_fluffy' || backAttachment === 'tail_cyber',
      bobStyle: isMech ? 'robotic' : isMage ? 'floaty' : isChibi ? 'bouncy' : pickFrom(ALL_BOBS, seed, 12),
      personality: pickFrom(ALL_PERSONALITIES, seed, 13),
    },
    signatureColors: [opts.primary, secondary, opts.accent, opts.hair, opts.skin],
  };
}

export function ensureUniqueAvatarBlueprint(
  bp: GeneratedAvatarBlueprint,
  existingAvatars: ExistingAvatarSignature[],
  seedStr: string
): GeneratedAvatarBlueprint {
  if (!existingAvatars || existingAvatars.length === 0) return bp;

  const comboKey = (head?: string, hair?: string, torso?: string, bottom?: string) =>
    `${head || ''}|${hair || ''}|${torso || ''}|${bottom || ''}`;

  const usedCombos = new Set(
    existingAvatars.map((a) => comboKey(a.headShape, a.hairStyle, a.torso, a.bottom))
  );
  const usedHairTorso = new Set(
    existingAvatars.map((a) => `${a.hairStyle || ''}|${a.torso || ''}`)
  );

  let nextHead = bp.headStyle.shape;
  let nextHair = bp.headStyle.hairStyle;
  let nextTorso = bp.outfitStyle.torso;
  let nextBottom = bp.outfitStyle.bottom;
  let nextCollar = bp.outfitStyle.collar;
  const seed = hashSeed(seedStr || bp.id);

  const isCollision = () =>
    usedCombos.has(comboKey(nextHead, nextHair, nextTorso, nextBottom)) ||
    usedHairTorso.has(`${nextHair}|${nextTorso}`);

  if (isCollision()) {
    const humanHeads: readonly GeneratedAvatarHeadShape[] = ['oval', 'sculpted_jaw', 'round'];
    const humanCollars: readonly GeneratedAvatarCollarStyle[] = [
      'none',
      'high_collar',
      'scarf',
      'bow_tie',
    ];
    outer: for (let hIdx = 0; hIdx < HUMAN_HAIR_STYLES.length; hIdx++) {
      const candidateHair = pickFrom(HUMAN_HAIR_STYLES, seed + hIdx * 17, 5);
      for (let tIdx = 0; tIdx < HUMAN_TORSOS.length; tIdx++) {
        const candidateTorso = pickFrom(HUMAN_TORSOS, seed + tIdx * 31, 7);
        if (!usedHairTorso.has(`${candidateHair}|${candidateTorso}`)) {
          nextHair = candidateHair;
          nextTorso = candidateTorso;
          nextBottom = pickFrom(HUMAN_BOTTOMS, seed + hIdx * 7 + tIdx * 13, 14);
          nextHead = pickFrom(humanHeads, seed + tIdx * 11, 3);
          nextCollar = pickFrom(humanCollars, seed + hIdx * 19, 15);
          break outer;
        }
      }
    }
  }

  // Always introduce gentle natural proportion uniqueness relative to existing roster
  const pJitter = ((seed % 9) - 4) * 0.012;
  return {
    ...bp,
    headStyle: {
      ...bp.headStyle,
      shape: nextHead,
      hairStyle: nextHair,
    },
    outfitStyle: {
      ...bp.outfitStyle,
      torso: nextTorso,
      bottom: nextBottom,
      collar: nextCollar,
    },
    proportions: {
      ...bp.proportions,
      heightScale: Math.max(0.92, Math.min(1.1, bp.proportions.heightScale + pJitter)),
      shoulderWidth: Math.max(0.92, Math.min(1.14, bp.proportions.shoulderWidth - pJitter * 0.8)),
      headScale: Math.max(0.88, Math.min(0.98, bp.proportions.headScale + pJitter * 0.5)),
    },
  };
}

export function remixGeneratedBlueprint(
  current: GeneratedAvatarBlueprint,
  style: 'human' | 'stylized' = 'human'
): GeneratedAvatarBlueprint {
  const next = buildLocalBlueprintFromColors({
    label: current.name,
    skin: current.palette.skin,
    hair: current.palette.hair,
    eyes: current.palette.eyes,
    primary: current.palette.primary,
    accent: current.palette.accent,
    seedStr: `${current.id}-${Date.now()}-${Math.random()}`,
    faceOverlayMode: current.faceOverlayMode,
    style,
  });
  return {
    ...next,
    source: current.source,
    signatureColors: current.signatureColors,
  };
}
