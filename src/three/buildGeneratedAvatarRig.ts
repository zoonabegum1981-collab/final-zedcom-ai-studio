import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  applyHairSheenShader,
  applySkinSubsurfaceShader,
  buildCurlLock,
  buildHairLock,
  buildHumanHairCard,
  buildSculptedTuft,
  createCartoonHairShell,
  createCartoonHeadGeometry,
  createMicroExpressionOverlays,
  sampleHeadSurfaceZ,
  type AvatarRig,
  type HumanFaceMorphVariation,
} from './buildAvatarRig';
import { attachPortraitFaceOverlay, type PortraitExpressionState } from './buildPortraitFace';
import {
  createFabricWeaveTextures,
  createHairStrandTextures,
  createLipTextures,
  createRealisticEyeTexture,
  createRealisticSkinTextures,
  createSoftRadialBlushTexture,
  createTeethTextures,
  createTongueTexture,
} from './realisticTextures';
import type {
  AvatarConfig,
  AvatarId,
  AvatarPortraitConfig,
  GeneratedAvatarBlueprint,
  GeneratedAvatarSurfaceFinish,
} from '../types/studio';

export interface GeneratedRigHandles {
  blueprint: GeneratedAvatarBlueprint;
  bodyBaseY: number;
  leftWingPivot?: THREE.Group;
  rightWingPivot?: THREE.Group;
  capePivot?: THREE.Group;
  tailPivot?: THREE.Group;
  companionPivot?: THREE.Group;
  companionBody?: THREE.Group;
  propPivot?: THREE.Group;
  haloRings: THREE.Object3D[];
  jetpackFlames: THREE.Mesh[];
  earPivots: THREE.Group[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
  baseEmissiveIntensity: number;
  leftShinPivot?: THREE.Group;
  rightShinPivot?: THREE.Group;
  hipBaseY: number;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function gauss(d: number, sigma: number): number {
  return Math.exp(-(d * d) / (2 * sigma * sigma));
}

function createProceduralSurfaceTexture(
  baseHex: string,
  finish: GeneratedAvatarSurfaceFinish,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.72);
  const light = base.clone().lerp(new THREE.Color('#FFFFFF'), 0.18);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, `#${light.getHexString()}`);
  grad.addColorStop(0.55, `#${base.getHexString()}`);
  grad.addColorStop(1, `#${dark.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (finish === 'carbon_mech') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < size; y += 16) {
      for (let x = ((y / 16) % 2) * 8; x < size; x += 16) {
        ctx.fillRect(x, y, 7, 7);
      }
    }
    ctx.strokeStyle = `${accentHex}55`;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, size - 48, size - 48);
  } else if (finish === 'brushed_metal') {
    for (let y = 0; y < size; y += 2) {
      const a = 0.03 + (Math.sin(y * 0.7) * 0.5 + 0.5) * 0.05;
      ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (finish === 'crystal') {
    for (let i = 0; i < 42; i++) {
      const cx = (i * 97) % size;
      const cy = (i * 151) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : `${accentHex}24`;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 42);
      ctx.lineTo(cx + 36, cy);
      ctx.lineTo(cx, cy + 48);
      ctx.lineTo(cx - 34, cy);
      ctx.closePath();
      ctx.fill();
    }
  } else if (finish === 'velvet_fur') {
    for (let i = 0; i < 2400; i++) {
      const x = (i * 73) % size;
      const y = (i * 139) % size;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 7) - 3), y + 9);
      ctx.stroke();
    }
  } else if (finish === 'porcelain') {
    const sheen = ctx.createRadialGradient(size * 0.35, size * 0.28, 12, size * 0.5, size * 0.5, size * 0.65);
    sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
  } else {
    for (let i = 0; i < 900; i++) {
      const x = (i * 89) % size;
      const y = (i * 197) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildCurvedSpike(
  pts: THREE.Vector3[],
  baseR: number,
  tipTaper = 0.08,
  tubular = 16,
  radial = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, tubular, baseR, radial, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const off = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, center);
    const scale =
      Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.5 + 0.1) *
      (1 - Math.pow(t, 1.25) * (1 - tipTaper));
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      off.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(scale);
      pos.setXYZ(idx, center.x + off.x, center.y + off.y, center.z + off.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function buildWingShape(kind: 'angel' | 'bat' | 'cyber'): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  if (kind === 'angel') {
    s.moveTo(0, 0);
    s.bezierCurveTo(0.18, 0.26, 0.5, 0.36, 0.68, 0.2);
    s.quadraticCurveTo(0.56, 0.08, 0.64, -0.02);
    s.quadraticCurveTo(0.46, -0.05, 0.52, -0.18);
    s.quadraticCurveTo(0.34, -0.16, 0.36, -0.32);
    s.quadraticCurveTo(0.18, -0.24, 0.08, -0.36);
    s.lineTo(0, -0.18);
    s.closePath();
  } else if (kind === 'bat') {
    s.moveTo(0, 0);
    s.lineTo(0.24, 0.28);
    s.lineTo(0.64, 0.22);
    s.quadraticCurveTo(0.46, 0.06, 0.58, -0.08);
    s.quadraticCurveTo(0.36, -0.08, 0.38, -0.26);
    s.quadraticCurveTo(0.2, -0.16, 0.14, -0.3);
    s.lineTo(0, -0.15);
    s.closePath();
  } else {
    s.moveTo(0, 0.06);
    s.lineTo(0.56, 0.28);
    s.lineTo(0.66, 0.14);
    s.lineTo(0.36, 0.0);
    s.lineTo(0.58, -0.1);
    s.lineTo(0.52, -0.2);
    s.lineTo(0.24, -0.14);
    s.lineTo(0, -0.1);
    s.closePath();
  }
  return new THREE.ExtrudeGeometry(s, {
    depth: kind === 'cyber' ? 0.024 : 0.032,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
}

function buildCapeGeometry(widthTop: number, widthBottom: number, length: number): THREE.BufferGeometry {
  const segX = 12;
  const segY = 14;
  const geo = new THREE.PlaneGeometry(widthBottom, length, segX, segY);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (length * 0.5 - y) / length;
    const widthScale = THREE.MathUtils.lerp(widthTop / widthBottom, 1.0, Math.pow(t, 0.85));
    const nx = x * widthScale;
    const curveZ = -Math.pow(t, 1.3) * 0.14 - Math.cos((x / (widthBottom * 0.5)) * 1.4) * 0.035 * t;
    pos.setXYZ(i, nx, y - length * 0.5, curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildNonHumanHeadGeometry(
  shape: GeneratedAvatarBlueprint['headStyle']['shape']
): THREE.BufferGeometry {
  if (shape === 'mech_helmet') {
    return new RoundedBoxGeometry(0.32, 0.34, 0.31, 6, 0.085);
  }
  if (shape === 'visor_bot') {
    return new RoundedBoxGeometry(0.34, 0.27, 0.27, 6, 0.09);
  }
  const geo = new THREE.SphereGeometry(0.185, 64, 48);
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (shape === 'chibi_squish') {
      x *= 1.15;
      y *= 0.94;
      z *= 1.04;
      if (y < -0.02) x *= 1.05;
    } else if (shape === 'round') {
      x *= 1.04;
      y *= 1.0;
      z *= 1.01;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  if (geo.attributes.uv) {
    geo.setAttribute('uv1', geo.attributes.uv.clone());
    if (geo.index && geo.attributes.normal) {
      geo.computeTangents();
    }
  }
  return geo;
}

/**
 * Generates a cinema-grade, anatomically sculpted, uniquely proportioned human
 * (or stylized/mech/fantasy) 3D avatar directly from a GeneratedAvatarBlueprint.
 * Reuses the studio's dual-lobe SSS dermal shader, Marschner Kajiya-Kay dual-lobe
 * hair sheen shader, 128x96 anatomical skull sculptor, alpha-feathered 2048px hair
 * cards, wet cornea eyes with lashes & tear meniscus, Cupid's bow lips, and tailored clothing.
 */
export function buildGeneratedAvatarRig(
  config: AvatarConfig,
  blueprint: GeneratedAvatarBlueprint,
  maxAnisotropy = 8
): AvatarRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const { proportions: prop, palette: pal, surface, headStyle, outfitStyle } = blueprint;
  const hScale = THREE.MathUtils.clamp(prop.heightScale || 1, 0.86, 1.14);
  const rawHeadScale = THREE.MathUtils.clamp(prop.headScale || 0.92, 0.85, 1.38);
  const shoulderW = THREE.MathUtils.clamp(prop.shoulderWidth || 1, 0.86, 1.24);
  const torsoW = THREE.MathUtils.clamp(prop.torsoWidth || 1, 0.86, 1.18);
  const limbT = THREE.MathUtils.clamp(prop.limbThickness || 1, 0.84, 1.22);
  const armLen = THREE.MathUtils.clamp(prop.armLength || 1, 0.9, 1.14);
  const legLen = THREE.MathUtils.clamp(prop.legLength || 1, 0.88, 1.14);

  const idHash = hashSeed(`${blueprint.id}|${blueprint.name}`);
  const partSign: -1 | 1 = (idHash & 1) === 0 ? 1 : -1;
  const hairVol = 0.94 + (((idHash >>> 2) % 14) / 100);
  const morphVariant = (idHash >>> 6) % 4;
  const isMechHead = headStyle.shape === 'mech_helmet' || headStyle.shape === 'visor_bot';
  const isChibi = headStyle.shape === 'chibi_squish' || blueprint.archetype === 'chibi_mascot';
  const isMetal = surface.finish === 'brushed_metal' || surface.finish === 'carbon_mech';
  const isCrystal = surface.finish === 'crystal';
  const isPorcelain = surface.finish === 'porcelain';
  const isRealisticHuman =
    !isMechHead &&
    !isMetal &&
    !isCrystal &&
    !isPorcelain &&
    (surface.finish === 'organic_skin' || blueprint.archetype === 'humanoid');

  const isGirl =
    headStyle.hairStyle === 'long_flow' ||
    headStyle.hairStyle === 'ponytail' ||
    headStyle.hairStyle === 'bob' ||
    headStyle.hairStyle === 'twin_buns' ||
    outfitStyle.bottom === 'pleated_skirt';

  const morphPersona: AvatarId = (['nova', 'kai', 'mina', 'rex'] as const)[
    isGirl ? 2 : morphVariant === 2 ? 0 : morphVariant
  ];
  const hasStubble = isRealisticHuman && !isGirl && config.facialHair === 'stubble';

  // Unique per-avatar subtle bone-structure morph so no two generated humans look identical
  const morphRange = (shift: number, min: number, max: number) =>
    min + (((idHash >>> shift) & 0xff) / 255) * (max - min);
  const faceMorph: HumanFaceMorphVariation = {
    feminine: isGirl,
    faceWidthMul:
      (headStyle.shape === 'round' ? 1.05 : headStyle.shape === 'sculpted_jaw' ? 0.97 : 1.0) *
      morphRange(4, 0.95, 1.05),
    faceHeightMul: morphRange(8, 0.96, 1.05),
    faceDepthMul: morphRange(12, 0.97, 1.04),
    jawWidthMul:
      (headStyle.shape === 'sculpted_jaw' ? 1.08 : headStyle.shape === 'round' ? 0.95 : 1.0) *
      morphRange(16, 0.92, 1.1),
    cheekboneMul: morphRange(20, 0.92, 1.12),
    noseWidthMul: morphRange(5, 0.88, 1.14),
    noseBridgeMul: morphRange(9, 0.9, 1.12),
    browStrengthMul: morphRange(13, 0.86, 1.14),
    chinLengthMul: morphRange(17, 0.92, 1.1),
  };

  // Core 2K procedural PBR textures (LRU cached inside realisticTextures.ts -> noopDispose safe)
  const primaryFabricTex = isRealisticHuman
    ? createFabricWeaveTextures(pal.primary, maxAnisotropy, 'twill', 7, 3)
    : null;
  const primaryTex = primaryFabricTex
    ? null
    : createProceduralSurfaceTexture(pal.primary, surface.finish, pal.accent, maxAnisotropy);
  const cuffHex = `#${new THREE.Color(pal.primary).multiplyScalar(0.86).getHexString()}`;
  const cuffTex = createFabricWeaveTextures(cuffHex, maxAnisotropy, 'knit', 10, 2);
  const innerTeeHex = isGirl ? '#F2F4F7' : `#${new THREE.Color(pal.accent).lerp(new THREE.Color('#EAECEE'), 0.45).getHexString()}`;
  const innerTeeTex = createFabricWeaveTextures(innerTeeHex, maxAnisotropy, 'knit', 7, 3);
  const secondaryWeave = outfitStyle.bottom === 'pants' || outfitStyle.bottom === 'shorts' ? 'denim' : 'twill';
  const secondaryTex = createFabricWeaveTextures(pal.secondary, maxAnisotropy, secondaryWeave, 5, 3);
  const sockTex = createFabricWeaveTextures('#F4F5F7', maxAnisotropy, 'knit', 8, 3);
  const shoeTex = createFabricWeaveTextures(pal.footwear, maxAnisotropy, 'leather', 4, 4);
  const beltTex = createFabricWeaveTextures('#2E2622', maxAnisotropy, 'leather', 6, 2);
  const hairTex = createHairStrandTextures(pal.hair, maxAnisotropy);
  const eyeTex = createRealisticEyeTexture(
    pal.eyes,
    maxAnisotropy,
    isChibi ? 'stylized' : isRealisticHuman ? 'human' : 'balanced'
  );
  const lipColor = new THREE.Color(pal.skin).lerp(
    new THREE.Color(isGirl ? '#C95E6D' : '#AE6861'),
    isGirl ? 0.54 : 0.44
  );
  const lipTex = createLipTextures(`#${lipColor.getHexString()}`, maxAnisotropy);
  const teethTex = createTeethTextures(maxAnisotropy);
  const tongueTex = createTongueTexture(maxAnisotropy);
  const blushAlphaTex = createSoftRadialBlushTexture();
  if (primaryTex) disposables.push(primaryTex);
  disposables.push(blushAlphaTex);

  const skinTex = isRealisticHuman
    ? createRealisticSkinTextures(pal.skin, hasStubble, maxAnisotropy, pal.hair, blueprint.id, 'human')
    : null;
  const nonHumanSkinTex = skinTex
    ? null
    : createProceduralSurfaceTexture(pal.skin, isMetal ? 'brushed_metal' : surface.finish, pal.accent, maxAnisotropy);
  if (nonHumanSkinTex) disposables.push(nonHumanSkinTex);

  // Calibrated sRGB dermal match between 2K mapped face and ears/neck/hands (zero head-neck seam!)
  const rawSkinSrgb = { r: 0, g: 0, b: 0 };
  new THREE.Color(pal.skin).getRGB(rawSkinSrgb, THREE.SRGBColorSpace);
  const plainSkinColor = new THREE.Color().setRGB(
    Math.min(1, rawSkinSrgb.r * 0.89),
    Math.min(1, rawSkinSrgb.g * 0.85),
    Math.min(1, rawSkinSrgb.b * 0.81),
    THREE.SRGBColorSpace
  );

  // ---- CINEMA-GRADE PBR MATERIALS ----
  const skinMat = trackMat(
    skinTex
      ? new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          map: skinTex.map,
          roughnessMap: skinTex.roughnessMap,
          normalMap: skinTex.normalMap,
          aoMap: skinTex.aoMap,
          aoMapIntensity: 0.88,
          normalScale: new THREE.Vector2(0.36, 0.36),
          roughness: 0.94,
          metalness: 0.0,
          clearcoat: 0.03,
          clearcoatRoughness: 0.58,
          sheen: 0.28,
          sheenRoughness: 0.68,
          sheenColor: new THREE.Color('#FFD9C2'),
          envMapIntensity: 0.78,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          map: nonHumanSkinTex,
          roughness: isMetal ? 0.32 : isPorcelain ? 0.22 : 0.62,
          metalness: isMetal ? 0.72 : 0.02,
          clearcoat: isPorcelain ? 0.85 : isMetal ? 0.35 : 0.08,
          clearcoatRoughness: isPorcelain ? 0.12 : 0.48,
          sheen: isMetal ? 0 : 0.28,
          sheenRoughness: 0.65,
          sheenColor: new THREE.Color('#FFD9C2'),
          envMapIntensity: isMetal ? 1.15 : 0.82,
        })
  );
  if (isRealisticHuman) {
    applySkinSubsurfaceShader(skinMat, '#FF7A56', 0.24);
  }

  const skinPlainMat = trackMat(
    isRealisticHuman && skinTex
      ? new THREE.MeshPhysicalMaterial({
          color: plainSkinColor,
          normalMap: skinTex.normalMap,
          normalScale: new THREE.Vector2(0.24, 0.24),
          roughness: 0.72,
          metalness: 0.0,
          sheen: 0.26,
          sheenRoughness: 0.68,
          sheenColor: new THREE.Color('#FFD9C2'),
          envMapIntensity: 0.74,
        })
      : skinMat
  );
  if (isRealisticHuman && skinTex) {
    applySkinSubsurfaceShader(skinPlainMat, '#FF7A56', 0.19);
  }

  const eyelidSkinMat = trackMat(
    isRealisticHuman && skinTex
      ? new THREE.MeshPhysicalMaterial({
          color: plainSkinColor.clone().multiplyScalar(0.95),
          normalMap: skinTex.normalMap,
          normalScale: new THREE.Vector2(0.2, 0.2),
          roughness: 0.72,
          sheen: 0.24,
          sheenRoughness: 0.68,
          sheenColor: new THREE.Color('#FFD9C2'),
          envMapIntensity: 0.74,
        })
      : skinPlainMat
  );
  if (isRealisticHuman && skinTex) {
    applySkinSubsurfaceShader(eyelidSkinMat, '#FF7A56', 0.18);
  }

  const nailMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: plainSkinColor.clone().lerp(new THREE.Color('#F2C1B8'), 0.56),
      roughness: 0.22,
      clearcoat: 0.72,
      clearcoatRoughness: 0.2,
    })
  );

  const primaryMat = trackMat(
    primaryFabricTex
      ? new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          map: primaryFabricTex.map,
          normalMap: primaryFabricTex.normalMap,
          roughnessMap: primaryFabricTex.roughnessMap,
          normalScale: new THREE.Vector2(1.05, 1.05),
          roughness: 0.94,
          metalness: 0.0,
          sheen: 0.48,
          sheenRoughness: 0.68,
          sheenColor: new THREE.Color(pal.primary).offsetHSL(0, -0.04, 0.22),
          side: THREE.DoubleSide,
          envMapIntensity: 0.72,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          map: primaryTex,
          roughness: isMetal ? 0.26 : isCrystal ? 0.14 : isPorcelain ? 0.2 : 0.76,
          metalness: isMetal ? 0.78 : isCrystal ? 0.15 : 0.02,
          clearcoat: isCrystal ? 1.0 : isPorcelain ? 0.8 : isMetal ? 0.42 : 0.08,
          clearcoatRoughness: isCrystal ? 0.08 : 0.34,
          transparent: isCrystal,
          opacity: isCrystal ? 0.88 : 1.0,
          side: THREE.DoubleSide,
          envMapIntensity: isMetal || isCrystal ? 1.2 : 0.78,
        })
  );

  const cuffMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: cuffTex.map,
      normalMap: cuffTex.normalMap,
      roughnessMap: cuffTex.roughnessMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.94,
      sheen: 0.36,
      sheenRoughness: 0.72,
    })
  );

  const innerTeeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: innerTeeTex.map,
      normalMap: innerTeeTex.normalMap,
      roughnessMap: innerTeeTex.roughnessMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.92,
      sheen: 0.34,
      sheenRoughness: 0.72,
    })
  );

  const secondaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: secondaryTex.map,
      normalMap: secondaryTex.normalMap,
      roughnessMap: secondaryTex.roughnessMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: isMetal ? 0.32 : 0.94,
      metalness: isMetal ? 0.65 : 0.0,
      sheen: isMetal ? 0 : 0.34,
      sheenRoughness: 0.72,
      side: THREE.DoubleSide,
      envMapIntensity: 0.72,
    })
  );

  const stitchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.secondary).lerp(new THREE.Color('#E8E4DC'), 0.45),
      roughness: 0.9,
    })
  );

  const beltMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: beltTex.map,
      normalMap: beltTex.normalMap,
      roughnessMap: beltTex.roughnessMap,
      roughness: 0.56,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
    })
  );

  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#C8CED6',
      roughness: 0.24,
      metalness: 0.88,
    })
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1E2126',
      roughness: 0.65,
      metalness: 0.12,
    })
  );

  const cottonWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#F2F4F7',
      roughness: 0.92,
      sheen: 0.35,
      sheenRoughness: 0.75,
    })
  );

  const sockMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: sockTex.map,
      normalMap: sockTex.normalMap,
      roughnessMap: sockTex.roughnessMap,
      roughness: 0.92,
      sheen: 0.4,
    })
  );

  const shoeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: shoeTex.map,
      normalMap: shoeTex.normalMap,
      roughnessMap: shoeTex.roughnessMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: isMetal ? 0.28 : 0.64,
      metalness: isMetal ? 0.75 : 0.04,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
    })
  );

  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ECEFF2',
      roughness: 0.78,
      metalness: 0.0,
    })
  );

  const hasGlow = !isRealisticHuman && surface.emissiveStrength > 0.02;
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.accent,
      roughness: isRealisticHuman ? 0.42 : 0.28,
      metalness: isRealisticHuman ? 0.25 : 0.65,
      emissive: new THREE.Color(hasGlow ? surface.emissiveColor || pal.accent : '#000000'),
      emissiveIntensity: hasGlow ? Math.max(0.08, Math.min(1.4, surface.emissiveStrength * 0.65)) : 0,
    })
  );
  if (hasGlow) emissiveMaterials.push(accentMat);

  const glowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: hasGlow ? surface.emissiveColor || pal.accent : pal.accent,
      roughness: 0.18,
      metalness: 0.12,
      emissive: new THREE.Color(hasGlow ? surface.emissiveColor || pal.accent : '#000000'),
      emissiveIntensity: hasGlow ? Math.max(0.55, surface.emissiveStrength * 1.15) : 0,
    })
  );
  if (hasGlow) emissiveMaterials.push(glowMat);

  // Dual-lobe Marschner Kajiya-Kay hair materials (solid volume + root cap + feathered alpha cards)
  const hairCapMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#C4BFC0'),
      map: hairTex.map,
      normalMap: hairTex.normalMap,
      roughnessMap: hairTex.roughnessMap,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: 0.94,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.2,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(pal.hair).lerp(new THREE.Color('#E2C8A6'), 0.24),
      envMapIntensity: 0.56,
    })
  );

  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: hairTex.map,
      normalMap: hairTex.normalMap,
      roughnessMap: hairTex.roughnessMap,
      normalScale: new THREE.Vector2(0.96, 0.96),
      roughness: 0.86,
      metalness: 0.02,
      clearcoat: 0.05,
      clearcoatRoughness: 0.42,
      sheen: 0.42,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(pal.hair).lerp(new THREE.Color('#FFE2AE'), 0.36),
      envMapIntensity: 0.88,
    })
  );
  applyHairSheenShader(hairMat, '#FFDC9E', 'gen-solid');

  const hairCardMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: hairTex.map,
      alphaMap: hairTex.alphaMap,
      alphaTest: 0.26,
      side: THREE.DoubleSide,
      depthWrite: true,
      transparent: false,
      normalMap: hairTex.normalMap,
      roughnessMap: hairTex.roughnessMap,
      normalScale: new THREE.Vector2(1.06, 1.06),
      roughness: 0.82,
      metalness: 0.02,
      clearcoat: 0.06,
      clearcoatRoughness: 0.4,
      sheen: 0.46,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color(pal.hair).lerp(new THREE.Color('#FFE6BA'), 0.38),
      envMapIntensity: 0.94,
    })
  );
  applyHairSheenShader(hairCardMat, '#FFE0A6', 'gen-card');

  const browMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.hair).multiplyScalar(0.76),
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.24,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color(pal.hair).lerp(new THREE.Color('#D9B99B'), 0.2),
    })
  );

  const lashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.hair).lerp(new THREE.Color('#120D0C'), 0.72),
      roughness: 0.56,
    })
  );

  const accentMeshes: THREE.Mesh[] = [];
  const earPivots: THREE.Group[] = [];
  const haloRings: THREE.Object3D[] = [];
  const jetpackFlames: THREE.Mesh[] = [];
  const proceduralOnlyFaceNodes: THREE.Object3D[] = [];

  // Grounded vertical chain matching ReelStage3D camera targets (eye level y ≈ 1.21m, feet flush at y = 0.0)
  const legHeight = 0.525 * legLen;
  const footHeight = 0.095;
  const hipY = footHeight + legHeight;
  const torsoHeight = 0.425;

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, hipY, 0);
  bodyPivot.userData.baseY = hipY;
  root.add(bodyPivot);

  // ---- SCULPTED HUMAN TORSO & CLOTH DRAPE ----
  const tW = 0.162 * torsoW * (isGirl ? 0.93 : 1.0);
  const sW = 0.21 * shoulderW * (isGirl ? 0.92 : 1.02);
  const torsoPts =
    outfitStyle.torso === 'armor_plate' || outfitStyle.torso === 'sci_fi_suit'
      ? [
          new THREE.Vector2(0.005, -0.02),
          new THREE.Vector2(tW * 0.86, -0.01),
          new THREE.Vector2(tW * 0.8, 0.11),
          new THREE.Vector2(tW * 0.98, 0.25),
          new THREE.Vector2(sW * 0.95, 0.365),
          new THREE.Vector2(sW * 0.54, 0.42),
          new THREE.Vector2(0.005, 0.43),
        ]
      : [
          new THREE.Vector2(0.005, -0.025),
          new THREE.Vector2(tW * 0.96, -0.01),
          new THREE.Vector2(tW * (isGirl ? 0.84 : 0.92), 0.115),
          new THREE.Vector2(tW * (isGirl ? 0.97 : 1.0), 0.265),
          new THREE.Vector2(sW * 0.92, 0.375),
          new THREE.Vector2(sW * 0.48, 0.425),
          new THREE.Vector2(0.005, 0.43),
        ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 52);
  torsoGeo.scale(1.0, 1.0, 0.72);
  // Subtle natural pectoral fullness & gentle cloth drape creases
  const tPos = torsoGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const tx = tPos.getX(i);
    const ty = tPos.getY(i);
    const tz = tPos.getZ(i);
    if (tz > 0.03 && ty > 0.18 && ty < 0.35) {
      const pec = gauss(Math.abs(tx) - 0.072, 0.058) * gauss(ty - 0.275, 0.065);
      tPos.setZ(i, tz + pec * (isGirl ? 0.026 : 0.014));
    }
    const rad = Math.hypot(tx, tz);
    if (rad > 0.05 && ty > 0.01 && ty < 0.22 && isRealisticHuman) {
      const drape = Math.sin(ty * 46.0 + Math.atan2(tz, tx) * 2.0) * 0.0022;
      const sc = (rad + drape) / rad;
      tPos.setX(i, tx * sc);
      tPos.setZ(i, tz * sc);
    }
  }
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(trackGeo(torsoGeo), primaryMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);

  // Inner shirt neckline triangle for tailored realism
  if (isRealisticHuman && outfitStyle.torso !== 'kimono' && outfitStyle.torso !== 'robe_tunic') {
    const innerChest = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.078, 0.095, 0.09, 28)),
      innerTeeMat
    );
    innerChest.scale.set(1.0, 1.0, 0.72);
    innerChest.position.set(0, torsoHeight - 0.045, 0.048);
    bodyPivot.add(innerChest);
  }

  // Outfit-specific 3D tailoring
  if (outfitStyle.torso === 'armor_plate') {
    const chestPlate = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.32 * shoulderW, 0.21, 0.21, 4, 0.045)),
      primaryMat
    );
    chestPlate.position.set(0, 0.27, 0.032);
    chestPlate.castShadow = true;
    bodyPivot.add(chestPlate);

    const coreEmblem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.04, 0)), glowMat);
    coreEmblem.position.set(0, 0.28, 0.145);
    coreEmblem.scale.set(1, 1.2, 0.55);
    bodyPivot.add(coreEmblem);
    accentMeshes.push(coreEmblem);

    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.092 * limbT, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        accentMat
      );
      pauldron.position.set(side * (0.205 * shoulderW), 0.355, 0);
      pauldron.rotation.z = side * -0.42;
      pauldron.castShadow = true;
      bodyPivot.add(pauldron);
      accentMeshes.push(pauldron);
    }
  } else if (outfitStyle.torso === 'sci_fi_suit') {
    const chestHarness = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.28 * shoulderW, 0.16, 0.2, 4, 0.04)),
      secondaryMat
    );
    chestHarness.position.set(0, 0.28, 0.022);
    bodyPivot.add(chestHarness);

    const coreRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.044, 0.01, 12, 24)), glowMat);
    coreRing.position.set(0, 0.285, 0.13);
    bodyPivot.add(coreRing);
    accentMeshes.push(coreRing);

    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(
        trackGeo(new RoundedBoxGeometry(0.022, 0.32, 0.03, 2, 0.01)),
        glowMat
      );
      strip.position.set(side * 0.115 * torsoW, 0.175, 0.112);
      strip.rotation.z = side * -0.14;
      bodyPivot.add(strip);
      accentMeshes.push(strip);
    }
  } else if (outfitStyle.torso === 'hoodie' || outfitStyle.torso === 'bomber_jacket') {
    const zipLine = new THREE.Mesh(
      trackGeo(BoxWithBevel(0.014, 0.39, 0.018)),
      metalMat
    );
    zipLine.position.set(0, 0.185, 0.122);
    bodyPivot.add(zipLine);
    accentMeshes.push(zipLine);

    if (outfitStyle.torso === 'hoodie') {
      const hood = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.125, 0.044, 16, 32, Math.PI * 1.38)),
        primaryMat
      );
      hood.position.set(0, 0.405, -0.052);
      hood.rotation.set(Math.PI * 0.42, 0, Math.PI * 0.81);
      bodyPivot.add(hood);
      // Woven cotton hoodie drawstrings + metal aglets
      for (const side of [-1, 1]) {
        const stringPts = [
          new THREE.Vector3(side * 0.042, 0.39, 0.088),
          new THREE.Vector3(side * 0.048, 0.305, 0.126),
          new THREE.Vector3(side * 0.044, 0.225, 0.128),
        ];
        bodyPivot.add(new THREE.Mesh(trackGeo(buildHairLock(stringPts, 0.0042, 1, 1, 8, 12)), cottonWhiteMat));
        const aglet = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0046, 0.0046, 0.016, 10)), metalMat);
        aglet.position.set(side * 0.044, 0.217, 0.128);
        bodyPivot.add(aglet);
      }
      const hem = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(tW * 0.94, 0.02, 12, 40)),
        cuffMat
      );
      hem.rotation.x = Math.PI / 2;
      hem.scale.set(1.0, 0.72, 1.0);
      hem.position.set(0, 0.005, 0);
      bodyPivot.add(hem);
    } else {
      // Bomber jacket ribbed hem, collar, front welt pockets, and lapels
      const hem = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(tW * 0.95, 0.022, 12, 40)),
        cuffMat
      );
      hem.rotation.x = Math.PI / 2;
      hem.scale.set(1.0, 0.72, 1.0);
      hem.position.set(0, 0.01, 0);
      bodyPivot.add(hem);
      for (const side of [-1, 1]) {
        const pocket = new THREE.Mesh(
          trackGeo(new RoundedBoxGeometry(0.068, 0.018, 0.02, 2, 0.005)),
          cuffMat
        );
        pocket.position.set(side * 0.095 * torsoW, 0.1, 0.116);
        pocket.rotation.z = side * 0.16;
        bodyPivot.add(pocket);
        const lapelPts = [
          new THREE.Vector3(side * 0.036, 0.395, 0.088),
          new THREE.Vector3(side * 0.056, 0.305, 0.118),
          new THREE.Vector3(side * 0.024, 0.22, 0.124),
        ];
        bodyPivot.add(new THREE.Mesh(trackGeo(buildHairLock(lapelPts, 0.016, 1.2, 0.32, 8, 14)), primaryMat));
      }
    }
  } else if (outfitStyle.torso === 'long_coat' || outfitStyle.torso === 'kimono' || outfitStyle.torso === 'robe_tunic') {
    const sash = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tW * 1.02, tW * 1.04, 0.06, 36)),
      accentMat
    );
    sash.scale.set(1, 1, 0.76);
    sash.position.set(0, 0.02, 0);
    bodyPivot.add(sash);
    accentMeshes.push(sash);

    if (outfitStyle.torso === 'kimono' || outfitStyle.torso === 'long_coat') {
      for (const side of [-1, 1]) {
        const lapelPts = [
          new THREE.Vector3(side * 0.06, 0.405, 0.072),
          new THREE.Vector3(side * 0.048, 0.275, 0.122),
          new THREE.Vector3(side * (outfitStyle.torso === 'kimono' ? -0.025 : 0.026), 0.12, 0.125),
        ];
        bodyPivot.add(new THREE.Mesh(trackGeo(buildHairLock(lapelPts, 0.02, 1.2, 0.34, 8, 16)), accentMat));
      }
    }
  } else {
    // Tailored sweater vest with crisp V-neck knit ribbing
    const collarVPts = [
      new THREE.Vector3(-0.078, 0.395, 0.065),
      new THREE.Vector3(0, 0.29, 0.125),
      new THREE.Vector3(0.078, 0.395, 0.065),
    ];
    bodyPivot.add(new THREE.Mesh(trackGeo(buildHairLock(collarVPts, 0.011, 1.1, 0.65, 8, 18)), cuffMat));
  }

  // Seamless pelvis bridge + pebbled leather belt + loops + brushed steel buckle
  const pelvisGeo = new THREE.SphereGeometry(tW * 0.96, 32, 22);
  pelvisGeo.scale(1.06, 0.6, 0.74);
  const pelvisMesh = new THREE.Mesh(
    trackGeo(pelvisGeo),
    outfitStyle.bottom === 'pleated_skirt' || outfitStyle.bottom === 'robe_hem'
      ? primaryMat
      : secondaryMat
  );
  pelvisMesh.position.set(0, -0.032, 0);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  bodyPivot.add(pelvisMesh);

  if (outfitStyle.bottom !== 'pleated_skirt' && outfitStyle.bottom !== 'robe_hem') {
    const flyPts = [
      new THREE.Vector3(0.0, -0.004, 0.116),
      new THREE.Vector3(0.0, -0.056, 0.118),
      new THREE.Vector3(-0.01, -0.088, 0.105),
    ];
    bodyPivot.add(new THREE.Mesh(trackGeo(buildHairLock(flyPts, 0.0022, 1, 0.5, 6, 10)), stitchMat));
  }

  if (outfitStyle.torso !== 'kimono' && outfitStyle.torso !== 'robe_tunic') {
    const belt = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(tW * 0.95, 0.013, 12, 44)),
      beltMat
    );
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.0, 0.73, 1.0);
    belt.position.set(0, 0.005, 0);
    belt.castShadow = true;
    bodyPivot.add(belt);

    const buckle = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.044, 0.032, 0.018, 3, 0.004)),
      metalMat
    );
    buckle.position.set(0, 0.005, tW * 0.71 + 0.006);
    bodyPivot.add(buckle);

    for (const ang of [-0.62, 0.62, 2.35, -2.35]) {
      const loop = new THREE.Mesh(
        trackGeo(new RoundedBoxGeometry(0.012, 0.036, 0.014, 2, 0.003)),
        secondaryMat
      );
      loop.position.set(Math.sin(ang) * tW * 0.96, 0.005, Math.cos(ang) * tW * 0.72);
      loop.rotation.y = ang;
      bodyPivot.add(loop);
    }
  }

  // ---- COLLAR ----
  if (outfitStyle.collar === 'scarf') {
    const scarfRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.112, 0.038, 16, 32)), accentMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.set(0, 0.415, 0.006);
    scarfRing.castShadow = true;
    bodyPivot.add(scarfRing);
    const scarfTail = new THREE.Mesh(
      trackGeo(
        buildCurvedSpike(
          [
            new THREE.Vector3(0.08, 0.405, 0.075),
            new THREE.Vector3(0.125, 0.26, 0.13),
            new THREE.Vector3(0.155, 0.125, 0.155),
          ],
          0.032,
          0.65,
          12,
          8
        )
      ),
      accentMat
    );
    bodyPivot.add(scarfTail);
  } else if (outfitStyle.collar === 'high_collar') {
    const highCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.112, 0.128, 0.082, 28, 1, true)),
      secondaryMat
    );
    highCollar.position.set(0, 0.44, -0.008);
    bodyPivot.add(highCollar);
  } else if (outfitStyle.collar === 'glow_ring') {
    const gRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.138, 0.011, 10, 32)), glowMat);
    gRing.rotation.x = Math.PI / 2 + 0.14;
    gRing.position.set(0, 0.435, 0);
    bodyPivot.add(gRing);
    haloRings.push(gRing);
  } else if (outfitStyle.collar === 'bow_tie') {
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.03, 0.06, 8)), accentMat);
      wing.rotation.z = side * (Math.PI / 2);
      wing.position.set(side * 0.032, 0.395, 0.095);
      bodyPivot.add(wing);
    }
    const knot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 12, 10)), accentMat);
    knot.position.set(0, 0.395, 0.105);
    bodyPivot.add(knot);
  } else if (outfitStyle.collar === 'cape_clasp') {
    for (const side of [-1, 1]) {
      const clasp = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.018, 16)), metalMat);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(side * 0.1, 0.375, 0.098);
      bodyPivot.add(clasp);
    }
  }

  // ---- SKIRT / COAT TAILS / ROBE HEM ----
  if (outfitStyle.bottom === 'pleated_skirt') {
    const skirtPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24 * torsoW, 0.0),
      new THREE.Vector2(0.215 * torsoW, 0.09),
      new THREE.Vector2(0.18 * torsoW, 0.2),
      new THREE.Vector2(tW * 0.96, 0.25),
    ];
    const skirtGeo = new THREE.LatheGeometry(skirtPts, 80);
    const sp = skirtGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const sx = sp.getX(i);
      const sy = sp.getY(i);
      const sz = sp.getZ(i);
      const rad = Math.hypot(sx, sz);
      if (rad > 0.04) {
        const pleatW = Math.max(0, 1 - sy / 0.24);
        const wave = Math.sin(Math.atan2(sz, sx) * 16.0) * 0.011 * pleatW;
        const sc = (rad + wave) / rad;
        sp.setX(i, sx * sc);
        sp.setZ(i, sz * sc);
      }
    }
    skirtGeo.computeVertexNormals();
    const skirt = new THREE.Mesh(trackGeo(skirtGeo), primaryMat);
    skirt.position.y = -0.24;
    skirt.scale.set(1, 1, 0.84);
    skirt.castShadow = true;
    bodyPivot.add(skirt);
    const hemTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.238 * torsoW, 0.005, 10, 48)), cottonWhiteMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1, 0.84, 1);
    hemTrim.position.y = -0.238;
    bodyPivot.add(hemTrim);
  } else if (outfitStyle.bottom === 'trench_tails' || outfitStyle.bottom === 'robe_hem') {
    const isRobe = outfitStyle.bottom === 'robe_hem';
    const tailLen = isRobe ? 0.44 * legLen : 0.38 * legLen;
    const robePts = [
      new THREE.Vector2(tW * 0.96, 0),
      new THREE.Vector2(tW * 1.32, -tailLen * 0.5),
      new THREE.Vector2(isRobe ? tW * 1.72 : tW * 1.5, -tailLen),
    ];
    const robeGeo = new THREE.LatheGeometry(
      robePts,
      36,
      isRobe ? 0 : Math.PI * 0.2,
      isRobe ? Math.PI * 2 : Math.PI * 1.6
    );
    const robe = new THREE.Mesh(trackGeo(robeGeo), primaryMat);
    robe.position.y = -0.01;
    robe.scale.set(1, 1, 0.82);
    robe.castShadow = true;
    bodyPivot.add(robe);
  }

  // ---- BACK ATTACHMENTS ----
  let leftWingPivot: THREE.Group | undefined;
  let rightWingPivot: THREE.Group | undefined;
  let capePivot: THREE.Group | undefined;
  let tailPivot: THREE.Group | undefined;

  if (blueprint.backAttachment === 'cape') {
    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.39, -0.1);
    const capeGeo = buildCapeGeometry(0.3 * shoulderW, 0.52 * shoulderW, 0.82 * hScale);
    const capeMesh = new THREE.Mesh(trackGeo(capeGeo), accentMat);
    capeMesh.castShadow = true;
    capePivot.add(capeMesh);
    bodyPivot.add(capePivot);
  } else if (
    blueprint.backAttachment === 'angel_wings' ||
    blueprint.backAttachment === 'bat_wings' ||
    blueprint.backAttachment === 'cyber_wings'
  ) {
    const kind =
      blueprint.backAttachment === 'angel_wings'
        ? 'angel'
        : blueprint.backAttachment === 'bat_wings'
          ? 'bat'
          : 'cyber';
    const wingGeo = trackGeo(buildWingShape(kind));
    const wingMat = kind === 'cyber' ? glowMat : kind === 'angel' ? cottonWhiteMat : secondaryMat;
    leftWingPivot = new THREE.Group();
    leftWingPivot.position.set(-0.095, 0.32, -0.105);
    const lwMesh = new THREE.Mesh(wingGeo, wingMat);
    lwMesh.scale.set(-1, 1, 1);
    lwMesh.castShadow = true;
    leftWingPivot.add(lwMesh);
    bodyPivot.add(leftWingPivot);

    rightWingPivot = new THREE.Group();
    rightWingPivot.position.set(0.095, 0.32, -0.105);
    const rwMesh = new THREE.Mesh(wingGeo, wingMat);
    rwMesh.castShadow = true;
    rightWingPivot.add(rwMesh);
    bodyPivot.add(rightWingPivot);
  } else if (blueprint.backAttachment === 'jetpack') {
    const pack = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.26, 0.26, 0.13, 4, 0.03)), secondaryMat);
    pack.position.set(0, 0.24, -0.15);
    pack.castShadow = true;
    bodyPivot.add(pack);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.064, 0.22, 16)), accentMat);
      pod.position.set(side * 0.105, 0.21, -0.18);
      bodyPivot.add(pod);
      const flame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.04, 0.18, 12)), glowMat);
      flame.rotation.x = Math.PI;
      flame.position.set(side * 0.105, 0.01, -0.18);
      bodyPivot.add(flame);
      jetpackFlames.push(flame);
    }
  } else if (blueprint.backAttachment === 'backpack') {
    const bag = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.27, 0.28, 0.14, 4, 0.04)), secondaryMat);
    bag.position.set(0, 0.22, -0.15);
    bag.castShadow = true;
    bodyPivot.add(bag);
    const pocket = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.19, 0.11, 0.045, 3, 0.02)), accentMat);
    pocket.position.set(0, 0.15, -0.22);
    bodyPivot.add(pocket);
  } else if (blueprint.backAttachment === 'tail_fluffy' || blueprint.backAttachment === 'tail_cyber') {
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.01, -0.105);
    const isCyber = blueprint.backAttachment === 'tail_cyber';
    const tailGeo = buildCurvedSpike(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.05, -0.15),
        new THREE.Vector3(0, 0.05, -0.3),
        new THREE.Vector3(0, 0.21, -0.34),
      ],
      isCyber ? 0.02 : 0.054,
      isCyber ? 0.42 : 0.55,
      18,
      12
    );
    const tailMesh = new THREE.Mesh(trackGeo(tailGeo), isCyber ? glowMat : primaryMat);
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);
    bodyPivot.add(tailPivot);
  } else if (blueprint.backAttachment === 'floating_halo_rings') {
    const outer = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.34, 0.013, 10, 48)), glowMat);
    outer.position.set(0, 0.4, -0.18);
    bodyPivot.add(outer);
    haloRings.push(outer);
    const inner = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.22, 0.009, 10, 36)), accentMat);
    inner.position.set(0, 0.4, -0.19);
    bodyPivot.add(inner);
    haloRings.push(inner);
  } else if (blueprint.backAttachment === 'katana_sheath') {
    const sheath = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.68, 0.045)), secondaryMat);
    sheath.position.set(0.02, 0.32, -0.15);
    sheath.rotation.z = -0.58;
    sheath.castShadow = true;
    bodyPivot.add(sheath);
    const hilt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 10)), accentMat);
    hilt.position.set(-0.2, 0.62, -0.15);
    hilt.rotation.z = -0.58;
    bodyPivot.add(hilt);
  }

  // ---- ANATOMICAL NECK (SCM tendons, trapezius, clavicles, larynx) ----
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, torsoHeight - 0.012, 0.0);
  bodyPivot.add(neckPivot);

  const neckPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.068 * limbT, 0),
    new THREE.Vector2(0.052 * limbT, 0.042),
    new THREE.Vector2(0.048 * limbT, 0.082),
    new THREE.Vector2(0.055 * limbT, 0.14),
    new THREE.Vector2(0, 0.14),
  ];
  const neckMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(neckPts, 36)), skinPlainMat);
  neckMesh.position.set(0, -0.008, 0.006);
  neckMesh.rotation.x = 0.065;
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckPivot.add(neckMesh);

  if (isRealisticHuman) {
    for (const side of [-1, 1] as const) {
      const scmPts = [
        new THREE.Vector3(side * 0.015, 0.004, 0.042),
        new THREE.Vector3(side * 0.034, 0.062, 0.02),
        new THREE.Vector3(side * 0.042, 0.118, -0.004),
      ];
      neckPivot.add(new THREE.Mesh(trackGeo(buildHairLock(scmPts, 0.011, 0.85, 0.65, 6, 10)), skinPlainMat));

      const trapPts = [
        new THREE.Vector3(side * 0.042, 0.052, -0.014),
        new THREE.Vector3(side * 0.095, 0.014, -0.016),
        new THREE.Vector3(side * 0.14, -0.01, -0.01),
      ];
      neckPivot.add(new THREE.Mesh(trackGeo(buildHairLock(trapPts, 0.024, 1.0, 0.72, 6, 10)), skinPlainMat));

      const clavPts = [
        new THREE.Vector3(side * 0.014, 0.008, 0.046),
        new THREE.Vector3(side * 0.065, 0.014, 0.036),
        new THREE.Vector3(side * 0.122, 0.006, 0.01),
      ];
      neckPivot.add(new THREE.Mesh(trackGeo(buildHairLock(clavPts, 0.009, 0.9, 0.62, 8, 12)), skinPlainMat));
    }
    if (!isGirl) {
      const larynx = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0105, 12, 10)), skinPlainMat);
      larynx.scale.set(1.0, 0.88, 0.9);
      larynx.position.set(0, 0.072, 0.043);
      neckPivot.add(larynx);
    }
  }

  // ---- SCULPTED HUMAN HEAD (128x96 anatomical skull + UV alignment + uv1 + tangents!) ----
  const headSizeMul = isRealisticHuman
    ? THREE.MathUtils.clamp(rawHeadScale / 0.92, 0.9, 1.12)
    : THREE.MathUtils.clamp(rawHeadScale, 0.9, 1.32);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, isRealisticHuman ? 0.168 : 0.195, 0.01);
  if (isRealisticHuman) {
    headPivot.scale.set(0.71 * headSizeMul, 0.78 * headSizeMul, 0.73 * headSizeMul);
  } else {
    headPivot.scale.setScalar(0.84 * headSizeMul);
  }
  neckPivot.add(headPivot);

  const headGeo = trackGeo(
    isRealisticHuman
      ? createCartoonHeadGeometry(morphPersona, 'human', faceMorph)
      : buildNonHumanHeadGeometry(headStyle.shape)
  );
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // Sample Z helper directly on our sculpted head mesh
  const sampleZ = (x: number, y: number, radius = 0.025) => sampleHeadSurfaceZ(headGeo, x, y, radius);

  // Sculpted nostril wings (alae) & tucked dark nostril openings (zero loose stick nose!)
  const nostrilWings: THREE.Mesh[] = [];
  const cheekNodes: THREE.Mesh[] = [];
  let microCreases: ReturnType<typeof createMicroExpressionOverlays> | null = null;
  if (isRealisticHuman) {
    const nostrilCavMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2F1613', roughness: 0.96 }));
    const tipZ = sampleZ(0, -0.042, 0.018);
    for (const side of [-1, 1] as const) {
      const wing = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0108, 16, 12)), skinPlainMat);
      wing.scale.set(0.84, 0.74, 1.0);
      wing.position.set(side * 0.014, -0.0465, tipZ - 0.0135);
      wing.userData = { restX: wing.position.x, restY: wing.position.y, side };
      headPivot.add(wing);
      nostrilWings.push(wing);
      proceduralOnlyFaceNodes.push(wing);

      const opening = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0046, 12, 8)), nostrilCavMat);
      opening.scale.set(1.15, 0.38, 0.72);
      opening.position.set(side * 0.0092, -0.0532, tipZ - 0.0118);
      headPivot.add(opening);
      proceduralOnlyFaceNodes.push(opening);
    }

    // Feathered radial cheek warmth (polygonOffset prevents z-fighting, zero circular edge!)
    const baseCheekOpacity = isGirl ? 0.14 : 0.06;
    const cheekBlushMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: plainSkinColor.clone().lerp(new THREE.Color('#D96762'), isGirl ? 0.45 : 0.22),
        alphaMap: blushAlphaTex,
        roughness: 0.82,
        transparent: true,
        opacity: baseCheekOpacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    for (const side of [-1, 1] as const) {
      const cx = side * 0.094;
      const cy = -0.042;
      const cz = sampleZ(cx, cy, 0.025) + 0.0018;
      const cheek = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.088, 0.064)), cheekBlushMat);
      cheek.position.set(cx, cy, cz);
      cheek.rotation.y = side * 0.44;
      cheek.rotation.x = -0.08;
      cheek.renderOrder = 2;
      cheek.userData = { restY: cy, side, baseOpacity: baseCheekOpacity };
      headPivot.add(cheek);
      cheekNodes.push(cheek);
      proceduralOnlyFaceNodes.push(cheek);
    }

    microCreases = createMicroExpressionOverlays(
      headPivot,
      sampleZ,
      pal.skin,
      trackGeo,
      trackMat,
      disposables
    );
    proceduralOnlyFaceNodes.push(
      microCreases.glabellaCrease,
      ...microCreases.foreheadLines,
      ...microCreases.nasolabialNodes
    );
  }

  // Sculpted anatomical human ears (helix rim, antihelix cartilage ridge, tragus, earlobe)
  if (!isMechHead) {
    const earX = (isGirl ? 0.184 : 0.19) * (faceMorph.faceWidthMul ?? 1);
    for (const side of [-1, 1] as const) {
      const earGroup = new THREE.Group();
      earGroup.position.set(side * earX, -0.014, -0.014);
      earGroup.rotation.y = side * -0.26;
      earGroup.rotation.z = side * -0.14;
      earGroup.scale.setScalar(isRealisticHuman ? 0.88 : 1.0);

      const earOuter = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.043, 24, 18)), skinPlainMat);
      earOuter.scale.set(0.38, 1.04, 0.8);
      earOuter.castShadow = true;
      earGroup.add(earOuter);

      if (isRealisticHuman) {
        const helix = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.031, 0.0064, 10, 24, Math.PI * 1.48)),
          skinPlainMat
        );
        helix.rotation.y = Math.PI / 2;
        helix.rotation.x = -0.34;
        helix.position.set(side * 0.007, 0.004, -0.002);
        earGroup.add(helix);

        const antiHelix = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.019, 0.0042, 8, 18, Math.PI * 1.1)),
          skinPlainMat
        );
        antiHelix.rotation.y = Math.PI / 2;
        antiHelix.rotation.x = -0.45;
        antiHelix.position.set(side * 0.01, 0.002, -0.001);
        earGroup.add(antiHelix);

        const lobe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0138, 14, 10)), skinPlainMat);
        lobe.scale.set(0.62, 1.02, 0.86);
        lobe.position.set(side * 0.0035, -0.038, 0.004);
        earGroup.add(lobe);

        const tragus = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.007, 10, 8)), skinPlainMat);
        tragus.scale.set(0.66, 1.06, 0.78);
        tragus.position.set(side * 0.012, -0.01, 0.021);
        earGroup.add(tragus);
      }
      headPivot.add(earGroup);
    }
  }

  // ---- RECESSED ALMOND HUMAN EYES (Cornea Dome + Lashes + Waterline + Tear Meniscus + Caruncle) ----
  const eyePivots: THREE.Group[] = [];
  const eyelids: THREE.Group[] = [];
  const lowerEyelids: THREE.Group[] = [];
  const eyebrows: THREE.Object3D[] = [];
  const tearDrops: THREE.Mesh[] = [];
  const eyeX = isRealisticHuman ? 0.072 : 0.068;
  const eyeY = isRealisticHuman ? 0.005 : 0.01;
  const eyeRadius = 0.056;
  const eyeSocketScale = isRealisticHuman ? 0.47 : isChibi ? 0.78 : 0.56;

  if (headStyle.eyeStyle === 'visor_bar') {
    const visorBar = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.24, 0.062, 0.048, 3, 0.02)),
      glowMat
    );
    visorBar.position.set(0, eyeY, 0.145);
    headPivot.add(visorBar);
    const ep = new THREE.Group();
    ep.position.set(0, eyeY, 0.14);
    headPivot.add(ep);
    eyePivots.push(ep);
    eyelids.push(new THREE.Group());
  } else if (headStyle.eyeStyle === 'cyclops_lens') {
    const bezel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.056, 0.012, 12, 24)), accentMat);
    bezel.position.set(0, eyeY, 0.16);
    headPivot.add(bezel);
    const ep = new THREE.Group();
    ep.position.set(0, eyeY, 0.15);
    const lens = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.048, 20, 16)), glowMat);
    lens.scale.z = 0.6;
    ep.add(lens);
    headPivot.add(ep);
    eyePivots.push(ep);
    eyelids.push(new THREE.Group());
  } else {
    const eyeBallMat = trackMat(
      headStyle.eyeStyle === 'anime_glow' && !isRealisticHuman
        ? new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            map: eyeTex,
            emissive: new THREE.Color(pal.eyes),
            emissiveIntensity: 0.45,
            roughness: 0.08,
          })
        : new THREE.MeshPhysicalMaterial({
            color: '#FFFFFF',
            map: eyeTex,
            roughness: 0.06,
            metalness: 0.0,
            clearcoat: 0.96,
            clearcoatRoughness: 0.02,
            envMapIntensity: 1.55,
          })
    );

    const corneaMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        roughness: 0.008,
        metalness: 0.0,
        ior: 1.376,
        clearcoat: 1.0,
        clearcoatRoughness: 0.008,
        transparent: true,
        opacity: 0.036,
        depthWrite: false,
        envMapIntensity: 2.8,
      })
    );

    const socketAoMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2A1816',
        roughness: 0.96,
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
      })
    );

    const waterlineMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#C97B78',
        roughness: 0.14,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
      })
    );

    const tearMeniscusMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        roughness: 0.02,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.01,
        transparent: true,
        opacity: 0.34,
        envMapIntensity: 2.0,
      })
    );

    const caruncleMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#D47B76',
        roughness: 0.12,
        clearcoat: 0.95,
        clearcoatRoughness: 0.06,
      })
    );

    const creaseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(pal.skin).lerp(new THREE.Color('#7B4E42'), 0.44),
        roughness: 0.78,
      })
    );

    for (const side of [-1, 1] as const) {
      const ex = side * eyeX;
      const ey = eyeY;
      const ez = sampleZ(ex, ey, 0.035) - (isRealisticHuman ? 0.038 : 0.012);

      const socketGroup = new THREE.Group();
      socketGroup.position.set(ex, ey, ez);
      socketGroup.scale.setScalar(eyeSocketScale);
      headPivot.add(socketGroup);
      proceduralOnlyFaceNodes.push(socketGroup);

      const eyePivot = new THREE.Group();
      const eyeball = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(eyeRadius, 56, 42)), eyeBallMat);
      eyeball.rotation.y = -Math.PI / 2;
      eyePivot.add(eyeball);

      const cornea = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(eyeRadius + 0.0018, 40, 30)), corneaMat);
      eyePivot.add(cornea);

      eyePivots.push(eyePivot);
      socketGroup.add(eyePivot);

      const socketAo = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(eyeRadius + 0.0008, 0.003, 10, 32)),
        socketAoMat
      );
      socketAo.position.set(0, 0.002, 0.018);
      socketAo.scale.set(1.01, 0.86, 0.82);
      socketGroup.add(socketAo);

      // Sculpted upper eyelid + supratarsal crease fold + staggered tapered eyelashes
      const upperLidPivot = new THREE.Group();
      upperLidPivot.rotation.x = -0.08;
      const upperLid = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(eyeRadius + 0.0032, 44, 26, 0, Math.PI * 2, 0, Math.PI * 0.42)),
        eyelidSkinMat
      );
      upperLid.scale.set(1.03, 1.0, 1.02);
      upperLidPivot.add(upperLid);

      const lashPts = [
        new THREE.Vector3(-0.049, 0.008, 0.033),
        new THREE.Vector3(-0.019, 0.0158, 0.0565),
        new THREE.Vector3(0.019, 0.0158, 0.0565),
        new THREE.Vector3(0.049, 0.008, 0.033),
      ];
      upperLidPivot.add(
        new THREE.Mesh(trackGeo(buildHairLock(lashPts, isGirl ? 0.0042 : 0.0032, 1.08, 0.56, 10, 24)), lashMat)
      );

      if (isRealisticHuman) {
        const creasePts = [
          new THREE.Vector3(-0.045, 0.027, 0.031),
          new THREE.Vector3(0, 0.0355, 0.0545),
          new THREE.Vector3(0.045, 0.027, 0.031),
        ];
        upperLidPivot.add(new THREE.Mesh(trackGeo(buildHairLock(creasePts, 0.0022, 1.0, 0.5, 8, 22)), creaseMat));

        const lashCount = isGirl ? 21 : 15;
        const lashCurve = new THREE.CatmullRomCurve3(lashPts);
        const rootPt = new THREE.Vector3();
        for (let li = 0; li < lashCount; li++) {
          const t = 0.06 + (li / (lashCount - 1)) * 0.88;
          lashCurve.getPointAt(t, rootPt);
          const outerBoost = side === 1 ? t : 1 - t;
          const jitter = (Math.sin(li * 3.7) * 0.5 + 0.5) * 0.22;
          const len = (isGirl ? 0.0125 : 0.0078) * (0.88 + jitter) + outerBoost * (isGirl ? 0.011 : 0.005);
          const splayX = (t - 0.5) * 0.019;
          const midPt = new THREE.Vector3(rootPt.x + splayX * 0.55, rootPt.y + len * 0.3, rootPt.z + len * 0.6);
          const tipPt = new THREE.Vector3(rootPt.x + splayX * 1.4, rootPt.y + len * 0.94, rootPt.z + len * 0.7);
          upperLidPivot.add(
            new THREE.Mesh(
              trackGeo(buildSculptedTuft([rootPt.clone(), midPt, tipPt], isGirl ? 0.00125 : 0.001, 0.05, 0.92, 4, 4)),
              lashMat
            )
          );
        }
      }
      eyelids.push(upperLidPivot);
      socketGroup.add(upperLidPivot);

      // Lower eyelashes
      if (isRealisticHuman) {
        const lowerLashCount = isGirl ? 8 : 5;
        for (let li = 0; li < lowerLashCount; li++) {
          const lt = side === 1 ? 0.44 + li * 0.068 : 0.56 - li * 0.068;
          const ang = (lt - 0.5) * 1.4;
          const lx = Math.sin(ang) * eyeRadius * 0.93;
          const lz = Math.cos(ang) * eyeRadius * 0.945;
          const ly = -eyeRadius * 0.36;
          const tip = new THREE.Vector3(lx * 1.09, ly - (isGirl ? 0.007 : 0.0044), lz + 0.0055);
          socketGroup.add(
            new THREE.Mesh(trackGeo(buildSculptedTuft([new THREE.Vector3(lx, ly, lz), tip], 0.0008, 0.06, 0.9, 4, 3)), lashMat)
          );
        }
      }

      // Lower eyelid meeting waterline flush (zero vertical gap!) + glossy tear meniscus + inner caruncle
      const lowerLidPivot = new THREE.Group();
      const lowerLid = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(eyeRadius + 0.0028, 40, 20, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38)),
        eyelidSkinMat
      );
      lowerLidPivot.add(lowerLid);

      const waterlinePts = [
        new THREE.Vector3(-eyeRadius * 0.78, -eyeRadius * 0.32, eyeRadius * 0.66),
        new THREE.Vector3(0, -eyeRadius * 0.37, eyeRadius * 0.945),
        new THREE.Vector3(eyeRadius * 0.78, -eyeRadius * 0.32, eyeRadius * 0.66),
      ];
      lowerLidPivot.add(new THREE.Mesh(trackGeo(buildHairLock(waterlinePts, 0.0022, 1.0, 0.65, 6, 18)), waterlineMat));
      lowerEyelids.push(lowerLidPivot);
      socketGroup.add(lowerLidPivot);

      const tearPts = [
        new THREE.Vector3(-eyeRadius * 0.72, -eyeRadius * 0.335, eyeRadius * 0.69),
        new THREE.Vector3(0, -eyeRadius * 0.375, eyeRadius * 0.97),
        new THREE.Vector3(eyeRadius * 0.72, -eyeRadius * 0.335, eyeRadius * 0.69),
      ];
      socketGroup.add(new THREE.Mesh(trackGeo(buildHairLock(tearPts, 0.00145, 1.0, 0.85, 6, 18)), tearMeniscusMat));

      const caruncle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0072, 12, 10)), caruncleMat);
      caruncle.position.set(-side * eyeRadius * 0.79, -0.01, eyeRadius * 0.59);
      caruncle.scale.set(0.95, 0.74, 0.76);
      socketGroup.add(caruncle);

      // Glossy teardrop bead revealed during crying expression
      const tearDrop = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.0068, 12, 10)),
        trackMat(
          new THREE.MeshPhysicalMaterial({
            color: '#E6F4FF',
            roughness: 0.02,
            metalness: 0.0,
            clearcoat: 1.0,
            clearcoatRoughness: 0.01,
            transparent: true,
            opacity: 0.82,
            envMapIntensity: 2.5,
          })
        )
      );
      tearDrop.scale.set(0.72, 1.45, 0.72);
      const tearRestY = -eyeRadius * 0.45;
      tearDrop.position.set(side * eyeRadius * 0.14, tearRestY, eyeRadius * 0.96);
      tearDrop.visible = false;
      tearDrop.userData = { side, restY: tearRestY };
      socketGroup.add(tearDrop);
      tearDrops.push(tearDrop);

      // Feathered multi-hair sculpted eyebrows anchored directly to brow ridge
      const browGroup = new THREE.Group();
      const bInnerX = ex - side * 0.044;
      const bMidX = ex + side * 0.005;
      const bOuterX = ex + side * 0.052;
      const browDrop = 0.015;
      const bInnerZ = sampleZ(bInnerX, ey + 0.068 - browDrop, 0.025) + 0.007;
      const bMidZ = sampleZ(bMidX, ey + 0.08 - browDrop, 0.025) + 0.008;
      const bOuterZ = sampleZ(bOuterX, ey + 0.062 - browDrop, 0.025) + 0.006;

      const browPts = [
        new THREE.Vector3(bInnerX, ey + 0.068 - browDrop, bInnerZ),
        new THREE.Vector3(bMidX, ey + (isGirl ? 0.081 : 0.077) - browDrop, bMidZ),
        new THREE.Vector3(bOuterX, ey + 0.061 - browDrop, bOuterZ),
      ];
      const browBase = new THREE.Mesh(
        trackGeo(buildSculptedTuft(browPts, isGirl ? 0.0024 : 0.0032, 0.18, 0.32, 8, 22)),
        browMat
      );
      browBase.position.z = -0.0014;
      browGroup.add(browBase);

      const browCurve = new THREE.CatmullRomCurve3(browPts);
      const bp = new THREE.Vector3();
      const browHairCount = 44;
      for (let bi = 0; bi < browHairCount; bi++) {
        const bt = 0.01 + (bi / (browHairCount - 1)) * 0.96;
        browCurve.getPointAt(bt, bp);
        const wave = ((bi % 5) - 2) * 0.0011;
        const alt = bi % 2 === 0 ? 1 : -1;
        const liftY = (isGirl ? 0.0072 : 0.0086) * (1 - bt * 0.58) + alt * 0.0009;
        const sweepX = side * (0.0055 + bt * 0.0105);
        const rootOffset = new THREE.Vector3(0, -0.0032 + wave, 0.0004);
        const bTip = new THREE.Vector3(bp.x + sweepX, bp.y + liftY - bt * 0.0044 + wave * 0.45, bp.z + 0.0014);
        browGroup.add(
          new THREE.Mesh(
            trackGeo(buildSculptedTuft([bp.clone().add(rootOffset), bTip], isGirl ? 0.00095 : 0.0012, 0.05, 0.52, 4, 4)),
            browMat
          )
        );
      }
      const browCenterX = bMidX;
      const browCenterY = ey + (isGirl ? 0.074 : 0.072) - browDrop;
      const browCenterZ = bMidZ;
      const browPivot = new THREE.Group();
      browPivot.position.set(browCenterX, browCenterY, browCenterZ);
      browPivot.userData = { side, restY: browCenterY, restX: browCenterX, restZ: browCenterZ };
      browGroup.position.set(-browCenterX, -browCenterY, -browCenterZ);
      browPivot.add(browGroup);
      eyebrows.push(browPivot);
      headPivot.add(browPivot);
    }
  }

  // ---- SCULPTED HYDRATED HUMAN LIPS (Cupid's Bow + Normal/Roughness PBR + SSS + Teeth + Tongue) ----
  const lipMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: lipTex.map,
      normalMap: lipTex.normalMap,
      roughnessMap: lipTex.roughnessMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: isGirl ? 0.9 : 0.98,
      clearcoat: isGirl ? 0.34 : 0.12,
      clearcoatRoughness: isGirl ? 0.28 : 0.42,
      sheen: 0.2,
      sheenColor: new THREE.Color('#FFD2CC'),
      envMapIntensity: 0.78,
    })
  );
  if (isRealisticHuman) {
    applySkinSubsurfaceShader(lipMat, '#E86A60', 0.14);
  }

  const mouthRestY = -0.101;
  const mHalfW = 0.049;
  const mCenterZ = isRealisticHuman ? sampleZ(0, mouthRestY, 0.025) + 0.0002 : 0.156;
  const mCornerZ = isRealisticHuman ? sampleZ(mHalfW, mouthRestY + 0.007, 0.022) - 0.0014 : 0.142;
  const mMidZ = isRealisticHuman ? sampleZ(0.024, mouthRestY + 0.002, 0.022) + 0.0004 : 0.152;

  // Oral commissure corner shadow dimples
  const cornerDimpleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2B1414',
      roughness: 0.96,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
  );
  const mouthCornerNodes: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const dimple = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0044, 10, 8)), cornerDimpleMat);
    const dx = side * (mHalfW - 0.002);
    const dy = mouthRestY + 0.0016;
    const dz = mCornerZ - 0.0005;
    dimple.scale.set(0.72, 0.52, 0.3);
    dimple.position.set(dx, dy, dz);
    dimple.userData = { restX: dx, restY: dy, restZ: dz, side };
    headPivot.add(dimple);
    mouthCornerNodes.push(dimple);
    proceduralOnlyFaceNodes.push(dimple);
  }

  const seamPts = [
    new THREE.Vector3(-(mHalfW - 0.002), mouthRestY + 0.0016, mCornerZ + 0.0004),
    new THREE.Vector3(-0.018, mouthRestY - 0.0008, mMidZ + 0.001),
    new THREE.Vector3(0, mouthRestY - 0.0018, mCenterZ + 0.0014),
    new THREE.Vector3(0.018, mouthRestY - 0.0008, mMidZ + 0.001),
    new THREE.Vector3(mHalfW - 0.002, mouthRestY + 0.0016, mCornerZ + 0.0004),
  ];
  const mouthSeam = new THREE.Mesh(
    trackGeo(buildHairLock(seamPts, 0.0018, 1.0, 0.4, 6, 24, 0.15)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#331015', roughness: 0.92 }))
  );
  mouthSeam.visible = headStyle.eyeStyle !== 'visor_bar';
  headPivot.add(mouthSeam);

  const mouthCavity = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.045, 20, 14)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#350D14', roughness: 0.95 }))
  );
  mouthCavity.position.set(0, mouthRestY - 0.003, mCenterZ - 0.022);
  mouthCavity.scale.set(0.96, 0.04, 0.32);
  mouthCavity.visible = false;
  headPivot.add(mouthCavity);

  const teethMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      map: teethTex.map,
      normalMap: teethTex.normalMap,
      roughnessMap: teethTex.roughnessMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.65,
      clearcoat: 0.62,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.05,
    })
  );
  const teethArc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.034, 0.033, 0.013, 28, 1, true, -0.78, 1.56)),
    teethMat
  );
  teethArc.position.set(0, mouthRestY + 0.002, mCenterZ - 0.037);
  teethArc.scale.set(1, 0.72, 1);
  teethArc.visible = false;
  headPivot.add(teethArc);

  const lowerTeethArc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.031, 0.03, 0.011, 24, 1, true, -0.72, 1.44)),
    teethMat
  );
  lowerTeethArc.position.set(0, mouthRestY - 0.011, mCenterZ - 0.036);
  lowerTeethArc.scale.set(1, 0.64, 1);
  lowerTeethArc.rotation.z = Math.PI;
  lowerTeethArc.visible = false;
  headPivot.add(lowerTeethArc);

  const tongueMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.025, 20, 14)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        map: tongueTex.map,
        normalMap: tongueTex.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.34,
        clearcoat: 0.48,
        clearcoatRoughness: 0.24,
      })
    )
  );
  tongueMesh.position.set(0, mouthRestY - 0.012, mCenterZ - 0.033);
  tongueMesh.scale.set(0.8, 0.28, 0.66);
  tongueMesh.visible = false;
  headPivot.add(tongueMesh);

  const upperLipPts = [
    new THREE.Vector3(-mHalfW, mouthRestY + 0.0027, mCornerZ),
    new THREE.Vector3(-0.025, mouthRestY + 0.0034, mMidZ - 0.0004),
    new THREE.Vector3(-0.009, mouthRestY + 0.0054, mCenterZ + 0.0012),
    new THREE.Vector3(0.0, mouthRestY + 0.0012, mCenterZ + 0.0024),
    new THREE.Vector3(0.009, mouthRestY + 0.0054, mCenterZ + 0.0012),
    new THREE.Vector3(0.025, mouthRestY + 0.0034, mMidZ - 0.0004),
    new THREE.Vector3(mHalfW, mouthRestY + 0.0027, mCornerZ),
  ];
  const mouthUpper = new THREE.Mesh(
    trackGeo(buildHairLock(upperLipPts, isGirl ? 0.0058 : 0.005, 1.0, 0.56, 14, 34, 0.12)),
    lipMat
  );
  mouthUpper.visible = headStyle.eyeStyle !== 'visor_bar';
  headPivot.add(mouthUpper);

  const lowerLipPts = [
    new THREE.Vector3(-(mHalfW - 0.003), mouthRestY + 0.002, mCornerZ - 0.0008),
    new THREE.Vector3(-0.02, mouthRestY - 0.0062, mMidZ + 0.0006),
    new THREE.Vector3(0.0, mouthRestY - 0.0078, mCenterZ + 0.0014),
    new THREE.Vector3(0.02, mouthRestY - 0.0062, mMidZ + 0.0006),
    new THREE.Vector3(mHalfW - 0.003, mouthRestY + 0.002, mCornerZ - 0.0008),
  ];
  const mouthLower = new THREE.Mesh(
    trackGeo(buildHairLock(lowerLipPts, isGirl ? 0.0066 : 0.0056, 1.0, 0.62, 14, 34, 0.14)),
    lipMat
  );
  mouthLower.visible = headStyle.eyeStyle !== 'visor_bar';
  headPivot.add(mouthLower);

  // ---- CINEMA-GRADE LAYERED HUMAN HAIR (Skull Cap + Alpha-Feathered 2K Hair Cards + Marschner Sheen) ----
  const hairGroup = new THREE.Group();
  headPivot.add(hairGroup);

  const addTuft = (pts: THREE.Vector3[], radius: number, tipTaper = 0.08, flattenY = 0.52) => {
    const mesh = new THREE.Mesh(trackGeo(buildSculptedTuft(pts, radius, tipTaper, flattenY)), hairMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hairGroup.add(mesh);
  };

  const addCard = (pts: THREE.Vector3[], widthBase: number, widthTip = widthBase * 0.8, twist = 0, arch = 0.009) => {
    const mesh = new THREE.Mesh(trackGeo(buildHumanHairCard(pts, widthBase, widthTip, twist, arch)), hairCardMat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    hairGroup.add(mesh);
  };

  if (headStyle.hairStyle !== 'none' && !isMechHead) {
    // Skull-derived root cap hugs every curve of the sculpted cranium cleanly
    if (isRealisticHuman) {
      const shell = new THREE.Mesh(trackGeo(createCartoonHairShell(headGeo, morphPersona)), hairCapMat);
      shell.castShadow = true;
      shell.receiveShadow = true;
      hairGroup.add(shell);
    } else {
      const cap = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.186, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.6)),
        hairCapMat
      );
      cap.position.set(0, 0.02, -0.015);
      hairGroup.add(cap);
    }

    if (headStyle.hairStyle === 'swept_hero') {
      // Soft inner volume crown locks
      addTuft([new THREE.Vector3(-0.025 * partSign, 0.19, 0.036), new THREE.Vector3(-0.032 * partSign, 0.226 * hairVol, 0.056), new THREE.Vector3(0.02 * partSign, 0.228, 0.108)], 0.028, 0.12, 0.44);
      addTuft([new THREE.Vector3(0.025 * partSign, 0.19, 0.032), new THREE.Vector3(0.062 * partSign, 0.226 * hairVol, 0.038), new THREE.Vector3(0.108 * partSign, 0.214, 0.074)], 0.026, 0.12, 0.44);
      addTuft([new THREE.Vector3(0, 0.192, -0.04), new THREE.Vector3(0.015 * partSign, 0.224 * hairVol, -0.088), new THREE.Vector3(0.02 * partSign, 0.185, -0.165)], 0.032, 0.14, 0.48);

      // Feathered sweeping alpha-cutout fringe across forehead
      const xs = [-0.142, -0.108, -0.072, -0.036, 0.0, 0.036, 0.072, 0.108, 0.14];
      xs.forEach((fx, i) => {
        const endZ = 0.195 - Math.abs(fx) * 0.34;
        const endY = 0.082 + (i % 2 === 0 ? 0.0 : 0.008) + Math.abs(fx) * 0.08;
        addCard(
          [
            new THREE.Vector3(fx * 0.72, 0.216 * hairVol, 0.065 - Math.abs(fx) * 0.2),
            new THREE.Vector3(fx * 0.9 + partSign * 0.015, 0.168, endZ - 0.016),
            new THREE.Vector3(fx + partSign * 0.024, endY, endZ),
          ],
          0.064,
          0.048,
          partSign * 0.08
        );
      });
      // Back & side layered crown cards for rich 360° silhouette
      for (let i = -5; i <= 5; i++) {
        const ang = (i / 5) * 2.1;
        const sx = Math.sin(ang);
        const sz = -Math.cos(ang);
        if (sz > 0.35) continue;
        addCard(
          [
            new THREE.Vector3(sx * 0.09, 0.205 * hairVol, sz * 0.085),
            new THREE.Vector3(sx * 0.172, 0.115, sz * 0.168),
            new THREE.Vector3(sx * 0.162, -0.025, sz * 0.175),
          ],
          0.074,
          0.056
        );
      }
    } else if (headStyle.hairStyle === 'spiky') {
      // Textured modern tousled crop — natural alpha-cutout feathered layers, never hedgehog cones
      for (let i = 0; i < 12; i++) {
        const ang = (i / 11 - 0.5) * 1.9;
        const r = 0.078 + (i % 3) * 0.022;
        addCard(
          [
            new THREE.Vector3(Math.sin(ang) * r * 0.7, 0.19, Math.cos(ang) * 0.04),
            new THREE.Vector3(Math.sin(ang) * (r + 0.02), 0.248 * hairVol, Math.cos(ang) * 0.085),
            new THREE.Vector3(Math.sin(ang) * (r + 0.036) + partSign * 0.018, 0.215 * hairVol, Math.cos(ang) * 0.135),
          ],
          0.062,
          0.032,
          partSign * 0.16
        );
      }
      for (let i = -4; i <= 4; i++) {
        const ang = (i / 4) * 1.9;
        addCard(
          [
            new THREE.Vector3(Math.sin(ang) * 0.11, 0.18, -Math.cos(ang) * 0.1),
            new THREE.Vector3(Math.sin(ang) * 0.168, 0.1, -Math.cos(ang) * 0.168),
            new THREE.Vector3(Math.sin(ang) * 0.155, -0.02, -Math.cos(ang) * 0.172),
          ],
          0.07,
          0.05
        );
      }
    } else if (headStyle.hairStyle === 'long_flow') {
      // Silky shoulder-draping multi-layer human hair cards wrapping 360° around head & neck
      for (let i = -7; i <= 7; i++) {
        const ang = (i / 7) * 1.62;
        const rx = Math.sin(ang) * 0.178;
        const rz = -Math.cos(ang) * 0.145;
        const isFront = Math.abs(i) >= 5;
        const sway = Math.sin(i * 1.3) * 0.018;
        addCard(
          [
            new THREE.Vector3(rx * 0.56, 0.212 * hairVol, rz * 0.45),
            new THREE.Vector3(rx * 1.05, 0.02, rz * 1.05 + (isFront ? 0.07 : -0.02)),
            new THREE.Vector3(rx * 1.16 + sway, -0.22, rz * 1.15 + (isFront ? 0.105 : -0.04)),
            new THREE.Vector3(rx * 1.2 + sway * 1.4, -0.44 - (Math.abs(i) % 2) * 0.06, rz * 1.12 + (isFront ? 0.08 : -0.06)),
          ],
          0.088,
          0.068,
          sway * 5
        );
      }
      // Parted curtain bangs hugging temples
      for (const side of [-1, 1]) {
        for (let b = 0; b < 3; b++) {
          const spread = 0.025 + b * 0.036;
          addCard(
            [
              new THREE.Vector3(side * 0.012, 0.214, 0.075),
              new THREE.Vector3(side * (spread + 0.045), 0.125, 0.168 - b * 0.022),
              new THREE.Vector3(side * (spread + 0.082), -0.02 - b * 0.02, 0.135 - b * 0.04),
            ],
            0.056,
            0.038,
            side * 0.14
          );
        }
      }
    } else if (headStyle.hairStyle === 'ponytail') {
      // Soft side-parted temple fringe + full glossy tied ponytail cascading behind
      for (let i = -3; i <= 3; i++) {
        const fx = i * 0.036;
        addCard(
          [
            new THREE.Vector3(fx * 0.65, 0.212, 0.075),
            new THREE.Vector3(fx + partSign * 0.018, 0.14, 0.175 - Math.abs(fx) * 0.35),
            new THREE.Vector3(fx * 1.15 + partSign * 0.028, 0.068, 0.162 - Math.abs(fx) * 0.42),
          ],
          0.058,
          0.042
        );
      }
      const tie = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.042, 0.012, 12, 24)), accentMat);
      tie.position.set(0, 0.105, -0.19);
      hairGroup.add(tie);
      for (let i = -3; i <= 3; i++) {
        addCard(
          [
            new THREE.Vector3(i * 0.012, 0.108, -0.195),
            new THREE.Vector3(i * 0.028, 0.015, -0.295),
            new THREE.Vector3(i * 0.042, -0.22, -0.325),
            new THREE.Vector3(i * 0.05, -0.39, -0.295),
          ],
          0.072,
          0.042,
          i * 0.08
        );
      }
    } else if (headStyle.hairStyle === 'bob') {
      for (let i = -6; i <= 6; i++) {
        const ang = (i / 6) * 1.65;
        const rx = Math.sin(ang) * 0.18;
        const rz = -Math.cos(ang) * 0.142;
        addCard(
          [
            new THREE.Vector3(rx * 0.62, 0.21, rz * 0.5),
            new THREE.Vector3(rx * 1.08, 0.03, rz * 1.05 + (Math.abs(i) >= 4 ? 0.06 : 0)),
            new THREE.Vector3(rx * 0.96, -0.135, rz * 0.94 + (Math.abs(i) >= 4 ? 0.088 : 0)),
          ],
          0.082,
          0.066
        );
      }
      for (let i = -3; i <= 3; i++) {
        const fx = i * 0.036;
        addCard(
          [
            new THREE.Vector3(fx * 0.68, 0.212, 0.072),
            new THREE.Vector3(fx + partSign * 0.015, 0.15, 0.175 - Math.abs(fx) * 0.26),
            new THREE.Vector3(fx * 1.05 + partSign * 0.022, 0.078, 0.172 - Math.abs(fx) * 0.36),
          ],
          0.058,
          0.044
        );
      }
    } else if (headStyle.hairStyle === 'mohawk') {
      for (let i = 0; i < 10; i++) {
        const z = 0.12 - i * 0.038;
        addCard(
          [
            new THREE.Vector3(0, 0.185, z),
            new THREE.Vector3(partSign * 0.012, 0.275 * hairVol, z - 0.018),
            new THREE.Vector3(partSign * 0.018, 0.295 * hairVol, z - 0.055),
          ],
          0.062,
          0.028
        );
      }
    } else if (headStyle.hairStyle === 'curly_afro') {
      // Rich volumetric natural coils built from spiral tapered ringlets (never loose floating balls!)
      const coilCount = 38;
      for (let i = 0; i < coilCount; i++) {
        const golden = Math.acos(1 - (2 * (i + 0.5)) / coilCount);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const dx = Math.sin(golden) * Math.cos(theta);
        const dy = Math.cos(golden);
        const dz = Math.sin(golden) * Math.sin(theta);
        if (dz > 0.42 && dy < 0.34) continue;
        const rootPt = new THREE.Vector3(dx * 0.148, 0.042 + dy * 0.158, dz * 0.145 - 0.012);
        const outDir = new THREE.Vector3(dx, dy + 0.25, dz).normalize();
        const mesh = new THREE.Mesh(
          trackGeo(buildCurlLock(rootPt, outDir, 0.095 * hairVol, 0.026, 0.022, 1.5, i * 0.7, 14, 7)),
          hairMat
        );
        mesh.castShadow = true;
        hairGroup.add(mesh);
      }
    } else if (headStyle.hairStyle === 'twin_buns') {
      for (let i = -3; i <= 3; i++) {
        const fx = i * 0.036;
        addCard(
          [
            new THREE.Vector3(fx * 0.65, 0.212, 0.07),
            new THREE.Vector3(fx, 0.145, 0.174 - Math.abs(fx) * 0.3),
            new THREE.Vector3(fx * 1.1, 0.076, 0.164 - Math.abs(fx) * 0.4),
          ],
          0.056,
          0.042
        );
      }
      for (const side of [-1, 1]) {
        const bun = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.074, 24, 18)), hairMat);
        bun.position.set(side * 0.162, 0.175, -0.025);
        bun.castShadow = true;
        hairGroup.add(bun);
        const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.052, 0.011, 10, 22)), accentMat);
        band.position.set(side * 0.152, 0.155, -0.025);
        band.rotation.z = side * 0.5;
        hairGroup.add(band);
      }
    }
  }

  // ---- HEADGEAR & EARS ----
  const hg = headStyle.headgear;
  if (hg === 'crown') {
    const crownBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.115, 0.06, 6)), metalMat);
    crownBase.position.set(0, 0.225, 0);
    headPivot.add(crownBase);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pt = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.026, 0.08, 6)), metalMat);
      pt.position.set(Math.cos(a) * 0.115, 0.28, Math.sin(a) * 0.115);
      headPivot.add(pt);
    }
  } else if (hg === 'halo') {
    const halo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.15, 0.014, 12, 32)), glowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.305, -0.01);
    headPivot.add(halo);
    haloRings.push(halo);
  } else if (hg === 'horns') {
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(
        trackGeo(
          buildCurvedSpike(
            [
              new THREE.Vector3(side * 0.095, 0.165, 0.03),
              new THREE.Vector3(side * 0.16, 0.27, 0.0),
              new THREE.Vector3(side * 0.135, 0.35, -0.055),
            ],
            0.03,
            0.12
          )
        ),
        accentMat
      );
      horn.castShadow = true;
      headPivot.add(horn);
    }
  } else if (hg === 'cat_ears' || hg === 'fox_ears' || hg === 'rabbit_ears') {
    for (const side of [-1, 1]) {
      const ep = new THREE.Group();
      ep.position.set(side * 0.11, 0.185, 0.0);
      const isRabbit = hg === 'rabbit_ears';
      const earH = isRabbit ? 0.24 : hg === 'fox_ears' ? 0.16 : 0.12;
      const earW = isRabbit ? 0.042 : 0.058;
      const outer = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(earW, earH, 10)), primaryMat);
      outer.position.y = earH * 0.45;
      outer.scale.z = 0.55;
      outer.rotation.z = side * (isRabbit ? -0.14 : -0.32);
      outer.castShadow = true;
      ep.add(outer);
      const inner = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(earW * 0.58, earH * 0.72, 8)), accentMat);
      inner.position.set(0, earH * 0.42, 0.015);
      inner.scale.z = 0.4;
      inner.rotation.z = side * (isRabbit ? -0.14 : -0.32);
      ep.add(inner);
      headPivot.add(ep);
      earPivots.push(ep);
    }
  } else if (hg === 'antennae') {
    for (const side of [-1, 1]) {
      const ep = new THREE.Group();
      ep.position.set(side * 0.08, 0.2, 0.0);
      const stalk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.012, 0.16, 8)), secondaryMat);
      stalk.position.y = 0.08;
      stalk.rotation.z = side * -0.26;
      ep.add(stalk);
      const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.025, 12, 10)), glowMat);
      bulb.position.set(side * 0.04, 0.16, 0);
      ep.add(bulb);
      headPivot.add(ep);
      earPivots.push(ep);
    }
  } else if (hg === 'wizard_hat') {
    const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.3, 0.02, 28)), secondaryMat);
    brim.position.set(0, 0.175, 0);
    brim.rotation.x = -0.08;
    headPivot.add(brim);
    const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.148, 0.018, 8, 24)), accentMat);
    band.rotation.x = Math.PI / 2 - 0.08;
    band.position.set(0, 0.195, 0);
    headPivot.add(band);
    const cone = new THREE.Mesh(
      trackGeo(
        buildCurvedSpike(
          [
            new THREE.Vector3(0, 0.18, 0),
            new THREE.Vector3(0.02, 0.35, -0.04),
            new THREE.Vector3(0.08, 0.49, -0.14),
          ],
          0.148,
          0.08,
          16,
          18
        )
      ),
      secondaryMat
    );
    cone.castShadow = true;
    headPivot.add(cone);
  } else if (hg === 'cyber_headphones') {
    const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.215, 0.018, 12, 32, Math.PI)), darkTrimMat);
    band.position.set(0, 0.04, 0);
    headPivot.add(band);
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.046, 20)), darkTrimMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.205, 0.0, -0.01);
      headPivot.add(cup);
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.048, 0.006, 8, 22)), metalMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(side * 0.23, 0.0, -0.01);
      headPivot.add(ring);
    }
  } else if (hg === 'sunglasses' || hg === 'visor_glasses') {
    const lensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hg === 'visor_glasses' ? pal.accent : '#141922',
        metalness: 0.85,
        roughness: 0.06,
        clearcoat: 1.0,
        emissive: hg === 'visor_glasses' ? new THREE.Color(pal.accent) : new THREE.Color('#000000'),
        emissiveIntensity: hg === 'visor_glasses' ? 0.55 : 0,
      })
    );
    const frameMat = darkTrimMat;
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.088, 0.056, 0.014, 3, 0.018)), lensMat);
      lens.position.set(side * 0.064, eyeY, sampleZ(side * 0.064, eyeY, 0.025) + 0.048);
      headPivot.add(lens);
      const temple = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.01, 0.19)), frameMat);
      temple.position.set(side * 0.145, eyeY + 0.01, 0.075);
      headPivot.add(temple);
    }
    const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.009, 0.012)), frameMat);
    bridge.position.set(0, eyeY + 0.012, sampleZ(0, eyeY + 0.012, 0.02) + 0.052);
    headPivot.add(bridge);
  } else if (hg === 'beanie') {
    const beanie = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.205, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      accentMat
    );
    beanie.position.set(0, 0.045, -0.01);
    headPivot.add(beanie);
    const cuff = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.196, 0.026, 12, 32)), cuffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.082, -0.008);
    headPivot.add(cuff);
  } else if (hg === 'samurai_crest') {
    const crest = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.13, 0.018, 8, 24, Math.PI * 1.15)),
      metalMat
    );
    crest.position.set(0, 0.255, 0.13);
    crest.rotation.z = -Math.PI * 0.075 + Math.PI;
    headPivot.add(crest);
    const gem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.03, 0)), glowMat);
    gem.position.set(0, 0.175, 0.16);
    headPivot.add(gem);
  }

  // ---- SCULPTED ARMS & ANATOMICAL HANDS (With Knuckles & Fingernails!) ----
  const upperArmLen = 0.23 * armLen;
  const foreArmLen = 0.21 * armLen;
  const armScale = (isGirl ? 0.9 : 1.0) * limbT;

  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * (0.202 * shoulderW * (isGirl ? 0.92 : 1.0)), 0.355, -0.004);
    armPivot.userData.baseY = 0.355;

    const shoulderBall = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.061 * armScale, 26, 18)),
      primaryMat
    );
    shoulderBall.scale.set(0.96, 1.04, 0.94);
    shoulderBall.castShadow = true;
    armPivot.add(shoulderBall);

    const upperPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.047 * armScale, 0.01),
      new THREE.Vector2(0.053 * armScale, upperArmLen * 0.28),
      new THREE.Vector2(0.05 * armScale, upperArmLen * 0.5),
      new THREE.Vector2(0.06 * armScale, upperArmLen * 0.78),
      new THREE.Vector2(0.057 * armScale, upperArmLen * 0.96),
      new THREE.Vector2(0, upperArmLen),
    ];
    const upperGeo = new THREE.LatheGeometry(upperPts, 36);
    if (isRealisticHuman) {
      const up = upperGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < up.count; i++) {
        const ux = up.getX(i);
        const uy = up.getY(i);
        const uz = up.getZ(i);
        const rad = Math.hypot(ux, uz);
        if (rad > 0.01) {
          const fold = Math.sin(uy * 96.0) * 0.002 * Math.sin(Math.max(0, Math.min(1, uy / upperArmLen)) * Math.PI);
          const sc = (rad + fold) / rad;
          up.setX(i, ux * sc);
          up.setZ(i, uz * sc);
        }
      }
      upperGeo.computeVertexNormals();
    }
    const upperSleeve = new THREE.Mesh(trackGeo(upperGeo), primaryMat);
    upperSleeve.position.y = -upperArmLen;
    upperSleeve.castShadow = true;
    armPivot.add(upperSleeve);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -upperArmLen, 0);
    armPivot.add(forearmPivot);

    const forearmMat =
      outfitStyle.torso === 'sci_fi_suit' || outfitStyle.torso === 'armor_plate' ? secondaryMat : primaryMat;
    const elbow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.047 * armScale, 20, 16)), forearmMat);
    forearmPivot.add(elbow);

    const forePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.039 * armScale, 0.012),
      new THREE.Vector2(0.047 * armScale, foreArmLen * 0.2),
      new THREE.Vector2(0.045 * armScale, foreArmLen * 0.5),
      new THREE.Vector2(0.049 * armScale, foreArmLen * 0.8),
      new THREE.Vector2(0.044 * armScale, foreArmLen * 0.96),
      new THREE.Vector2(0, foreArmLen),
    ];
    const foreGeo = new THREE.LatheGeometry(forePts, 36);
    if (isRealisticHuman) {
      const fp = foreGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < fp.count; i++) {
        const fx = fp.getX(i);
        const fy = fp.getY(i);
        const fz = fp.getZ(i);
        const rad = Math.hypot(fx, fz);
        if (rad > 0.01) {
          const fold = Math.sin(fy * 112.0) * 0.0022 * Math.max(0, 1 - fy / foreArmLen);
          const sc = (rad + fold) / rad;
          fp.setX(i, fx * sc);
          fp.setZ(i, fz * sc);
        }
      }
      foreGeo.computeVertexNormals();
    }
    const foreSleeve = new THREE.Mesh(trackGeo(foreGeo), forearmMat);
    foreSleeve.position.y = -foreArmLen;
    foreSleeve.castShadow = true;
    forearmPivot.add(foreSleeve);

    const cuff = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.038 * armScale, 0.04 * armScale, 0.042, 28)),
      cuffMat
    );
    cuff.position.y = -foreArmLen + 0.014;
    forearmPivot.add(cuff);

    const cuffSeam = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.04 * armScale, 0.002, 8, 28)),
      stitchMat
    );
    cuffSeam.rotation.x = Math.PI / 2;
    cuffSeam.position.y = -foreArmLen + 0.035;
    forearmPivot.add(cuffSeam);

    // Anatomical human hand: sculpted palm, thenar mound, opposable thumb, 4 staggered curled fingers & nails
    const handPivot = new THREE.Group();
    handPivot.position.set(0, -foreArmLen - 0.022, 0.004);

    const palm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.038 * armScale, 20, 14)), skinPlainMat);
    palm.scale.set(0.79, 1.14, 0.48);
    palm.castShadow = true;
    handPivot.add(palm);

    const thenar = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016 * armScale, 10, 8)), skinPlainMat);
    thenar.scale.set(0.95, 1.15, 0.72);
    thenar.position.set(-side * 0.018 * armScale, -0.008, 0.01);
    handPivot.add(thenar);

    const thumb = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.0086 * armScale, 0.036 * armScale, 6, 10)),
      skinPlainMat
    );
    thumb.position.set(-side * 0.028 * armScale, -0.006, 0.013);
    thumb.rotation.z = side * -0.5;
    thumb.rotation.x = 0.28;
    handPivot.add(thumb);

    const fingerRadius = 0.0072 * armScale;
    for (let f = 0; f < 4; f++) {
      const fx = (f - 1.5) * 0.0148 * armScale;
      const fLen = (f === 1 || f === 2 ? 0.05 : f === 3 ? 0.038 : 0.044) * armScale;
      const curlX = 0.26 + f * 0.08;
      const fanZ = (f - 1.5) * 0.042 * side;
      const fY = -0.044 * armScale - (f === 1 ? 0.003 : f === 3 ? -0.004 : 0);
      const fZ = 0.01 + f * 0.002;

      const finger = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(fingerRadius, fLen, 6, 10)), skinPlainMat);
      finger.position.set(fx, fY, fZ);
      finger.rotation.x = curlX;
      finger.rotation.z = fanZ;
      handPivot.add(finger);

      const knuckle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(fingerRadius * 1.14, 10, 8)), skinPlainMat);
      knuckle.position.set(fx, -0.028 * armScale, 0.008);
      handPivot.add(knuckle);

      if (isRealisticHuman) {
        const nail = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.005 * armScale, 8, 6)), nailMat);
        nail.scale.set(0.9, 1.15, 0.35);
        nail.position.set(
          fx + Math.sin(fanZ) * fLen * 0.16,
          fY - Math.cos(curlX) * fLen * 0.56,
          fZ + Math.sin(curlX) * fLen * 0.56 + 0.006
        );
        nail.rotation.x = curlX;
        nail.rotation.z = fanZ;
        handPivot.add(nail);
      }
    }

    forearmPivot.add(handPivot);
    bodyPivot.add(armPivot);
    return { armPivot, forearmPivot, handPivot };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ---- HAND PROP ----
  let propPivot: THREE.Group | undefined;
  if (blueprint.handProp !== 'none') {
    propPivot = new THREE.Group();
    propPivot.position.set(0.0, -0.04, 0.025);
    if (blueprint.handProp === 'magic_staff') {
      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 1.15, 10)), secondaryMat);
      shaft.position.y = 0.22;
      propPivot.add(shaft);
      const orb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.072, 1)), glowMat);
      orb.position.y = 0.82;
      propPivot.add(orb);
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.105, 0.009, 8, 24)), accentMat);
      ring.position.y = 0.82;
      propPivot.add(ring);
      haloRings.push(ring);
      propPivot.rotation.x = Math.PI * 0.12;
    } else if (blueprint.handProp === 'energy_blade') {
      const hilt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 10)), secondaryMat);
      propPivot.add(hilt);
      const guard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.024, 0.035)), metalMat);
      guard.position.y = 0.09;
      propPivot.add(guard);
      const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.68, 0.014)), glowMat);
      blade.position.y = 0.44;
      propPivot.add(blade);
      propPivot.rotation.x = Math.PI * 0.35;
    } else if (blueprint.handProp === 'studio_mic') {
      const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.012, 0.18, 14)), darkTrimMat);
      propPivot.add(handle);
      const grille = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.034, 16, 12)), metalMat);
      grille.position.y = 0.105;
      propPivot.add(grille);
      propPivot.rotation.x = Math.PI * 0.25;
    } else if (blueprint.handProp === 'holo_tablet') {
      const screen = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.22, 0.15, 0.01, 2, 0.004)), glowMat);
      screen.position.set(-0.08, 0.02, 0.08);
      screen.rotation.set(-0.45, -0.35, 0);
      propPivot.add(screen);
    } else if (blueprint.handProp === 'floating_orb') {
      const orb = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.072, 1)), glowMat);
      orb.position.set(0, -0.02, 0.12);
      propPivot.add(orb);
      const orbRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.11, 0.008, 8, 24)), metalMat);
      orbRing.position.set(0, -0.02, 0.12);
      orbRing.rotation.x = Math.PI * 0.4;
      propPivot.add(orbRing);
      haloRings.push(orbRing);
    } else if (blueprint.handProp === 'umbrella') {
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.92, 8)), darkTrimMat);
      pole.position.y = 0.34;
      propPivot.add(pole);
      const canopy = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.42, 0.18, 12, 1, true)), accentMat);
      canopy.position.y = 0.78;
      propPivot.add(canopy);
    } else if (blueprint.handProp === 'guitar') {
      const body = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.26, 0.34, 0.05, 4, 0.04)), accentMat);
      body.position.set(-0.06, -0.08, 0.14);
      body.rotation.z = -0.6;
      propPivot.add(body);
      const neck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.42, 0.024)), darkTrimMat);
      neck.position.set(-0.26, 0.18, 0.14);
      neck.rotation.z = -0.6;
      propPivot.add(neck);
    }
    rightArm.handPivot.add(propPivot);
  }

  // ---- ANATOMICAL LEGS & DETAILED SCULPTED SNEAKERS ----
  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * (0.098 * torsoW), -0.015, 0);
    legPivot.userData.baseY = -0.015;

    const thighLen = legHeight * 0.5;
    const shinLen = legHeight * 0.5;
    const legScale = (isGirl ? 0.92 : 1.0) * limbT;
    const thighMat =
      outfitStyle.bottom === 'shorts' || outfitStyle.bottom === 'pleated_skirt' ? skinPlainMat : secondaryMat;
    const shinMat =
      outfitStyle.bottom === 'armored_greaves'
        ? accentMat
        : outfitStyle.bottom === 'shorts' || outfitStyle.bottom === 'pleated_skirt'
          ? skinPlainMat
          : secondaryMat;

    const thighPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.056 * legScale, 0.01),
      new THREE.Vector2(0.062 * legScale, thighLen * 0.42),
      new THREE.Vector2(0.073 * legScale, thighLen * 0.85),
      new THREE.Vector2(0.068 * legScale, thighLen),
      new THREE.Vector2(0, thighLen),
    ];
    const thigh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(thighPts, 32)), thighMat);
    thigh.position.y = -thighLen;
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    legPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -thighLen, 0);
    legPivot.add(shinPivot);

    const knee = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054 * legScale, 18, 14)), shinMat);
    knee.scale.set(0.96, 1.02, 1.06);
    shinPivot.add(knee);

    const shinPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.039 * legScale, 0.01),
      new THREE.Vector2(0.044 * legScale, shinLen * 0.25),
      new THREE.Vector2(0.056 * legScale, shinLen * 0.58),
      new THREE.Vector2(0.053 * legScale, shinLen * 0.84),
      new THREE.Vector2(0.049 * legScale, shinLen),
      new THREE.Vector2(0, shinLen),
    ];
    const shinGeo = new THREE.LatheGeometry(shinPts, 32);
    // Natural gastrocnemius calf contour rearward
    const shPos = shinGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < shPos.count; i++) {
      const sy = shPos.getY(i);
      const sz = shPos.getZ(i);
      if (sz < -0.01 && sy > shinLen * 0.25 && sy < shinLen * 0.88) {
        shPos.setZ(i, sz - gauss(sy - shinLen * 0.62, shinLen * 0.22) * 0.011);
      }
    }
    shinGeo.computeVertexNormals();
    const shin = new THREE.Mesh(trackGeo(shinGeo), shinMat);
    shin.position.y = -shinLen;
    shin.castShadow = true;
    shin.receiveShadow = true;
    shinPivot.add(shin);

    // Ribbed crew sock cuff emerging neatly out of sneaker collar
    const sock = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.044 * legScale, 0.042 * legScale, 0.068, 24)),
      sockMat
    );
    sock.position.set(0, -shinLen + 0.008, -0.01);
    shinPivot.add(sock);

    // Detailed studio sneaker (flush at y = -shinLen - footHeight + 0.015 so root feet sit at y = 0.0)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -shinLen - footHeight + 0.015, 0.0);

    const sole = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.118 * limbT, 0.028, 0.222, 4, 0.012)),
      soleMat
    );
    sole.position.set(0, 0.014, 0.028);
    sole.castShadow = true;
    sole.receiveShadow = true;
    shoeGroup.add(sole);

    const soleRim = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.121 * limbT, 0.004, 0.224, 2, 0.002)),
      darkTrimMat
    );
    soleRim.position.set(0, 0.025, 0.028);
    shoeGroup.add(soleRim);

    const upper = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.108 * limbT, 0.068, 0.172, 4, 0.026)),
      shoeMat
    );
    upper.position.set(0, 0.056, 0.004);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const vamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054 * limbT, 20, 14)), shoeMat);
    vamp.scale.set(1.0, 0.62, 1.3);
    vamp.position.set(0, 0.04, 0.088);
    vamp.castShadow = true;
    shoeGroup.add(vamp);

    const collarRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.044 * legScale, 0.009, 10, 26)),
      cottonWhiteMat
    );
    collarRim.rotation.x = Math.PI / 2 - 0.08;
    collarRim.scale.set(1.0, 1.18, 1.0);
    collarRim.position.set(0, 0.094, -0.016);
    shoeGroup.add(collarRim);

    const tongue = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.048 * limbT, 0.048, 0.016, 3, 0.006)),
      shoeMat
    );
    tongue.position.set(0, 0.084, 0.036);
    tongue.rotation.x = -0.35;
    shoeGroup.add(tongue);

    // Flat woven cotton shoelaces + brushed metal eyelets + tied bow loops
    for (let l = 0; l < 3; l++) {
      const ly = 0.058 + l * 0.014;
      const lz = 0.076 - l * 0.019;
      const lacePts = [
        new THREE.Vector3(-0.028 * limbT, ly - 0.002, lz - 0.004),
        new THREE.Vector3(0, ly + 0.003, lz + 0.006),
        new THREE.Vector3(0.028 * limbT, ly - 0.002, lz - 0.004),
      ];
      shoeGroup.add(new THREE.Mesh(trackGeo(buildHairLock(lacePts, 0.0046, 1.0, 0.44, 8, 12)), cottonWhiteMat));
      for (const s of [-1, 1] as const) {
        const eyelet = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0038, 0.0013, 8, 12)), metalMat);
        eyelet.position.set(s * 0.029 * limbT, ly - 0.001, lz - 0.004);
        eyelet.rotation.y = s * Math.PI * 0.42;
        shoeGroup.add(eyelet);
      }
    }
    for (const s of [-1, 1] as const) {
      const bowLoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0105, 0.0025, 8, 14)), cottonWhiteMat);
      bowLoop.position.set(s * 0.012, 0.096, 0.044);
      bowLoop.scale.set(1.25, 0.62, 0.72);
      bowLoop.rotation.set(0.32, s * -0.25, s * 0.42);
      shoeGroup.add(bowLoop);
    }

    const pullLoop = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.011, 0.0026, 8, 14, Math.PI)),
      accentMat
    );
    pullLoop.position.set(0, 0.09, -0.068);
    pullLoop.rotation.set(0.35, 0, 0);
    shoeGroup.add(pullLoop);

    shinPivot.add(shoeGroup);
    bodyPivot.add(legPivot);
    return { legPivot, shinPivot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // ---- ORBITING COMPANION ----
  let companionPivot: THREE.Group | undefined;
  let companionBody: THREE.Group | undefined;
  if (blueprint.companion !== 'none') {
    companionPivot = new THREE.Group();
    companionPivot.position.set(0, 0.58, 0);
    companionBody = new THREE.Group();
    companionBody.position.set(0.46, 0.22, 0.14);

    if (blueprint.companion === 'floating_drone') {
      const shell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.088, 18, 14)), secondaryMat);
      companionBody.add(shell);
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 12, 10)), glowMat);
      eye.position.set(0, 0, 0.078);
      companionBody.add(eye);
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.125, 0.01, 8, 24)), metalMat);
      ring.rotation.x = Math.PI * 0.45;
      companionBody.add(ring);
      haloRings.push(ring);
    } else if (blueprint.companion === 'glow_spirit') {
      const core = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 16, 14)), glowMat);
      companionBody.add(core);
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.032, 0.095, 6)), cottonWhiteMat);
        w.position.set(s * 0.085, 0.02, -0.02);
        w.rotation.z = s * -0.9;
        companionBody.add(w);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.056, 0)), i % 2 === 0 ? glowMat : accentMat);
        crystal.position.set(Math.cos(a) * 0.36, (i - 1) * 0.14, Math.sin(a) * 0.28);
        crystal.scale.set(0.75, 1.5, 0.75);
        companionPivot.add(crystal);
      }
    }
    companionPivot.add(companionBody);
    bodyPivot.add(companionPivot);
  }

  // ---- PHOTO-HYBRID FACE OVERLAY (Exact alignment onto 128x96 sculpted head!) ----
  const initialHybridPortrait =
    blueprint.faceOverlayMode === 'photo_hybrid' && config.portrait?.dataUrl
      ? { ...config.portrait, mode: 'photo_face' as const }
      : undefined;
  const portraitController = attachPortraitFaceOverlay(
    headPivot,
    (x, y, radius = 0.02) => sampleHeadSurfaceZ(headGeo, x, y, radius),
    initialHybridPortrait,
    pal.skin,
    maxAnisotropy
  );

  root.scale.setScalar(hScale);

  const generatedHandles: GeneratedRigHandles = {
    blueprint,
    bodyBaseY: hipY,
    leftWingPivot,
    rightWingPivot,
    capePivot,
    tailPivot,
    companionPivot,
    companionBody,
    propPivot,
    haloRings,
    jetpackFlames,
    earPivots,
    emissiveMaterials,
    baseEmissiveIntensity: hasGlow ? Math.max(0.25, surface.emissiveStrength * 0.85) : 0,
    leftShinPivot: leftLeg.shinPivot,
    rightShinPivot: rightLeg.shinPivot,
    hipBaseY: hipY,
  };
  root.userData.generatedRig = generatedHandles;

  let lastPortraitKey = '';
  const applyPortraitConfig = (portrait: AvatarPortraitConfig | undefined, skinToneHex: string) => {
    const usePhoto = blueprint.faceOverlayMode === 'photo_hybrid' && Boolean(portrait?.dataUrl);
    const activePortrait = usePhoto && portrait ? { ...portrait, mode: 'photo_face' as const } : undefined;
    const hideProcedural = Boolean(activePortrait);
    eyePivots.forEach((p) => {
      p.visible = !hideProcedural;
    });
    eyelids.forEach((p) => {
      p.visible = !hideProcedural;
    });
    lowerEyelids.forEach((p) => {
      p.visible = !hideProcedural;
    });
    eyebrows.forEach((p) => {
      p.visible = !hideProcedural;
    });
    proceduralOnlyFaceNodes.forEach((n) => {
      n.visible = !hideProcedural;
    });
    mouthUpper.visible = !hideProcedural && headStyle.eyeStyle !== 'visor_bar';
    mouthLower.visible = !hideProcedural && headStyle.eyeStyle !== 'visor_bar';
    mouthSeam.visible = !hideProcedural && headStyle.eyeStyle !== 'visor_bar';
    if (hideProcedural) {
      mouthCavity.visible = false;
      teethArc.visible = false;
      lowerTeethArc.visible = false;
      tongueMesh.visible = false;
    }
    const key = activePortrait
      ? `${activePortrait.dataUrl.slice(0, 64)}|${activePortrait.zoom}|${activePortrait.offsetX}|${activePortrait.offsetY}|${activePortrait.blend}|${skinToneHex}`
      : 'none';
    if (key === lastPortraitKey) return;
    lastPortraitKey = key;
    portraitController.applyConfig(activePortrait, skinToneHex);
  };

  applyPortraitConfig(config.portrait, pal.skin);

  const updatePortraitAnimation = (
    blinkAmtOrState: number | PortraitExpressionState,
    jawOpenAmt = 0
  ) => {
    if (typeof blinkAmtOrState === 'number') {
      portraitController.updateAnimation({
        blinkAmt: blinkAmtOrState,
        jawOpenAmt,
      });
    } else {
      portraitController.updateAnimation(blinkAmtOrState);
    }
  };

  const dispose = () => {
    portraitController.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const d of disposables) d.dispose();
  };

  return {
    root,
    bodyPivot,
    neckPivot,
    headPivot,
    leftArmPivot: leftArm.armPivot,
    rightArmPivot: rightArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftHandPivot: leftArm.handPivot,
    rightHandPivot: rightArm.handPivot,
    leftLegPivot: leftLeg.legPivot,
    rightLegPivot: rightLeg.legPivot,
    eyePivots,
    mouthUpper,
    mouthLower,
    mouthSeam,
    mouthCavity,
    teethArc,
    lowerTeethArc,
    tongueMesh,
    eyelids,
    lowerEyelids,
    eyebrows,
    nostrilWings,
    cheekNodes,
    mouthCornerNodes,
    nasolabialNodes: microCreases?.nasolabialNodes,
    glabellaCrease: microCreases?.glabellaCrease,
    foreheadLines: microCreases?.foreheadLines,
    tearDrops,
    hairGroup,
    mouthRestY,
    accentMeshes,
    deskEqBars: [],
    applyRealismParams: () => {},
    applyPortraitConfig,
    updatePortraitAnimation,
    dispose,
  };
}

function BoxWithBevel(w: number, h: number, d: number): RoundedBoxGeometry {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.25);
}
