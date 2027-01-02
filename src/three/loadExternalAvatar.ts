import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { CharacterAction, SceneMood } from '../types/studio';
import type { FacialExpressionState } from './facialExpressions';
import {
  pickBestAvailableClipName,
  selectAnimationForSituation,
} from './emotionDirector';
import {
  dampVisemeWeight,
  type VisemeId,
  type VisemeRigWeights,
} from './phoneticViseme';

export type ExternalAvatarFormat = 'glb' | 'gltf' | 'vrm' | 'fbx';

export const EXTERNAL_AVATAR_ACCEPT = '.glb,.gltf,.vrm,.fbx';

export function getExternalAvatarFormat(fileName: string): ExternalAvatarFormat | null {
  const match = fileName.toLowerCase().match(/\.(glb|gltf|vrm|fbx)$/);
  return match ? (match[1] as ExternalAvatarFormat) : null;
}

export function isSupportedExternalAvatarFile(fileName: string): boolean {
  return getExternalAvatarFormat(fileName) !== null;
}

export interface ExternalAvatarInfo {
  fileName: string;
  format: ExternalAvatarFormat;
  meshCount: number;
  morphTargetCount: number;
  hasLipSync: boolean;
  hasNativeVisemes: boolean;
  visemeCount: number;
  hasJawBone: boolean;
  hasHandBones: boolean;
  hasEyeBones: boolean;
  hasFaceMorphs: boolean;
  hasBlink: boolean;
  hasBones: boolean;
  animationCount: number;
  autoAnimated: boolean;
  animationNames: string[];
  activeClipName: string;
}

export interface ExternalAvatarRig {
  root: THREE.Group;
  modelRoot: THREE.Group;
  info: ExternalAvatarInfo;
  setFacingFlip: (flip: boolean) => void;
  setAnimationClip: (clipName: string) => void;
  setAutoAnimationMode: (enabled: boolean) => void;
  getClips: () => THREE.AnimationClip[];
  update: (params: {
    dt: number;
    elapsed: number;
    speaking: boolean;
    lipOpen: number;
    blinkWeight: number;
    gestureIntensity: number;
    isSong: boolean;
    expression?: FacialExpressionState;
    visemeRig?: VisemeRigWeights;
    contextText?: string;
    mood?: SceneMood;
    action?: CharacterAction;
    sceneProgress?: number;
    walkDirection?: 'left_to_right' | 'right_to_left' | 'to_camera' | 'center';
    baseX?: number;
    baseZ?: number;
    baseYaw?: number;
    audioEnergy?: number;
  }) => void;
  dispose: () => void;
}

interface MorphBinding {
  influences: number[];
  index: number;
  weight: number;
}

interface BoneRest {
  bone: THREE.Object3D;
  rx: number;
  ry: number;
  rz: number;
}

// Generic ARKit / FACS fallback patterns (strictly EXCLUDE native 15-viseme names
// so the same morph target index is never double-driven in a single frame).
const LIP_PATTERNS: Array<{ re: RegExp; weight: number }> = [
  { re: /^jawopen$/i, weight: 0.82 },
  { re: /jaw_?open|jawdrop|jaw_?drop/i, weight: 0.82 },
  { re: /mouth_?open|^open$/i, weight: 0.86 },
  { re: /mouthlowerdown(left|right)?$/i, weight: 0.45 },
  { re: /^talk$|^speak$|lipsync/i, weight: 0.78 },
];

const WIDE_PATTERNS: RegExp[] = [
  /mouthstretch(left|right)?$/i,
  /mouthdimple(left|right)?$/i,
  /mouth_?wide/i,
];

const ROUND_PATTERNS: RegExp[] = [
  /mouthfunnel/i,
  /mouthpucker/i,
  /jawforward$/i,
  /mouth_?round/i,
];

const SMILE_PATTERNS: RegExp[] = [
  /mouthsmile(left|right)?$/i,
  /^smile$/i,
  /^joy$/i,
  /^happy$/i,
  /fcl_mth_joy/i,
  /fcl_all_joy/i,
  /vrc\.v_happy/i,
];

const FROWN_PATTERNS: RegExp[] = [
  /mouthfrown(left|right)?$/i,
  /^sad$/i,
  /^sadness$/i,
  /sorrow/i,
  /fcl_mth_sorrow/i,
  /fcl_all_sorrow/i,
];

const ANGRY_PATTERNS: RegExp[] = [
  /^angry$/i,
  /^anger$/i,
  /^mad$/i,
  /^furious$/i,
  /fcl_all_angry/i,
  /fcl_mth_angry/i,
];

const SURPRISE_PATTERNS: RegExp[] = [
  /^surprised$/i,
  /^surprise$/i,
  /^shock(ed)?$/i,
  /fcl_all_surprised/i,
  /fcl_mth_surprised/i,
];

const BROW_LIFT_PATTERNS: RegExp[] = [
  /browouterup(left|right)?$/i,
  /browinnerup$/i,
  /brow_?up/i,
  /fcl_brw_surprised/i,
];

const BROW_FURROW_PATTERNS: RegExp[] = [
  /browdown(left|right)?$/i,
  /brow_?down/i,
  /brow_?furrow/i,
  /fcl_brw_angry/i,
];

const SQUINT_PATTERNS: RegExp[] = [
  /eyesquint(left|right)?$/i,
  /cheeksquint(left|right)?$/i,
  /fcl_eye_joy/i,
];

const BLINK_PATTERNS: RegExp[] = [
  /eyeblink(left|right)$/i,
  /^blink(_l|_r|left|right)?$/i,
  /eye_?close/i,
  /fcl_eye_close/i,
];

const EYE_WIDE_PATTERNS: RegExp[] = [
  /eyewide(left|right)?$/i,
  /eye_?wide/i,
  /fcl_eye_surprised/i,
];

const MOUTH_CLOSE_PATTERNS: RegExp[] = [/mouthclose$/i, /mouthpress(left|right)?$/i];
const MOUTH_ROLL_LOWER_PATTERNS: RegExp[] = [/mouthrolllower$/i, /mouthshruglower$/i, /mouthrollupper$/i];
const UPPER_TEETH_PATTERNS: RegExp[] = [/mouthupperup(left|right)?$/i, /mouthshrugupper$/i];
const TONGUE_OUT_PATTERNS: RegExp[] = [/tongueout$/i];

const VISEME_PATTERNS: Record<VisemeId, RegExp[]> = {
  sil: [/viseme_sil$/i, /vrc\.v_sil$/i],
  PP: [/viseme_pp$/i, /vrc\.v_pp$/i, /^pp$/i],
  FF: [/viseme_ff$/i, /vrc\.v_ff$/i, /^ff$/i],
  TH: [/viseme_th$/i, /vrc\.v_th$/i],
  DD: [/viseme_dd$/i, /vrc\.v_dd$/i],
  kk: [/viseme_kk$/i, /vrc\.v_kk$/i],
  CH: [/viseme_ch$/i, /vrc\.v_ch$/i],
  SS: [/viseme_ss$/i, /vrc\.v_ss$/i],
  nn: [/viseme_nn$/i, /vrc\.v_nn$/i],
  RR: [/viseme_rr$/i, /vrc\.v_rr$/i],
  aa: [/viseme_aa$/i, /vrc\.v_aa$/i, /fcl_mth_a$/i, /^aa$/i],
  E: [/viseme_e$/i, /vrc\.v_e$/i, /fcl_mth_e$/i],
  I: [/viseme_i$/i, /vrc\.v_i(h)?$/i, /fcl_mth_i$/i],
  O: [/viseme_o$/i, /vrc\.v_o(h)?$/i, /fcl_mth_o$/i],
  U: [/viseme_u$/i, /vrc\.v_u(o|u)?$/i, /fcl_mth_u$/i],
};

const ALL_VISEMES: VisemeId[] = [
  'sil', 'PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U',
];

function normalizeBoneName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findBone(root: THREE.Object3D, candidates: RegExp[], exclude?: RegExp): BoneRest | null {
  const boneObjects: Array<{ obj: THREE.Object3D; clean: string; isRealBone: boolean }> = [];
  root.traverse((obj) => {
    // Never bind SkinnedMesh/Mesh nodes (e.g. Mixamo "mixamorig:Hips_skin") as skeleton bones!
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) return;
    const isRealBone = Boolean((obj as THREE.Bone).isBone);
    const isBoneLike =
      isRealBone ||
      /bone|head|neck|jaw|chin|mandible|eye|spine|chest|shoulder|arm|hand|wrist|finger|thumb|index|middle|ring|pinky|hips|pelvis|leg|thigh|shin|calf/i.test(
        obj.name
      );
    if (!isBoneLike) return;
    const clean = normalizeBoneName(obj.name);
    if (exclude && exclude.test(clean)) return;
    boneObjects.push({ obj, clean, isRealBone });
  });
  for (const re of candidates) {
    // Always prioritize true THREE.Bone nodes over helper groups with matching names
    const hit =
      boneObjects.find((b) => b.isRealBone && re.test(b.clean)) ||
      boneObjects.find((b) => re.test(b.clean));
    if (hit) {
      return {
        bone: hit.obj,
        rx: hit.obj.rotation.x,
        ry: hit.obj.rotation.y,
        rz: hit.obj.rotation.z,
      };
    }
  }
  return null;
}

interface FingerBoneEntry {
  rest: BoneRest;
  side: -1 | 1;
  kind: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
  segment: 1 | 2 | 3;
}

function collectFingerBones(root: THREE.Object3D): FingerBoneEntry[] {
  const entries: FingerBoneEntry[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (!(obj as THREE.Bone).isBone && !/thumb|index|middle|ring|pinky/i.test(obj.name)) return;
    const clean = normalizeBoneName(obj.name);
    if (/(end|tip|4)$/.test(clean)) return;
    const isLeft = /left|l$/.test(clean) && !/right/.test(clean);
    const isRight = /right|r$/.test(clean) && !/left/.test(clean);
    if (!isLeft && !isRight) return;
    let kind: FingerBoneEntry['kind'] | null = null;
    if (/thumb/.test(clean)) kind = 'thumb';
    else if (/index/.test(clean)) kind = 'index';
    else if (/middle/.test(clean)) kind = 'middle';
    else if (/ring/.test(clean)) kind = 'ring';
    else if (/pinky|little/.test(clean)) kind = 'pinky';
    if (!kind) return;
    const segMatch = clean.match(/([123])/);
    const segment = (segMatch ? Number(segMatch[1]) : 1) as 1 | 2 | 3;
    entries.push({
      rest: { bone: obj, rx: obj.rotation.x, ry: obj.rotation.y, rz: obj.rotation.z },
      side: isLeft ? -1 : 1,
      kind,
      segment,
    });
  });
  return entries;
}

interface HumanoidBoneSet {
  hips: BoneRest | null;
  spine: BoneRest | null;
  neck: BoneRest | null;
  head: BoneRest | null;
  jaw: BoneRest | null;
  leftEye: BoneRest | null;
  rightEye: BoneRest | null;
  leftShoulder: BoneRest | null;
  rightShoulder: BoneRest | null;
  leftArm: BoneRest | null;
  rightArm: BoneRest | null;
  leftForeArm: BoneRest | null;
  rightForeArm: BoneRest | null;
  leftHand: BoneRest | null;
  rightHand: BoneRest | null;
  leftUpLeg: BoneRest | null;
  rightUpLeg: BoneRest | null;
  leftLeg: BoneRest | null;
  rightLeg: BoneRest | null;
}

function quatEulerSamples(
  baseBone: BoneRest,
  times: number[],
  offsets: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'XYZ');
  for (let i = 0; i < times.length; i += 1) {
    const [dx, dy, dz] = offsets[i] || [0, 0, 0];
    euler.set(baseBone.rx + dx, baseBone.ry + dy, baseBone.rz + dz);
    q.setFromEuler(euler);
    values.push(q.x, q.y, q.z, q.w);
  }
  const trackName = `${baseBone.bone.uuid}.quaternion`;
  return new THREE.QuaternionKeyframeTrack(trackName, times, values);
}

/**
 * Generates real THREE.AnimationClip tracks from detected humanoid bones (or safe root
 * motion fallback when a mesh has no skeleton) so every imported .fbx/.glb avatar is
 * automatically animated and can be saved/exported with embedded clips.
 */
function generateProceduralAvatarClips(
  sceneObj: THREE.Object3D,
  bones: HumanoidBoneSet
): THREE.AnimationClip[] {
  const hasAnyBone = Boolean(
    bones.hips || bones.spine || bones.head || bones.leftArm || bones.rightArm || bones.leftUpLeg
  );

  if (!hasAnyBone) {
    const baseY = sceneObj.position.y;
    const baseRy = sceneObj.rotation.y;
    const times = [0, 0.75, 1.5, 2.25, 3.0];
    const idleTrack = new THREE.VectorKeyframeTrack(`${sceneObj.uuid}.position`, times, [
      sceneObj.position.x, baseY, sceneObj.position.z,
      sceneObj.position.x, baseY + 0.014, sceneObj.position.z,
      sceneObj.position.x, baseY, sceneObj.position.z,
      sceneObj.position.x, baseY + 0.012, sceneObj.position.z,
      sceneObj.position.x, baseY, sceneObj.position.z,
    ]);
    const talkQuat = (dxList: number[], dyList: number[]) => {
      const vals: number[] = [];
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      times.forEach((_, idx) => {
        e.set(sceneObj.rotation.x + (dxList[idx] || 0), baseRy + (dyList[idx] || 0), sceneObj.rotation.z);
        q.setFromEuler(e);
        vals.push(q.x, q.y, q.z, q.w);
      });
      return new THREE.QuaternionKeyframeTrack(`${sceneObj.uuid}.quaternion`, times, vals);
    };
    return [
      new THREE.AnimationClip('Auto Idle', 3.0, [idleTrack, talkQuat([0, 0.01, 0, -0.01, 0], [0, 0.03, 0, -0.03, 0])]),
      new THREE.AnimationClip('Auto Talk', 3.0, [idleTrack, talkQuat([0, 0.025, -0.015, 0.02, 0], [0, 0.08, -0.06, 0.07, 0])]),
      new THREE.AnimationClip('Auto Cheer', 1.6, [
        new THREE.VectorKeyframeTrack(`${sceneObj.uuid}.position`, [0, 0.4, 0.8, 1.2, 1.6], [
          sceneObj.position.x, baseY, sceneObj.position.z,
          sceneObj.position.x, baseY + 0.07, sceneObj.position.z,
          sceneObj.position.x, baseY, sceneObj.position.z,
          sceneObj.position.x, baseY + 0.06, sceneObj.position.z,
          sceneObj.position.x, baseY, sceneObj.position.z,
        ]),
      ]),
    ];
  }

  const clips: THREE.AnimationClip[] = [];

  // 1. Auto Idle (natural breathing, gentle weight shift, subtle head glance)
  {
    const t = [0, 1.0, 2.0, 3.0, 4.0];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0.0, 0.0, 0.0],
        [-0.024, 0.018, 0.008],
        [0.005, 0.0, 0.0],
        [-0.022, -0.018, -0.008],
        [0.0, 0.0, 0.0],
      ]));
    }
    if (bones.hips) {
      tracks.push(quatEulerSamples(bones.hips, t, [
        [0, 0, 0],
        [0, 0.022, 0.012],
        [0, 0, 0],
        [0, -0.022, -0.012],
        [0, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0.0, 0.0, 0.0],
        [-0.02, 0.055, 0.018],
        [0.012, 0.0, -0.01],
        [-0.018, -0.048, 0.014],
        [0.0, 0.0, 0.0],
      ]));
    }
    if (bones.neck) {
      tracks.push(quatEulerSamples(bones.neck, t, [
        [0, 0, 0],
        [0, 0.024, 0],
        [0, 0, 0],
        [0, -0.024, 0],
        [0, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [0.0, 0, 0.06],
        [-0.035, 0, 0.085],
        [0.0, 0, 0.06],
        [-0.028, 0, 0.075],
        [0.0, 0, 0.06],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [0.0, 0, -0.06],
        [-0.032, 0, -0.08],
        [0.0, 0, -0.06],
        [-0.035, 0, -0.085],
        [0.0, 0, -0.06],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Idle', 4.0, tracks));
  }

  // 2. Auto Talk (engaging speech nods + hand & forearm gestures)
  {
    const t = [0, 0.6, 1.2, 1.8, 2.4, 3.0];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0.0, 0.0, 0.0],
        [0.035, 0.03, 0.0],
        [-0.015, -0.028, 0.0],
        [0.028, 0.025, 0.0],
        [-0.01, -0.02, 0.0],
        [0.0, 0.0, 0.0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0, 0, 0],
        [0.075, 0.085, 0.04],
        [-0.04, -0.07, -0.03],
        [0.065, 0.06, 0.035],
        [-0.035, -0.055, -0.025],
        [0, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [-0.14, 0, 0.14],
        [-0.36, 0.14, 0.2],
        [-0.18, 0.04, 0.15],
        [-0.4, 0.16, 0.22],
        [-0.22, 0.05, 0.16],
        [-0.14, 0, 0.14],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [-0.16, 0, -0.14],
        [-0.24, -0.06, -0.16],
        [-0.42, -0.16, -0.22],
        [-0.2, -0.04, -0.14],
        [-0.38, -0.14, -0.2],
        [-0.16, 0, -0.14],
      ]));
    }
    if (bones.leftForeArm) {
      tracks.push(quatEulerSamples(bones.leftForeArm, t, [
        [-0.22, 0, 0],
        [-0.48, 0, 0],
        [-0.26, 0, 0],
        [-0.52, 0, 0],
        [-0.3, 0, 0],
        [-0.22, 0, 0],
      ]));
    }
    if (bones.rightForeArm) {
      tracks.push(quatEulerSamples(bones.rightForeArm, t, [
        [-0.24, 0, 0],
        [-0.3, 0, 0],
        [-0.52, 0, 0],
        [-0.28, 0, 0],
        [-0.46, 0, 0],
        [-0.24, 0, 0],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Talk', 3.0, tracks));
  }

  // 3. Auto Wave (warm greeting wave)
  {
    const t = [0, 0.45, 0.8, 1.15, 1.5, 1.9, 2.4];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [0, 0, -0.05],
        [-0.85, 0.25, -0.68],
        [-0.85, 0.25, -0.68],
        [-0.85, 0.25, -0.68],
        [-0.85, 0.25, -0.68],
        [-0.4, 0.1, -0.3],
        [0, 0, -0.05],
      ]));
    }
    if (bones.rightForeArm) {
      tracks.push(quatEulerSamples(bones.rightForeArm, t, [
        [0, 0, 0],
        [-0.45, 0, -0.35],
        [-0.45, 0, 0.42],
        [-0.45, 0, -0.35],
        [-0.45, 0, 0.42],
        [-0.2, 0, 0],
        [0, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0, 0, 0],
        [-0.04, 0.08, -0.06],
        [-0.04, 0.08, -0.04],
        [-0.04, 0.08, -0.07],
        [-0.04, 0.08, -0.04],
        [0, 0.04, 0],
        [0, 0, 0],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Wave', 2.4, tracks));
  }

  // 4. Auto Nod (listening / agreement nod)
  {
    const t = [0, 0.35, 0.7, 1.05, 1.4, 2.0];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0, 0, 0],
        [0.14, 0.02, 0.02],
        [-0.02, 0.01, 0.0],
        [0.12, -0.02, -0.02],
        [-0.01, 0, 0],
        [0, 0, 0],
      ]));
    }
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0, 0, 0],
        [0.03, 0, 0],
        [0, 0, 0],
        [0.025, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Nod', 2.0, tracks));
  }

  // 5. Auto Walk (opposing arm/leg stride cycle)
  {
    const t = [0, 0.3, 0.6, 0.9, 1.2];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.leftUpLeg) {
      tracks.push(quatEulerSamples(bones.leftUpLeg, t, [
        [-0.36, 0, 0],
        [0.0, 0, 0],
        [0.34, 0, 0],
        [0.0, 0, 0],
        [-0.36, 0, 0],
      ]));
    }
    if (bones.rightUpLeg) {
      tracks.push(quatEulerSamples(bones.rightUpLeg, t, [
        [0.34, 0, 0],
        [0.0, 0, 0],
        [-0.36, 0, 0],
        [0.0, 0, 0],
        [0.34, 0, 0],
      ]));
    }
    if (bones.leftLeg) {
      tracks.push(quatEulerSamples(bones.leftLeg, t, [
        [0.12, 0, 0],
        [0.42, 0, 0],
        [0.08, 0, 0],
        [0.02, 0, 0],
        [0.12, 0, 0],
      ]));
    }
    if (bones.rightLeg) {
      tracks.push(quatEulerSamples(bones.rightLeg, t, [
        [0.08, 0, 0],
        [0.02, 0, 0],
        [0.12, 0, 0],
        [0.42, 0, 0],
        [0.08, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [0.32, 0, 0.08],
        [0.0, 0, 0.08],
        [-0.3, 0, 0.08],
        [0.0, 0, 0.08],
        [0.32, 0, 0.08],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [-0.3, 0, -0.08],
        [0.0, 0, -0.08],
        [0.32, 0, -0.08],
        [0.0, 0, -0.08],
        [-0.3, 0, -0.08],
      ]));
    }
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0.04, -0.05, 0],
        [0.06, 0, 0.02],
        [0.04, 0.05, 0],
        [0.06, 0, -0.02],
        [0.04, -0.05, 0],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Walk', 1.2, tracks));
  }

  // 6. Auto Cheer (excited crowd reaction / celebration)
  {
    const t = [0, 0.35, 0.7, 1.05, 1.4, 1.8];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [0, 0, 0.1],
        [-1.15, 0, 0.65],
        [-0.95, 0, 0.55],
        [-1.2, 0, 0.7],
        [-0.95, 0, 0.55],
        [0, 0, 0.1],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [0, 0, -0.1],
        [-1.15, 0, -0.65],
        [-0.95, 0, -0.55],
        [-1.2, 0, -0.7],
        [-0.95, 0, -0.55],
        [0, 0, -0.1],
      ]));
    }
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0, 0, 0],
        [-0.08, 0.04, 0],
        [0.03, -0.04, 0],
        [-0.09, 0.04, 0],
        [0.02, -0.03, 0],
        [0, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0, 0, 0],
        [-0.1, 0, 0.04],
        [-0.03, 0, -0.04],
        [-0.1, 0, 0.04],
        [0, 0, 0],
        [0, 0, 0],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Cheer', 1.8, tracks));
  }

  // 7. Auto Happy (warm open-arm joyful bounce & upbeat head sway)
  {
    const t = [0, 0.45, 0.9, 1.35, 1.8, 2.25];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0, 0, 0],
        [-0.05, 0.04, 0.03],
        [0.01, -0.04, -0.03],
        [-0.05, 0.04, 0.02],
        [0.01, -0.03, -0.02],
        [0, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0, 0, 0],
        [-0.06, 0.07, 0.06],
        [0.02, -0.07, -0.05],
        [-0.05, 0.06, 0.05],
        [0.01, -0.05, -0.04],
        [0, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [-0.12, 0, 0.14],
        [-0.48, 0.14, 0.34],
        [-0.28, 0.06, 0.22],
        [-0.5, 0.15, 0.36],
        [-0.26, 0.05, 0.2],
        [-0.12, 0, 0.14],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [-0.12, 0, -0.14],
        [-0.48, -0.14, -0.34],
        [-0.28, -0.06, -0.22],
        [-0.5, -0.15, -0.36],
        [-0.26, -0.05, -0.2],
        [-0.12, 0, -0.14],
      ]));
    }
    if (bones.leftForeArm) {
      tracks.push(quatEulerSamples(bones.leftForeArm, t, [
        [-0.2, 0, 0],
        [-0.46, 0, 0],
        [-0.28, 0, 0],
        [-0.48, 0, 0],
        [-0.28, 0, 0],
        [-0.2, 0, 0],
      ]));
    }
    if (bones.rightForeArm) {
      tracks.push(quatEulerSamples(bones.rightForeArm, t, [
        [-0.2, 0, 0],
        [-0.46, 0, 0],
        [-0.28, 0, 0],
        [-0.48, 0, 0],
        [-0.28, 0, 0],
        [-0.2, 0, 0],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Happy', 2.25, tracks));
  }

  // 8. Auto Sad (emotional bowed head, slumped shoulders, slow heavy sigh)
  {
    const t = [0, 0.9, 1.8, 2.7, 3.6];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0.08, 0, 0],
        [0.14, -0.02, 0.02],
        [0.16, 0.01, -0.015],
        [0.12, 0.02, 0.01],
        [0.08, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0.16, 0, 0.04],
        [0.24, -0.06, 0.07],
        [0.26, 0.04, -0.06],
        [0.21, -0.03, 0.05],
        [0.16, 0, 0.04],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [0.08, 0, 0.02],
        [0.12, 0, 0.0],
        [0.14, 0, 0.01],
        [0.1, 0, 0.0],
        [0.08, 0, 0.02],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [0.08, 0, -0.02],
        [0.12, 0, 0.0],
        [0.14, 0, -0.01],
        [0.1, 0, 0.0],
        [0.08, 0, -0.02],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Sad', 3.6, tracks));
  }

  // 9. Auto Fear (recoiled torso, defensive raised forearms, nervous rapid glance)
  {
    const t = [0, 0.28, 0.56, 0.84, 1.12, 1.4, 1.8];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [-0.06, 0, 0],
        [-0.12, 0.05, -0.02],
        [-0.1, -0.05, 0.02],
        [-0.13, 0.04, -0.02],
        [-0.11, -0.04, 0.02],
        [-0.09, 0.02, 0],
        [-0.06, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [-0.04, 0, 0],
        [-0.08, 0.16, 0.05],
        [-0.06, -0.18, -0.05],
        [-0.09, 0.14, 0.04],
        [-0.05, -0.14, -0.04],
        [-0.07, 0.06, 0.02],
        [-0.04, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [-0.55, 0.18, 0.12],
        [-0.68, 0.24, 0.16],
        [-0.62, 0.2, 0.14],
        [-0.7, 0.26, 0.18],
        [-0.64, 0.22, 0.14],
        [-0.6, 0.18, 0.12],
        [-0.55, 0.18, 0.12],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [-0.55, -0.18, -0.12],
        [-0.68, -0.24, -0.16],
        [-0.62, -0.2, -0.14],
        [-0.7, -0.26, -0.18],
        [-0.64, -0.22, -0.14],
        [-0.6, -0.18, -0.12],
        [-0.55, -0.18, -0.12],
      ]));
    }
    if (bones.leftForeArm) {
      tracks.push(quatEulerSamples(bones.leftForeArm, t, [
        [-0.95, 0, 0],
        [-1.08, 0, 0],
        [-1.0, 0, 0],
        [-1.12, 0, 0],
        [-1.02, 0, 0],
        [-0.98, 0, 0],
        [-0.95, 0, 0],
      ]));
    }
    if (bones.rightForeArm) {
      tracks.push(quatEulerSamples(bones.rightForeArm, t, [
        [-0.95, 0, 0],
        [-1.08, 0, 0],
        [-1.0, 0, 0],
        [-1.12, 0, 0],
        [-1.02, 0, 0],
        [-0.98, 0, 0],
        [-0.95, 0, 0],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Fear', 1.8, tracks));
  }

  // 10. Auto Angry (forward assertive lean, sharp head shake, tense raised arms)
  {
    const t = [0, 0.35, 0.7, 1.05, 1.4, 1.8];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0.08, 0, 0],
        [0.14, 0.06, 0],
        [0.12, -0.06, 0],
        [0.16, 0.05, 0],
        [0.11, -0.04, 0],
        [0.08, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0.04, 0, 0],
        [0.09, -0.1, 0.03],
        [0.06, 0.1, -0.03],
        [0.1, -0.08, 0.02],
        [0.05, 0.06, -0.02],
        [0.04, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [-0.26, 0, 0.24],
        [-0.45, 0.1, 0.32],
        [-0.32, 0.04, 0.28],
        [-0.48, 0.12, 0.34],
        [-0.3, 0.02, 0.26],
        [-0.26, 0, 0.24],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [-0.26, 0, -0.24],
        [-0.34, -0.04, -0.28],
        [-0.5, -0.12, -0.34],
        [-0.32, -0.04, -0.26],
        [-0.46, -0.1, -0.32],
        [-0.26, 0, -0.24],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Angry', 1.8, tracks));
  }

  // 11. Auto Surprise (startled pull-back, wide open arms, alert upward glance)
  {
    const t = [0, 0.3, 0.85, 1.4, 2.0];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0, 0, 0],
        [-0.14, 0, 0],
        [-0.1, 0.03, 0],
        [-0.08, -0.03, 0],
        [0, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0, 0, 0],
        [-0.14, 0, 0.03],
        [-0.1, 0.08, -0.02],
        [-0.06, -0.06, 0.02],
        [0, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [0, 0, 0.08],
        [-0.58, 0.1, 0.48],
        [-0.48, 0.08, 0.4],
        [-0.36, 0.05, 0.28],
        [0, 0, 0.08],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [0, 0, -0.08],
        [-0.58, -0.1, -0.48],
        [-0.48, -0.08, -0.4],
        [-0.36, -0.05, -0.28],
        [0, 0, -0.08],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Surprise', 2.0, tracks));
  }

  // 12. Auto Shout (dynamic forward projection with sweeping outward arm emphasis)
  {
    const t = [0, 0.35, 0.75, 1.15, 1.6];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.spine) {
      tracks.push(quatEulerSamples(bones.spine, t, [
        [0.06, 0, 0],
        [0.15, 0.03, 0],
        [0.1, -0.03, 0],
        [0.16, 0.02, 0],
        [0.06, 0, 0],
      ]));
    }
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [-0.06, 0, 0],
        [-0.12, 0.05, 0.02],
        [-0.04, -0.05, -0.02],
        [-0.13, 0.03, 0.01],
        [-0.06, 0, 0],
      ]));
    }
    if (bones.leftArm) {
      tracks.push(quatEulerSamples(bones.leftArm, t, [
        [-0.38, 0.1, 0.32],
        [-0.82, 0.16, 0.56],
        [-0.56, 0.12, 0.42],
        [-0.86, 0.18, 0.58],
        [-0.38, 0.1, 0.32],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [-0.38, -0.1, -0.32],
        [-0.82, -0.16, -0.56],
        [-0.56, -0.12, -0.42],
        [-0.86, -0.18, -0.58],
        [-0.38, -0.1, -0.32],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Shout', 1.6, tracks));
  }

  // 13. Auto Think (reflective head tilt, hand near chin, gentle contemplation nod)
  {
    const t = [0, 0.85, 1.7, 2.55, 3.4];
    const tracks: THREE.KeyframeTrack[] = [];
    if (bones.head) {
      tracks.push(quatEulerSamples(bones.head, t, [
        [0.06, 0.06, 0.08],
        [0.12, 0.1, 0.11],
        [0.04, -0.06, 0.06],
        [0.1, 0.08, 0.1],
        [0.06, 0.06, 0.08],
      ]));
    }
    if (bones.rightArm) {
      tracks.push(quatEulerSamples(bones.rightArm, t, [
        [-0.45, -0.22, -0.12],
        [-0.52, -0.25, -0.14],
        [-0.48, -0.2, -0.12],
        [-0.52, -0.25, -0.14],
        [-0.45, -0.22, -0.12],
      ]));
    }
    if (bones.rightForeArm) {
      tracks.push(quatEulerSamples(bones.rightForeArm, t, [
        [-1.08, 0, 0.18],
        [-1.16, 0, 0.22],
        [-1.1, 0, 0.18],
        [-1.16, 0, 0.22],
        [-1.08, 0, 0.18],
      ]));
    }
    if (tracks.length > 0) clips.push(new THREE.AnimationClip('Auto Think', 3.4, tracks));
  }

  return clips;
}

function disposeMaterialTextures(mat: THREE.Material) {
  const std = mat as THREE.MeshStandardMaterial;
  const texKeys: Array<keyof THREE.MeshStandardMaterial> = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'emissiveMap',
    'aoMap',
    'alphaMap',
    'bumpMap',
    'lightMap',
  ];
  const seen = new Set<THREE.Texture>();
  for (const key of texKeys) {
    const val = std[key];
    if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
      const tex = val as THREE.Texture;
      if (!seen.has(tex)) {
        seen.add(tex);
        tex.dispose();
      }
    }
  }
}

/**
 * Exports any Three.js avatar rig/Object3D (built-in procedural or imported .fbx/.glb)
 * into a binary glTF 2.0 (.glb) Blob purely client-side, including optional AnimationClips.
 */
export async function exportObject3DToGlbBlob(
  object: THREE.Object3D,
  animations?: THREE.AnimationClip[]
): Promise<Blob> {
  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(object, {
    binary: true,
    onlyVisible: false,
    ...(animations && animations.length > 0 ? { animations } : {}),
  });
  if (result instanceof ArrayBuffer) {
    return new Blob([result], { type: 'model/gltf-binary' });
  }
  const json = JSON.stringify(result);
  return new Blob([json], { type: 'model/gltf+json' });
}

/**
 * Loads a user-supplied photorealistic or stylized .glb / .gltf / .vrm / .fbx 3D character
 * model purely client-side via GLTFLoader (with bundled MeshoptDecoder) or FBXLoader,
 * auto-scales to 1.54m studio height, grounds feet firmly at y = 0.0, auto-generates
 * humanoid animation clips when absent, and binds ARKit/Oculus/VRM morphs for lip-sync.
 */
export async function loadExternalAvatarFromFile(
  file: File,
  maxAnisotropy = 8
): Promise<ExternalAvatarRig> {
  const format = getExternalAvatarFormat(file.name);
  if (!format) {
    throw new Error('Unsupported 3D avatar format. Please select a .glb, .gltf, .vrm, or .fbx file.');
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    let sceneObj: THREE.Object3D;
    let animations: THREE.AnimationClip[] = [];

    if (format === 'fbx') {
      const fbxLoader = new FBXLoader();
      const fbxGroup = await fbxLoader.loadAsync(objectUrl);
      sceneObj = fbxGroup;
      animations = Array.isArray(fbxGroup.animations) ? fbxGroup.animations : [];
    } else {
      await MeshoptDecoder.ready;
      const gltfLoader = new GLTFLoader();
      gltfLoader.setMeshoptDecoder(MeshoptDecoder);
      try {
        const gltf = await gltfLoader.loadAsync(objectUrl);
        sceneObj = gltf.scene;
        animations = Array.isArray(gltf.animations) ? gltf.animations : [];
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/draco/i.test(msg)) {
          throw new Error(
            'This .glb uses Draco geometry compression. Please re-export it uncompressed or with Meshopt compression (or import the .fbx file) so the studio can auto-animate it.'
          );
        }
        throw err;
      }
    }

    const root = new THREE.Group();
    const modelRoot = new THREE.Group();

    // Auto-scale & ground model cleanly at y = 0.0 with target height 1.54m
    // (Handles FBX centimeter scale ~170 units as well as meter-scale GLB ~1.7 units)
    sceneObj.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(sceneObj);
    const rawSize = new THREE.Vector3();
    const rawCenter = new THREE.Vector3();
    rawBox.getSize(rawSize);
    rawBox.getCenter(rawCenter);

    const safeHeight = Number.isFinite(rawSize.y) && rawSize.y > 0.0001 ? rawSize.y : 1.7;
    const scaleFactor = 1.54 / safeHeight;
    sceneObj.scale.multiplyScalar(scaleFactor);
    sceneObj.position.set(
      -rawCenter.x * scaleFactor,
      -rawBox.min.y * scaleFactor,
      -rawCenter.z * scaleFactor
    );
    modelRoot.add(sceneObj);
    root.add(modelRoot);
    root.userData.avatarHeight = 1.54;
    root.userData.eyeHeight = 1.38;
    root.userData.halfWidth = Math.max(0.24, Math.min(0.42, (rawSize.x * scaleFactor) * 0.42));

    const lipBindings: MorphBinding[] = [];
    const wideBindings: MorphBinding[] = [];
    const roundBindings: MorphBinding[] = [];
    const smileBindings: MorphBinding[] = [];
    const frownBindings: MorphBinding[] = [];
    const angryBindings: MorphBinding[] = [];
    const surpriseBindings: MorphBinding[] = [];
    const browLiftBindings: MorphBinding[] = [];
    const browFurrowBindings: MorphBinding[] = [];
    const squintBindings: MorphBinding[] = [];
    const eyeWideBindings: MorphBinding[] = [];
    const blinkBindings: MorphBinding[] = [];
    const mouthCloseBindings: MorphBinding[] = [];
    const rollLowerBindings: MorphBinding[] = [];
    const upperTeethBindings: MorphBinding[] = [];
    const tongueOutBindings: MorphBinding[] = [];
    const visemeMap: Record<VisemeId, MorphBinding[]> = {
      sil: [], PP: [], FF: [], TH: [], DD: [], kk: [], CH: [], SS: [], nn: [], RR: [], aa: [], E: [], I: [], O: [], U: [],
    };
    let meshCount = 0;
    let morphTargetCount = 0;

    sceneObj.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        meshCount += 1;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const meshLabel = (mesh.name || '').toLowerCase();
        mats.forEach((m) => {
          if (!m) return;
          const std = m as THREE.MeshStandardMaterial & THREE.MeshPhongMaterial & THREE.MeshPhysicalMaterial;
          const matLabel = `${(m.name || '').toLowerCase()} ${meshLabel}`;
          if (std.map) {
            std.map.anisotropy = maxAnisotropy;
            std.map.colorSpace = THREE.SRGBColorSpace;
          }
          if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
          if ('roughnessMap' in std && std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
          if ('metalnessMap' in std && std.metalnessMap) std.metalnessMap.anisotropy = maxAnisotropy;

          const isHair =
            /\b(hair|lash|eyelash|brow|eyebrow|beard|mustache|moustache|stubble|strand|bangs|ponytail|braid|fur|wig|scalp_hair)\b/.test(
              matLabel
            );
          const isEyeGlass =
            /\b(cornea|tear|moisture|eyeball_outer|eye_outer|lens|glasses|glass|visor)\b/.test(matLabel);
          const isEye =
            !isEyeGlass &&
            /\b(eye|eyes|iris|pupil|sclera|eyeball)\b/.test(matLabel) &&
            !/\b(eyelash|eyebrow|eyelid|eye_socket|eye_lash|eye_brow)\b/.test(matLabel);
          const isMouthInterior = /\b(teeth|tooth|gum|gums|tongue|mouth_inner|oral)\b/.test(matLabel);
          const isMetalOrArmor =
            /\b(metal|steel|iron|gold|silver|chrome|brass|copper|bronze|zipper|buckle|button|armor|armour|ring|earring|necklace|jewelry|chain|watch|belt_buckle|stud|rivet|weapon|blade)\b/.test(
              matLabel
            );
          const isCloth =
            !isMetalOrArmor &&
            /\b(cloth|shirt|tshirt|t_shirt|jacket|coat|blazer|suit|dress|gown|skirt|pants|pant|jeans|trouser|shorts|hoodie|sweater|cardigan|fabric|textile|vest|tie|scarf|sock|shoe|sneaker|boot|heel|sleeve|collar|outfit|top|bottom|garment|uniform|apron|cap|hat|beanie|glove|belt|backpack|bag)\b/.test(
              matLabel
            );
          const isSkin =
            !isHair &&
            !isEye &&
            !isEyeGlass &&
            !isMouthInterior &&
            !isCloth &&
            !isMetalOrArmor &&
            /\b(skin|face|head|body|neck|hand|hands|arm|arms|leg|legs|ear|ears|lip|lips|cheek|torso|chest|back|shoulder|finger|foot|feet|toe|flesh|human|character|avatar|wolf3d_skin|wolf3d_head)\b/.test(
              matLabel
            );

          if ('envMapIntensity' in std && typeof std.envMapIntensity === 'number') {
            std.envMapIntensity = Math.max(std.envMapIntensity, isEye || isEyeGlass ? 1.85 : isSkin ? 1.16 : isHair ? 1.05 : 1.0);
          }

          if (isHair) {
            // Double-sided alpha cutout keeps groomed hair cards visible from every camera angle
            std.side = THREE.DoubleSide;
            if (std.alphaMap || (std.transparent && std.alphaTest === 0)) {
              std.alphaTest = Math.max(std.alphaTest || 0, 0.34);
              if (!std.alphaMap && std.opacity >= 0.98) {
                std.depthWrite = true;
              }
            }
            if ('roughness' in std && typeof std.roughness === 'number' && !std.roughnessMap) {
              std.roughness = Math.max(std.roughness, 0.54);
            }
            if ('metalness' in std && typeof std.metalness === 'number' && !std.metalnessMap) {
              std.metalness = Math.min(std.metalness, 0.06);
            }
            if ('sheen' in std && typeof std.sheen === 'number' && std.sheen < 0.32) {
              std.sheen = 0.32;
            }
            if ('shininess' in std && typeof std.shininess === 'number') {
              std.shininess = Math.min(std.shininess, 24);
            }
          } else if (isEye || isEyeGlass) {
            if ('roughness' in std && typeof std.roughness === 'number' && !std.roughnessMap) {
              std.roughness = Math.min(std.roughness, isEyeGlass ? 0.04 : 0.08);
            }
            if ('metalness' in std && typeof std.metalness === 'number' && !std.metalnessMap) {
              std.metalness = 0;
            }
            if ('clearcoat' in std && typeof std.clearcoat === 'number') {
              std.clearcoat = 1.0;
              std.clearcoatRoughness = 0.04;
            }
            if ('shininess' in std && typeof std.shininess === 'number') {
              std.shininess = Math.max(std.shininess, 110);
            }
          } else if (isMouthInterior) {
            if ('roughness' in std && typeof std.roughness === 'number' && !std.roughnessMap) {
              std.roughness = Math.max(0.22, Math.min(std.roughness, 0.38));
            }
            if ('metalness' in std && typeof std.metalness === 'number' && !std.metalnessMap) {
              std.metalness = 0;
            }
          } else if (isSkin) {
            // Natural matte-dewy skin balance: remove waxy/plastic highlights while preserving pore maps
            if ('metalness' in std && typeof std.metalness === 'number' && !std.metalnessMap) {
              std.metalness = 0;
            }
            if ('roughness' in std && typeof std.roughness === 'number') {
              std.roughness = std.roughnessMap
                ? Math.max(std.roughness, 0.7)
                : Math.max(0.54, Math.min(std.roughness, 0.7));
            }
            if ('clearcoat' in std && typeof std.clearcoat === 'number') {
              std.clearcoat = Math.min(std.clearcoat, 0.055);
              std.clearcoatRoughness = 0.56;
            }
            if ('sheen' in std && typeof std.sheen === 'number' && std.sheen < 0.18) {
              std.sheen = 0.18;
            }
            if ('shininess' in std && typeof std.shininess === 'number') {
              std.shininess = Math.min(std.shininess, 18);
              if (std.specular && typeof std.specular.multiplyScalar === 'function') {
                std.specular.multiplyScalar(0.55);
              }
            }
          } else if (isCloth) {
            // Matte realistic fabric weave without glossy plastic sheen
            if ('metalness' in std && typeof std.metalness === 'number' && !std.metalnessMap) {
              std.metalness = Math.min(std.metalness, 0.04);
            }
            if ('roughness' in std && typeof std.roughness === 'number') {
              std.roughness = std.roughnessMap
                ? Math.max(std.roughness, 0.8)
                : Math.max(0.8, std.roughness);
            }
            if ('sheen' in std && typeof std.sheen === 'number' && std.sheen === 0) {
              std.sheen = 0.25;
            }
            if ('shininess' in std && typeof std.shininess === 'number') {
              std.shininess = Math.min(std.shininess, 10);
            }
          } else if (format === 'fbx' && 'shininess' in std && typeof std.shininess === 'number' && std.shininess > 45) {
            // Soften overly glossy default FBX Phong exports so untagged skin/fabric looks natural under studio lights
            std.shininess = 20;
          }
          std.needsUpdate = true;
        });

        const dict = mesh.morphTargetDictionary;
        const influences = mesh.morphTargetInfluences;
        if (dict && influences) {
          for (const [targetName, idx] of Object.entries(dict)) {
            morphTargetCount += 1;
            let matchedNativeViseme = false;
            for (const vid of ALL_VISEMES) {
              if (VISEME_PATTERNS[vid].some((re) => re.test(targetName))) {
                visemeMap[vid].push({ influences, index: idx, weight: 0.96 });
                matchedNativeViseme = true;
              }
            }
            if (!matchedNativeViseme) {
              for (const rule of LIP_PATTERNS) {
                if (rule.re.test(targetName)) {
                  lipBindings.push({ influences, index: idx, weight: rule.weight });
                  break;
                }
              }
              if (WIDE_PATTERNS.some((re) => re.test(targetName))) {
                wideBindings.push({ influences, index: idx, weight: 0.72 });
              }
              if (ROUND_PATTERNS.some((re) => re.test(targetName))) {
                roundBindings.push({ influences, index: idx, weight: 0.85 });
              }
              if (TONGUE_OUT_PATTERNS.some((re) => re.test(targetName))) {
                tongueOutBindings.push({ influences, index: idx, weight: 0.55 });
              }
            }
            if (SMILE_PATTERNS.some((re) => re.test(targetName))) {
              smileBindings.push({ influences, index: idx, weight: 0.58 });
            }
            if (FROWN_PATTERNS.some((re) => re.test(targetName))) {
              frownBindings.push({ influences, index: idx, weight: 0.58 });
            }
            if (ANGRY_PATTERNS.some((re) => re.test(targetName))) {
              angryBindings.push({ influences, index: idx, weight: 0.78 });
            }
            if (SURPRISE_PATTERNS.some((re) => re.test(targetName))) {
              surpriseBindings.push({ influences, index: idx, weight: 0.8 });
            }
            if (BROW_LIFT_PATTERNS.some((re) => re.test(targetName))) {
              browLiftBindings.push({ influences, index: idx, weight: 0.7 });
            }
            if (BROW_FURROW_PATTERNS.some((re) => re.test(targetName))) {
              browFurrowBindings.push({ influences, index: idx, weight: 0.65 });
            }
            if (SQUINT_PATTERNS.some((re) => re.test(targetName))) {
              squintBindings.push({ influences, index: idx, weight: 0.55 });
            }
            if (EYE_WIDE_PATTERNS.some((re) => re.test(targetName))) {
              eyeWideBindings.push({ influences, index: idx, weight: 0.72 });
            }
            if (BLINK_PATTERNS.some((re) => re.test(targetName))) {
              blinkBindings.push({ influences, index: idx, weight: 1.0 });
            }
            if (MOUTH_CLOSE_PATTERNS.some((re) => re.test(targetName))) {
              mouthCloseBindings.push({ influences, index: idx, weight: 0.88 });
            }
            if (MOUTH_ROLL_LOWER_PATTERNS.some((re) => re.test(targetName))) {
              rollLowerBindings.push({ influences, index: idx, weight: 0.82 });
            }
            if (UPPER_TEETH_PATTERNS.some((re) => re.test(targetName))) {
              upperTeethBindings.push({ influences, index: idx, weight: 0.62 });
            }
          }
        }
      }
    });

    // Bind full humanoid skeleton bones for breathing, auto-animation clips, talking nods,
    // jaw lip-sync, eye gaze, wrist twists, and articulated finger hand gestures
    const hips = findBone(sceneObj, [/hips$/, /pelvis$/, /rootbone$/]);
    const spine = findBone(sceneObj, [/spine2$/, /spine1$/, /upperchest$/, /chest$/, /spine$/]);
    const neck = findBone(sceneObj, [/neck$/]);
    const head = findBone(sceneObj, [/head$/], /(end|tip|top)$/);
    const jaw = findBone(
      sceneObj,
      [/jaw$/, /lowerjaw$/, /jawroot$/, /headjaw$/, /mandible$/, /mouthjaw$/, /chin$/],
      /(end|tip|drop|open|close)$/
    );
    const leftEye = findBone(
      sceneObj,
      [/lefteye$/, /eyel$/, /leye$/, /eyeballl$/, /lefteyeball$/],
      /(end|tip|lid|lash|brow|socket)/
    );
    const rightEye = findBone(
      sceneObj,
      [/righteye$/, /eyer$/, /reye$/, /eyeballr$/, /righteyeball$/],
      /(end|tip|lid|lash|brow|socket)/
    );
    const leftShoulder = findBone(sceneObj, [/leftshoulder$/, /shoulderl$/, /leftclavicle$/]);
    const rightShoulder = findBone(sceneObj, [/rightshoulder$/, /shoulderr$/, /rightclavicle$/]);
    const leftArm = findBone(sceneObj, [/leftupperarm$/, /leftarm$/, /upperarml$/]);
    const rightArm = findBone(sceneObj, [/rightupperarm$/, /rightarm$/, /upperarmr$/]);
    const leftForeArm = findBone(sceneObj, [/leftlowerarm$/, /leftforearm$/, /lowerarml$/]);
    const rightForeArm = findBone(sceneObj, [/rightlowerarm$/, /rightforearm$/, /lowerarmr$/]);
    const leftHand = findBone(sceneObj, [/lefthand$/, /handl$/, /leftwrist$/, /wristl$/], /(thumb|index|middle|ring|pinky|end|tip)/);
    const rightHand = findBone(sceneObj, [/righthand$/, /handr$/, /rightwrist$/, /wristr$/], /(thumb|index|middle|ring|pinky|end|tip)/);
    const leftUpLeg = findBone(sceneObj, [/leftupleg$/, /leftthigh$/, /upperlegl$/]);
    const rightUpLeg = findBone(sceneObj, [/rightupleg$/, /rightthigh$/, /upperlegr$/]);
    const leftLeg = findBone(sceneObj, [/leftleg$/, /leftshin$/, /leftcalf$/, /lowerlegl$/]);
    const rightLeg = findBone(sceneObj, [/rightleg$/, /rightshin$/, /rightcalf$/, /lowerlegr$/]);
    const fingerBones = collectFingerBones(sceneObj);

    const bones: HumanoidBoneSet = {
      hips,
      spine,
      neck,
      head,
      jaw,
      leftEye,
      rightEye,
      leftShoulder,
      rightShoulder,
      leftArm,
      rightArm,
      leftForeArm,
      rightForeArm,
      leftHand,
      rightHand,
      leftUpLeg,
      rightUpLeg,
      leftLeg,
      rightLeg,
    };

    const hasBones = Boolean(head || spine || leftArm || rightArm || hips || leftUpLeg);
    const hasHandBones = Boolean(leftHand || rightHand || fingerBones.length > 0);
    const hasJawBone = Boolean(jaw);
    const hasEyeBones = Boolean(leftEye || rightEye);

    // Measure actual normalized head/eye height from bound skeleton for exact camera auto-framing
    if (head) {
      root.updateMatrixWorld(true);
      const headWorld = new THREE.Vector3();
      head.bone.getWorldPosition(headWorld);
      if (Number.isFinite(headWorld.y) && headWorld.y > 0.7 && headWorld.y < 1.65) {
        root.userData.eyeHeight = Math.min(1.48, headWorld.y + 0.05);
      }
    }

    // Always ensure imported avatars have rich reusable animations (Auto Idle / Talk / Wave / Nod / Walk / Cheer)
    const embeddedClips = animations.filter((c) => c && c.tracks.length > 0);
    const autoClips = generateProceduralAvatarClips(sceneObj, bones);
    const autoAnimated = embeddedClips.length === 0 && autoClips.length > 0;
    const allClips: THREE.AnimationClip[] = [...embeddedClips];
    for (const clip of autoClips) {
      if (!allClips.some((existing) => existing.name.toLowerCase() === clip.name.toLowerCase())) {
        allClips.push(clip);
      }
    }

    const mixer = allClips.length > 0 ? new THREE.AnimationMixer(sceneObj) : null;
    let activeAction: THREE.AnimationAction | null = null;
    let activeClipName = '';
    const activeClipBoneIds = new Set<string>();

    const rebuildActiveClipBoneIds = (clip: THREE.AnimationClip | null) => {
      activeClipBoneIds.clear();
      if (!clip) return;
      for (const track of clip.tracks) {
        const parsed = THREE.PropertyBinding.parseTrackName(track.name);
        if (parsed.nodeName) {
          activeClipBoneIds.add(parsed.nodeName);
        }
      }
    };

    const isBoneAnimatedByClip = (b: BoneRest | null): boolean => {
      if (!b || !mixer) return false;
      return activeClipBoneIds.has(b.bone.uuid) || activeClipBoneIds.has(b.bone.name);
    };

    const defaultClip =
      allClips.find((c) => /idle|breathe|stand/i.test(c.name)) || allClips[0] || null;
    rebuildActiveClipBoneIds(defaultClip);

    const setAnimationClip = (clipName: string) => {
      if (!mixer) return;
      const target =
        allClips.find((c) => c.name === clipName) ||
        allClips.find((c) => c.name.toLowerCase() === clipName.toLowerCase());
      if (!target || target.name === activeClipName) return;
      const nextAction = mixer.clipAction(target);
      nextAction.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      if (activeAction && activeAction !== nextAction) {
        activeAction.crossFadeTo(nextAction, 0.3, false);
      }
      activeAction = nextAction;
      activeClipName = target.name;
      rebuildActiveClipBoneIds(target);
      info.activeClipName = target.name;
    };

    const visemeCount = ALL_VISEMES.filter((v) => visemeMap[v].length > 0).length;
    const hasNativeVisemes = visemeCount >= 3;
    const hasFaceMorphs =
      hasNativeVisemes ||
      lipBindings.length > 0 ||
      smileBindings.length > 0 ||
      frownBindings.length > 0 ||
      angryBindings.length > 0 ||
      surpriseBindings.length > 0 ||
      browLiftBindings.length > 0 ||
      browFurrowBindings.length > 0 ||
      blinkBindings.length > 0;

    const info: ExternalAvatarInfo = {
      fileName: file.name,
      format,
      meshCount,
      morphTargetCount,
      hasLipSync: hasNativeVisemes || lipBindings.length > 0 || hasJawBone,
      hasNativeVisemes,
      visemeCount,
      hasJawBone,
      hasHandBones,
      hasEyeBones,
      hasFaceMorphs,
      hasBlink: blinkBindings.length > 0,
      hasBones,
      animationCount: allClips.length,
      autoAnimated,
      animationNames: allClips.map((c) => c.name),
      activeClipName: defaultClip?.name || '',
    };

    // Reusable scratch math objects for zero-GC additive storytelling bone offsets
    const _deltaEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    const _deltaQuat = new THREE.Quaternion();
    let smoothedJawPitch = 0;
    let smoothedLayerStrength = 0;

    const applyLayeredBoneOffset = (
      entry: BoneRest | null,
      ox: number,
      oy: number,
      oz: number,
      lambda = 9,
      dt = 0.016
    ) => {
      if (!entry) return;
      if (isBoneAnimatedByClip(entry)) {
        // Clip writes fresh base pose each frame in mixer.update(dt);
        // multiply delta quaternion on top so there is zero drift and full compatibility with any FBX/GLB clip.
        _deltaEuler.set(ox, oy, oz);
        _deltaQuat.setFromEuler(_deltaEuler);
        entry.bone.quaternion.multiply(_deltaQuat);
      } else {
        entry.bone.rotation.x = THREE.MathUtils.damp(entry.bone.rotation.x, entry.rx + ox, lambda, dt);
        entry.bone.rotation.y = THREE.MathUtils.damp(entry.bone.rotation.y, entry.ry + oy, lambda, dt);
        entry.bone.rotation.z = THREE.MathUtils.damp(entry.bone.rotation.z, entry.rz + oz, lambda, dt);
      }
    };

    if (mixer && defaultClip) {
      activeAction = mixer.clipAction(defaultClip);
      activeAction.setLoop(THREE.LoopRepeat, Infinity).play();
      activeClipName = defaultClip.name;
    }

    const getClips = () => allClips.slice();

    let facingFlip = false;
    const setFacingFlip = (flip: boolean) => {
      facingFlip = flip;
      modelRoot.rotation.y = facingFlip ? Math.PI : 0;
    };

    let autoAnimationEnabled = true;
    let lastAutoSwitchAt = -10;
    const setAutoAnimationMode = (enabled: boolean) => {
      autoAnimationEnabled = enabled;
    };

    const update: ExternalAvatarRig['update'] = ({
      dt,
      elapsed,
      speaking,
      lipOpen,
      blinkWeight,
      gestureIntensity,
      isSong,
      expression,
      visemeRig,
      contextText,
      mood,
      action,
      sceneProgress = 0.5,
      walkDirection = 'left_to_right',
      baseX = 0,
      baseZ = 0,
      baseYaw = 0,
      audioEnergy = 0,
    }) => {
      // Stage locomotion & coordinated actor facing so FBX/GLB models act out every story scene
      const prog = Math.max(0, Math.min(1, sceneProgress));
      const ease = prog * prog * (3 - 2 * prog);
      const sign = walkDirection === 'right_to_left' ? -1 : 1;
      const isLocomotion =
        action === 'walk_in' || action === 'walk_across' || action === 'walk_out' || action === 'jog';

      let targetX = baseX;
      let targetZ = baseZ;
      let targetYaw = baseYaw;
      if (action === 'walk_in') {
        if (walkDirection === 'to_camera') {
          targetZ = baseZ - (1 - ease) * 0.78;
        } else if (walkDirection === 'center') {
          targetZ = baseZ - (1 - ease) * 0.42;
        } else {
          targetX = baseX - sign * (1 - ease) * 0.62;
          targetYaw = THREE.MathUtils.lerp(sign * 0.58, baseYaw, Math.min(1, ease * 1.25));
        }
      } else if (action === 'walk_out') {
        if (walkDirection === 'to_camera') {
          targetZ = baseZ + ease * 0.56;
        } else if (walkDirection === 'center') {
          targetZ = baseZ - ease * 0.56;
          targetYaw = THREE.MathUtils.lerp(baseYaw, Math.PI * 0.9, ease);
        } else {
          targetX = baseX + sign * ease * 0.54;
          targetYaw = THREE.MathUtils.lerp(baseYaw, sign * 0.62, Math.min(1, ease * 1.4));
        }
      } else if (action === 'walk_across') {
        if (walkDirection === 'to_camera') {
          targetZ = baseZ - 0.28 + ease * 0.56;
        } else if (walkDirection === 'center') {
          targetX = baseX + Math.sin(elapsed * 0.7) * 0.18;
          targetYaw = baseYaw + Math.cos(elapsed * 0.7) * 0.16;
        } else {
          targetX = baseX + sign * (-0.38 + ease * 0.76);
          targetYaw = baseYaw + sign * 0.28;
        }
      } else if (action === 'jog') {
        if (walkDirection === 'to_camera') {
          targetZ = baseZ - 0.24 + Math.sin(ease * Math.PI) * 0.42;
        } else if (walkDirection !== 'center') {
          targetX = baseX + sign * (-0.36 + ease * 0.72);
          targetYaw = baseYaw + sign * 0.36;
        }
      } else if (action === 'think') {
        targetX = baseX + Math.sin(elapsed * 0.65) * 0.08;
      } else {
        targetX = baseX + Math.sin(elapsed * 0.42) * 0.022;
      }
      targetX = THREE.MathUtils.clamp(targetX, -0.95, 0.95);
      targetZ = THREE.MathUtils.clamp(targetZ, -1.0, 0.68);
      root.position.x = THREE.MathUtils.damp(root.position.x, targetX, isLocomotion ? 5.2 : 6.0, dt);
      root.position.z = THREE.MathUtils.damp(root.position.z, targetZ, isLocomotion ? 5.2 : 6.0, dt);
      root.rotation.y = THREE.MathUtils.damp(root.rotation.y, targetYaw, 5.2, dt);

      // Automatically pick animation clips & actions matching stage action, spoken words, mood, and emotion
      if (autoAnimationEnabled && mixer && elapsed - lastAutoSwitchAt >= 0.4) {
        const selection = selectAnimationForSituation({
          expression: expression?.activeExpression,
          text: contextText || '',
          mood,
          speaking,
          isSong,
        });
        const actionOverride = isLocomotion
          ? {
              ...selection,
              autoClipName: 'Auto Walk',
              embeddedClipPatterns:
                action === 'jog'
                  ? [/run|jog|sprint|walk|stride/i]
                  : [/walk|stride|stroll|locomot/i],
            }
          : action === 'wave'
            ? {
                ...selection,
                autoClipName: 'Auto Wave',
                embeddedClipPatterns: [/wave|greet|hello|salute/i],
              }
            : action === 'celebrate'
              ? {
                  ...selection,
                  autoClipName: 'Auto Cheer',
                  embeddedClipPatterns: [/cheer|dance|samba|celebrat|happy/i],
                }
              : action === 'think'
                ? {
                    ...selection,
                    autoClipName: 'Auto Think',
                    embeddedClipPatterns: [/think|ponder|idle/i],
                  }
                : selection;
        const bestClip = pickBestAvailableClipName(info.animationNames, actionOverride);
        if (bestClip && bestClip !== activeClipName) {
          setAnimationClip(bestClip);
          lastAutoSwitchAt = elapsed;
        }
      }

      if (mixer) {
        mixer.update(dt);
      }

      const pressAmt = visemeRig ? visemeRig.lipPress : expression ? expression.closedPress : 0;
      const jawVal = visemeRig
        ? visemeRig.jawOpen * (1 - pressAmt * 0.92)
        : expression
          ? expression.jawOpen
          : lipOpen;
      const wideVal = visemeRig ? visemeRig.lipWide : expression ? expression.lipWide : 0;
      const roundVal = visemeRig ? visemeRig.lipRound : expression ? expression.lipRound : 0;
      const smileVal = expression ? expression.smile : speaking ? 0.18 + lipOpen * 0.12 : 0.24;
      const frownVal = expression ? expression.frown : 0;
      const browLiftVal = expression ? Math.max(0, (expression.browLeftLift + expression.browRightLift) * 0.5) : 0;
      const browFurrowVal = expression ? expression.browFurrow : 0;
      const squintVal = expression ? expression.eyeSquint : 0;
      const eyeWideVal = expression ? expression.eyeWiden : 0;

      // Drive native 15-viseme Oculus/VRM morphs directly with crisp attack / smooth release
      if (visemeRig && hasNativeVisemes) {
        for (const vid of ALL_VISEMES) {
          const w = visemeRig.weights[vid] || 0;
          const isClosure = vid === 'PP' || vid === 'sil';
          for (const b of visemeMap[vid]) {
            const target = Math.min(1, w * b.weight);
            b.influences[b.index] = dampVisemeWeight(
              b.influences[b.index] || 0,
              target,
              dt,
              isClosure ? 36 : 30,
              18
            );
          }
        }
      }

      // Apply generic ARKit lip-sync blendshapes only when native visemes aren't already driving the shape
      // (prevents double-opening the jaw on Ready Player Me / VRoid / CC4 avatars).
      const arkitLipScale = hasNativeVisemes ? 0.18 : 1.0;
      for (const b of lipBindings) {
        const target = Math.min(1, jawVal * b.weight * arkitLipScale);
        b.influences[b.index] = dampVisemeWeight(b.influences[b.index] || 0, target, dt, 30, 16);
      }
      for (const b of wideBindings) {
        const target = Math.min(1, wideVal * b.weight * arkitLipScale);
        b.influences[b.index] = dampVisemeWeight(b.influences[b.index] || 0, target, dt, 24, 14);
      }
      for (const b of roundBindings) {
        const target = Math.min(1, roundVal * b.weight * arkitLipScale);
        b.influences[b.index] = dampVisemeWeight(b.influences[b.index] || 0, target, dt, 24, 14);
      }
      for (const b of mouthCloseBindings) {
        const target = Math.min(1, pressAmt * b.weight);
        b.influences[b.index] = dampVisemeWeight(b.influences[b.index] || 0, target, dt, 36, 18);
      }
      for (const b of rollLowerBindings) {
        const target = Math.min(1, (visemeRig ? visemeRig.lipTuckFF : 0) * b.weight);
        b.influences[b.index] = dampVisemeWeight(b.influences[b.index] || 0, target, dt, 30, 16);
      }
      for (const b of upperTeethBindings) {
        const teethTarget = visemeRig
          ? Math.max(visemeRig.teethShow * 0.65, expression ? expression.upperLipRaise : 0)
          : expression
            ? expression.upperLipRaise
            : 0;
        const target = Math.min(1, teethTarget * b.weight * (hasNativeVisemes ? 0.3 : 1.0));
        b.influences[b.index] = dampVisemeWeight(b.influences[b.index] || 0, target, dt, 24, 14);
      }
      for (const b of tongueOutBindings) {
        const target = Math.min(1, (visemeRig ? visemeRig.tongueLift : 0) * b.weight);
        b.influences[b.index] = dampVisemeWeight(b.influences[b.index] || 0, target, dt, 28, 16);
      }
      for (const b of smileBindings) {
        const target = Math.min(1, smileVal * b.weight);
        b.influences[b.index] = THREE.MathUtils.damp(b.influences[b.index] || 0, target, 8, dt);
      }
      for (const b of frownBindings) {
        const target = Math.min(1, frownVal * b.weight);
        b.influences[b.index] = THREE.MathUtils.damp(b.influences[b.index] || 0, target, 8, dt);
      }
      const activeExpr = expression?.activeExpression || 'neutral';
      const angryTarget =
        activeExpr === 'angry' ? 0.92 : activeExpr === 'shout' ? 0.65 : activeExpr === 'frown' ? 0.35 : 0;
      const surpriseTarget =
        activeExpr === 'surprise' ? 0.95 : activeExpr === 'fear' ? 0.68 : 0;
      for (const b of angryBindings) {
        b.influences[b.index] = THREE.MathUtils.damp(
          b.influences[b.index] || 0,
          Math.min(1, angryTarget * b.weight),
          9,
          dt
        );
      }
      for (const b of surpriseBindings) {
        b.influences[b.index] = THREE.MathUtils.damp(
          b.influences[b.index] || 0,
          Math.min(1, surpriseTarget * b.weight),
          10,
          dt
        );
      }
      for (const b of browLiftBindings) {
        const target = Math.min(1, browLiftVal * b.weight);
        b.influences[b.index] = THREE.MathUtils.damp(b.influences[b.index] || 0, target, 10, dt);
      }
      for (const b of browFurrowBindings) {
        const target = Math.min(1, browFurrowVal * b.weight);
        b.influences[b.index] = THREE.MathUtils.damp(b.influences[b.index] || 0, target, 10, dt);
      }
      for (const b of squintBindings) {
        const target = Math.min(1, squintVal * b.weight);
        b.influences[b.index] = THREE.MathUtils.damp(b.influences[b.index] || 0, target, 10, dt);
      }
      for (const b of eyeWideBindings) {
        const target = Math.min(1, eyeWideVal * b.weight);
        b.influences[b.index] = THREE.MathUtils.damp(b.influences[b.index] || 0, target, 12, dt);
      }
      for (const b of blinkBindings) {
        b.influences[b.index] = blinkWeight;
      }

      // Jaw bone lip-sync fallback & boost for FBX/GLB models with a jaw/chin bone
      if (jaw) {
        const jawScale = hasNativeVisemes || lipBindings.length > 0 ? 0.08 : 0.28;
        const targetJawPitch = speaking ? Math.min(0.32, jawVal * jawScale) : Math.min(0.14, jawVal * 0.14);
        smoothedJawPitch = dampVisemeWeight(smoothedJawPitch, targetJawPitch, dt, 32, 16);
        applyLayeredBoneOffset(jaw, smoothedJawPitch, 0, 0, 22, dt);
      }

      // Eye bone gaze micro-saccades (e.g., Xbot, Ready Player Me, Avaturn, Mixamo eye rigs)
      if (leftEye || rightEye) {
        const gx = (expression ? expression.gazeX : 0) * 0.22 + Math.sin(elapsed * 0.63) * 0.03;
        const gy = (expression ? expression.gazeY : 0) * 0.16 + Math.cos(elapsed * 0.47) * 0.02;
        if (leftEye) applyLayeredBoneOffset(leftEye, gy, gx, 0, 14, dt);
        if (rightEye) applyLayeredBoneOffset(rightEye, gy, gx, 0, 14, dt);
      }

      // Always-on additive storytelling body language, hand gestures, wrist flips & finger poses
      // (runs seamlessly on top of ANY embedded or auto-generated AnimationMixer clip!)
      const g = Math.max(0.25, gestureIntensity);
      const isLocomoting = /walk|run|jog|dance|samba|jump/i.test(activeClipName);
      const targetLayer = speaking ? (isLocomoting ? 0.48 : 1.0) : 0.36;
      smoothedLayerStrength = THREE.MathUtils.damp(smoothedLayerStrength, targetLayer, 6, dt);
      const layer = smoothedLayerStrength;

      const emX = expression ? expression.headEmoteX : 0;
      const emY = expression ? expression.headEmoteY : 0;
      const emZ = expression ? expression.headEmoteZ : 0;

      const isHappy = activeExpr === 'happy' || activeExpr === 'laugh' || activeExpr === 'giggle';
      const isSad = activeExpr === 'sad' || activeExpr === 'cry';
      const isFear = activeExpr === 'fear';
      const isAngry = activeExpr === 'angry' || activeExpr === 'shout';
      const isSurprise = activeExpr === 'surprise';
      const isConfident = activeExpr === 'smirk' || mood === 'confident';

      if (hasBones) {
        // Subtle grounded vertical bounce during walking, cheering, singing, or energetic speech
        const bounceTarget = isLocomotion
          ? Math.abs(Math.sin(elapsed * (action === 'jog' ? 9.4 : 5.4))) * (action === 'jog' ? 0.032 : 0.016)
          : isHappy && speaking
            ? Math.abs(Math.sin(elapsed * 4.1)) * 0.014
            : isSong && speaking
              ? Math.abs(Math.sin(elapsed * 4.4)) * 0.016
              : 0;
        modelRoot.position.y = THREE.MathUtils.damp(modelRoot.position.y, bounceTarget, 10, dt);

        // Spine breathing + emotional posture
        const breathe = Math.sin(elapsed * 2.05) * 0.015;
        const postureX = isSad ? 0.09 : isAngry ? 0.065 : isFear ? -0.055 : isSurprise ? -0.045 : 0;
        const swayY = Math.sin(elapsed * (isSong && speaking ? 2.4 : 0.95)) * (speaking ? 0.042 * g : 0.014) * layer;
        const swayZ = Math.sin(elapsed * 0.62) * (speaking ? 0.024 * g : 0.008) * layer;
        if (spine) {
          applyLayeredBoneOffset(spine, (breathe + postureX) * layer, swayY, swayZ, 6, dt);
        }

        // Shoulders lift subtly on surprise/fear/laugh and drop gently on sad
        const shLift = isFear ? 0.08 : isSurprise ? 0.09 : isSad ? -0.045 : isHappy && speaking ? Math.abs(Math.sin(elapsed * 3.8)) * 0.04 : 0;
        if (leftShoulder) applyLayeredBoneOffset(leftShoulder, 0, 0, shLift * layer, 7, dt);
        if (rightShoulder) applyLayeredBoneOffset(rightShoulder, 0, 0, -shLift * layer, 7, dt);

        // Expressive head nods, gaze turns & syllable-driven speech accents (especially vivid when model lacks face morphs)
        const speechSyllablePulse = speaking && !hasFaceMorphs && !jaw ? Math.max(jawVal, audioEnergy * 0.9) * 0.08 : 0;
        if (head) {
          const nodRate = isSong ? 4.4 : isAngry ? 3.8 : 3.1;
          const nodX =
            (speaking
              ? Math.sin(elapsed * nodRate) * 0.065 * g - jawVal * 0.048 - speechSyllablePulse
              : Math.sin(elapsed * 1.1) * 0.018) *
              layer +
            emX * 1.15;
          const turnY =
            (speaking
              ? Math.sin(elapsed * (isFear ? 3.2 : 1.55)) * (isFear ? 0.14 : 0.095) * g
              : Math.sin(elapsed * 0.52) * 0.035) *
              layer +
            emY * 1.1;
          const tiltZ =
            (speaking
              ? Math.cos(elapsed * 2.1) * 0.055 * g
              : Math.sin(elapsed * 0.44) * 0.02) *
              layer +
            emZ * 1.1;
          applyLayeredBoneOffset(head, nodX, turnY, tiltZ, 8, dt);
        }

        if (neck) {
          const ny =
            ((speaking ? Math.sin(elapsed * 1.25) * 0.045 * g : 0) + emY * 0.45) * layer;
          const nx = ((isSad ? 0.06 : isAngry ? 0.03 : 0) + emX * 0.28) * layer;
          applyLayeredBoneOffset(neck, nx, ny, emZ * 0.25, 6, dt);
        }

        // Expressive alternating arm & forearm storytelling hand gestures
        const beat = Math.sin(elapsed * (isAngry ? 4.4 : isHappy ? 3.6 : 2.65));
        const oppBeat = Math.sin(elapsed * (isAngry ? 4.4 : isHappy ? 3.6 : 2.65) + Math.PI * 0.92);
        const talkBoost = speaking ? (0.48 + jawVal * 0.55) * g : 0.08;
        const armGain = isLocomoting ? 0.35 : 0.72;

        let lArmX = 0;
        let rArmX = 0;
        let lArmZ = 0;
        let rArmZ = 0;
        let lForeX = 0;
        let rForeX = 0;
        let lForeY = 0;
        let rForeY = 0;

        if (isFear) {
          lArmX = (-0.52 - Math.abs(beat) * 0.14) * g;
          rArmX = (-0.52 - Math.abs(oppBeat) * 0.14) * g;
          lArmZ = 0.16;
          rArmZ = -0.16;
          lForeX = -0.82;
          rForeX = -0.82;
        } else if (isSurprise) {
          lArmX = -0.36 * g;
          rArmX = -0.36 * g;
          lArmZ = 0.28;
          rArmZ = -0.28;
          lForeX = -0.58;
          rForeX = -0.58;
        } else if (isAngry) {
          lArmX = (-0.34 - Math.max(0, beat) * 0.28) * talkBoost;
          rArmX = (-0.28 - Math.max(0, oppBeat) * 0.24) * talkBoost;
          lArmZ = 0.12;
          rArmZ = -0.12;
          lForeX = -0.52 - Math.max(0, beat) * 0.24;
          rForeX = -0.44 - Math.max(0, oppBeat) * 0.2;
        } else if (isSad) {
          lArmX = -0.06;
          rArmX = -0.06;
          lForeX = -0.18 - (speaking ? jawVal * 0.12 : 0);
          rForeX = -0.18 - (speaking ? jawVal * 0.1 : 0);
        } else if (isHappy && speaking) {
          lArmX = (-0.28 - Math.max(0, beat) * 0.26) * talkBoost;
          rArmX = (-0.28 - Math.max(0, oppBeat) * 0.26) * talkBoost;
          lArmZ = 0.14 + Math.max(0, beat) * 0.08;
          rArmZ = -0.14 - Math.max(0, oppBeat) * 0.08;
          lForeX = -0.42 - Math.max(0, beat) * 0.26;
          rForeX = -0.42 - Math.max(0, oppBeat) * 0.26;
          lForeY = 0.18 * beat;
          rForeY = -0.18 * oppBeat;
        } else if (speaking) {
          // Natural human presenter alternating hand gestures synced with dialogue syllables
          lArmX = (-0.22 - Math.max(0, beat) * 0.24) * talkBoost;
          rArmX = (-0.22 - Math.max(0, oppBeat) * 0.24) * talkBoost;
          lArmZ = 0.09 + Math.max(0, beat) * 0.07;
          rArmZ = -0.09 - Math.max(0, oppBeat) * 0.07;
          lForeX = -0.34 - jawVal * 0.26 * g - Math.max(0, beat) * 0.18;
          rForeX = -0.36 - jawVal * 0.22 * g - Math.max(0, oppBeat) * 0.18;
          lForeY = 0.14 * Math.sin(elapsed * 1.9);
          rForeY = -0.14 * Math.cos(elapsed * 1.7);
        }

        const armL = layer * armGain;
        if (leftArm) applyLayeredBoneOffset(leftArm, lArmX * armL, 0, lArmZ * armL, 7, dt);
        if (rightArm) applyLayeredBoneOffset(rightArm, rArmX * armL, 0, rArmZ * armL, 7, dt);
        if (leftForeArm) applyLayeredBoneOffset(leftForeArm, lForeX * armL, lForeY * armL, 0, 8, dt);
        if (rightForeArm) applyLayeredBoneOffset(rightForeArm, rForeX * armL, rForeY * armL, 0, 8, dt);

        // Wrist / hand twists for authentic expressive palm-presenting beats
        const wristFlick = speaking ? (0.22 + jawVal * 0.2) * g * layer : 0.04;
        if (leftHand) {
          applyLayeredBoneOffset(
            leftHand,
            Math.sin(elapsed * 3.1) * wristFlick * 0.65,
            Math.cos(elapsed * 2.3) * wristFlick * 0.75,
            isHappy || isSurprise ? 0.22 * layer : Math.sin(elapsed * 2.7) * wristFlick * 0.4,
            9,
            dt
          );
        }
        if (rightHand) {
          applyLayeredBoneOffset(
            rightHand,
            Math.cos(elapsed * 2.9) * wristFlick * 0.65,
            -Math.sin(elapsed * 2.2) * wristFlick * 0.75,
            isHappy || isSurprise ? -0.22 * layer : -Math.cos(elapsed * 2.6) * wristFlick * 0.4,
            9,
            dt
          );
        }

        // Articulated finger poses (open expressive spread when speaking, fist on angry, pointing on emphasis)
        if (fingerBones.length > 0) {
          const isPointingAccent =
            speaking && isConfident && Math.sin(elapsed * 0.9) > 0.32;
          for (const f of fingerBones) {
            let curl = 0.22; // gentle natural relaxed curl at rest
            if (isAngry) {
              curl = 0.78; // clenched expressive fist
            } else if (isPointingAccent && f.side === 1) {
              curl = f.kind === 'index' ? 0.02 : f.kind === 'thumb' ? 0.35 : 0.72;
            } else if (isFear || isSurprise) {
              curl = 0.04; // wide startled open fingers
            } else if (speaking) {
              const pulse = Math.sin(elapsed * 3.2 + (f.side > 0 ? 1.1 : 0)) * 0.1;
              curl = Math.max(0.02, 0.16 - jawVal * 0.1 + pulse);
            }
            const segWeight = f.segment === 1 ? 1.0 : f.segment === 2 ? 0.85 : 0.65;
            const zCurl = curl * segWeight * (f.kind === 'thumb' ? 0.55 : 0.85);
            const targetOz = (f.side === -1 ? -zCurl : zCurl) * layer;
            applyLayeredBoneOffset(f.rest, 0, 0, targetOz, 10, dt);
          }
        }
      } else if (!mixer) {
        modelRoot.position.y = Math.sin(elapsed * (isSong && speaking ? 4.2 : 2.0)) * (speaking ? 0.01 : 0.004);
        modelRoot.rotation.y =
          (facingFlip ? Math.PI : 0) +
          Math.sin(elapsed * 0.7) * (speaking ? 0.045 * g : 0.018);
      }
    };

    const dispose = () => {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(sceneObj);
      }
      sceneObj.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const mesh = node as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m) {
              disposeMaterialTextures(m);
              m.dispose();
            }
          });
        }
      });
    };

    return {
      root,
      modelRoot,
      info,
      setFacingFlip,
      setAnimationClip,
      setAutoAnimationMode,
      getClips,
      update,
      dispose,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
