import * as THREE from 'three';
import { buildPortraitTextureCanvas } from '../utils/imageToCharacter';
import type { AvatarPortraitConfig } from '../types/studio';

export interface PortraitFaceController {
  group: THREE.Group;
  applyConfig: (portrait: AvatarPortraitConfig | undefined, skinToneHex: string) => void;
  updateAnimation: (blinkAmt: number, jawOpenAmt: number) => void;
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
  segX = 36,
  segY = 36
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - 0.015;
    // Slight cylindrical/oval wrap pull back at outer edges so the mask hugs the cheeks
    const nx = x / (width * 0.5);
    const ny = (y + 0.015) / (height * 0.5);
    const radial = Math.min(1.2, Math.sqrt(nx * nx + ny * ny));
    const headZ = sampleSurfaceZ(x, y, 0.02);
    // Gentle forward relief down the nose bridge & chin for realistic 3D parallax
    const noseRelief =
      Math.exp(-(x * x) / (2 * 0.028 * 0.028) - ((y + 0.01) * (y + 0.01)) / (2 * 0.055 * 0.055)) *
      0.016;
    const edgePull = radial > 0.72 ? (radial - 0.72) * 0.012 : 0;
    const z = headZ + 0.012 + noseRelief - edgePull;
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

export function attachPortraitFaceOverlay(
  headPivot: THREE.Group,
  sampleSurfaceZ: (x: number, y: number, radius?: number) => number,
  initialPortrait: AvatarPortraitConfig | undefined,
  initialSkinTone: string
): PortraitFaceController {
  const group = new THREE.Group();
  group.name = 'portrait_face_overlay';
  group.visible = false;
  headPivot.add(group);

  const shellGeo = createCurvedFaceShellGeometry(sampleSurfaceZ);
  const shellMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.56,
    metalness: 0.02,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    bumpScale: 0.011,
  });
  const shellMesh = new THREE.Mesh(shellGeo, shellMat);
  shellMesh.renderOrder = 4;
  group.add(shellMesh);

  // Subtle curved eyelid blink patches aligned to typical portrait eye zone
  const lidTex = createSoftPatchTexture(initialSkinTone || '#D4A582', 0.52);
  const lidMat = new THREE.MeshStandardMaterial({
    map: lidTex,
    roughness: 0.62,
    metalness: 0,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const lidGeo = new THREE.PlaneGeometry(0.088, 0.052);
  const eyeY = 0.024;
  const eyeX = 0.068;
  const eyeZ = sampleSurfaceZ(eyeX, eyeY, 0.02) + 0.028;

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

  // Subtle lip-sync mouth aperture aligned to lower face for talking animation
  const mouthTex = createSoftPatchTexture('#210B0E', 0.45);
  const mouthMat = new THREE.MeshBasicMaterial({
    map: mouthTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mouthGeo = new THREE.PlaneGeometry(0.095, 0.044);
  const mouthY = -0.098;
  const mouthZ = sampleSurfaceZ(0, mouthY, 0.02) + 0.024;
  const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
  mouthMesh.position.set(0, mouthY, mouthZ);
  mouthMesh.renderOrder = 5;
  group.add(mouthMesh);

  let currentColorTex: THREE.CanvasTexture | null = null;
  let currentBumpTex: THREE.CanvasTexture | null = null;
  let currentLidSkinHex = initialSkinTone || '#D4A582';
  let lastRenderKey = '';
  let loadSeq = 0;
  let disposed = false;

  const applyConfig = (portrait: AvatarPortraitConfig | undefined, skinToneHex: string) => {
    const active = Boolean(portrait?.dataUrl && portrait.mode === 'photo_face');
    group.visible = active;
    if (!active || !portrait) return;

    shellMat.opacity = Math.max(0.25, Math.min(1, portrait.blend ?? 0.96));

    if (skinToneHex && skinToneHex !== currentLidSkinHex) {
      currentLidSkinHex = skinToneHex;
      const nextLidTex = createSoftPatchTexture(skinToneHex, 0.52);
      lidMat.map?.dispose();
      lidMat.map = nextLidTex;
      lidMat.needsUpdate = true;
    }

    const renderKey = `${portrait.dataUrl.slice(0, 64)}:${portrait.dataUrl.length}|${(portrait.zoom ?? 1).toFixed(2)}|${(portrait.offsetX ?? 0).toFixed(2)}|${(portrait.offsetY ?? 0).toFixed(2)}|${skinToneHex}`;
    if (renderKey === lastRenderKey) return;
    lastRenderKey = renderKey;

    const seq = ++loadSeq;
    void buildPortraitTextureCanvas(portrait.dataUrl, portrait, skinToneHex)
      .then(({ colorCanvas, bumpCanvas }) => {
        if (disposed || seq !== loadSeq) return;
        const nextColor = new THREE.CanvasTexture(colorCanvas);
        nextColor.colorSpace = THREE.SRGBColorSpace;
        nextColor.needsUpdate = true;

        const nextBump = new THREE.CanvasTexture(bumpCanvas);
        nextBump.needsUpdate = true;

        currentColorTex?.dispose();
        currentBumpTex?.dispose();
        currentColorTex = nextColor;
        currentBumpTex = nextBump;

        shellMat.map = nextColor;
        shellMat.bumpMap = nextBump;
        shellMat.needsUpdate = true;
      })
      .catch(() => {
        // Keep previous texture safely if decode fails
      });
  };

  const updateAnimation = (blinkAmt: number, jawOpenAmt: number) => {
    if (!group.visible) return;
    const b = Math.max(0, Math.min(1, blinkAmt));
    const lidScaleY = b > 0.04 ? Math.max(0.06, b * 1.15) : 0.001;
    leftLid.scale.y = lidScaleY;
    rightLid.scale.y = lidScaleY;
    leftLid.visible = b > 0.04;
    rightLid.visible = b > 0.04;

    const j = Math.max(0, Math.min(1, jawOpenAmt));
    mouthMesh.visible = j > 0.06;
    if (j > 0.06) {
      mouthMesh.scale.set(0.82 + j * 0.34, 0.25 + j * 1.05, 1);
      mouthMesh.position.y = mouthY - j * 0.014;
      mouthMat.opacity = Math.min(0.76, j * 0.85);
    }
    // Subtle organic jaw/chin stretch so the projected face feels alive when speaking
    shellMesh.scale.y = 1 + j * 0.018;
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
      currentColorTex?.dispose();
      currentBumpTex?.dispose();
      lidMat.map?.dispose();
      mouthTex.dispose();
    },
  };
}
