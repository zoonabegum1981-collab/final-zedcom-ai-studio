import * as THREE from 'three';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16) || 0xd6a484;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface CacheEntry<T> {
  value: T;
  realDispose: () => void;
}

function createBoundedCache<T>(maxEntries = 18) {
  const map = new Map<string, CacheEntry<T>>();
  return {
    get(key: string): T | undefined {
      const entry = map.get(key);
      if (!entry) return undefined;
      map.delete(key);
      map.set(key, entry);
      return entry.value;
    },
    set(key: string, value: T, realDispose: () => void): T {
      if (map.size >= maxEntries) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) {
          const oldest = map.get(oldestKey);
          map.delete(oldestKey);
          oldest?.realDispose();
        }
      }
      map.set(key, { value, realDispose });
      return value;
    },
  };
}

const skinTexCache = createBoundedCache<SkinTextureSet>(16);
const lipTexCache = createBoundedCache<LipTextureSet>(16);
const eyeTexCache = createBoundedCache<THREE.CanvasTexture>(16);
const hairTexCache = createBoundedCache<HairTextureSet>(16);
const fabricTexCache = createBoundedCache<FabricTextureSet>(28);
const teethTexCache = createBoundedCache<TeethTextureSet>(6);
const tongueTexCache = createBoundedCache<TongueTextureSet>(6);
const noopDispose = () => {};

/**
 * Converts a grayscale heightfield canvas into a true tangent-space RGB normal map
 * using a Sobel edge filter for crisp 4K micro-surface shading.
 */
function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 1.6,
  wrap = false
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const sx = wrap ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const sy = wrap ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export interface SkinTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates 2048×2048 albedo + 1024×1024 normal/roughness/AO procedural PBR skin textures
 * with anatomical capillary variation, subsurface warmth, zoned micro-pores, orbital/alar/jaw AO,
 * delicate expression micro-lines, smooth hairline feathering, and crisp groomed stubble follicles.
 */
export function createRealisticSkinTextures(
  baseHex: string,
  hasStubble: boolean,
  maxAnisotropy = 8,
  hairHex = '#181418',
  personaId: string = 'nova',
  realism: 'stylized' | 'balanced' | 'human' = 'human'
): SkinTextureSet {
  const cacheKey = `${baseHex}|${hasStubble ? 1 : 0}|${hairHex}|${personaId}|${realism}|${maxAnisotropy}`;
  const cached = skinTexCache.get(cacheKey);
  if (cached) return cached;

  const humanAmt = realism === 'human' ? 1.0 : realism === 'balanced' ? 0.5 : 0.0;
  // 2048x2048 albedo quadruples visible facial texel density for razor-sharp close-ups;
  // 1024x1024 normal/roughness/AO keeps CPU bake fast and VRAM lean.
  const colorSize = 2048;
  const size = 1024;
  const [rawR, rawG, rawB] = hexToRgb(baseHex);
  const [hr, hg, hb] = hexToRgb(hairHex);
  // Natural photographic dermal albedo calibrated for ACES filmic tone mapping (no plastic peach washout)
  const r = clampByte(rawR * (0.93 - humanAmt * 0.04));
  const g = clampByte(rawG * (0.89 - humanAmt * 0.04));
  const b = clampByte(rawB * (0.84 - humanAmt * 0.03));
  const personaSalt =
    personaId === 'nova'
      ? 11
      : personaId === 'kai'
        ? 37
        : personaId === 'mina'
          ? 73
          : personaId === 'rex'
            ? 109
            : Array.from(personaId).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) & 0xfff, 17);
  const rand = seededRand(rawR * 7 + rawG * 13 + rawB * 29 + personaSalt + (hasStubble ? 99 : 0) + Math.round(humanAmt * 50));

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = colorSize;
  colorCanvas.height = colorSize;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.fillStyle = `rgb(${r},${g},${b})`;
  cCtx.fillRect(0, 0, colorSize, colorSize);

  // Classic facial tonal zones: golden forehead, rosy sunlit mid-face, softly shaded jaw
  const vGrad = cCtx.createLinearGradient(0, 0, 0, colorSize);
  vGrad.addColorStop(0, `rgba(${clampByte(r + 12)},${clampByte(g + 8)},${clampByte(b - 4)},0.18)`);
  vGrad.addColorStop(0.45, `rgba(${clampByte(r + 22)},${clampByte(g - 4)},${clampByte(b - 10)},0.14)`);
  vGrad.addColorStop(0.75, `rgba(${clampByte(r - 7)},${clampByte(g - 9)},${clampByte(b - 6)},0.14)`);
  vGrad.addColorStop(1, `rgba(${clampByte(r - 18)},${clampByte(g - 18)},${clampByte(b - 15)},0.22)`);
  cCtx.fillStyle = vGrad;
  cCtx.fillRect(0, 0, colorSize, colorSize);

  // Equirectangular UV maps 2:1 horizontally — keep ellipses 0.5x wide so zones stay round on the head
  const drawZone = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    alpha: number,
    dr: number,
    dg: number,
    db: number
  ) => {
    cCtx.save();
    cCtx.translate(cx, cy);
    cCtx.scale(rx, ry);
    const grad = cCtx.createRadialGradient(0, 0, 0.06, 0, 0, 1);
    grad.addColorStop(0, `rgba(${clampByte(r + dr)},${clampByte(g + dg)},${clampByte(b + db)},${alpha})`);
    grad.addColorStop(1, `rgba(${clampByte(r + dr)},${clampByte(g + dg)},${clampByte(b + db)},0)`);
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(0, 0, 1, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();
  };

  const s = colorSize;
  // Natural blood-flow circulation aligned with sculpted zygomatic arches (u=0.5±0.068)
  const rawBlush = personaId === 'mina' ? 0.26 : personaId === 'nova' ? 0.17 : 0.13;
  const blushBoost = rawBlush * (1 - humanAmt * 0.72);
  drawZone(s * 0.432, s * 0.548, s * 0.052, s * 0.052, blushBoost, 44, -18, -22);
  drawZone(s * 0.568, s * 0.548, s * 0.052, s * 0.052, blushBoost, 44, -18, -22);
  drawZone(s * 0.5, s * 0.526, s * 0.032, s * 0.02, blushBoost * 0.45, 38, -14, -18);
  drawZone(s * 0.5, s * 0.538, s * 0.017, s * 0.017, 0.16 - humanAmt * 0.11, 36, -14, -18);
  drawZone(s * 0.358, s * 0.51, s * 0.028, s * 0.052, 0.16 + humanAmt * 0.1, 42, -12, -16);
  drawZone(s * 0.642, s * 0.51, s * 0.028, s * 0.052, 0.16 + humanAmt * 0.1, 42, -12, -16);

  // Subtle anatomical human skin-tone zones: cooler olive-slate temples/jaw/eye-corners vs warm nose/midface
  if (humanAmt > 0.01) {
    // Temples & lateral forehead cool depth
    drawZone(s * 0.39, s * 0.37, s * 0.04, s * 0.065, 0.14 * humanAmt, -14, -10, 4);
    drawZone(s * 0.61, s * 0.37, s * 0.04, s * 0.065, 0.14 * humanAmt, -14, -10, 4);
    // Lower jaw & chin subtle cool-muted beard-zone undertone (male & neutral human realism)
    drawZone(s * 0.5, s * 0.695, s * 0.072, s * 0.088, (personaId === 'mina' ? 0.05 : 0.12) * humanAmt, -14, -10, 2);
    // Soft zygomatic cheekbone contour hollow beneath cheeks
    drawZone(s * 0.422, s * 0.59, s * 0.032, s * 0.052, 0.18 * humanAmt, -28, -26, -24);
    drawZone(s * 0.578, s * 0.59, s * 0.032, s * 0.052, 0.18 * humanAmt, -28, -26, -24);
    // Sub-jawline separation shadow
    drawZone(s * 0.5, s * 0.77, s * 0.12, s * 0.06, 0.28 * humanAmt, -36, -34, -30);
    // Delicate alar nostril wing crease & subtle dark nostril recesses under nose tip
    drawZone(s * 0.483, s * 0.544, s * 0.008, s * 0.014, 0.36 * humanAmt, -46, -42, -38);
    drawZone(s * 0.517, s * 0.544, s * 0.008, s * 0.014, 0.36 * humanAmt, -46, -42, -38);
    drawZone(s * 0.491, s * 0.556, s * 0.0045, s * 0.0055, 0.55 * humanAmt, -86, -80, -76);
    drawZone(s * 0.509, s * 0.556, s * 0.0045, s * 0.0055, 0.55 * humanAmt, -86, -80, -76);
    // Soft philtrum vertical trough & cupid's bow highlight
    drawZone(s * 0.5, s * 0.588, s * 0.005, s * 0.022, 0.14 * humanAmt, -24, -22, -18);
    // Subtle nasolabial smile-line warmth/depth
    for (const side of [-1, 1] as const) {
      cCtx.save();
      cCtx.strokeStyle = `rgba(${clampByte(r - 40)},${clampByte(g - 38)},${clampByte(b - 34)},${0.11 * humanAmt})`;
      cCtx.lineWidth = s * 0.0045;
      cCtx.lineCap = 'round';
      cCtx.beginPath();
      cCtx.moveTo(s * (0.5 + side * 0.019), s * 0.548);
      cCtx.quadraticCurveTo(s * (0.5 + side * 0.033), s * 0.585, s * (0.5 + side * 0.036), s * 0.625);
      cCtx.stroke();
      cCtx.restore();
    }
  }

  // Soft beauty-dish highlights on forehead, nose bridge, cheekbones, cupid's bow, and chin
  drawZone(s * 0.5, s * 0.352, s * 0.056, s * 0.06, 0.22, 26, 20, 16);
  drawZone(s * 0.5, s * 0.482, s * 0.009, s * 0.058, 0.24 + humanAmt * 0.06, 32, 25, 20);
  drawZone(s * 0.5, s * 0.526, s * 0.012, s * 0.016, 0.2, 26, 14, 10);
  drawZone(s * 0.445, s * 0.496, s * 0.026, s * 0.026, 0.18 + humanAmt * 0.05, 26, 18, 14);
  drawZone(s * 0.555, s * 0.496, s * 0.026, s * 0.026, 0.18 + humanAmt * 0.05, 26, 18, 14);
  drawZone(s * 0.5, s * 0.625, s * 0.01, s * 0.012, 0.14, 26, 19, 15);
  drawZone(s * 0.5, s * 0.695, s * 0.02, s * 0.022, 0.15, 22, 16, 12);

  // Soft warm upper-eyelid crease & delicate under-eye depth aligned to 3D eyes (u=0.5±0.067, v=0.493)
  drawZone(s * 0.433, s * 0.468, s * 0.028, s * 0.024, 0.18 + humanAmt * 0.12, -24, -26, -22);
  drawZone(s * 0.567, s * 0.468, s * 0.028, s * 0.024, 0.18 + humanAmt * 0.12, -24, -26, -22);
  drawZone(s * 0.433, s * 0.514, s * 0.024, s * 0.012, 0.09 + humanAmt * 0.08, -20, -22, -16);
  drawZone(s * 0.567, s * 0.514, s * 0.024, s * 0.012, 0.09 + humanAmt * 0.08, -20, -22, -16);
  drawZone(s * 0.5, s * 0.558, s * 0.016, s * 0.012, 0.18 + humanAmt * 0.1, -30, -28, -24);
  drawZone(s * 0.5, s * 0.654, s * 0.022, s * 0.014, 0.14 + humanAmt * 0.12, -26, -24, -20);

  // Delicate warm smile-corner dimple shading
  drawZone(s * 0.464, s * 0.635, s * 0.008, s * 0.016, 0.14 + humanAmt * 0.08, -36, -30, -26);
  drawZone(s * 0.536, s * 0.635, s * 0.008, s * 0.016, 0.14 + humanAmt * 0.08, -36, -30, -26);

  // Soft scalp shadow beneath contoured hairline cap (never paints a hard dark stripe across foreheads)
  const hairlineGrad = cCtx.createLinearGradient(0, s * 0.08, 0, s * 0.21);
  hairlineGrad.addColorStop(0, `rgba(${clampByte(hr * 0.92)},${clampByte(hg * 0.92)},${clampByte(hb * 0.92)},0.72)`);
  hairlineGrad.addColorStop(0.55, `rgba(${clampByte(hr)},${clampByte(hg)},${clampByte(hb)},0.14)`);
  hairlineGrad.addColorStop(1, `rgba(${clampByte(hr)},${clampByte(hg)},${clampByte(hb)},0)`);
  cCtx.fillStyle = hairlineGrad;
  cCtx.fillRect(0, 0, s, s * 0.21);

  // Ultra-subtle root dermal tint directly behind the 3D multi-hair sculpted eyebrows
  // (Prevents harsh painted "double eyebrows" above/behind the real 3D brow hairs!)
  for (const side of [-1, 1] as const) {
    cCtx.save();
    cCtx.strokeStyle = `rgba(${clampByte(hr * 0.78)},${clampByte(hg * 0.74)},${clampByte(hb * 0.72)},${0.11 + humanAmt * 0.05})`;
    cCtx.lineWidth = s * 0.009;
    cCtx.lineCap = 'round';
    cCtx.beginPath();
    cCtx.moveTo(s * (0.5 + side * 0.026), s * 0.422);
    cCtx.quadraticCurveTo(s * (0.5 + side * 0.062), s * 0.412, s * (0.5 + side * 0.094), s * 0.428);
    cCtx.stroke();
    cCtx.restore();
  }

  // Organic broadband skin mottling (sub-dermis hemoglobin & melanin variance)
  for (let i = 0; i < 360; i++) {
    const mx = rand() * s;
    const my = s * (0.22 + rand() * 0.64);
    const rad = (12 + rand() * 34) * (s / 1024);
    const warm = rand() > 0.46;
    drawZone(
      mx,
      my,
      rad * 0.62,
      rad,
      0.02 + rand() * 0.02,
      warm ? 20 : -14,
      warm ? -4 : -10,
      warm ? -8 : -2
    );
  }

  // Ultra-fine velvety skin micro-variation (melanin + capillary flecks) concentrated on face & cheeks
  const grainCount = humanAmt > 0 ? 28000 : 14000;
  for (let i = 0; i < grainCount; i++) {
    const inFace = i < grainCount * 0.72;
    const x = inFace ? s * (0.34 + rand() * 0.32) : rand() * s;
    const y = inFace ? s * (0.24 + rand() * 0.56) : rand() * s;
    const warm = rand() > 0.48;
    const a = (0.012 + rand() * 0.02) * (1 + humanAmt * 0.32);
    cCtx.fillStyle = warm ? `rgba(255,238,220,${a})` : `rgba(88,46,36,${a})`;
    const px = inFace ? 1.8 : 2.2;
    cCtx.fillRect(x, y, px, px);
  }

  // Photographic nose-bridge & cheek freckles (softly scattered & natural in human mode)
  if (personaId === 'nova' || personaId === 'mina' || personaId === 'rex') {
    const count = personaId === 'mina' ? 110 : personaId === 'nova' ? 84 : 38;
    for (let i = 0; i < count; i++) {
      const side = rand() > 0.5 ? 1 : -1;
      const spread = personaId === 'mina' ? 0.068 : 0.056;
      const fx = s * (0.5 + side * (rand() * spread));
      const fy = s * (0.526 + (rand() - 0.5) * 0.046);
      const fr = (0.8 + rand() * (1.8 - humanAmt * 0.45)) * (s / 1024);
      const alpha = (0.08 + rand() * 0.14) * (1 - humanAmt * 0.32);
      cCtx.fillStyle = `rgba(${clampByte(r - 68)},${clampByte(g - 74)},${clampByte(b - 68)},${alpha})`;
      cCtx.beginPath();
      cCtx.arc(fx, fy, fr, 0, Math.PI * 2);
      cCtx.fill();
    }
  }

  // Anatomically zoned 1024×1024 pore & micro-relief heightfield
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  const poreBaseCount = humanAmt > 0 ? 34000 : 14000;
  for (let i = 0; i < poreBaseCount; i++) {
    // Bias 70% of pores directly onto the visible front face region for crisp close-up realism
    const focusFace = i < poreBaseCount * 0.7;
    const u = focusFace ? 0.34 + rand() * 0.32 : rand();
    const v = focusFace ? 0.25 + rand() * 0.54 : rand();
    const x = u * size;
    const y = v * size;
    // Denser natural pores on T-zone (nose wings, inner cheeks, chin, center forehead)
    const dx = Math.abs(u - 0.5);
    const inTZone =
      (dx < 0.055 && v > 0.3 && v < 0.72) || (dx < 0.095 && v > 0.48 && v < 0.62);
    const amp = inTZone ? 20 + humanAmt * 18 : 10 + humanAmt * 8;
    const val = clampByte(128 - (rand() * 0.65 + 0.15) * amp);
    hCtx.fillStyle = `rgb(${val},${val},${val})`;
    const pSize = inTZone && humanAmt > 0.4 && rand() > 0.62 ? 1.8 : 1.15;
    hCtx.fillRect(x, y, pSize, pSize);
  }

  // Ultra-subtle organic forehead micro-lines & under-eye creases in human mode
  if (humanAmt > 0.25) {
    hCtx.save();
    for (let li = 0; li < 4; li++) {
      const ly = size * (0.318 + li * 0.017);
      hCtx.strokeStyle = `rgba(98,98,98,${0.18 * humanAmt})`;
      hCtx.lineWidth = 1.1;
      hCtx.beginPath();
      hCtx.moveTo(size * 0.43, ly + 2);
      hCtx.quadraticCurveTo(size * 0.5, ly - 3, size * 0.57, ly + 2);
      hCtx.stroke();
    }
    hCtx.restore();
  }

  // Anatomically contoured, groomed facial hair (5 o'clock shadow / designer stubble)
  // Driven by the head mesh's actual equirectangular UV projection & character's hairHex.
  const stubbleZones: Array<{ cx: number; cy: number; rx: number; ry: number; alpha: number }> = [];
  if (hasStubble) {
    // Dynamic mouth center in canvas V matches buildAvatarRig.ts head scaling across modes
    const mouthV = 0.65 - humanAmt * 0.009;
    const lipHalfU = 0.052 - humanAmt * 0.006;

    // Derive natural hair/follicle color from the character's actual hairColor
    const fBaseR = clampByte(hr * 0.62 + r * 0.14);
    const fBaseG = clampByte(hg * 0.60 + g * 0.12);
    const fBaseB = clampByte(hb * 0.58 + b * 0.11);
    const fLightR = clampByte(hr * 0.88 + r * 0.24 + 14);
    const fLightG = clampByte(hg * 0.86 + g * 0.22 + 12);
    const fLightB = clampByte(hb * 0.84 + b * 0.20 + 10);

    // Subtle skin-embedded follicle shadow (bluish-cool undertone right beneath hair roots, never muddy brown blobs)
    const rootShiftR = clampByte(r - 22) - r;
    const rootShiftG = clampByte(g - 20) - g;
    const rootShiftB = clampByte(b - 14) - b;
    drawZone(s * 0.5, s * (mouthV + 0.095), s * 0.072, s * 0.068, 0.14, rootShiftR, rootShiftG, rootShiftB);
    drawZone(s * 0.5, s * (mouthV - 0.02), s * 0.036, s * 0.011, 0.13, rootShiftR, rootShiftG, rootShiftB);
    drawZone(s * 0.415, s * (mouthV + 0.045), s * 0.038, s * 0.058, 0.11, rootShiftR, rootShiftG, rootShiftB);
    drawZone(s * 0.585, s * (mouthV + 0.045), s * 0.038, s * 0.058, 0.11, rootShiftR, rootShiftG, rootShiftB);

    stubbleZones.push(
      { cx: 0.5, cy: mouthV + 0.095, rx: 0.078, ry: 0.074, alpha: 0.42 },
      { cx: 0.5, cy: mouthV - 0.02, rx: 0.048, ry: 0.016, alpha: 0.34 },
      { cx: 0.415, cy: mouthV + 0.042, rx: 0.056, ry: 0.068, alpha: 0.32 },
      { cx: 0.585, cy: mouthV + 0.042, rx: 0.056, ry: 0.068, alpha: 0.32 }
    );

    const smooth01 = (edge0: number, edge1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-5)));
      return t * t * (3 - 2 * t);
    };

    // Evaluates exact facial-hair density [0..1] + growth vector (dx, dy) in equirectangular UV
    const evalBeardField = (u: number, v: number): { density: number; dirX: number; dirY: number; len: number } => {
      const du = u - 0.5;
      const adu = Math.abs(du);
      const sgn = du >= 0 ? 1 : -1;

      // Hard lip vermilion cutout so zero hairs grow across the mouth
      const lipRx = lipHalfU * 1.02;
      const lipRy = 0.022;
      const lipDv = (v - mouthV) / lipRy;
      const lipDu = adu / lipRx;
      if (lipDu * lipDu + lipDv * lipDv < 1.0) {
        return { density: 0, dirX: 0, dirY: 1, len: 0 };
      }

      let density = 0;
      let dirX = sgn * 0.16;
      let dirY = 0.98;
      let len = 1.0;

      // 1) Mustache arch curving naturally above the upper lip with subtle philtrum parting
      const mArcV = mouthV - 0.021 + Math.pow(adu / 0.068, 1.8) * 0.028;
      const mBand = Math.exp(-Math.pow((v - mArcV) / 0.0115, 2));
      const mSpan = 1 - smooth01(0.046, 0.068, adu);
      const philtrumPart = 0.72 + 0.28 * smooth01(0.002, 0.013, adu);
      const mustD = mBand * mSpan * philtrumPart * (v < mouthV + 0.008 ? 1 : 0);
      if (mustD > density) {
        density = mustD * 0.95;
        dirX = sgn * (0.28 + adu * 9.0);
        dirY = 0.85;
        len = 1.08;
      }

      // 2) Sculpted soul patch right below center lower lip
      const spV = v - (mouthV + 0.036);
      const spD =
        Math.exp(-Math.pow(adu / 0.0145, 2)) *
        Math.exp(-Math.pow(spV / 0.016, 2)) *
        smooth01(mouthV + 0.019, mouthV + 0.026, v);
      if (spD > density) {
        density = spD * 0.9;
        dirX = sgn * 0.08;
        dirY = 1.0;
        len = 0.96;
      }

      // 3) Main cheek-to-chin-to-sideburn beard mask with crisp anatomical cheek line
      // Cheek line sweeps from high sideburn (adu=0.165, v=0.505) smoothly down past cheekbone to mouth corner (adu=0.052, v=0.64)
      const sideburnT = smooth01(0.058, 0.17, adu);
      const cheekLineV = mouthV + 0.016 - Math.pow(sideburnT, 0.92) * 0.135;
      // Clean bare cheek patches flanking the soul patch for crisp groomed stubble
      const lowerGapMask =
        1 -
        Math.exp(-Math.pow((adu - 0.038) / 0.018, 2)) *
          Math.exp(-Math.pow((v - (mouthV + 0.038)) / 0.018, 2)) *
          0.78;

      const belowCheek = smooth01(cheekLineV - 0.012, cheekLineV + 0.018, v);
      const outerSideburn = 1 - smooth01(0.155, 0.195, adu);
      // Soft neckline fade beneath the jawline (zero floating chin circle!)
      const neckEndV = 0.825 - Math.pow(adu / 0.18, 1.4) * 0.055;
      const aboveNeck = 1 - smooth01(neckEndV - 0.068, neckEndV + 0.018, v);
      // Extra fullness along chin/mandible jaw curve
      const jawBoost = 0.76 + 0.24 * smooth01(mouthV + 0.03, mouthV + 0.095, v) * (1 - smooth01(0.75, 0.82, v));
      // Taper density softly near upper cheeks so cheek line reads crisp yet organic
      const cheekFade = 0.42 + 0.58 * smooth01(cheekLineV - 0.004, cheekLineV + 0.048, v);

      const beardD = belowCheek * outerSideburn * aboveNeck * lowerGapMask * jawBoost * cheekFade;
      if (beardD > density) {
        density = beardD;
        // Cheek/sideburn hairs sweep downward and slightly backward along the jaw
        dirX = sgn * (0.1 + sideburnT * 0.26);
        dirY = 0.96 - sideburnT * 0.08;
        len = 0.85 + 0.3 * smooth01(mouthV + 0.02, mouthV + 0.1, v);
      }

      // Normalize growth vector
      const mag = Math.hypot(dirX, dirY) || 1;
      return { density: Math.max(0, Math.min(1, density)), dirX: dirX / mag, dirY: dirY / mag, len };
    };

    cCtx.save();
    cCtx.lineCap = 'round';
    hCtx.save();
    hCtx.lineCap = 'round';

    const follicleAttempts = 46000;
    let drawn = 0;
    for (let i = 0; i < follicleAttempts && drawn < 28000; i++) {
      // Stratified sampling covering cheeks, sideburns, upper lip, chin & upper neck
      const u = 0.305 + rand() * 0.39;
      const v = 0.49 + rand() * 0.355;
      const field = evalBeardField(u, v);
      if (field.density < 0.04 || rand() > Math.pow(field.density, 0.72)) continue;
      drawn++;

      const x = u * s;
      const y = v * s;
      // Organic angular jitter so bristles read like natural real hair growth
      const jitter = (rand() - 0.5) * 0.38;
      const cosJ = Math.cos(jitter);
      const sinJ = Math.sin(jitter);
      const dx = field.dirX * cosJ - field.dirY * sinJ;
      const dy = field.dirX * sinJ + field.dirY * cosJ;

      const strokeLen = (2.1 + rand() * 2.9) * field.len * (s / 2048);
      const strokeW = (0.72 + rand() * 0.58) * (s / 2048);
      // 14% subtle lighter catchlight hairs break up dark patches naturally
      const isHighlight = rand() > 0.86;
      const colR = isHighlight ? fLightR : fBaseR;
      const colG = isHighlight ? fLightG : fBaseG;
      const colB = isHighlight ? fLightB : fBaseB;
      const alpha = field.density * (isHighlight ? 0.24 + rand() * 0.2 : 0.34 + rand() * 0.32);

      // Tiny recessed root pore dot at hair origin
      if (rand() > 0.38) {
        cCtx.fillStyle = `rgba(${fBaseR},${fBaseG},${fBaseB},${alpha * 0.52})`;
        cCtx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      }

      // Directional tapered hair stroke (fuller root -> fine tip)
      cCtx.strokeStyle = `rgba(${colR},${colG},${colB},${alpha})`;
      cCtx.lineWidth = strokeW;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + dx * strokeLen, y + dy * strokeLen);
      cCtx.stroke();

      // Mirror fine bristle ridge onto normal heightfield (every other hair for crisp non-noisy Sobel normal)
      if ((drawn & 1) === 0) {
        const hx = u * size;
        const hy = v * size;
        const hLen = strokeLen * (size / s) * 1.15;
        const hv = clampByte(128 + field.density * (isHighlight ? 78 : 62));
        hCtx.strokeStyle = `rgba(${hv},${hv},${hv},${0.55 + field.density * 0.35})`;
        hCtx.lineWidth = 0.85;
        hCtx.beginPath();
        hCtx.moveTo(hx, hy);
        hCtx.lineTo(hx + dx * hLen, hy + dy * hLen);
        hCtx.stroke();
      }
    }

    cCtx.restore();
    hCtx.restore();
  }

  // 1024×1024 calibrated roughness map (true physical skin values when material.roughness ~0.92–1.0:
  // velvety matte jaw/neck/cheeks ~0.72–0.78, soft satin human T-zone sheen ~0.42–0.50)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = humanAmt > 0 ? '#CACACA' : '#BEBEBE';
  rCtx.fillRect(0, 0, size, size);

  const glossZone = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    rCtx.save();
    rCtx.translate(cx, cy);
    rCtx.scale(rx, ry);
    const gr = rCtx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    gr.addColorStop(0, `rgba(104,104,104,${alpha})`);
    gr.addColorStop(1, 'rgba(202,202,202,0)');
    rCtx.fillStyle = gr;
    rCtx.beginPath();
    rCtx.arc(0, 0, 1, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  };
  glossZone(size * 0.5, size * 0.355, size * 0.08, size * 0.1, 0.58);
  glossZone(size * 0.5, size * 0.5, size * 0.024, size * 0.06, 0.72);
  glossZone(size * 0.438, size * 0.515, size * 0.042, size * 0.048, 0.48);
  glossZone(size * 0.562, size * 0.515, size * 0.042, size * 0.048, 0.48);
  glossZone(size * 0.5, size * 0.655, size * 0.032, size * 0.038, 0.46);

  // Stubble scatters light more diffusely than bare skin — raise roughness across groomed beard area
  for (const z of stubbleZones) {
    rCtx.save();
    rCtx.translate(z.cx * size, z.cy * size);
    rCtx.scale(z.rx * size, z.ry * size);
    const rg = rCtx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    rg.addColorStop(0, `rgba(232,232,232,${z.alpha})`);
    rg.addColorStop(1, 'rgba(232,232,232,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(0, 0, 1, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  // Subtle high-frequency pore roughness breakup so specular highlights scatter naturally
  const rBreakup = humanAmt > 0 ? 32000 : 18000;
  for (let i = 0; i < rBreakup; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = clampByte(178 + (rand() - 0.5) * 62);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.2)`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // Anatomical facial Ambient Occlusion map (orbital recesses, under-nose, mouth corners, hairline, sub-jaw)
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext('2d')!;
  aoCtx.fillStyle = '#FFFFFF';
  aoCtx.fillRect(0, 0, size, size);
  const drawAo = (cx: number, cy: number, rx: number, ry: number, darkAlpha: number) => {
    aoCtx.save();
    aoCtx.translate(cx, cy);
    aoCtx.scale(rx, ry);
    const gr = aoCtx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    gr.addColorStop(0, `rgba(0,0,0,${darkAlpha})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    aoCtx.fillStyle = gr;
    aoCtx.beginPath();
    aoCtx.arc(0, 0, 1, 0, Math.PI * 2);
    aoCtx.fill();
    aoCtx.restore();
  };
  const aoBoost = 0.72 + humanAmt * 0.28;
  drawAo(size * 0.433, size * 0.488, size * 0.036, size * 0.034, 0.3 * aoBoost);
  drawAo(size * 0.567, size * 0.488, size * 0.036, size * 0.034, 0.3 * aoBoost);
  drawAo(size * 0.5, size * 0.556, size * 0.022, size * 0.018, 0.34 * aoBoost);
  drawAo(size * 0.5, size * 0.656, size * 0.026, size * 0.016, 0.22 * aoBoost);
  drawAo(size * 0.462, size * 0.635, size * 0.012, size * 0.018, 0.2 * aoBoost);
  drawAo(size * 0.538, size * 0.635, size * 0.012, size * 0.018, 0.2 * aoBoost);
  drawAo(size * 0.5, size * 0.79, size * 0.14, size * 0.08, 0.32 * aoBoost);
  const aoHairGrad = aoCtx.createLinearGradient(0, 0, 0, size * 0.22);
  aoHairGrad.addColorStop(0, `rgba(0,0,0,${0.4 * aoBoost})`);
  aoHairGrad.addColorStop(1, 'rgba(0,0,0,0)');
  aoCtx.fillStyle = aoHairGrad;
  aoCtx.fillRect(0, 0, size, size * 0.22);

  const normalCanvas = heightCanvasToNormalCanvas(
    heightCanvas,
    (hasStubble ? 1.55 : 1.15) + humanAmt * 0.62,
    true
  );

  const applyCrispFiltering = (tex: THREE.CanvasTexture) => {
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };

  const map = applyCrispFiltering(new THREE.CanvasTexture(colorCanvas));
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = applyCrispFiltering(new THREE.CanvasTexture(roughCanvas));
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const normalMap = applyCrispFiltering(new THREE.CanvasTexture(normalCanvas));
  normalMap.colorSpace = THREE.NoColorSpace;

  const aoMap = applyCrispFiltering(new THREE.CanvasTexture(aoCanvas));
  aoMap.colorSpace = THREE.NoColorSpace;

  // Reuse normalMap reference for unused legacy bumpMap slot to eliminate redundant GPU upload
  const result: SkinTextureSet = {
    map,
    roughnessMap,
    normalMap,
    bumpMap: normalMap,
    aoMap,
    dispose: noopDispose,
  };
  return skinTexCache.set(cacheKey, result, () => {
    map.dispose();
    roughnessMap.dispose();
    normalMap.dispose();
    aoMap.dispose();
  });
}

export interface LipTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution 1024×512 hydrated lip albedo + tangent-space normal + roughness map
 * with natural branching vertical micro-lines and glossy inner-edge moisture gradient.
 */
export function createLipTextures(baseHex: string, maxAnisotropy = 8): LipTextureSet {
  const cacheKey = `${baseHex}|${maxAnisotropy}`;
  const cached = lipTexCache.get(cacheKey);
  if (cached) return cached;

  const w = 1024;
  const h = 512;
  const [r, g, b] = hexToRgb(baseHex);
  const rand = seededRand(r * 17 + g * 31 + b * 43);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = w;
  hCanvas.height = h;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  // Vertical gradient: slightly muted vermilion border -> plush rosy center -> deep moist inner seam
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `rgb(${clampByte(r - 8)},${clampByte(g - 10)},${clampByte(b - 9)})`);
  grad.addColorStop(0.28, `rgb(${clampByte(r + 12)},${clampByte(g + 4)},${clampByte(b + 5)})`);
  grad.addColorStop(0.55, `rgb(${clampByte(r + 24)},${clampByte(g + 10)},${clampByte(b + 10)})`);
  grad.addColorStop(0.84, `rgb(${clampByte(r - 6)},${clampByte(g - 14)},${clampByte(b - 12)})`);
  grad.addColorStop(1, `rgb(${clampByte(r - 28)},${clampByte(g - 28)},${clampByte(b - 24)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Calibrated roughness gradient: softly matte outer border (0.62) -> satin center (0.36) -> glossy wet inner lip (0.20)
  const rGrad = rCtx.createLinearGradient(0, 0, 0, h);
  rGrad.addColorStop(0, '#9E9E9E');
  rGrad.addColorStop(0.32, '#6E6E6E');
  rGrad.addColorStop(0.65, '#525252');
  rGrad.addColorStop(1, '#363636');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, w, h);

  // Soft natural vermilion mottling & central pillow highlights
  for (let i = 0; i < 42; i++) {
    const px = rand() * w;
    const py = h * (0.2 + rand() * 0.6);
    const rx = 28 + rand() * 72;
    const ry = 22 + rand() * 48;
    const warm = rand() > 0.45;
    const mg = ctx.createRadialGradient(px, py, 2, px, py, rx);
    mg.addColorStop(
      0,
      warm
        ? `rgba(${clampByte(r + 34)},${clampByte(g + 18)},${clampByte(b + 16)},0.09)`
        : `rgba(${clampByte(r - 26)},${clampByte(g - 24)},${clampByte(b - 20)},0.09)`
    );
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Dense organic vertical branching lip furrows
  for (let i = 0; i < 380; i++) {
    const x = rand() * w;
    const isCrease = rand() > 0.38;
    ctx.strokeStyle = isCrease
      ? `rgba(${clampByte(r - 30)},${clampByte(g - 28)},${clampByte(b - 26)},${0.1 + rand() * 0.14})`
      : `rgba(${clampByte(r + 42)},${clampByte(g + 26)},${clampByte(b + 24)},${0.09 + rand() * 0.12})`;
    ctx.lineWidth = 0.9 + rand() * 1.9;
    const cxOff = (rand() - 0.5) * 14;
    const endOff = (rand() - 0.5) * 18;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + cxOff, h * 0.5, x + endOff, h);
    ctx.stroke();

    const hv = isCrease ? clampByte(86 + rand() * 24) : clampByte(148 + rand() * 24);
    hCtx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.lineWidth = 1.1 + rand() * 1.8;
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.quadraticCurveTo(x + cxOff, h * 0.5, x + endOff, h);
    hCtx.stroke();

    if (isCrease) {
      rCtx.strokeStyle = 'rgba(170,170,170,0.22)';
      rCtx.lineWidth = 1.2;
      rCtx.beginPath();
      rCtx.moveTo(x, 0);
      rCtx.quadraticCurveTo(x + cxOff, h * 0.5, x + endOff, h);
      rCtx.stroke();
    }
  }

  const normalCanvas = heightCanvasToNormalCanvas(hCanvas, 1.95, true);

  const applyLipTex = (tex: THREE.CanvasTexture, srgb: boolean) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };

  const map = applyLipTex(new THREE.CanvasTexture(canvas), true);
  const normalMap = applyLipTex(new THREE.CanvasTexture(normalCanvas), false);
  const roughnessMap = applyLipTex(new THREE.CanvasTexture(rCanvas), false);

  const result: LipTextureSet = {
    map,
    normalMap,
    roughnessMap,
    dispose: noopDispose,
  };
  return lipTexCache.set(cacheKey, result, () => {
    map.dispose();
    normalMap.dispose();
    roughnessMap.dispose();
  });
}

export function createLipTexture(baseHex: string, maxAnisotropy = 8): THREE.CanvasTexture {
  return createLipTextures(baseHex, maxAnisotropy).map;
}

/**
 * Generates an ultra-crisp 2048×2048 anatomically proportioned adult human iris + natural
 * sclera texture with branching peripheral capillaries, deep feathered limbal ring,
 * concave stroma fibers, golden collarette, and minimal baked glint so live 3D cornea
 * clearcoat reflections dominate realistically.
 */
export function createRealisticEyeTexture(
  irisHex: string,
  maxAnisotropy = 8,
  realism: 'stylized' | 'balanced' | 'human' = 'human'
): THREE.CanvasTexture {
  const cacheKey = `${irisHex}|${realism}|${maxAnisotropy}`;
  const cached = eyeTexCache.get(cacheKey);
  if (cached) return cached;

  const humanAmt = realism === 'human' ? 1.0 : realism === 'balanced' ? 0.5 : 0.0;
  const size = 2048;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(4217);

  // Subtle warm-ivory human sclera (never sterile flat #FFFFFF)
  ctx.fillStyle = humanAmt > 0.5 ? '#E5DDD4' : '#F2EFEA';
  ctx.fillRect(0, 0, size, size);

  const sclGrad = ctx.createRadialGradient(cx, cy, size * 0.095, cx, cy, size * 0.44);
  sclGrad.addColorStop(0, 'rgba(255,253,249,0.28)');
  sclGrad.addColorStop(0.48, 'rgba(222,202,192,0.22)');
  sclGrad.addColorStop(0.8, 'rgba(186,140,132,0.38)');
  sclGrad.addColorStop(1, 'rgba(148,100,98,0.58)');
  ctx.fillStyle = sclGrad;
  ctx.fillRect(0, 0, size, size);

  // Soft warm-pink caruncle corner blush creeping gently from inner & outer canthus
  for (const side of [-1, 1] as const) {
    const cg = ctx.createRadialGradient(cx + side * size * 0.25, cy + size * 0.015, 8, cx + side * size * 0.25, cy + size * 0.015, size * 0.14);
    cg.addColorStop(0, `rgba(196,112,108,${0.26 + humanAmt * 0.12})`);
    cg.addColorStop(1, 'rgba(196,112,108,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, size, size);
  }

  // Fine realistic branching scleral capillaries creeping inward from nasal/temporal corners
  const vesselCount = Math.round(38 + humanAmt * 28);
  for (let i = 0; i < vesselCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const baseY = cy + (rand() - 0.5) * size * 0.25;
    const startX = cx + side * size * (0.27 + rand() * 0.17);
    const endX = cx + side * size * (0.125 + rand() * 0.06);
    const midX = (startX + endX) * 0.5;
    const midY = baseY + (rand() - 0.5) * 58;
    const alpha = 0.08 + rand() * (0.1 + humanAmt * 0.06);
    ctx.strokeStyle = `rgba(176,94,94,${alpha})`;
    ctx.lineWidth = (0.9 + rand() * 1.5);
    ctx.beginPath();
    ctx.moveTo(startX, baseY);
    ctx.quadraticCurveTo(midX, midY, endX, baseY + (rand() - 0.5) * 34);
    ctx.stroke();

    // Secondary forked twig
    if (rand() > 0.42) {
      ctx.strokeStyle = `rgba(182,102,102,${alpha * 0.72})`;
      ctx.lineWidth = 0.7 + rand() * 0.8;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(midX - side * (36 + rand() * 68), midY + (rand() - 0.5) * 54);
      ctx.stroke();
    }
  }

  // Natural upper-eyelid ambient shadow across top of sclera for grounded orbital depth
  const scleraLidShadow = ctx.createLinearGradient(0, cy - size * 0.26, 0, cy + size * 0.04);
  scleraLidShadow.addColorStop(0, `rgba(68,52,48,${0.32 + humanAmt * 0.2})`);
  scleraLidShadow.addColorStop(0.55, `rgba(88,68,64,${0.12 + humanAmt * 0.08})`);
  scleraLidShadow.addColorStop(1, 'rgba(88,68,64,0)');
  ctx.fillStyle = scleraLidShadow;
  ctx.fillRect(0, 0, size, cy + size * 0.06);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.5, 1.0);

  const irisR = size * (0.22 - humanAmt * 0.068);
  const [ir, ig, ib] = hexToRgb(irisHex);

  // Soft outer corneal/scleral transition ring hugging the limbus
  const outerHalo = ctx.createRadialGradient(0, 0, irisR * 0.9, 0, 0, irisR + 42);
  outerHalo.addColorStop(0, 'rgba(32,26,30,0.45)');
  outerHalo.addColorStop(0.55, 'rgba(130,118,118,0.16)');
  outerHalo.addColorStop(1, 'rgba(200,190,185,0)');
  ctx.fillStyle = outerHalo;
  ctx.beginPath();
  ctx.arc(0, 0, irisR + 42, 0, Math.PI * 2);
  ctx.fill();

  // Deep feathered limbal ring framing the iris
  const limbGrad = ctx.createRadialGradient(0, 0, irisR * 0.78, 0, 0, irisR + 22);
  limbGrad.addColorStop(0, 'rgba(0,0,0,0)');
  limbGrad.addColorStop(0.58, `rgba(${clampByte(ir * 0.08)},${clampByte(ig * 0.08)},${clampByte(ib * 0.11)},0.98)`);
  limbGrad.addColorStop(1, 'rgba(14,12,18,0)');
  ctx.fillStyle = limbGrad;
  ctx.beginPath();
  ctx.arc(0, 0, irisR + 22, 0, Math.PI * 2);
  ctx.fill();

  // Rich base iris stroma gradient with concave optical shading
  const iGrad = ctx.createRadialGradient(0, irisR * 0.1, irisR * 0.12, 0, 0, irisR);
  iGrad.addColorStop(0, `rgb(${clampByte(ir * 1.58 + 38)},${clampByte(ig * 1.4 + 28)},${clampByte(ib * 1.12 + 16)})`);
  iGrad.addColorStop(0.36, `rgb(${clampByte(ir * 1.24 + 14)},${clampByte(ig * 1.16 + 10)},${clampByte(ib * 1.08 + 6)})`);
  iGrad.addColorStop(0.72, `rgb(${clampByte(ir * 0.4)},${clampByte(ig * 0.38)},${clampByte(ib * 0.42)})`);
  iGrad.addColorStop(1, `rgb(${clampByte(ir * 0.08)},${clampByte(ig * 0.08)},${clampByte(ib * 0.12)})`);
  ctx.beginPath();
  ctx.arc(0, 0, irisR, 0, Math.PI * 2);
  ctx.fillStyle = iGrad;
  ctx.fill();

  // Layered dark iris crypts & Fuchs furrows for macro close-up depth
  const cryptCount = Math.round(92 + humanAmt * 56);
  for (let i = 0; i < cryptCount; i++) {
    const a = rand() * Math.PI * 2;
    const dist = irisR * (0.4 + rand() * 0.42);
    ctx.save();
    ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
    ctx.rotate(a);
    ctx.fillStyle = `rgba(${clampByte(ir * 0.12)},${clampByte(ig * 0.1)},${clampByte(ib * 0.12)},${0.24 + rand() * 0.26})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, irisR * (0.045 + rand() * 0.085), irisR * (0.014 + rand() * 0.022), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 1,350+ razor-sharp luminous radial trabeculae stroma fibers
  const fiberCount = Math.round(1050 + humanAmt * 380);
  for (let i = 0; i < fiberCount; i++) {
    const a = (i / fiberCount) * Math.PI * 2 + (rand() - 0.5) * 0.008;
    const bright = rand() > 0.38;
    const warmGold = rand() > 0.78;
    ctx.strokeStyle = bright
      ? warmGold
        ? `rgba(${clampByte(ir + 122)},${clampByte(ig + 92)},${clampByte(ib + 46)},${0.24 + rand() * 0.3})`
        : `rgba(${clampByte(ir + 96)},${clampByte(ig + 82)},${clampByte(ib + 64)},${0.2 + rand() * 0.28})`
      : `rgba(${clampByte(ir * 0.14)},${clampByte(ig * 0.12)},${clampByte(ib * 0.15)},${0.22 + rand() * 0.24})`;
    ctx.lineWidth = 1.0 + rand() * 2.1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * irisR * 0.33, Math.sin(a) * irisR * 0.33);
    ctx.quadraticCurveTo(
      Math.cos(a + (rand() - 0.5) * 0.03) * irisR * 0.62,
      Math.sin(a + (rand() - 0.5) * 0.03) * irisR * 0.62,
      Math.cos(a + (rand() - 0.5) * 0.018) * irisR * (0.88 + rand() * 0.1),
      Math.sin(a + (rand() - 0.5) * 0.018) * irisR * (0.88 + rand() * 0.1)
    );
    ctx.stroke();
  }

  // Concentric contraction furrows around outer iris rim
  for (let fi = 0; fi < 4; fi++) {
    const fr = irisR * (0.64 + fi * 0.075);
    ctx.strokeStyle = `rgba(${clampByte(ir * 0.12)},${clampByte(ig * 0.1)},${clampByte(ib * 0.12)},0.16)`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, fr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm inner golden-amber collarette ring hugging the pupil
  const collGrad = ctx.createRadialGradient(0, 0, irisR * 0.35, 0, 0, irisR * 0.54);
  collGrad.addColorStop(0, 'rgba(0,0,0,0)');
  collGrad.addColorStop(0.48, `rgba(${clampByte(ir * 1.6 + 68)},${clampByte(ig * 1.34 + 42)},${clampByte(ib * 0.82 + 12)},${0.36 + humanAmt * 0.12})`);
  collGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = collGrad;
  ctx.beginPath();
  ctx.arc(0, 0, irisR * 0.54, 0, Math.PI * 2);
  ctx.fill();

  // Subtle anterior-chamber caustic bounce glow in lower iris hemisphere
  const bounceGlow = ctx.createRadialGradient(0, irisR * 0.5, 8, 0, irisR * 0.45, irisR * 0.52);
  bounceGlow.addColorStop(0, `rgba(${clampByte(ir * 1.7 + 52)},${clampByte(ig * 1.6 + 44)},${clampByte(ib * 1.4 + 34)},${0.34 - humanAmt * 0.12})`);
  bounceGlow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bounceGlow;
  ctx.beginPath();
  ctx.arc(0, 0, irisR * 0.94, 0, Math.PI * 2);
  ctx.fill();

  // Crisp feathered deep-black human pupil (no harsh aliased disc edge)
  const pupilR = irisR * (0.42 - humanAmt * 0.08);
  const pupilGrad = ctx.createRadialGradient(0, 0, pupilR * 0.84, 0, 0, pupilR * 1.06);
  pupilGrad.addColorStop(0, '#010204');
  pupilGrad.addColorStop(0.82, '#020306');
  pupilGrad.addColorStop(1, 'rgba(2,3,6,0)');
  ctx.fillStyle = pupilGrad;
  ctx.beginPath();
  ctx.arc(0, 0, pupilR * 1.06, 0, Math.PI * 2);
  ctx.fill();

  // Only keep tiny soft baked catchlight in stylized/balanced modes; in human mode let
  // real 3D physical cornea clearcoat + studio softbox envMap create living reflections!
  if (humanAmt < 0.85) {
    const glintAlpha = (1 - humanAmt) * 0.72;
    const glintScale = 0.72 - humanAmt * 0.42;
    ctx.save();
    ctx.translate(irisR * 0.27, -irisR * 0.26);
    ctx.rotate(-0.28);
    ctx.fillStyle = `rgba(255,255,255,${glintAlpha})`;
    ctx.beginPath();
    ctx.roundRect(
      -irisR * 0.14 * glintScale,
      -irisR * 0.11 * glintScale,
      irisR * 0.28 * glintScale,
      irisR * 0.22 * glintScale,
      irisR * 0.06 * glintScale
    );
    ctx.fill();
    ctx.restore();
  }

  // Deep upper eyelid & subtle inner corner ambient shadow so eyeball reads recessed inside socket
  const lidShadow = ctx.createLinearGradient(0, -irisR * 1.25, 0, -irisR * 0.02);
  lidShadow.addColorStop(0, `rgba(14,10,12,${0.54 + humanAmt * 0.14})`);
  lidShadow.addColorStop(1, 'rgba(14,10,12,0)');
  ctx.fillStyle = lidShadow;
  ctx.beginPath();
  ctx.arc(0, 0, irisR * 1.35, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return eyeTexCache.set(cacheKey, tex, () => tex.dispose());
}

export interface HairTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createHairStrandTextures(baseHex: string, maxAnisotropy = 8): HairTextureSet {
  const aniso = Math.max(1, Math.min(16, maxAnisotropy));
  const cacheKey = `${baseHex}|${aniso}|hr2k`;
  const cached = hairTexCache.get(cacheKey);
  if (cached) return cached;

  // Matched full 2048×2048 resolution across albedo, normal, roughness & alpha so close-ups
  // show crisp individual hair fibers with zero blurry half-res normal map mush.
  const size = 2048;
  const [rawR, rawG, rawB] = hexToRgb(baseHex);
  const r = clampByte(rawR * 0.94);
  const g = clampByte(rawG * 0.92);
  const b = clampByte(rawB * 0.89);
  const rand = seededRand(rawR * 3 + rawG * 19 + rawB * 41 + 17);

  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = `rgb(${clampByte(r * 0.44)},${clampByte(g * 0.41)},${clampByte(b * 0.39)})`;
  cCtx.fillRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#6E6E6E';
  bCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  // Matte crevice base (~0.78 roughness) so glossy strand crests stand out naturally
  rCtx.fillStyle = '#C8C8C8';
  rCtx.fillRect(0, 0, size, size);

  // 64 cohesive multi-scale hair-lock bundles (deep crevice AO + soft rounded silky crest)
  const bundleCount = 64;
  const bundleWaves: number[] = [];
  const bundlePhases: number[] = [];
  const bundleWidths: number[] = [];
  let cursorX = 0;
  for (let bi = 0; bi < bundleCount; bi++) {
    const bw = (size / bundleCount) * (0.76 + rand() * 0.48);
    bundleWidths.push(bw);
    bundleWaves.push((rand() - 0.5) * 34);
    bundlePhases.push(rand() * Math.PI * 2);

    const bx = cursorX;
    cursorX += bw;

    const bg = cCtx.createLinearGradient(bx, 0, bx + bw, 0);
    bg.addColorStop(0, 'rgba(0,0,0,0.42)');
    bg.addColorStop(0.22, 'rgba(0,0,0,0.08)');
    bg.addColorStop(0.5, 'rgba(255,238,214,0.12)');
    bg.addColorStop(0.78, 'rgba(0,0,0,0.09)');
    bg.addColorStop(1, 'rgba(0,0,0,0.42)');
    cCtx.fillStyle = bg;
    cCtx.fillRect(bx, 0, bw + 1, size);

    const ng = bCtx.createLinearGradient(bx, 0, bx + bw, 0);
    ng.addColorStop(0, '#3C3C3C');
    ng.addColorStop(0.26, '#848484');
    ng.addColorStop(0.5, '#C4C4C4');
    ng.addColorStop(0.74, '#848484');
    ng.addColorStop(1, '#3C3C3C');
    bCtx.fillStyle = ng;
    bCtx.fillRect(bx, 0, bw + 1, size);

    const rg = rCtx.createLinearGradient(bx, 0, bx + bw, 0);
    rg.addColorStop(0, '#DFDFDF');
    rg.addColorStop(0.5, '#9C9C9C');
    rg.addColorStop(1, '#DFDFDF');
    rCtx.fillStyle = rg;
    rCtx.fillRect(bx, 0, bw + 1, size);
  }

  // Precompute cumulative bundle start offsets
  const bundleStarts: number[] = [];
  let acc = 0;
  for (let bi = 0; bi < bundleCount; bi++) {
    bundleStarts.push(acc);
    acc += bundleWidths[bi];
  }
  const scaleX = size / acc;

  // 42,000 crisp individual micro-strands aligned smoothly to their parent hair lock
  const strandCount = 42000;
  for (let i = 0; i < strandCount; i++) {
    const bIdx = Math.floor(rand() * bundleCount);
    const bx = bundleStarts[bIdx] * scaleX;
    const bw = bundleWidths[bIdx] * scaleX;
    const localU = rand();
    const x = bx + localU * bw;

    const ridge = Math.sin(localU * Math.PI);
    const isFineHighlight = ridge > 0.42 && rand() > 0.8;
    const isMidSheen = !isFineHighlight && ridge > 0.3 && rand() > 0.52;
    const isDeepShadow = !isFineHighlight && !isMidSheen && (ridge < 0.28 || rand() > 0.55);

    const shift = isFineHighlight
      ? 42 + rand() * 44
      : isMidSheen
        ? 14 + rand() * 20
        : isDeepShadow
          ? -28 - rand() * 28
          : (rand() - 0.5) * 18;

    const waveAmp = bundleWaves[bIdx];
    const phase = bundlePhases[bIdx];
    const cp1 = waveAmp * 0.82 + Math.sin(phase) * 10 + (rand() - 0.5) * 8;
    const cp2 = -waveAmp * 0.52 + Math.cos(phase) * 11 + (rand() - 0.5) * 9;
    const endDrift = waveAmp * 0.22 + (rand() - 0.5) * 12;

    // Slight natural warm melanin sheen on sunlit highlights, richer cool undertones in shadows
    const hr = isFineHighlight ? r + shift * 1.14 : isMidSheen ? r + shift * 1.05 : r + shift;
    const hg = isFineHighlight ? g + shift * 0.96 : isMidSheen ? g + shift * 0.97 : g + shift * 0.95;
    const hb = isFineHighlight ? b + shift * 0.7 : b + shift * 0.88;

    cCtx.strokeStyle = `rgba(${clampByte(hr)},${clampByte(hg)},${clampByte(hb)},${0.56 + rand() * 0.38})`;
    cCtx.lineWidth = isFineHighlight ? 0.65 + rand() * 0.85 : 0.85 + rand() * 1.35;
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.bezierCurveTo(x + cp1, size * 0.33, x + cp2, size * 0.67, x + endDrift, size);
    cCtx.stroke();

    // Matched high-res height & roughness grooves for every major fiber cluster
    if (i < 24000) {
      const bv = isDeepShadow
        ? clampByte(66 + rand() * 34)
        : isFineHighlight
          ? clampByte(192 + rand() * 44)
          : clampByte(126 + shift * 1.3);
      bCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.68)`;
      bCtx.lineWidth = 0.75 + rand() * 1.25;
      bCtx.beginPath();
      bCtx.moveTo(x, 0);
      bCtx.bezierCurveTo(x + cp1, size * 0.33, x + cp2, size * 0.67, x + endDrift, size);
      bCtx.stroke();

      const rv = isFineHighlight
        ? clampByte(106 + rand() * 28)
        : isDeepShadow
          ? clampByte(224 + rand() * 26)
          : clampByte(154 + rand() * 30);
      rCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.62)`;
      rCtx.lineWidth = 0.8 + rand() * 1.2;
      rCtx.beginPath();
      rCtx.moveTo(x, 0);
      rCtx.bezierCurveTo(x + cp1, size * 0.33, x + cp2, size * 0.67, x + endDrift, size);
      rCtx.stroke();
    }
  }

  // Subtle sunlit micro-streaks (natural organic balayage depth, zero painted stripes)
  for (let s = 0; s < 420; s++) {
    const sx = rand() * size;
    const sw = (rand() - 0.5) * 26;
    const sunGrad = cCtx.createLinearGradient(sx, 0, sx + sw, size);
    sunGrad.addColorStop(0, 'rgba(255,232,196,0)');
    sunGrad.addColorStop(0.28, `rgba(255,236,204,${0.05 + rand() * 0.08})`);
    sunGrad.addColorStop(0.75, `rgba(255,224,182,${0.08 + rand() * 0.1})`);
    sunGrad.addColorStop(1, 'rgba(255,214,172,0)');
    cCtx.strokeStyle = sunGrad;
    cCtx.lineWidth = 0.9 + rand() * 1.5;
    cCtx.beginPath();
    cCtx.moveTo(sx, size * (0.06 + rand() * 0.12));
    cCtx.bezierCurveTo(
      sx + sw * 0.6,
      size * 0.4,
      sx - sw * 0.4,
      size * 0.72,
      sx + sw,
      size * (0.9 + rand() * 0.08)
    );
    cCtx.stroke();
  }

  // Realistic melanin root-to-tip depth gradient (richer scalp roots, soft sunlit ends)
  const bandGrad = cCtx.createLinearGradient(0, 0, 0, size);
  bandGrad.addColorStop(0, 'rgba(6,4,3,0.46)');
  bandGrad.addColorStop(0.14, 'rgba(10,7,5,0.16)');
  bandGrad.addColorStop(0.45, 'rgba(255,236,210,0.03)');
  bandGrad.addColorStop(0.84, 'rgba(255,224,188,0.1)');
  bandGrad.addColorStop(1, 'rgba(255,228,196,0.14)');
  cCtx.fillStyle = bandGrad;
  cCtx.fillRect(0, 0, size, size);

  // Full 2048×2048 salon-feathered individual-lock alpha cutout map:
  // Soft invisible root fade -> layered flowing tapered locks -> natural narrow tip splits -> fine flyaways!
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);

  // 1) Compact inner density core (smaller & softer than old flat paddle so locks define silhouette!)
  aCtx.save();
  aCtx.beginPath();
  aCtx.moveTo(size * 0.24, 0);
  aCtx.bezierCurveTo(size * 0.16, size * 0.14, size * 0.14, size * 0.36, size * 0.18, size * 0.58);
  aCtx.quadraticCurveTo(size * 0.24, size * 0.72, size * 0.5, size * 0.78);
  aCtx.quadraticCurveTo(size * 0.76, size * 0.72, size * 0.82, size * 0.58);
  aCtx.bezierCurveTo(size * 0.86, size * 0.36, size * 0.84, size * 0.14, size * 0.76, 0);
  aCtx.closePath();
  const coreGrad = aCtx.createLinearGradient(0, 0, 0, size * 0.8);
  coreGrad.addColorStop(0, 'rgba(255,255,255,0.28)');
  coreGrad.addColorStop(0.06, 'rgba(255,255,255,0.92)');
  coreGrad.addColorStop(0.56, 'rgba(255,255,255,0.94)');
  coreGrad.addColorStop(0.78, 'rgba(255,255,255,0.28)');
  coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
  aCtx.fillStyle = coreGrad;
  aCtx.fill();
  aCtx.restore();

  // 2) 38 layered flowing tapered hair-lock ribbons creating authentic separated salon silhouettes
  aCtx.lineCap = 'round';
  for (let li = 0; li < 38; li++) {
    const t = li / 37;
    const centerBias = Math.sin(t * Math.PI);
    const startX = size * (0.13 + t * 0.74) + (rand() - 0.5) * 32;
    const startY = (1 - centerBias) * size * 0.08;
    const endY = size * (0.52 + centerBias * 0.44) + (rand() - 0.5) * 140;
    const endX = size * 0.5 + (startX - size * 0.5) * (0.44 + centerBias * 0.32) + (rand() - 0.5) * 64;
    const lockW = 24 + centerBias * 38 + rand() * 24;
    const midX = (startX + endX) * 0.5 + (rand() - 0.5) * 60;
    const midY = (startY + endY) * 0.52;

    const lGrad = aCtx.createLinearGradient(startX, startY, endX, Math.min(size - 8, endY));
    lGrad.addColorStop(0, 'rgba(255,255,255,0.42)');
    lGrad.addColorStop(0.08, 'rgba(255,255,255,0.98)');
    lGrad.addColorStop(0.62, 'rgba(255,255,255,0.94)');
    lGrad.addColorStop(0.86, 'rgba(255,255,255,0.48)');
    lGrad.addColorStop(1, 'rgba(255,255,255,0)');

    // Draw broad upper lock body tapering into a crisp feathered tip
    aCtx.strokeStyle = lGrad;
    aCtx.lineWidth = lockW;
    aCtx.beginPath();
    aCtx.moveTo(startX, startY);
    aCtx.quadraticCurveTo(midX, midY, endX, Math.min(size - 8, endY));
    aCtx.stroke();

    // Inner razor-fine lock tip filament extending slightly beyond body
    aCtx.lineWidth = Math.max(4, lockW * 0.24);
    aCtx.beginPath();
    aCtx.moveTo(midX, midY);
    aCtx.quadraticCurveTo(
      endX + (rand() - 0.5) * 18,
      Math.min(size - 4, endY + 24),
      endX + (rand() - 0.5) * 26,
      Math.min(size - 2, endY + 72)
    );
    aCtx.stroke();
  }

  // 3) 340 razor-fine wispy flyaway strands flanking both outer borders & lower feathered ends
  for (let i = 0; i < 340; i++) {
    const isBottomWisp = i >= 220;
    const side = i % 2 === 0 ? 1 : -1;
    const u = isBottomWisp ? 0.22 + rand() * 0.56 : 0.5 + side * (0.28 + rand() * 0.19);
    const ax = u * size;
    const startY = isBottomWisp ? size * (0.38 + rand() * 0.24) : size * (0.02 + rand() * 0.16);
    const tipEnd = Math.min(
      size - 4,
      isBottomWisp
        ? size * (0.76 + rand() * 0.23)
        : size * (0.42 + (1 - Math.abs(u - 0.5) * 1.8) * 0.54 + rand() * 0.08)
    );
    const endX = isBottomWisp ? ax + (rand() - 0.5) * 90 : ax - side * (42 + rand() * 110);
    const aGrad = aCtx.createLinearGradient(0, startY, 0, tipEnd);
    aGrad.addColorStop(0, 'rgba(255,255,255,0.68)');
    aGrad.addColorStop(0.68, 'rgba(255,255,255,0.58)');
    aGrad.addColorStop(1, 'rgba(255,255,255,0)');
    aCtx.strokeStyle = aGrad;
    aCtx.lineWidth = 2.6 + rand() * 4.6;
    aCtx.beginPath();
    aCtx.moveTo(ax, startY);
    aCtx.quadraticCurveTo(
      (ax + endX) * 0.5 + (rand() - 0.5) * 54,
      (startY + tipEnd) * 0.54,
      endX,
      tipEnd
    );
    aCtx.stroke();
  }

  // 4) Carve crisp negative-space notches separating lower lock tips (eliminates blunt card bottoms)
  aCtx.globalCompositeOperation = 'destination-out';
  for (let gi = 0; gi < 68; gi++) {
    const gx = size * (0.14 + rand() * 0.72);
    const gy = size * (0.56 + rand() * 0.24);
    const gGrad = aCtx.createLinearGradient(gx, gy, gx, size);
    gGrad.addColorStop(0, 'rgba(0,0,0,0)');
    gGrad.addColorStop(0.28, 'rgba(0,0,0,0.82)');
    gGrad.addColorStop(1, 'rgba(0,0,0,1)');
    aCtx.strokeStyle = gGrad;
    aCtx.lineWidth = 8 + rand() * 20;
    aCtx.beginPath();
    aCtx.moveTo(gx, gy);
    aCtx.lineTo(gx + (rand() - 0.5) * 34, size);
    aCtx.stroke();
  }
  // Soften top root strip (0..45px) so cards blend seamlessly out of the textured scalp cap
  const rootFade = aCtx.createLinearGradient(0, 0, 0, 56);
  rootFade.addColorStop(0, 'rgba(0,0,0,0.72)');
  rootFade.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  rootFade.addColorStop(1, 'rgba(0,0,0,0)');
  aCtx.fillStyle = rootFade;
  aCtx.fillRect(0, 0, size, 56);
  aCtx.globalCompositeOperation = 'source-over';

  // Full 2048×2048 Sobel tangent-space normal map for razor-sharp individual strand lighting
  const normalCanvas = heightCanvasToNormalCanvas(bCanvas, 2.6, true);

  const applyHairTex = (tex: THREE.CanvasTexture, srgb: boolean, clamp = false) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = aniso;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };

  const map = applyHairTex(new THREE.CanvasTexture(cCanvas), true, false);
  const normalMap = applyHairTex(new THREE.CanvasTexture(normalCanvas), false, false);
  const roughnessMap = applyHairTex(new THREE.CanvasTexture(rCanvas), false, false);
  const alphaMap = applyHairTex(new THREE.CanvasTexture(aCanvas), false, true);

  const result: HairTextureSet = {
    map,
    normalMap,
    roughnessMap,
    bumpMap: normalMap,
    alphaMap,
    dispose: noopDispose,
  };
  return hairTexCache.set(cacheKey, result, () => {
    map.dispose();
    normalMap.dispose();
    roughnessMap.dispose();
    alphaMap.dispose();
  });
}

/**
 * Feathered radial alpha map for cheek blush warmth so smile lift never shows a hard disc edge.
 */
export function createSoftRadialBlushTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.38, 'rgba(255,255,255,0.52)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/**
 * Soft radial bokeh sprite texture for floating atmospheric movie dust/light motes.
 */
export function createBokehParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,250,240,0.95)');
  grad.addColorStop(0.35, 'rgba(255,235,210,0.45)');
  grad.addColorStop(0.75, 'rgba(220,235,255,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Volumetric-style radial backlight halo glow behind the presenter for cinematic depth.
 */
export function createHaloGlowTexture(hexColor: string): THREE.CanvasTexture {
  const size = 512;
  const [r, g, b] = hexToRgb(hexColor);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${r},${g},${b},0.65)`);
  grad.addColorStop(0.42, `rgba(${r},${g},${b},0.22)`);
  grad.addColorStop(0.75, `rgba(${r},${g},${b},0.05)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface FabricTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export type FabricPattern = 'twill' | 'knit' | 'denim' | 'leather';

/**
 * High-resolution 512×512 procedural garment & sneaker PBR texture generator
 * with albedo, roughness, and Sobel tangent-space normal map.
 */
export function createFabricWeaveTextures(
  baseHex: string,
  maxAnisotropy = 8,
  pattern: FabricPattern = 'twill',
  repeatX = 6,
  repeatY = 6
): FabricTextureSet {
  const cacheKey = `${baseHex}|${pattern}|${repeatX}x${repeatY}|${maxAnisotropy}`;
  const cached = fabricTexCache.get(cacheKey);
  if (cached) return cached;

  // 512x512 tiled 6x6 yields crisp ~3072x3072 effective weave density at 4x faster baking speed
  const size = 512;
  const [r, g, b] = hexToRgb(baseHex);
  const rand = seededRand(r * 11 + g * 23 + b * 37 + pattern.charCodeAt(0) * 17);

  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = `rgb(${r},${g},${b})`;
  cCtx.fillRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = pattern === 'leather' ? '#A4A4A4' : '#D8D8D8';
  rCtx.fillRect(0, 0, size, size);

  if (pattern === 'knit') {
    // Interlocking ribbed V-knit jersey loops with organic yarn heather breakup
    for (let x = 0; x < size; x += 8) {
      const colIdx = Math.floor(x / 8);
      const ridge = colIdx % 2 === 0;
      const baseD = ridge ? 11 : -13;
      for (let y = 0; y < size; y += 8) {
        const yarn = (rand() - 0.5) * 7;
        const d = baseD + yarn;
        cCtx.fillStyle = `rgb(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d)})`;
        cCtx.fillRect(x, y, 6, 7);

        // Delicate V-chevron loop inside raised knit wales
        if (ridge) {
          cCtx.strokeStyle = `rgba(${clampByte(r + 22)},${clampByte(g + 22)},${clampByte(b + 22)},0.38)`;
          cCtx.lineWidth = 1.2;
          cCtx.beginPath();
          cCtx.moveTo(x + 1, y + 1);
          cCtx.lineTo(x + 3, y + 6);
          cCtx.lineTo(x + 5, y + 1);
          cCtx.stroke();
        } else {
          cCtx.fillStyle = `rgba(0,0,0,0.08)`;
          cCtx.fillRect(x + 1, y, 4, 8);
        }

        const bv = clampByte((ridge ? 186 : 74) + (rand() - 0.5) * 16);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x, y, 6, 7);
        const rv = clampByte((ridge ? 212 : 244) + (rand() - 0.5) * 10);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, 6, 7);
      }
    }
    // Horizontal cross-stitch tension line for tactile cuff feel
    for (let y = 0; y < size; y += 8) {
      bCtx.fillStyle = 'rgba(72,72,72,0.34)';
      bCtx.fillRect(0, y, size, 1.5);
    }
  } else if (pattern === 'denim') {
    // Authentic 3x1 diagonal right-hand cotton denim twill with ecru weft peeks & slub fade
    for (let y = 0; y < size; y += 3) {
      for (let x = 0; x < size; x += 3) {
        const phase = Math.floor((x + y) / 3) % 4;
        const isWarp = phase !== 0;
        const slub = (rand() - 0.5) * 10;
        if (isWarp) {
          const d = (phase === 2 ? 12 : 3) + slub;
          cCtx.fillStyle = `rgb(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d * 1.15)})`;
        } else {
          // Pale cotton weft showing subtly in diagonal valleys
          cCtx.fillStyle = `rgb(${clampByte(r * 0.84 + 34 + slub)},${clampByte(g * 0.84 + 32 + slub)},${clampByte(b * 0.84 + 36 + slub)})`;
        }
        cCtx.fillRect(x, y, 3, 3);
        const bv = clampByte((isWarp ? (phase === 2 ? 182 : 148) : 78) + (rand() - 0.5) * 18);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x, y, 3, 3);
        const rv = clampByte((isWarp ? 208 : 238) + (rand() - 0.5) * 14);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, 3, 3);
      }
    }
    // Natural ring-spun warp & weft slub threads
    for (let i = 0; i < 650; i++) {
      const sy = Math.floor(rand() * size);
      const sx = Math.floor(rand() * size);
      const horiz = rand() > 0.35;
      const len = 10 + rand() * 38;
      cCtx.fillStyle = `rgba(255,255,255,${0.035 + rand() * 0.05})`;
      if (horiz) cCtx.fillRect(sx, sy, len, 1);
      else cCtx.fillRect(sx, sy, 1, len * 0.7);
    }
  } else if (pattern === 'leather') {
    // Organic pebbled full-grain sneaker/belt leather (irregular micro-pebbles + fine creases, zero polka dots)
    for (let i = 0; i < 7200; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rx = 1.4 + rand() * 2.6;
      const ry = rx * (0.55 + rand() * 0.65);
      const ang = rand() * Math.PI;
      const lift = rand() > 0.42 ? 9 : -12;

      cCtx.save();
      cCtx.translate(px, py);
      cCtx.rotate(ang);
      cCtx.fillStyle = `rgba(${clampByte(r + lift)},${clampByte(g + lift)},${clampByte(b + lift)},0.22)`;
      cCtx.beginPath();
      cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();

      bCtx.save();
      bCtx.translate(px, py);
      bCtx.rotate(ang);
      const bv = clampByte(128 + (lift > 0 ? 44 : -42));
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.46)`;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();

      // Satin-matte leather roughness calibrated to 0.54..0.74 range
      const rv = clampByte(162 + (rand() - 0.5) * 44);
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.34)`;
      rCtx.fillRect(px - rx * 0.5, py - ry * 0.5, rx, ry);
    }
    // Delicate natural hide micro-creases
    cCtx.strokeStyle = `rgba(${clampByte(r - 24)},${clampByte(g - 24)},${clampByte(b - 24)},0.16)`;
    bCtx.strokeStyle = 'rgba(72,72,72,0.34)';
    cCtx.lineWidth = 0.85;
    bCtx.lineWidth = 0.9;
    for (let ci = 0; ci < 95; ci++) {
      const x0 = rand() * size;
      const y0 = rand() * size;
      const len = 18 + rand() * 44;
      const a = rand() * Math.PI * 2;
      const x1 = x0 + Math.cos(a) * len;
      const y1 = y0 + Math.sin(a) * len;
      const cx = (x0 + x1) * 0.5 + (rand() - 0.5) * 14;
      const cy = (y0 + y1) * 0.5 + (rand() - 0.5) * 14;
      cCtx.beginPath();
      cCtx.moveTo(x0, y0);
      cCtx.quadraticCurveTo(cx, cy, x1, y1);
      cCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(x0, y0);
      bCtx.quadraticCurveTo(cx, cy, x1, y1);
      bCtx.stroke();
    }
  } else {
    // Brushed 2x2 diagonal French-terry / twill hoodie fleece with organic heather cotton grain
    for (let y = 0; y < size; y += 3) {
      for (let x = 0; x < size; x += 3) {
        const phase = Math.floor((x + y) / 3) % 4;
        const diag = phase < 2;
        const d = (diag ? 9 : -8) + (rand() - 0.5) * 8;
        cCtx.fillStyle = `rgb(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d)})`;
        cCtx.fillRect(x, y, 3, 3);

        const bv = clampByte((diag ? 168 : 92) + (rand() - 0.5) * 20);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x, y, 3, 3);

        const rv = clampByte((diag ? 204 : 234) + (rand() - 0.5) * 14);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, 3, 3);
      }
    }
    // Soft organic cotton heather micro-fuzz & slub specks
    for (let i = 0; i < 2600; i++) {
      const fx = rand() * size;
      const fy = rand() * size;
      const light = rand() > 0.5;
      cCtx.fillStyle = light
        ? `rgba(${clampByte(r + 26)},${clampByte(g + 26)},${clampByte(b + 26)},0.16)`
        : `rgba(${clampByte(r - 24)},${clampByte(g - 24)},${clampByte(b - 24)},0.16)`;
      cCtx.fillRect(fx, fy, rand() > 0.5 ? 2 : 1, 1);
    }
  }

  // Soft tileable macro cloth tension ripples so garments read draped instead of flat wallpaper
  if (pattern !== 'leather') {
    cCtx.save();
    bCtx.save();
    for (let ri = 0; ri < 14; ri++) {
      const yPos = (ri / 14) * size;
      const dark = ri % 2 === 0;
      const rg = cCtx.createLinearGradient(0, yPos - 26, 0, yPos + 26);
      rg.addColorStop(0, 'rgba(0,0,0,0)');
      rg.addColorStop(0.5, dark ? 'rgba(0,0,0,0.032)' : 'rgba(255,255,255,0.025)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      cCtx.fillStyle = rg;
      cCtx.fillRect(0, yPos - 26, size, 52);

      const bg = bCtx.createLinearGradient(0, yPos - 26, 0, yPos + 26);
      bg.addColorStop(0, 'rgba(128,128,128,0)');
      bg.addColorStop(0.5, dark ? 'rgba(92,92,92,0.22)' : 'rgba(164,164,164,0.2)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = bg;
      bCtx.fillRect(0, yPos - 26, size, 52);
    }
    cCtx.restore();
    bCtx.restore();
  }

  const normalCanvas = heightCanvasToNormalCanvas(
    bCanvas,
    pattern === 'denim' ? 1.85 : pattern === 'knit' ? 2.0 : pattern === 'leather' ? 1.4 : 1.65,
    true
  );

  const applyFabricTex = (tex: THREE.CanvasTexture, srgb: boolean) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };

  const map = applyFabricTex(new THREE.CanvasTexture(cCanvas), true);
  const normalMap = applyFabricTex(new THREE.CanvasTexture(normalCanvas), false);
  const roughnessMap = applyFabricTex(new THREE.CanvasTexture(rCanvas), false);

  const result: FabricTextureSet = {
    map,
    normalMap,
    roughnessMap,
    bumpMap: normalMap,
    dispose: noopDispose,
  };
  return fabricTexCache.set(cacheKey, result, () => {
    map.dispose();
    normalMap.dispose();
    roughnessMap.dispose();
  });
}

export interface TeethTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution 1024×256 procedural dental enamel + gingival gumline PBR textures
 * with individual sculpted tooth crowns, subtle embrasure shadows, and translucent incisal tint.
 */
export function createTeethTextures(maxAnisotropy = 8): TeethTextureSet {
  const cacheKey = `teeth|${maxAnisotropy}`;
  const cached = teethTexCache.get(cacheKey);
  if (cached) return cached;

  const w = 1024;
  const h = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = w;
  hCanvas.height = h;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  // Soft healthy coral-pink gumline backing
  cCtx.fillStyle = '#B86A6E';
  cCtx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#525252';
  hCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#6A6A6A';
  rCtx.fillRect(0, 0, w, h);

  // 10 visible anterior crowns across the arc (premolars -> canines -> laterals -> centrals)
  const widths = [82, 86, 94, 96, 154, 154, 96, 94, 86, 82];
  let cursorX = 0;
  widths.forEach((tw, idx) => {
    const pad = 6;
    const tx = cursorX + pad;
    const cw = tw - pad * 2;
    const isCentral = idx === 4 || idx === 5;
    const isCanine = idx === 2 || idx === 7;
    const crownTop = isCentral ? h * 0.16 : isCanine ? h * 0.18 : h * 0.22;
    const crownBot = h;
    const ch = crownBot - crownTop;

    // Enamel color gradient: warm cervical ivory near gum -> luminous white mid -> subtle translucent cool incisal edge
    const tGrad = cCtx.createLinearGradient(0, crownTop, 0, crownBot);
    tGrad.addColorStop(0, '#D4CBB8');
    tGrad.addColorStop(0.22, '#EEE8DC');
    tGrad.addColorStop(0.75, '#F4F1EB');
    tGrad.addColorStop(1, '#DCE2E8');

    const roundTop = cw * 0.34;
    cCtx.save();
    cCtx.beginPath();
    cCtx.roundRect(tx, crownTop, cw, ch + 8, [roundTop, roundTop, 10, 10]);
    cCtx.fillStyle = tGrad;
    cCtx.fill();
    // Subtle dark interproximal contact shadow separating adjacent crowns
    cCtx.strokeStyle = 'rgba(72,46,44,0.42)';
    cCtx.lineWidth = 6;
    cCtx.stroke();
    cCtx.restore();

    // Rounded labial crown bulge heightfield for real Sobel specular highlight on every tooth
    const bGrad = hCtx.createLinearGradient(tx, 0, tx + cw, 0);
    bGrad.addColorStop(0, '#444444');
    bGrad.addColorStop(0.22, '#D8D8D8');
    bGrad.addColorStop(0.5, '#FFFFFF');
    bGrad.addColorStop(0.78, '#D8D8D8');
    bGrad.addColorStop(1, '#444444');
    hCtx.beginPath();
    hCtx.roundRect(tx, crownTop, cw, ch + 8, [roundTop, roundTop, 10, 10]);
    hCtx.fillStyle = bGrad;
    hCtx.fill();

    // Glossy enamel roughness (~0.18) vs slightly satin gumline
    rCtx.beginPath();
    rCtx.roundRect(tx, crownTop, cw, ch + 8, [roundTop, roundTop, 10, 10]);
    rCtx.fillStyle = '#323232';
    rCtx.fill();

    cursorX += tw;
  });

  // Soft upper gumline blend shadow
  const gumGrad = cCtx.createLinearGradient(0, 0, 0, h * 0.3);
  gumGrad.addColorStop(0, 'rgba(92,38,44,0.58)');
  gumGrad.addColorStop(0.55, 'rgba(156,74,80,0.34)');
  gumGrad.addColorStop(1, 'rgba(156,74,80,0)');
  cCtx.fillStyle = gumGrad;
  cCtx.fillRect(0, 0, w, h * 0.32);

  const normalCanvas = heightCanvasToNormalCanvas(hCanvas, 2.2, false);

  const applyTex = (tex: THREE.CanvasTexture, srgb: boolean) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };

  const map = applyTex(new THREE.CanvasTexture(cCanvas), true);
  const normalMap = applyTex(new THREE.CanvasTexture(normalCanvas), false);
  const roughnessMap = applyTex(new THREE.CanvasTexture(rCanvas), false);

  const result: TeethTextureSet = { map, normalMap, roughnessMap, dispose: noopDispose };
  return teethTexCache.set(cacheKey, result, () => {
    map.dispose();
    normalMap.dispose();
    roughnessMap.dispose();
  });
}

export interface TongueTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates a natural wet 512×512 rosy-pink tongue PBR texture with subtle midline groove & micro-papillae.
 */
export function createTongueTexture(maxAnisotropy = 8): TongueTextureSet {
  const cacheKey = `tongue|${maxAnisotropy}`;
  const cached = tongueTexCache.get(cacheKey);
  if (cached) return cached;

  const size = 512;
  const rand = seededRand(8123);
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const grad = cCtx.createRadialGradient(size * 0.5, size * 0.45, 24, size * 0.5, size * 0.5, size * 0.55);
  grad.addColorStop(0, '#D46D74');
  grad.addColorStop(0.6, '#BE565E');
  grad.addColorStop(1, '#82323A');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // Subtle midline longitudinal groove
  const midGrad = cCtx.createLinearGradient(size * 0.44, 0, size * 0.56, 0);
  midGrad.addColorStop(0, 'rgba(90,26,32,0)');
  midGrad.addColorStop(0.5, 'rgba(90,26,32,0.34)');
  midGrad.addColorStop(1, 'rgba(90,26,32,0)');
  cCtx.fillStyle = midGrad;
  cCtx.fillRect(size * 0.42, size * 0.1, size * 0.16, size * 0.78);

  const midH = hCtx.createLinearGradient(size * 0.45, 0, size * 0.55, 0);
  midH.addColorStop(0, 'rgba(128,128,128,0)');
  midH.addColorStop(0.5, 'rgba(64,64,64,0.85)');
  midH.addColorStop(1, 'rgba(128,128,128,0)');
  hCtx.fillStyle = midH;
  hCtx.fillRect(size * 0.44, size * 0.1, size * 0.12, size * 0.78);

  // Delicate velvety taste-bud papillae micro-relief
  for (let i = 0; i < 6500; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const bright = rand() > 0.48;
    cCtx.fillStyle = bright ? 'rgba(242,160,164,0.16)' : 'rgba(116,42,50,0.16)';
    cCtx.fillRect(px, py, 2, 2);
    const hv = bright ? 156 : 102;
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(px, py, 2, 2);
  }

  const normalCanvas = heightCanvasToNormalCanvas(hCanvas, 1.35, false);

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = maxAnisotropy;

  const result: TongueTextureSet = { map, normalMap, dispose: noopDispose };
  return tongueTexCache.set(cacheKey, result, () => {
    map.dispose();
    normalMap.dispose();
  });
}
