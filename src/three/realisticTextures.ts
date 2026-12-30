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
  personaId: 'nova' | 'kai' | 'mina' | 'rex' = 'nova',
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
  const personaSalt = personaId === 'nova' ? 11 : personaId === 'kai' ? 37 : personaId === 'mina' ? 73 : 109;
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
  // Natural blood-flow circulation (subtle & lifelike in human mode, warmer peach in stylized)
  const rawBlush = personaId === 'mina' ? 0.34 : personaId === 'nova' ? 0.25 : 0.2;
  const blushBoost = rawBlush * (1 - humanAmt * 0.55);
  drawZone(s * 0.444, s * 0.538, s * 0.056, s * 0.058, blushBoost, 54, -22, -26);
  drawZone(s * 0.556, s * 0.538, s * 0.056, s * 0.058, blushBoost, 54, -22, -26);
  drawZone(s * 0.5, s * 0.526, s * 0.036, s * 0.024, blushBoost * 0.65, 50, -16, -20);
  drawZone(s * 0.5, s * 0.534, s * 0.019, s * 0.019, 0.24 - humanAmt * 0.12, 46, -16, -20);
  drawZone(s * 0.365, s * 0.51, s * 0.03, s * 0.056, 0.18 + humanAmt * 0.12, 48, -14, -18);
  drawZone(s * 0.635, s * 0.51, s * 0.03, s * 0.056, 0.18 + humanAmt * 0.12, 48, -14, -18);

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

  // Soft warm upper-eyelid crease & delicate under-eye depth
  drawZone(s * 0.456, s * 0.452, s * 0.026, s * 0.028, 0.22 + humanAmt * 0.14, -26, -30, -26);
  drawZone(s * 0.544, s * 0.452, s * 0.026, s * 0.028, 0.22 + humanAmt * 0.14, -26, -30, -26);
  drawZone(s * 0.456, s * 0.492, s * 0.022, s * 0.012, 0.1 + humanAmt * 0.09, -22, -24, -18);
  drawZone(s * 0.544, s * 0.492, s * 0.022, s * 0.012, 0.1 + humanAmt * 0.09, -22, -24, -18);
  drawZone(s * 0.5, s * 0.558, s * 0.016, s * 0.012, 0.18 + humanAmt * 0.1, -30, -28, -24);
  drawZone(s * 0.5, s * 0.654, s * 0.022, s * 0.014, 0.14 + humanAmt * 0.12, -26, -24, -20);

  // Delicate warm smile-corner dimple shading
  drawZone(s * 0.464, s * 0.635, s * 0.008, s * 0.016, 0.14 + humanAmt * 0.08, -36, -30, -26);
  drawZone(s * 0.536, s * 0.635, s * 0.008, s * 0.016, 0.14 + humanAmt * 0.08, -36, -30, -26);

  // Temple blend beneath contoured hairline cap
  const hairlineGrad = cCtx.createLinearGradient(0, s * 0.1, 0, s * 0.245);
  hairlineGrad.addColorStop(0, `rgba(${clampByte(hr * 0.9)},${clampByte(hg * 0.9)},${clampByte(hb * 0.9)},0.84)`);
  hairlineGrad.addColorStop(0.58, `rgba(${clampByte(hr)},${clampByte(hg)},${clampByte(hb)},0.22)`);
  hairlineGrad.addColorStop(1, `rgba(${clampByte(hr)},${clampByte(hg)},${clampByte(hb)},0)`);
  cCtx.fillStyle = hairlineGrad;
  cCtx.fillRect(0, 0, s, s * 0.245);

  // Painted fine eyebrow shadow + ultra-crisp individual brow hair strokes underneath 3D brows
  for (const side of [-1, 1] as const) {
    cCtx.save();
    cCtx.strokeStyle = `rgba(${clampByte(hr * 0.72)},${clampByte(hg * 0.7)},${clampByte(hb * 0.68)},${0.18 + humanAmt * 0.08})`;
    cCtx.lineWidth = s * (0.011 - humanAmt * 0.002);
    cCtx.lineCap = 'round';
    cCtx.beginPath();
    cCtx.moveTo(s * (0.5 + side * 0.02), s * 0.402);
    cCtx.quadraticCurveTo(s * (0.5 + side * 0.047), s * 0.39, s * (0.5 + side * 0.072), s * 0.407);
    cCtx.stroke();

    const strokeCount = Math.round(44 + humanAmt * 56);
    for (let bi = 0; bi < strokeCount; bi++) {
      const t = bi / (strokeCount - 1);
      const bx = s * (0.5 + side * (0.02 + t * 0.052));
      const arch = Math.sin(t * Math.PI) * 0.011;
      const by = s * (0.405 - arch + t * 0.002 + (rand() - 0.5) * 0.0042);
      const len = s * (0.004 + rand() * 0.0038);
      cCtx.strokeStyle = `rgba(${clampByte(hr * (0.48 + rand() * 0.36))},${clampByte(hg * (0.48 + rand() * 0.36))},${clampByte(hb * (0.48 + rand() * 0.36))},${0.24 + humanAmt * 0.24})`;
      cCtx.lineWidth = (0.75 + rand() * 1.1) * (s / 1024);
      cCtx.beginPath();
      cCtx.moveTo(bx, by);
      cCtx.lineTo(bx + side * len * 0.58, by - len * (0.68 - t * 0.58));
      cCtx.stroke();
    }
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
    const amp = inTZone ? 28 + humanAmt * 26 : 14 + humanAmt * 10;
    const val = clampByte(128 - (rand() * 0.65 + 0.15) * amp);
    hCtx.fillStyle = `rgb(${val},${val},${val})`;
    const pSize = inTZone && humanAmt > 0.4 && rand() > 0.58 ? 2 : 1.25;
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

  // Groomed 5 o'clock shadow stubble follicles for masculine hosts (in albedo + height!)
  if (hasStubble) {
    drawZone(size * 0.5, size * 0.705, size * 0.068, size * 0.095, 0.26, -48, -44, -38);
    drawZone(size * 0.5, size * 0.605, size * 0.032, size * 0.014, 0.2, -44, -40, -34);
    drawZone(size * 0.432, size * 0.642, size * 0.025, size * 0.075, 0.19, -44, -40, -34);
    drawZone(size * 0.568, size * 0.642, size * 0.025, size * 0.075, 0.19, -44, -40, -34);

    for (let i = 0; i < 11000; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand());
      const dx = Math.cos(ang) * rad * 0.066;
      const dy = Math.sin(ang) * rad * 0.09;
      const x = (0.5 + dx) * s;
      const y = (0.695 + dy) * s;
      if (Math.abs(dx) < 0.028 && dy > -0.075 && dy < -0.045) continue;
      const fade = Math.max(0, 1 - rad * 1.04);
      cCtx.fillStyle = `rgba(24,16,14,${fade * (0.06 + rand() * 0.08)})`;
      cCtx.fillRect(x, y, 1.5, rand() > 0.6 ? 3 : 2);

      const fv = clampByte(128 + fade * 52);
      hCtx.fillStyle = `rgb(${fv},${fv},${fv})`;
      hCtx.fillRect((0.5 + dx) * size, (0.695 + dy) * size, 1, 2);
    }
  }

  // 1024×1024 calibrated roughness map (velvety matte jaw/neck ~0.72, satin human T-zone sheen ~0.32)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = humanAmt > 0 ? '#C2C2C2' : '#B6B6B6';
  rCtx.fillRect(0, 0, size, size);

  const glossZone = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    rCtx.save();
    rCtx.translate(cx, cy);
    rCtx.scale(rx, ry);
    const gr = rCtx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    gr.addColorStop(0, `rgba(68,68,68,${alpha})`);
    gr.addColorStop(1, 'rgba(182,182,182,0)');
    rCtx.fillStyle = gr;
    rCtx.beginPath();
    rCtx.arc(0, 0, 1, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  };
  glossZone(size * 0.5, size * 0.355, size * 0.08, size * 0.1, 0.56);
  glossZone(size * 0.5, size * 0.5, size * 0.024, size * 0.06, 0.78);
  glossZone(size * 0.438, size * 0.515, size * 0.042, size * 0.048, 0.46);
  glossZone(size * 0.562, size * 0.515, size * 0.042, size * 0.048, 0.46);
  glossZone(size * 0.5, size * 0.655, size * 0.032, size * 0.038, 0.48);

  // Subtle high-frequency pore roughness breakup so specular highlights sparkle organically
  const rBreakup = humanAmt > 0 ? 30000 : 18000;
  for (let i = 0; i < rBreakup; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = clampByte(154 + (rand() - 0.5) * 74);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.18)`;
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
  drawAo(size * 0.456, size * 0.465, size * 0.032, size * 0.038, 0.34 * aoBoost);
  drawAo(size * 0.544, size * 0.465, size * 0.032, size * 0.038, 0.34 * aoBoost);
  drawAo(size * 0.5, size * 0.556, size * 0.022, size * 0.018, 0.36 * aoBoost);
  drawAo(size * 0.5, size * 0.656, size * 0.026, size * 0.016, 0.24 * aoBoost);
  drawAo(size * 0.462, size * 0.635, size * 0.012, size * 0.018, 0.22 * aoBoost);
  drawAo(size * 0.538, size * 0.635, size * 0.012, size * 0.018, 0.22 * aoBoost);
  drawAo(size * 0.5, size * 0.79, size * 0.14, size * 0.08, 0.32 * aoBoost);
  const aoHairGrad = aoCtx.createLinearGradient(0, 0, 0, size * 0.26);
  aoHairGrad.addColorStop(0, `rgba(0,0,0,${0.48 * aoBoost})`);
  aoHairGrad.addColorStop(1, 'rgba(0,0,0,0)');
  aoCtx.fillStyle = aoHairGrad;
  aoCtx.fillRect(0, 0, size, size * 0.26);

  const normalCanvas = heightCanvasToNormalCanvas(
    heightCanvas,
    (hasStubble ? 1.75 : 1.35) + humanAmt * 0.85,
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
  ctx.fillStyle = humanAmt > 0.5 ? '#E6DFD6' : '#F3F0EB';
  ctx.fillRect(0, 0, size, size);

  const sclGrad = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.44);
  sclGrad.addColorStop(0, 'rgba(255,253,249,0.22)');
  sclGrad.addColorStop(0.55, 'rgba(218,198,190,0.24)');
  sclGrad.addColorStop(1, 'rgba(156,118,112,0.52)');
  ctx.fillStyle = sclGrad;
  ctx.fillRect(0, 0, size, size);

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

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.5, 1.0);

  const irisR = size * (0.252 - humanAmt * 0.05);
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
  const cacheKey = `${baseHex}|${maxAnisotropy}`;
  const cached = hairTexCache.get(cacheKey);
  if (cached) return cached;

  const w = 2048;
  const h = 1024;
  const normW = 1024;
  const normH = 512;
  const [rawR, rawG, rawB] = hexToRgb(baseHex);
  const r = clampByte(rawR * 0.9);
  const g = clampByte(rawG * 0.88);
  const b = clampByte(rawB * 0.85);
  const rand = seededRand(rawR * 3 + rawG * 19 + rawB * 41);

  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = `rgb(${clampByte(r * 0.52)},${clampByte(g * 0.5)},${clampByte(b * 0.48)})`;
  cCtx.fillRect(0, 0, w, h);

  // Realistic melanin root-to-tip depth gradient (no flat painted stripe — shader handles sheen)
  const bandGrad = cCtx.createLinearGradient(0, 0, 0, h);
  bandGrad.addColorStop(0, 'rgba(8,5,4,0.68)');
  bandGrad.addColorStop(0.18, 'rgba(14,8,6,0.22)');
  bandGrad.addColorStop(0.55, 'rgba(255,228,192,0.06)');
  bandGrad.addColorStop(0.86, 'rgba(255,214,168,0.12)');
  bandGrad.addColorStop(1, 'rgba(255,224,186,0.18)');
  cCtx.fillStyle = bandGrad;
  cCtx.fillRect(0, 0, w, h);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = normW;
  bCanvas.height = normH;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#585858';
  bCtx.fillRect(0, 0, normW, normH);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = normW;
  rCanvas.height = normH;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#828282';
  rCtx.fillRect(0, 0, normW, normH);

  // Feathered strand alpha cutout map for realistic wispy hair cards & tapered tips
  const aCanvas = document.createElement('canvas');
  aCanvas.width = 1024;
  aCanvas.height = 1024;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, 1024, 1024);

  // 34,000 ultra-fine multi-tone human hair fibers on 2048x1024 albedo for silky close-up strands
  for (let i = 0; i < 34000; i++) {
    const x = rand() * w;
    const isHighlight = rand() > 0.81;
    const isWarmTip = rand() > 0.7;
    const isDeepShadow = !isHighlight && rand() > 0.54;
    const shift = isHighlight
      ? 52 + rand() * 58
      : isDeepShadow
        ? -44 - rand() * 36
        : (rand() - 0.5) * 42;
    const cp1 = (rand() - 0.5) * 44;
    const cp2 = (rand() - 0.5) * 52;
    const endDrift = (rand() - 0.5) * 30;

    const hr = isHighlight ? r + shift * 1.18 : isWarmTip ? r + shift * 1.06 : r + shift;
    const hg = isHighlight ? g + shift * 0.94 : isWarmTip ? g + shift * 0.94 : g + shift * 0.94;
    const hb = isHighlight ? b + shift * 0.58 : b + shift * 0.86;
    cCtx.strokeStyle = `rgba(${clampByte(hr)},${clampByte(hg)},${clampByte(hb)},${0.42 + rand() * 0.48})`;
    cCtx.lineWidth = isHighlight ? 0.75 + rand() * 1.35 : 0.95 + rand() * 2.1;
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.bezierCurveTo(x + cp1, h * 0.34, x + cp2, h * 0.68, x + endDrift, h);
    cCtx.stroke();

    if (i < 18000) {
      const nx = x * 0.5;
      const ncp1 = cp1 * 0.5;
      const ncp2 = cp2 * 0.5;
      const ndrift = endDrift * 0.5;
      const bv = isDeepShadow ? clampByte(62 + rand() * 36) : isHighlight ? clampByte(192 + rand() * 58) : clampByte(128 + shift * 2.4);
      bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.lineWidth = 0.7 + rand() * 1.2;
      bCtx.beginPath();
      bCtx.moveTo(nx, 0);
      bCtx.bezierCurveTo(nx + ncp1, normH * 0.34, nx + ncp2, normH * 0.68, nx + ndrift, normH);
      bCtx.stroke();

      const rv = isHighlight ? clampByte(52 + rand() * 26) : isDeepShadow ? clampByte(158 + rand() * 44) : clampByte(94 + rand() * 36);
      rCtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.lineWidth = 0.8 + rand() * 1.1;
      rCtx.beginPath();
      rCtx.moveTo(nx, 0);
      rCtx.bezierCurveTo(nx + ncp1, normH * 0.34, nx + ncp2, normH * 0.68, nx + ndrift, normH);
      rCtx.stroke();
    }
  }

  // 700 crisp multi-bundle tapered alpha strands with fine edge wisps & varied tip lengths
  for (let i = 0; i < 700; i++) {
    const u = rand();
    const centerBias = Math.exp(-Math.pow((u - 0.5) / 0.36, 2));
    if (rand() > centerBias * 0.9 + 0.12) continue;
    const ax = u * 1024;
    const rootFade = rand() * 14;
    const tipEnd = 1024 * (0.42 + centerBias * 0.36 + rand() * 0.28);
    const cp1x = ax + (rand() - 0.5) * 38;
    const cp2x = ax + (rand() - 0.5) * 48;
    const endX = ax + (rand() - 0.5) * 30;
    const aGrad = aCtx.createLinearGradient(0, rootFade, 0, Math.min(1024, tipEnd));
    aGrad.addColorStop(0, 'rgba(255,255,255,0.94)');
    aGrad.addColorStop(0.55, 'rgba(255,255,255,0.98)');
    aGrad.addColorStop(0.84, 'rgba(255,255,255,0.68)');
    aGrad.addColorStop(1, 'rgba(255,255,255,0)');
    aCtx.strokeStyle = aGrad;
    aCtx.lineWidth = 1.6 + rand() * 3.4 * (0.45 + centerBias * 0.65);
    aCtx.lineCap = 'round';
    aCtx.beginPath();
    aCtx.moveTo(ax, rootFade);
    aCtx.bezierCurveTo(cp1x, tipEnd * 0.33, cp2x, tipEnd * 0.68, endX, Math.min(1024, tipEnd));
    aCtx.stroke();
  }

  // Ensure crisp scalp-side anchor density on top edge of cards so roots never look sparse
  const rootAnchorGrad = aCtx.createLinearGradient(0, 0, 0, 210);
  rootAnchorGrad.addColorStop(0, 'rgba(255,255,255,0.96)');
  rootAnchorGrad.addColorStop(0.6, 'rgba(255,255,255,0.42)');
  rootAnchorGrad.addColorStop(1, 'rgba(255,255,255,0)');
  aCtx.fillStyle = rootAnchorGrad;
  aCtx.fillRect(150, 0, 724, 210);

  const normalCanvas = heightCanvasToNormalCanvas(bCanvas, 4.8, true);

  const applyHairTex = (tex: THREE.CanvasTexture, srgb: boolean, repeatX = 1, clamp = false) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.ClampToEdgeWrapping;
    tex.repeat.set(repeatX, 1);
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };

  const map = applyHairTex(new THREE.CanvasTexture(cCanvas), true, 1, false);
  const normalMap = applyHairTex(new THREE.CanvasTexture(normalCanvas), false, 1, false);
  const roughnessMap = applyHairTex(new THREE.CanvasTexture(rCanvas), false, 1, false);
  const alphaMap = applyHairTex(new THREE.CanvasTexture(aCanvas), false, 1, true);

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
  pattern: FabricPattern = 'twill'
): FabricTextureSet {
  const cacheKey = `${baseHex}|${pattern}|${maxAnisotropy}`;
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
  rCtx.fillStyle = pattern === 'leather' ? '#686868' : '#CFCFCF';
  rCtx.fillRect(0, 0, size, size);

  if (pattern === 'knit') {
    // Crisp ribbed knit jersey pattern for cuffs, crew socks, and inner tees
    for (let x = 0; x < size; x += 6) {
      const ridge = (x / 6) % 2 === 0;
      const d = ridge ? 10 : -11;
      cCtx.fillStyle = `rgb(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d)})`;
      cCtx.fillRect(x, 0, 4, size);
      const bv = ridge ? 182 : 84;
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, 0, 4, size);
      const rv = ridge ? 210 : 242;
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, 0, 4, size);
    }
    for (let y = 0; y < size; y += 8) {
      cCtx.fillStyle = 'rgba(0,0,0,0.035)';
      cCtx.fillRect(0, y, size, 2);
      bCtx.fillStyle = 'rgba(90,90,90,0.28)';
      bCtx.fillRect(0, y, size, 2);
    }
  } else if (pattern === 'denim') {
    // Fine diagonal cotton denim weave with subtle cross-slub threads
    for (let y = 0; y < size; y += 3) {
      for (let x = 0; x < size; x += 3) {
        const diag = ((x + y) / 3) % 3 === 0;
        const d = (diag ? 14 : -8) + (rand() - 0.5) * 8;
        cCtx.fillStyle = `rgb(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d * 1.15)})`;
        cCtx.fillRect(x, y, 2, 2);
        const bv = clampByte((diag ? 172 : 96) + (rand() - 0.5) * 18);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x, y, 2, 2);
        const rv = diag ? 194 : 232;
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, 2, 2);
      }
    }
    for (let i = 0; i < 420; i++) {
      const sy = Math.floor(rand() * size);
      const sx = Math.floor(rand() * size);
      const len = 10 + rand() * 34;
      cCtx.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.04})`;
      cCtx.fillRect(sx, sy, len, 1);
    }
  } else if (pattern === 'leather') {
    // Subtle pebbled sneaker leather micro-grain
    for (let i = 0; i < 6500; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rad = 1.6 + rand() * 2.4;
      const lift = rand() > 0.45 ? 10 : -12;
      cCtx.fillStyle = `rgba(${clampByte(r + lift)},${clampByte(g + lift)},${clampByte(b + lift)},0.22)`;
      cCtx.beginPath();
      cCtx.arc(px, py, rad, 0, Math.PI * 2);
      cCtx.fill();

      const bv = clampByte(128 + (lift > 0 ? 48 : -44));
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.48)`;
      bCtx.beginPath();
      bCtx.arc(px, py, rad, 0, Math.PI * 2);
      bCtx.fill();

      const rv = clampByte(96 + (rand() - 0.5) * 44);
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.3)`;
      rCtx.beginPath();
      rCtx.arc(px, py, rad, 0, Math.PI * 2);
      rCtx.fill();
    }
  } else {
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const diag = ((x + y) / 4) % 2 === 0;
        const d = (diag ? 11 : -9) + (rand() - 0.5) * 4;
        cCtx.fillStyle = `rgb(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d)})`;
        cCtx.fillRect(x, y, 3, 2);

        const bv = clampByte((diag ? 162 : 96) + (rand() - 0.5) * 12);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x, y, 3, 2);

        const rv = diag ? 196 : 228;
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, 3, 2);
      }
    }
  }

  const normalCanvas = heightCanvasToNormalCanvas(
    bCanvas,
    pattern === 'denim' ? 2.1 : pattern === 'knit' ? 2.3 : pattern === 'leather' ? 1.4 : 1.8,
    true
  );

  const applyFabricTex = (tex: THREE.CanvasTexture, srgb: boolean) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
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
