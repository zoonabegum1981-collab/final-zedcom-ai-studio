import * as THREE from 'three';
import type { AvatarRig } from './buildAvatarRig';
import type { GeneratedRigHandles } from './buildGeneratedAvatarRig';
import type { GeneratedAvatarAnimClip, SceneMood } from '../types/studio';

export const GENERATED_ANIM_CLIP_OPTIONS: Array<{
  id: GeneratedAvatarAnimClip;
  label: string;
  short: string;
}> = [
  { id: 'idle_hero', label: 'Hero Idle', short: 'Idle' },
  { id: 'wave_greet', label: 'Wave Hello', short: 'Wave' },
  { id: 'walk_stride', label: 'Walk Stride', short: 'Walk' },
  { id: 'bounce_groove', label: 'Groove Bounce', short: 'Groove' },
  { id: 'power_pose', label: 'Power Pose', short: 'Power' },
  { id: 'magic_cast', label: 'Magic Cast', short: 'Cast' },
  { id: 'fly_hover', label: 'Fly & Hover', short: 'Hover' },
  { id: 'dance_pop', label: 'Pop Dance', short: 'Dance' },
  { id: 'martial_ready', label: 'Combat Ready', short: 'Combat' },
  { id: 'laugh_cheer', label: 'Cheer & Jump', short: 'Cheer' },
  { id: 'think_nod', label: 'Think & Nod', short: 'Think' },
  { id: 'look_scan', label: 'Look & Scan', short: 'Scan' },
];

export interface GeneratedAnimParams {
  dt: number;
  elapsed: number;
  clip: GeneratedAvatarAnimClip;
  speaking: boolean;
  lipOpen: number;
  gestureIntensity: number;
  mood?: SceneMood;
  headEmoteX?: number;
  headEmoteY?: number;
  headEmoteZ?: number;
  audioEnergy?: number;
  vocalOnset?: number;
  baseX?: number;
  baseZ?: number;
  baseYaw?: number;
}

/**
 * Animates a newly generated procedural 3D avatar with 12 bespoke full-body clips
 * plus continuous secondary physics (wing flap, cape billow, tail wag, ear twitch,
 * orbiting companion, jetpack flame flicker, halo ring spin, emissive breath).
 */
export function applyGeneratedAvatarAnimations(
  rig: AvatarRig,
  handles: GeneratedRigHandles,
  p: GeneratedAnimParams
): void {
  const { dt, elapsed, clip, speaking, lipOpen, gestureIntensity: g, headEmoteX = 0, headEmoteY = 0, headEmoteZ = 0, audioEnergy = 0, vocalOnset = 0, baseX = 0, baseZ = 0, baseYaw = 0 } = p;
  const prof = handles.blueprint.animationProfile;
  const energy = THREE.MathUtils.clamp((prof.energy || 1.0) * (0.7 + g * 0.35), 0.35, 1.8);
  const spd = THREE.MathUtils.clamp(prof.swaySpeed || 1.0, 0.5, 1.9);
  const t = elapsed * spd;
  const bobStyle = prof.bobStyle || 'heroic';
  const isRobotic = bobStyle === 'robotic';

  // Step / quantize slight motion feel for robotic avatars
  const rhythm = (freq: number, phase = 0) => {
    const raw = Math.sin(t * freq + phase);
    return isRobotic ? Math.sign(raw) * Math.pow(Math.abs(raw), 0.55) : raw;
  };

  let bodyY = handles.hipBaseY + (prof.hoverHeight || 0);
  let bodyRotX = 0;
  let bodyRotY = 0;
  let bodyRotZ = 0;
  let rootRotY = 0;
  let rootX = 0;

  let lArmX = 0.04;
  let rArmX = 0.04;
  let lArmZ = 0.1;
  let rArmZ = -0.1;
  let lForeX = -0.22;
  let rForeX = -0.22;
  let lLegX = 0;
  let rLegX = 0;
  let lShinX = 0;
  let rShinX = 0;
  let headX = 0;
  let headY = 0;
  let headZ = 0;
  let wingSpeed = 2.4;
  let wingAmp = 0.24;
  let capeLift = 0.08;
  let tailSpeed = 2.8;
  let tailAmp = 0.22;
  let hoverBoost = 0;

  const breath = rhythm(bobStyle === 'bouncy' ? 3.2 : bobStyle === 'floaty' ? 1.5 : 2.0);
  bodyY += breath * (bobStyle === 'bouncy' ? 0.022 : bobStyle === 'floaty' ? 0.042 : 0.014) * energy;

  switch (clip) {
    case 'idle_hero': {
      bodyRotY = rhythm(0.9) * 0.08 * energy;
      bodyRotZ = rhythm(0.55) * 0.025 * energy;
      lArmX = -0.06 + rhythm(1.3) * 0.06;
      rArmX = -0.1 + rhythm(1.3, 1.4) * 0.07;
      lArmZ = 0.18 + breath * 0.03;
      rArmZ = -0.18 - breath * 0.03;
      lForeX = -0.32;
      rForeX = -0.36;
      headY = rhythm(0.75) * 0.09;
      headZ = rhythm(0.55, 0.8) * 0.03;
      break;
    }
    case 'wave_greet': {
      const wave = Math.sin(t * 7.2);
      const lag = Math.sin(t * 7.2 - 0.55);
      rArmX = -2.35;
      rArmZ = -0.28 + wave * 0.28 * energy;
      rForeX = -0.28 + lag * 0.34;
      lArmX = 0.08;
      lArmZ = 0.18;
      lForeX = -0.3;
      bodyRotZ = -0.05 + Math.sin(t * 2.2) * 0.025;
      bodyY += Math.abs(Math.sin(t * 3.6)) * 0.02 * energy;
      headZ = -0.11;
      headY = -0.06 + Math.sin(t * 1.4) * 0.07;
      break;
    }
    case 'walk_stride': {
      const ph = t * 5.6 * (0.85 + energy * 0.2);
      const s = Math.sin(ph);
      lLegX = s * 0.52 * energy;
      rLegX = -s * 0.52 * energy;
      lShinX = Math.max(0, -s) * 0.55 * energy;
      rShinX = Math.max(0, s) * 0.55 * energy;
      lArmX = -s * 0.56 * energy;
      rArmX = s * 0.56 * energy;
      lForeX = -0.34 - Math.max(0, s) * 0.35;
      rForeX = -0.34 - Math.max(0, -s) * 0.35;
      bodyY += Math.abs(s) * 0.032 * energy;
      bodyRotX = 0.08;
      bodyRotY = -s * 0.11;
      bodyRotZ = -s * 0.032;
      capeLift = 0.32 + Math.abs(s) * 0.18;
      wingSpeed = 4.2;
      wingAmp = 0.32;
      break;
    }
    case 'bounce_groove': {
      const beat = t * 5.4;
      const dip = Math.abs(Math.sin(beat));
      bodyY += dip * 0.055 * energy - 0.015;
      bodyRotZ = Math.sin(beat * 0.5) * 0.08 * energy;
      bodyRotY = Math.sin(beat * 0.5 + 0.5) * 0.16 * energy;
      lArmX = -0.58 - Math.sin(beat) * 0.28;
      rArmX = -0.58 + Math.sin(beat) * 0.28;
      lArmZ = 0.28;
      rArmZ = -0.28;
      lForeX = -1.05 + Math.cos(beat) * 0.24;
      rForeX = -1.05 - Math.cos(beat) * 0.24;
      lLegX = -dip * 0.16;
      rLegX = -dip * 0.16;
      lShinX = dip * 0.3;
      rShinX = dip * 0.3;
      headX = Math.sin(beat * 2) * 0.09 * energy;
      headZ = Math.sin(beat * 0.5) * 0.08;
      tailSpeed = 6.2;
      tailAmp = 0.42;
      break;
    }
    case 'power_pose': {
      bodyY += 0.02 + Math.sin(t * 2.0) * 0.012;
      bodyRotX = -0.06;
      bodyRotY = Math.sin(t * 0.8) * 0.1;
      lArmX = -0.52;
      rArmX = -1.65 + Math.sin(t * 2.4) * 0.08;
      lArmZ = 0.58;
      rArmZ = -0.45;
      lForeX = -1.1;
      rForeX = -0.35;
      lLegX = -0.08;
      rLegX = 0.12;
      headX = -0.08;
      headY = -0.14;
      capeLift = 0.48;
      wingSpeed = 3.4;
      wingAmp = 0.42;
      hoverBoost = prof.hoverHeight > 0 ? 0.06 : 0;
      break;
    }
    case 'magic_cast': {
      const swirl = t * 2.8;
      hoverBoost = 0.16 + Math.sin(t * 2.2) * 0.04;
      bodyRotX = -0.08;
      bodyRotY = Math.sin(swirl * 0.6) * 0.2;
      lArmX = -1.25 + Math.sin(swirl) * 0.32;
      rArmX = -1.48 + Math.cos(swirl) * 0.36;
      lArmZ = 0.46 + Math.cos(swirl) * 0.14;
      rArmZ = -0.42 + Math.sin(swirl) * 0.16;
      lForeX = -0.5 + Math.sin(swirl * 1.4) * 0.28;
      rForeX = -0.38 + Math.cos(swirl * 1.4) * 0.25;
      lLegX = 0.22;
      rLegX = -0.12;
      lShinX = 0.24;
      rShinX = 0.36;
      headX = -0.12 + Math.sin(swirl) * 0.05;
      capeLift = 0.58;
      wingSpeed = 5.4;
      wingAmp = 0.52;
      break;
    }
    case 'fly_hover': {
      hoverBoost = 0.22 + Math.sin(t * 2.4) * 0.06;
      bodyRotX = 0.16 + Math.sin(t * 1.6) * 0.05;
      bodyRotZ = Math.sin(t * 1.2) * 0.08;
      lArmX = 0.12 + Math.sin(t * 2.0) * 0.1;
      rArmX = 0.06 + Math.cos(t * 2.0) * 0.1;
      lArmZ = 0.48 + Math.sin(t * 2.4) * 0.08;
      rArmZ = -0.48 - Math.sin(t * 2.4) * 0.08;
      lForeX = -0.35;
      rForeX = -0.35;
      lLegX = 0.28 + Math.sin(t * 1.8) * 0.08;
      rLegX = 0.14 - Math.sin(t * 1.8) * 0.08;
      lShinX = 0.36;
      rShinX = 0.2;
      headX = -0.18;
      capeLift = 0.65;
      wingSpeed = 6.2;
      wingAmp = 0.68;
      break;
    }
    case 'dance_pop': {
      const beat = t * 6.0;
      const sway = Math.sin(beat * 0.5);
      rootX = sway * 0.08 * energy;
      bodyY += Math.abs(Math.sin(beat)) * 0.065 * energy;
      bodyRotZ = sway * 0.12 * energy;
      bodyRotY = Math.cos(beat * 0.5) * 0.24 * energy;
      lArmX = -1.1 + Math.sin(beat) * 0.72;
      rArmX = -1.1 - Math.sin(beat) * 0.72;
      lArmZ = 0.44 + Math.max(0, sway) * 0.35;
      rArmZ = -0.44 - Math.max(0, -sway) * 0.35;
      lForeX = -0.9 + Math.cos(beat) * 0.48;
      rForeX = -0.9 - Math.cos(beat) * 0.48;
      lLegX = Math.sin(beat) * 0.24;
      rLegX = -Math.sin(beat) * 0.24;
      lShinX = Math.max(0, -Math.sin(beat)) * 0.35;
      rShinX = Math.max(0, Math.sin(beat)) * 0.35;
      headZ = -sway * 0.14;
      headY = sway * 0.18;
      tailSpeed = 7.4;
      tailAmp = 0.5;
      capeLift = 0.38;
      break;
    }
    case 'martial_ready': {
      const guardBob = Math.sin(t * 4.4);
      bodyY += Math.abs(guardBob) * 0.025 * energy - 0.02;
      bodyRotY = -0.34;
      bodyRotX = 0.12;
      lArmX = -0.95 + guardBob * 0.12;
      rArmX = -1.18 - guardBob * 0.14;
      lArmZ = 0.24;
      rArmZ = -0.2;
      lForeX = -1.32;
      rForeX = -1.08;
      lLegX = -0.26;
      rLegX = 0.28;
      lShinX = 0.32;
      rShinX = 0.24;
      headY = 0.3;
      headX = -0.08;
      capeLift = 0.26;
      break;
    }
    case 'laugh_cheer': {
      const hop = Math.abs(Math.sin(t * 6.4));
      bodyY += hop * 0.095 * energy;
      lArmX = -2.45 + Math.sin(t * 6.4) * 0.28;
      rArmX = -2.45 + Math.sin(t * 6.4 + Math.PI * 0.85) * 0.28;
      lArmZ = 0.34;
      rArmZ = -0.34;
      lForeX = -0.32;
      rForeX = -0.32;
      lLegX = -hop * 0.22;
      rLegX = -hop * 0.22;
      lShinX = hop * 0.44;
      rShinX = hop * 0.44;
      headX = -0.14 + Math.sin(t * 6.4) * 0.08;
      tailSpeed = 8.4;
      tailAmp = 0.52;
      wingSpeed = 5.6;
      wingAmp = 0.5;
      break;
    }
    case 'think_nod': {
      bodyRotY = Math.sin(t * 0.8) * 0.1;
      rArmX = -1.08;
      rArmZ = 0.18;
      rForeX = -1.52 + Math.sin(t * 1.4) * 0.06;
      lArmX = -0.45;
      lForeX = -1.02;
      headX = 0.1 + Math.sin(t * 1.6) * 0.06;
      headZ = 0.12;
      headY = Math.sin(t * 0.9) * 0.16;
      break;
    }
    case 'look_scan': {
      const scanRaw = Math.sin(t * 1.25);
      const scan = Math.sign(scanRaw) * Math.pow(Math.abs(scanRaw), 0.55);
      bodyRotY = scan * 0.26;
      headY = scan * 0.42;
      headX = Math.cos(t * 0.9) * 0.06;
      headZ = -scan * 0.06;
      lArmX = -0.12;
      rArmX = -0.14;
      lForeX = -0.45;
      rForeX = -0.45;
      break;
    }
  }

  // Layer audio-reactive speaking energy on top of any active clip
  if (speaking) {
    const vAmp = Math.max(0.25, Math.min(1.3, audioEnergy > 0.03 ? 0.35 + audioEnergy : 0.6 + lipOpen * 0.5));
    const punch = Math.min(1, vocalOnset * 1.1);
    const gest = Math.sin(t * 3.8) * 0.14 * g * vAmp;
    if (clip === 'idle_hero' || clip === 'think_nod' || clip === 'look_scan') {
      rArmX -= 0.24 + Math.abs(gest) + punch * 0.12;
      lArmX -= 0.16 + gest * 0.65;
      rForeX -= 0.24 + punch * 0.14;
      lForeX -= 0.18;
    }
    headX += Math.sin(t * 4.4) * 0.04 * vAmp + punch * 0.05;
    headY += Math.sin(t * 1.9) * 0.07 * g;
  }

  const dampRate = isRobotic ? 14 : 8.5;
  rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, baseX + rootX, 7, dt);
  rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, baseZ, 7, dt);
  rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, baseYaw + rootRotY, 6, dt);

  rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, bodyY + hoverBoost, 8, dt);
  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, bodyRotX, dampRate, dt);
  rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, bodyRotY, dampRate, dt);
  rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, bodyRotZ, dampRate, dt);

  rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, lArmX, dampRate, dt);
  rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, rArmX, dampRate, dt);
  rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, lArmZ, dampRate, dt);
  rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, rArmZ, dampRate, dt);
  rig.leftForearmPivot.rotation.x = THREE.MathUtils.damp(rig.leftForearmPivot.rotation.x, lForeX, dampRate + 1, dt);
  rig.rightForearmPivot.rotation.x = THREE.MathUtils.damp(rig.rightForearmPivot.rotation.x, rForeX, dampRate + 1, dt);

  if (rig.leftLegPivot && rig.rightLegPivot) {
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, lLegX, 11, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, rLegX, 11, dt);
  }
  if (handles.leftShinPivot && handles.rightShinPivot) {
    handles.leftShinPivot.rotation.x = THREE.MathUtils.damp(handles.leftShinPivot.rotation.x, lShinX, 11, dt);
    handles.rightShinPivot.rotation.x = THREE.MathUtils.damp(handles.rightShinPivot.rotation.x, rShinX, 11, dt);
  }

  const totalHeadX = headX + headEmoteX;
  const totalHeadY = headY + headEmoteY;
  const totalHeadZ = headZ + headEmoteZ;
  if (rig.neckPivot) {
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, totalHeadX * 0.35, 8, dt);
    rig.neckPivot.rotation.y = THREE.MathUtils.damp(rig.neckPivot.rotation.y, totalHeadY * 0.38, 7, dt);
    rig.neckPivot.rotation.z = THREE.MathUtils.damp(rig.neckPivot.rotation.z, totalHeadZ * 0.35, 7, dt);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, totalHeadX * 0.65, 9, dt);
    rig.headPivot.rotation.y = THREE.MathUtils.damp(rig.headPivot.rotation.y, totalHeadY * 0.62, 8, dt);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, totalHeadZ * 0.65, 8, dt);
  } else {
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, totalHeadX, 8, dt);
    rig.headPivot.rotation.y = THREE.MathUtils.damp(rig.headPivot.rotation.y, totalHeadY, 7, dt);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, totalHeadZ, 7, dt);
  }

  // ---- Secondary Physics & Accessories ----
  if (rig.hairGroup) {
    rig.hairGroup.rotation.z = THREE.MathUtils.damp(
      rig.hairGroup.rotation.z,
      -bodyRotZ * 0.5 + Math.sin(t * 2.4) * 0.015,
      6,
      dt
    );
    rig.hairGroup.rotation.x = THREE.MathUtils.damp(
      rig.hairGroup.rotation.x,
      -headX * 0.08 + Math.sin(t * 1.9) * 0.012,
      6,
      dt
    );
  }

  if (handles.leftWingPivot && handles.rightWingPivot) {
    const activeBeat = prof.wingBeat !== false ? Math.sin(t * wingSpeed) * wingAmp : Math.sin(t * 1.4) * 0.08;
    handles.leftWingPivot.rotation.y = THREE.MathUtils.damp(handles.leftWingPivot.rotation.y, -0.25 - activeBeat, 10, dt);
    handles.rightWingPivot.rotation.y = THREE.MathUtils.damp(handles.rightWingPivot.rotation.y, 0.25 + activeBeat, 10, dt);
  }

  if (handles.capePivot) {
    const billow = prof.capeBillow !== false ? Math.sin(t * 2.8) * 0.14 + Math.cos(t * 1.7) * 0.06 : 0;
    handles.capePivot.rotation.x = THREE.MathUtils.damp(handles.capePivot.rotation.x, capeLift + billow, 6, dt);
    handles.capePivot.rotation.z = THREE.MathUtils.damp(handles.capePivot.rotation.z, -bodyRotY * 0.45, 6, dt);
  }

  if (handles.tailPivot) {
    const wag = prof.tailWag !== false ? Math.sin(t * tailSpeed) * tailAmp : Math.sin(t * 1.2) * 0.08;
    handles.tailPivot.rotation.y = THREE.MathUtils.damp(handles.tailPivot.rotation.y, wag, 10, dt);
    handles.tailPivot.rotation.x = THREE.MathUtils.damp(handles.tailPivot.rotation.x, Math.cos(t * tailSpeed * 0.5) * 0.08, 8, dt);
  }

  if (handles.earPivots.length > 0) {
    for (let i = 0; i < handles.earPivots.length; i++) {
      const twitch = Math.pow(Math.max(0, Math.sin(t * 2.3 + i * 2.1)), 10) * 0.18;
      handles.earPivots[i].rotation.x = THREE.MathUtils.damp(handles.earPivots[i].rotation.x, -twitch + breath * 0.04, 14, dt);
    }
  }

  if (handles.companionPivot) {
    handles.companionPivot.rotation.y = t * 0.95;
    if (handles.companionBody) {
      handles.companionBody.position.y = 0.22 + Math.sin(t * 3.1) * 0.08;
      handles.companionBody.rotation.y = -t * 1.6;
    }
  }

  for (let i = 0; i < handles.haloRings.length; i++) {
    handles.haloRings[i].rotation.z += dt * (i % 2 === 0 ? 0.9 : -1.25);
  }

  for (let i = 0; i < handles.jetpackFlames.length; i++) {
    const flicker = 0.72 + Math.abs(Math.sin(elapsed * 26 + i * 1.9)) * (clip === 'fly_hover' ? 0.95 : 0.42);
    handles.jetpackFlames[i].scale.set(1, flicker, 1);
  }

  if (handles.emissiveMaterials.length > 0) {
    const pulse = 0.85 + Math.sin(elapsed * (clip === 'magic_cast' ? 5.2 : 2.5)) * 0.25;
    const targetEm = handles.baseEmissiveIntensity * pulse;
    for (const mat of handles.emissiveMaterials) {
      mat.emissiveIntensity = targetEm;
    }
  }
}
