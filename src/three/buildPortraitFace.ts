import * as THREE from 'three';
import { buildPortraitTextureCanvas } from '../utils/imageToCharacter';
import { dampVisemeWeight, type VisemeRigWeights } from './phoneticViseme';
import type { AvatarPortraitConfig } from '../types/studio';

export interface PortraitExpressionState {
  dt?: number;
  blinkAmt: number;
  blinkLeftAmt?: number;
  blinkRightAmt?: number;
  blinkGazeDip?: number;
  jawOpenAmt: number;
  visemeRig?: VisemeRigWeights;
  smile?: number;
  frown?: number;
  smirk?: number;
  cheekLift?: number;
  nostrilFlare?: number;
  upperLipRaise?: number;
  chinRaise?: number;
  jawShiftX?: number;
  browLift?: number;
  browFurrow?: number;
  eyeSquint?: number;
  eyeWiden?: number;
  speaking?: boolean;
}

export interface PortraitFaceController {
  group: THREE.Group;
  applyConfig: (portrait: AvatarPortraitConfig | undefined, skinToneHex: string) => void;
  updateAnimation: (
    blinkAmtOrState: number | PortraitExpressionState,
    jawOpenAmt?: number
  ) => void;
  dispose: () => void;
}

/**
 * Generates a curved 3D facial shell snapped directly onto the sculpted head mesh
 * surface so an uploaded still portrait hugs cheekbones, brow, nose, and jawline
 * instead of floating like a flat billboard.
 */
function createCurvedFaceShellGeometry(
  sampleSurfaceZ: (x: number, y: number, radius?: number) => number,
  width = 0.34,
  height = 0.42,
  segX = 64,
  segY = 64
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - 0.015;
    const nx = x / (width * 0.5);
    const ny = (y + 0.015) / (height * 0.5);
    const radial = Math.min(1.2, Math.sqrt(nx * nx + ny * ny));
    const headZ = sampleSurfaceZ(x, y, 0.02);
    // Gentle forward relief down the nose bridge & chin hugging the sculpted head mesh
    const noseRelief =
      Math.exp(-(x * x) / (2 * 0.028 * 0.028) - ((y + 0.01) * (y + 0.01)) / (2 * 0.055 * 0.055)) *
      0.007;
    const edgePull = radial > 0.7 ? (radial - 0.7) * 0.016 : 0;
    const z = headZ + 0.004 + noseRelief - edgePull;
    pos.setY(i, y);
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSoftPatchTexture(colorHex: string, squashY = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.save();
    ctx.translate(64, 64);
    ctx.scale(1, squashY);
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, 56);
    grad.addColorStop(0, colorHex);
    grad.addColorStop(0.65, colorHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEyelidLashTexture(colorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.save();
    ctx.translate(64, 62);
    ctx.scale(1, 0.54);
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, 56);
    grad.addColorStop(0, colorHex);
    grad.addColorStop(0.68, colorHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft curved dark lashline shadow along the closing lower lid edge
    ctx.save();
    ctx.strokeStyle = 'rgba(26,16,14,0.68)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(22, 68);
    ctx.quadraticCurveTo(64, 86, 106, 68);
    ctx.stroke();

    // Subtle upper eyelid crease shadow near top of closing lid
    ctx.strokeStyle = 'rgba(56,30,24,0.22)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(28, 42);
    ctx.quadraticCurveTo(64, 30, 100, 42);
    ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTeethStripTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 48);
    const grad = ctx.createLinearGradient(0, 0, 0, 44);
    grad.addColorStop(0, 'rgba(225,216,208,0.0)');
    grad.addColorStop(0.18, 'rgba(244,239,232,0.96)');
    grad.addColorStop(0.82, 'rgba(232,226,218,0.94)');
    grad.addColorStop(1, 'rgba(180,150,145,0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(8, 6, 112, 34, 14);
    ctx.fill();
    // Subtle tooth-edge divisions
    ctx.strokeStyle = 'rgba(130,108,104,0.28)';
    ctx.lineWidth = 1.5;
    for (let x = 28; x <= 100; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, 34);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTonguePatchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 64);
    const grad = ctx.createRadialGradient(64, 34, 8, 64, 34, 52);
    grad.addColorStop(0, 'rgba(204,102,108,0.96)');
    grad.addColorStop(0.65, 'rgba(162,72,78,0.9)');
    grad.addColorStop(1, 'rgba(92,30,36,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(64, 34, 50, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function attachPortraitFaceOverlay(
  headPivot: THREE.Group,
  sampleSurfaceZ: (x: number, y: number, radius?: number) => number,
  initialPortrait: AvatarPortraitConfig | undefined,
  initialSkinTone: string,
  maxAnisotropy = 8
): PortraitFaceController {
  const group = new THREE.Group();
  group.name = 'portrait_face_overlay';
  group.visible = false;
  headPivot.add(group);

  const shellGeo = createCurvedFaceShellGeometry(sampleSurfaceZ);
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    roughness: 0.72,
    metalness: 0.0,
    normalScale: new THREE.Vector2(0.38, 0.38),
    clearcoat: 0.03,
    clearcoatRoughness: 0.56,
    sheen: 0.24,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color('#FFD9C2'),
    envMapIntensity: 0.76,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  const shellMesh = new THREE.Mesh(shellGeo, shellMat);
  shellMesh.renderOrder = 4;
  group.add(shellMesh);

  // Subtle curved eyelid blink patches with lashline contour aligned to portrait eye zone
  const lidTex = createEyelidLashTexture(initialSkinTone || '#D4A582');
  const lidMat = new THREE.MeshPhysicalMaterial({
    map: lidTex,
    roughness: 0.74,
    metalness: 0.0,
    sheen: 0.18,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color('#FFD9C2'),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const lidGeo = new THREE.PlaneGeometry(0.088, 0.052);
  const eyeY = 0.008;
  const eyeX = 0.068;
  const eyeZ = sampleSurfaceZ(eyeX, eyeY, 0.02) + 0.016;

  const leftLid = new THREE.Mesh(lidGeo, lidMat);
  leftLid.position.set(-eyeX, eyeY, eyeZ);
  leftLid.rotation.y = -0.14;
  leftLid.scale.set(1, 0.001, 1);
  leftLid.renderOrder = 5;
  group.add(leftLid);

  const rightLid = new THREE.Mesh(lidGeo, lidMat);
  rightLid.position.set(eyeX, eyeY, eyeZ);
  rightLid.rotation.y = 0.14;
  rightLid.scale.set(1, 0.001, 1);
  rightLid.renderOrder = 5;
  group.add(rightLid);

  // Multi-layered 15-viseme talking mouth rig mounted flush on lower portrait face
  const mouthY = -0.098;
  const mouthZ = sampleSurfaceZ(0, mouthY, 0.02) + 0.014;

  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, mouthY, mouthZ);
  group.add(mouthGroup);

  // 1. Soft inner oral cavity
  const mouthTex = createSoftPatchTexture('#1E090D', 0.56);
  const mouthMat = new THREE.MeshBasicMaterial({
    map: mouthTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mouthGeo = new THREE.PlaneGeometry(0.096, 0.048);
  const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
  mouthMesh.renderOrder = 5;
  mouthGroup.add(mouthMesh);

  // 2. Subtle upper teeth row (glints during SS / CH / E / I / FF / AA / smiles)
  const teethTex = createTeethStripTexture();
  const teethMat = new THREE.MeshBasicMaterial({
    map: teethTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const teethGeo = new THREE.PlaneGeometry(0.068, 0.015);
  const teethMesh = new THREE.Mesh(teethGeo, teethMat);
  teethMesh.position.set(0, 0.008, 0.002);
  teethMesh.renderOrder = 6;
  mouthGroup.add(teethMesh);

  // 3. Soft tongue tip (lifts gently on TH / DD / nn / RR & open vowels)
  const tongueTex = createTonguePatchTexture();
  const tongueMat = new THREE.MeshBasicMaterial({
    map: tongueTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const tongueGeo = new THREE.PlaneGeometry(0.048, 0.02);
  const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
  tongueMesh.position.set(0, -0.008, 0.0015);
  tongueMesh.renderOrder = 6;
  mouthGroup.add(tongueMesh);

  // 4. Outer subtle lip crease / pressed-lip seam for bilabial M/B/P closures
  const pressTex = createSoftPatchTexture('#5D2E2E', 0.22);
  const pressMat = new THREE.MeshBasicMaterial({
    map: pressTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const pressGeo = new THREE.PlaneGeometry(0.088, 0.02);
  const pressMesh = new THREE.Mesh(pressGeo, pressMat);
  pressMesh.position.set(0, 0.001, 0.0025);
  pressMesh.renderOrder = 7;
  mouthGroup.add(pressMesh);

  let currentColorTex: THREE.CanvasTexture | null = null;
  let currentBumpTex: THREE.CanvasTexture | null = null;
  let currentLidSkinHex = initialSkinTone || '#D4A582';
  let lastRenderKey = '';
  let loadSeq = 0;
  let disposed = false;

  // Smooth state so frame-to-frame photo visemes coarticulate fluidly
  let smJaw = 0;
  let smWide = 0;
  let smRound = 0;
  let smPress = 0;
  let smTeeth = 0;
  let smTongue = 0;
  let smPucker = 0;

  const applyConfig = (portrait: AvatarPortraitConfig | undefined, skinToneHex: string) => {
    const active = Boolean(portrait?.dataUrl && portrait.mode === 'photo_face');
    group.visible = active;
    if (!active || !portrait) return;

    shellMat.opacity = Math.max(0.25, Math.min(1, portrait.blend ?? 0.96));

    if (skinToneHex && skinToneHex !== currentLidSkinHex) {
      currentLidSkinHex = skinToneHex;
      const nextLidTex = createEyelidLashTexture(skinToneHex);
      lidMat.map?.dispose();
      lidMat.map = nextLidTex;
      lidMat.needsUpdate = true;
    }

    const renderKey = `${portrait.dataUrl.slice(0, 64)}:${portrait.dataUrl.length}|${(portrait.zoom ?? 1).toFixed(2)}|${(portrait.offsetX ?? 0).toFixed(2)}|${(portrait.offsetY ?? 0).toFixed(2)}|${skinToneHex}`;
    if (renderKey === lastRenderKey) return;
    lastRenderKey = renderKey;

    const seq = ++loadSeq;
    void buildPortraitTextureCanvas(portrait.dataUrl, portrait, skinToneHex)
      .then(({ colorCanvas, normalCanvas }) => {
        if (disposed || seq !== loadSeq) return;
        const aniso = Math.max(1, Math.min(16, maxAnisotropy));

        const nextColor = new THREE.CanvasTexture(colorCanvas);
        nextColor.colorSpace = THREE.SRGBColorSpace;
        nextColor.anisotropy = aniso;
        nextColor.generateMipmaps = true;
        nextColor.minFilter = THREE.LinearMipmapLinearFilter;
        nextColor.magFilter = THREE.LinearFilter;
        nextColor.needsUpdate = true;

        const nextNormal = new THREE.CanvasTexture(normalCanvas);
        nextNormal.colorSpace = THREE.NoColorSpace;
        nextNormal.anisotropy = aniso;
        nextNormal.generateMipmaps = true;
        nextNormal.minFilter = THREE.LinearMipmapLinearFilter;
        nextNormal.magFilter = THREE.LinearFilter;
        nextNormal.needsUpdate = true;

        currentColorTex?.dispose();
        currentBumpTex?.dispose();
        currentColorTex = nextColor;
        currentBumpTex = nextNormal;

        shellMat.map = nextColor;
        shellMat.normalMap = nextNormal;
        shellMat.needsUpdate = true;
      })
      .catch(() => {
        // Keep previous texture safely if decode fails
      });
  };

  const updateAnimation = (
    blinkAmtOrState: number | PortraitExpressionState,
    jawOpenAmt = 0
  ) => {
    if (!group.visible) return;

    const state: PortraitExpressionState =
      typeof blinkAmtOrState === 'number'
        ? { blinkAmt: blinkAmtOrState, jawOpenAmt }
        : blinkAmtOrState;

    const bLeft = Math.max(0, Math.min(1, state.blinkLeftAmt ?? state.blinkAmt));
    const bRight = Math.max(0, Math.min(1, state.blinkRightAmt ?? state.blinkAmt));
    const gazeDip = Math.max(0, Math.min(1, state.blinkGazeDip ?? 0));
    const squint = Math.max(0, Math.min(1, state.eyeSquint ?? 0));
    const widen = Math.max(0, Math.min(1, state.eyeWiden ?? 0));
    const cheekLift = Math.max(0, Math.min(1, state.cheekLift ?? 0));
    const nostrilFlare = Math.max(0, Math.min(1, state.nostrilFlare ?? 0));
    const upperLipRaise = Math.max(0, Math.min(1, state.upperLipRaise ?? 0));
    const chinRaise = Math.max(0, Math.min(1, state.chinRaise ?? 0));
    const jawShiftX = Math.max(-1, Math.min(1, state.jawShiftX ?? 0));
    const smirk = Math.max(-1, Math.min(1, state.smirk ?? 0));
    const browLift = Math.max(0, Math.min(1, state.browLift ?? 0));
    const browFurrow = Math.max(0, Math.min(1, state.browFurrow ?? 0));

    const lidLeftAmt = Math.max(bLeft, squint * 0.34 * (1 - widen * 0.6));
    const lidRightAmt = Math.max(bRight, squint * 0.34 * (1 - widen * 0.6));
    leftLid.scale.y = lidLeftAmt > 0.04 ? Math.max(0.06, lidLeftAmt * 1.18) : 0.001;
    rightLid.scale.y = lidRightAmt > 0.04 ? Math.max(0.06, lidRightAmt * 1.18) : 0.001;
    leftLid.position.y = eyeY - gazeDip * 0.0022 + widen * 0.0012;
    rightLid.position.y = eyeY - gazeDip * 0.0022 + widen * 0.0012;
    leftLid.visible = lidLeftAmt > 0.04;
    rightLid.visible = lidRightAmt > 0.04;

    const vr = state.visemeRig;
    const dt = typeof state.dt === 'number' && Number.isFinite(state.dt) ? state.dt : 1 / 60;
    const speaking = Boolean(state.speaking);
    const smile = Math.max(0, Math.min(1, state.smile ?? 0));
    const frown = Math.max(0, Math.min(1, state.frown ?? 0));

    const targetPress = vr ? vr.lipPress : 0;
    const targetJaw = Math.max(
      0,
      Math.min(1, vr ? vr.jawOpen * (1 - targetPress * 0.92) : state.jawOpenAmt)
    );
    const targetWide = vr ? vr.lipWide : smile * 0.35;
    const targetRound = vr ? vr.lipRound : 0;
    const targetTeeth = vr ? vr.teethShow : smile * 0.5;
    const targetTongue = vr ? vr.tongueLift : 0;
    const targetPucker = vr ? vr.puckerZ : 0;

    // Frame-rate-independent asymmetric damping: crisp attack on plosives/vowels, smooth release
    smJaw = dampVisemeWeight(smJaw, targetJaw, dt, 32, 18);
    smWide = dampVisemeWeight(smWide, targetWide, dt, 26, 15);
    smRound = dampVisemeWeight(smRound, targetRound, dt, 26, 15);
    smPress = dampVisemeWeight(smPress, targetPress, dt, 38, 20);
    smTeeth = dampVisemeWeight(smTeeth, targetTeeth, dt, 26, 15);
    smTongue = dampVisemeWeight(smTongue, targetTongue, dt, 28, 16);
    smPucker = dampVisemeWeight(smPucker, targetPucker, dt, 26, 15);

    const effectiveOpen = Math.max(0, smJaw * (1 - smPress * 0.9));
    const smileLift = (smile - frown * 0.9) * 0.006 + upperLipRaise * 0.0032 - chinRaise * 0.0018;

    // Shape mouth cavity accurately across all 15 visemes (round O/U, wide E/I/SS, open AA, closed PP)
    const widthScale = Math.max(
      0.54,
      Math.min(1.38, 0.84 + smWide * 0.44 + smile * 0.14 - smRound * 0.4 - smPucker * 0.2)
    );
    const heightScale = Math.max(
      0.13,
      0.17 + effectiveOpen * 1.16 + smRound * 0.26 * effectiveOpen + upperLipRaise * 0.14
    );

    mouthGroup.position.x = jawShiftX * 0.0028 + smirk * 0.0024;
    mouthGroup.position.y = mouthY - effectiveOpen * 0.0062 + smileLift;
    mouthGroup.position.z = mouthZ + smPucker * 0.0024;
    mouthGroup.rotation.z = smirk * 0.032;

    const showCavity = effectiveOpen > 0.05;
    mouthMesh.visible = showCavity;
    if (showCavity) {
      mouthMesh.scale.set(widthScale, heightScale, 1);
      mouthMat.opacity = Math.min(0.86, effectiveOpen * 0.96 + 0.12);
    }

    // Upper teeth glint appears naturally on open vowels, sibilants (S/Z/SH/CH/F/V), & smiles
    const teethVisible =
      (speaking && smTeeth > 0.2 && effectiveOpen > 0.065) ||
      effectiveOpen > 0.17 ||
      (upperLipRaise > 0.35 && smile > 0.2);
    teethMesh.visible = teethVisible;
    if (teethVisible) {
      teethMesh.scale.set(Math.max(0.6, widthScale * 0.96), 0.72 + effectiveOpen * 0.38, 1);
      teethMesh.position.y = 0.0045 + effectiveOpen * 0.0115 + upperLipRaise * 0.0025;
      teethMat.opacity = Math.min(0.9, smTeeth * 0.8 + effectiveOpen * 0.32 + upperLipRaise * 0.2);
    }

    // Tongue tip lifts softly for TH / DD / nn / RR & wide open AA
    const tongueVisible = speaking && effectiveOpen > 0.14 && (smTongue > 0.22 || effectiveOpen > 0.5);
    tongueMesh.visible = tongueVisible;
    if (tongueVisible) {
      tongueMesh.scale.set(Math.max(0.6, widthScale * 0.78), 0.65 + smTongue * 0.5, 1);
      tongueMesh.position.y = -0.007 - effectiveOpen * 0.005 + smTongue * 0.009;
      tongueMat.opacity = Math.min(0.84, effectiveOpen * 0.62 + smTongue * 0.4);
    }

    // Pressed-lip seam closes cleanly on M / B / P bilabial closures
    const showPress = speaking && smPress > 0.3 && effectiveOpen < 0.24;
    pressMesh.visible = showPress;
    if (showPress) {
      pressMesh.scale.set(0.84 + smWide * 0.12 - smRound * 0.2, 0.74 + smPress * 0.44, 1);
      pressMat.opacity = Math.min(0.66, smPress * 0.72);
    }

    // Organic subtle jaw/chin elongation, cheek flare & brow tension so the whole photo breathes
    shellMesh.scale.x = 1 - smPucker * 0.015 + smile * 0.01 + cheekLift * 0.008 + nostrilFlare * 0.006;
    shellMesh.scale.y = 1 + effectiveOpen * 0.024 + browLift * 0.008 - browFurrow * 0.006 - chinRaise * 0.005;
    shellMesh.position.x = jawShiftX * 0.0012;
  };

  applyConfig(initialPortrait, initialSkinTone);

  return {
    group,
    applyConfig,
    updateAnimation,
    dispose: () => {
      disposed = true;
      shellGeo.dispose();
      shellMat.dispose();
      lidGeo.dispose();
      lidMat.dispose();
      mouthGeo.dispose();
      mouthMat.dispose();
      teethGeo.dispose();
      teethMat.dispose();
      tongueGeo.dispose();
      tongueMat.dispose();
      pressGeo.dispose();
      pressMat.dispose();
      currentColorTex?.dispose();
      currentBumpTex?.dispose();
      lidMat.map?.dispose();
      mouthTex.dispose();
      teethTex.dispose();
      tongueTex.dispose();
      pressTex.dispose();
    },
  };
}
