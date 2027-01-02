import { forwardRef, useEffect, useImperativeHandle, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  buildAvatarRig,
  createBackdropPanelTexture,
  createBrightCycloramaTexture,
  createContactShadowTexture,
  createGoldenBokehBackdropTexture,
  createStudioFloorTexture,
  type AvatarRig,
} from '../three/buildAvatarRig';
import {
  buildGeneratedAvatarRig,
  type GeneratedRigHandles,
} from '../three/buildGeneratedAvatarRig';
import { applyGeneratedAvatarAnimations } from '../three/generatedAvatarAnimations';
import {
  exportObject3DToGlbBlob,
  loadExternalAvatarFromFile,
  type ExternalAvatarInfo,
  type ExternalAvatarRig,
} from '../three/loadExternalAvatar';
import { buildSetPropGroup, type SetPropRig } from '../three/buildSetProps';
import {
  buildStageEnvironment,
  isCustomEnvironmentStage,
  type StageEnvironmentRig,
} from '../three/buildStageEnvironments';
import {
  applyCharacterActionPose,
  inferActionFromDirection,
  isLocomotionAction,
} from '../three/characterActions';
import {
  AUTO_CLIP_MODE,
  selectAnimationForSituation,
} from '../three/emotionDirector';
import {
  computeHumanFacialExpression,
  createBlinkState,
  stepBlinkState,
  type FaceExpressionPreset,
} from '../three/facialExpressions';
import {
  EMPTY_FORMANTS,
  dampVisemeWeight,
  evaluatePhoneticVisemeFrame,
  extractFormantTrackFromAudioBuffer,
  sampleBakedFormantTracks,
  type AudioFormantFeatures,
  type BakedFormantTrack,
  type PhoneticCue,
} from '../three/phoneticViseme';
import { createBokehParticleTexture, createHaloGlowTexture } from '../three/realisticTextures';
import { COLOR_GRADE_PRESETS, DEFAULT_CINEMATIC_FX } from '../data/cinematicFx';
import {
  COLOR_TEMP_NEUTRAL,
  applyColorTemperature,
  buildStudioLightingCacheKey,
  sphericalLightToPosition,
} from '../data/studioLighting';
import { shouldUseRtlCaptions } from '../data/languages';
import { getSceneLightingPreset, interpolateCameraKeyframes } from '../data/sceneDirecting';
import { STAGE_PRESETS } from '../data/seedData';
import { getStoryLocationMeta } from '../data/storyLocations';
import { getHighlightSecondaryColor, isLightHighlightColor } from '../data/subtitleStyles';
import {
  playLiveFootstepSfx,
  playLiveMoodCueSfx,
  playLiveTransitionSfx,
  scheduleFootstepSfx,
  scheduleMoodCueSfx,
  scheduleMovieAmbientScore,
  scheduleTransitionSfx,
} from '../utils/musicSynth';
import {
  scheduleLibrarySfxOnContext,
  triggerLiveSoundboardSfx,
} from '../utils/audioLibrary';
import { computeKaraokeWordTimings } from '../utils/studioLogic';
import { detectAudioBufferTrimBounds } from '../utils/audioTiming';
import {
  clampVoicePitch,
  clampVoiceSpeed,
  createPitchShifterNode,
  type PitchShifterHandle,
} from '../utils/voiceTone';
import { resolveCharacterAvatarConfig } from '../data/avatarRigs';
import type {
  AvatarConfig,
  AvatarId,
  AvatarRigOverride,
  BrandConfig,
  CharacterAction,
  CinematicFxConfig,
  CrowdMode,
  DeliveryMode,
  GeneratedAvatarAnimClip,
  MovieScene,
  ReelSfxCue,
  RenderQuality,
  SceneMood,
  StudioLightingConfig,
  TransitionStyle,
} from '../types/studio';

export interface ExportAudioClip {
  startSec: number;
  durationSec: number;
  audioBase64?: string;
  voicePitch?: number;
  voiceSpeed?: number;
}

export interface ExportSceneCue {
  startSec: number;
  durationSec: number;
  mood: SceneMood;
  transitionIn?: TransitionStyle;
  action?: CharacterAction;
}

export interface ExportAudioOptions {
  audioBase64?: string;
  audioMimeType?: string;
  voicePitch?: number;
  voiceSpeed?: number;
  sceneAudioClips?: ExportAudioClip[];
  sceneMoods?: ExportSceneCue[];
  bgMusicUrl?: string | null;
  bgMusicVolume?: number;
  voiceVolume?: number;
  autoDuck?: boolean;
  fadeInSec?: number;
  fadeOutSec?: number;
  includeAmbientScore?: boolean;
  includeAutoSfx?: boolean;
  sfxCues?: ReelSfxCue[];
  /** Prefer lower bitrate suited for direct YouTube API upload payloads */
  uploadSafeBitrate?: boolean;
}

export interface ReelStage3DHandle {
  exportReelWebM: (
    durationSec: number,
    onProgress?: (pct: number) => void,
    onSeekTime?: (timeSec: number) => void,
    quality?: RenderQuality,
    audioOptions?: ExportAudioOptions
  ) => Promise<Blob>;
  captureSnapshotDataUrl: (quality?: RenderQuality, format?: 'png' | 'jpeg') => string | null;
  exportActiveAvatarGlb: () => Promise<Blob>;
}

interface ReelStage3DProps {
  avatar: AvatarConfig;
  brand: BrandConfig;
  isPlaying: boolean;
  currentTimeSec: number;
  activeCaption: string;
  activeCaptionStartSec?: number;
  activeCaptionEndSec?: number;
  captionTimeSec?: number;
  /** High-frequency ref updated every rAF in live playback for jitter-free 60/120fps lip sync */
  playbackClockRef?: MutableRefObject<{ active: boolean; timeSec: number }>;
  hookText: string;
  audioEnergy?: number;
  audioFormantRef?: MutableRefObject<AudioFormantFeatures>;
  expressionOverride?: FaceExpressionPreset;
  deliveryMode?: DeliveryMode;
  movieScene?: MovieScene | null;
  movieSceneIndex?: number;
  movieSceneTotal?: number;
  movieSceneProgress?: number;
  aspectMode?: 'vertical' | 'cinema';
  renderQuality?: RenderQuality;
  cinematicFx?: CinematicFxConfig;
  studioLighting?: StudioLightingConfig;
  autoSfx?: boolean;
  sfxCues?: ReelSfxCue[];
  externalAvatarFile?: File | null;
  externalAvatarFlip?: boolean;
  externalAvatarClip?: string | null;
  crowdMode?: CrowdMode;
  crowdExtraFiles?: File[];
  characterOverrides?: Partial<Record<AvatarId, AvatarRigOverride>>;
  previewAnimClip?: GeneratedAvatarAnimClip | null;
  onExternalAvatarLoaded?: (info: ExternalAvatarInfo | null) => void;
  onExternalAvatarError?: (message: string) => void;
}

const CAMERA_PRESETS: Record<
  AvatarConfig['camera'],
  { pos: [number, number, number]; target: [number, number, number]; fov?: number }
> = {
  portrait: { pos: [0.04, 1.12, 2.28], target: [0, 1.02, 0], fov: 33 },
  waist: { pos: [0.05, 0.92, 3.25], target: [0, 0.84, 0], fov: 33 },
  dynamic: { pos: [-0.62, 0.98, 2.95], target: [0, 0.86, 0], fov: 34 },
  closeup: { pos: [0.03, 1.29, 1.38], target: [0, 1.26, 0], fov: 31 },
  wide: { pos: [0.06, 1.06, 4.45], target: [0, 0.82, 0], fov: 36 },
  pov: { pos: [0.0, 1.28, 1.06], target: [0.0, 1.25, 0], fov: 42 },
};

function isLightStageId(stageId: string): boolean {
  return (
    stageId === 'cyclorama' ||
    stageId === 'editorial' ||
    stageId === 'zen_garden' ||
    stageId === 'school_classroom'
  );
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

/**
 * Computes frustum-safe camera distance & centered midpoint X/Y so solo avatars,
 * imported .fbx/.glb humans, and two-character dialogue pairs NEVER leave the
 * 9:16 YouTube Shorts or 16:9 Cinema window.
 */
function computeFrustumSafeFrame(opts: {
  aspect: number;
  fovDeg: number;
  leadRoot: THREE.Object3D | null;
  secRoot: THREE.Object3D | null;
  shotType?: string;
  cameraMode: AvatarConfig['camera'];
  basePosZ: number;
  baseTargetY: number;
}): { centerX: number; centerY: number; safeZ: number; fovDeg: number } {
  const aspect = Math.max(0.45, opts.aspect || 0.5625);
  const isTwoShot = Boolean(opts.secRoot && opts.secRoot.visible && opts.shotType !== 'solo');
  const isOverShoulder = opts.shotType === 'over_shoulder' && isTwoShot;
  const targetFov = isTwoShot ? (aspect < 0.85 ? 38 : 34) : opts.fovDeg;

  const leadX = opts.leadRoot ? opts.leadRoot.position.x : 0;
  const leadH = (opts.leadRoot?.userData?.avatarHeight as number) || 1.48;
  const leadHalfW = (opts.leadRoot?.userData?.halfWidth as number) || 0.34;
  const leadEyeY = (opts.leadRoot?.userData?.eyeHeight as number) || 1.24;

  let centerX = leadX;
  let requiredHalfW = leadHalfW + (aspect < 0.85 ? 0.14 : 0.2);

  if (isTwoShot && opts.secRoot) {
    const secX = opts.secRoot.position.x;
    const secHalfW = (opts.secRoot.userData?.halfWidth as number) || 0.34;
    const minX = Math.min(leadX - leadHalfW, secX - secHalfW);
    const maxX = Math.max(leadX + leadHalfW, secX + secHalfW);
    centerX = (minX + maxX) * 0.5;
    requiredHalfW = Math.max(requiredHalfW, (maxX - minX) * 0.5 + (isOverShoulder ? 0.12 : 0.18));
  }

  // Lift camera target slightly when an imported taller human (1.54m) is on stage so head never clips
  const heightShift = Math.max(0, (leadH - 1.42) * 0.45);
  const centerY =
    opts.cameraMode === 'closeup' || opts.cameraMode === 'pov'
      ? Math.max(opts.baseTargetY, leadEyeY - 0.04)
      : opts.baseTargetY + heightShift;

  const vTan = Math.tan(THREE.MathUtils.degToRad(targetFov) * 0.5);
  const hTan = Math.max(0.12, vTan * aspect);
  const minZForWidth = requiredHalfW / hTan;

  // Ensure full top-of-head headroom on closeup/portrait/waist frames
  const headTopY = leadH + 0.09;
  const requiredTopH = Math.max(0.24, headTopY - centerY);
  const minZForHead =
    opts.cameraMode === 'wide'
      ? Math.max(leadH * 0.56 / vTan, requiredTopH / vTan)
      : requiredTopH / vTan;

  const safeZ = Math.max(opts.basePosZ, minZForWidth, minZForHead);
  return { centerX, centerY, safeZ, fovDeg: targetFov };
}

export const ReelStage3D = forwardRef<ReelStage3DHandle, ReelStage3DProps>(function ReelStage3D(
  {
    avatar,
    brand,
    isPlaying,
    currentTimeSec,
    activeCaption,
    activeCaptionStartSec = 0,
    activeCaptionEndSec = 0,
    captionTimeSec,
    playbackClockRef,
    hookText,
    audioEnergy = 0,
    audioFormantRef,
    expressionOverride = 'auto',
    deliveryMode = 'talk',
    movieScene = null,
    movieSceneIndex = 0,
    movieSceneTotal = 0,
    movieSceneProgress = 0,
    aspectMode = 'vertical',
    renderQuality = 'uhd_4k',
    cinematicFx = DEFAULT_CINEMATIC_FX,
    studioLighting,
    autoSfx = true,
    sfxCues,
    externalAvatarFile = null,
    externalAvatarFlip = false,
    externalAvatarClip = null,
    crowdMode = 'off',
    crowdExtraFiles = [],
    characterOverrides,
    previewAnimClip = null,
    onExternalAvatarLoaded,
    onExternalAvatarError,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const transitionOverlayRef = useRef<HTMLDivElement | null>(null);
  const visemeHudRef = useRef<HTMLDivElement | null>(null);
  const exportFormantsRef = useRef<AudioFormantFeatures>(EMPTY_FORMANTS);
  const cuesCacheRef = useRef<{ key: string; cues: PhoneticCue[] }>({ key: '', cues: [] });
  const lastHudLabelRef = useRef<string>('');
  const lastSceneIdxRef = useRef<number>(movieSceneIndex);
  const triggeredSfxCueIdsRef = useRef<Set<string>>(new Set());
  const prevSfxTimeRef = useRef<number>(currentTimeSec);
  const stateRef = useRef({
    avatar,
    brand,
    isPlaying,
    currentTimeSec,
    activeCaption,
    activeCaptionStartSec,
    activeCaptionEndSec,
    captionTimeSec,
    playbackClockRef,
    hookText,
    audioEnergy,
    audioFormantRef,
    expressionOverride,
    deliveryMode,
    movieScene,
    movieSceneIndex,
    movieSceneTotal,
    movieSceneProgress,
    aspectMode,
    renderQuality,
    cinematicFx,
    studioLighting,
    autoSfx,
    externalAvatarFlip,
    characterOverrides,
    previewAnimClip,
    onExternalAvatarLoaded,
    onExternalAvatarError,
  });
  stateRef.current = {
    avatar,
    brand,
    isPlaying,
    currentTimeSec,
    activeCaption,
    activeCaptionStartSec,
    activeCaptionEndSec,
    captionTimeSec,
    playbackClockRef,
    hookText,
    audioEnergy,
    audioFormantRef,
    expressionOverride,
    deliveryMode,
    movieScene,
    movieSceneIndex,
    movieSceneTotal,
    movieSceneProgress,
    aspectMode,
    renderQuality,
    cinematicFx,
    studioLighting,
    autoSfx,
    externalAvatarFlip,
    characterOverrides,
    previewAnimClip,
    onExternalAvatarLoaded,
    onExternalAvatarError,
  };

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer | null;
    scene: THREE.Scene | null;
    camera: THREE.PerspectiveCamera | null;
    controls: OrbitControls | null;
    rig: AvatarRig | null;
    secondaryRig: AvatarRig | null;
    propRig: SetPropRig | null;
    envRig: StageEnvironmentRig | null;
    externalRig: ExternalAvatarRig | null;
    crowdGroup: THREE.Group | null;
    crowdRigs: AvatarRig[];
    crowdExternalRigs: ExternalAvatarRig[];
    lastCrowdKey: string;
    crowdLoadToken: number;
    rigCache: Map<string, AvatarRig>;
    secondaryRigCache: Map<string, AvatarRig>;
    propRigCache: Map<string, SetPropRig>;
    envRigCache: Map<string, StageEnvironmentRig>;
    maxAniso: number;
    hemiLight: THREE.HemisphereLight | null;
    keyLight: THREE.DirectionalLight | null;
    rimLight: THREE.DirectionalLight | null;
    hairLight: THREE.DirectionalLight | null;
    fillLight: THREE.DirectionalLight | null;
    keySoftbox: THREE.RectAreaLight | null;
    fillSoftbox: THREE.RectAreaLight | null;
    isSoftwareGl: boolean;
    floorMesh: THREE.Mesh | null;
    shadowPlane: THREE.Mesh | null;
    backdropMesh: THREE.Mesh | null;
    brightBackdropMesh: THREE.Mesh | null;
    haloMesh: THREE.Mesh | null;
    overheadRing: THREE.Mesh | null;
    pillarCols: THREE.Mesh[];
    pillarStrips: THREE.Mesh[];
    bokehPoints: THREE.Points | null;
    userDragging: boolean;
    transitioningCamera: boolean;
    lastAvatarKey: string;
    lastSecondaryKey: string;
    lastPropKey: string;
    lastStageKey: string;
    lastLightingKey: string;
    lastBrandKey: string;
    lastGradeKey: string;
    requestRenderFn: (() => void) | null;
    syncPropsFn: (() => void) | null;
    stepSceneAtFn: ((dt: number, simElapsed: number) => void) | null;
    resetAnimClockFn: (() => void) | null;
    exportClockActive: boolean;
  }>({
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    rig: null,
    secondaryRig: null,
    propRig: null,
    envRig: null,
    externalRig: null,
    crowdGroup: null,
    crowdRigs: [],
    crowdExternalRigs: [],
    lastCrowdKey: '',
    crowdLoadToken: 0,
    rigCache: new Map(),
    secondaryRigCache: new Map(),
    propRigCache: new Map(),
    envRigCache: new Map(),
    maxAniso: 8,
    hemiLight: null,
    keyLight: null,
    rimLight: null,
    hairLight: null,
    fillLight: null,
    keySoftbox: null,
    fillSoftbox: null,
    isSoftwareGl: true,
    floorMesh: null,
    shadowPlane: null,
    backdropMesh: null,
    brightBackdropMesh: null,
    haloMesh: null,
    overheadRing: null,
    pillarCols: [],
    pillarStrips: [],
    bokehPoints: null,
    userDragging: false,
    transitioningCamera: false,
    lastAvatarKey: '',
    lastSecondaryKey: '',
    lastPropKey: '',
    lastStageKey: '',
    lastLightingKey: '',
    lastBrandKey: '',
    lastGradeKey: '',
    requestRenderFn: null,
    syncPropsFn: null,
    stepSceneAtFn: null,
    resetAnimClockFn: null,
    exportClockActive: false,
  });

  useImperativeHandle(ref, () => ({
    captureSnapshotDataUrl: (quality?: RenderQuality, format: 'png' | 'jpeg' = 'png') => {
      const { renderer, scene, camera, isSoftwareGl } = sceneRefs.current;
      const container = mountRef.current;
      if (!renderer || !scene || !camera) return null;

      const q = quality || stateRef.current.renderQuality || 'uhd_4k';
      const isCinema = stateRef.current.aspectMode === 'cinema';
      // For JPEG thumbnails cap at crisp 1280x720 / 720x1280 so YouTube thumbnail upload stays well under 2 MB
      const use4K = format === 'png' && q === 'uhd_4k' && !isSoftwareGl;
      const targetW =
        format === 'jpeg'
          ? isCinema
            ? 1280
            : 720
          : isCinema
            ? use4K
              ? 3840
              : 1920
            : use4K
              ? 2160
              : 1080;
      const targetH =
        format === 'jpeg'
          ? isCinema
            ? 720
            : 1280
          : isCinema
            ? use4K
              ? 2160
              : 1080
            : use4K
              ? 3840
              : 1920;

      const prevRatio = renderer.getPixelRatio();
      const prevSize = new THREE.Vector2();
      renderer.getSize(prevSize);
      const prevAspect = camera.aspect;

      try {
        renderer.setPixelRatio(1);
        renderer.setSize(targetW, targetH, false);
        camera.aspect = targetW / targetH;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        return format === 'jpeg'
          ? renderer.domElement.toDataURL('image/jpeg', 0.88)
          : renderer.domElement.toDataURL('image/png');
      } catch {
        renderer.render(scene, camera);
        return format === 'jpeg'
          ? renderer.domElement.toDataURL('image/jpeg', 0.88)
          : renderer.domElement.toDataURL('image/png');
      } finally {
        const restoreW = container ? Math.max(240, container.clientWidth) : prevSize.x;
        const restoreH = container ? Math.max(180, container.clientHeight) : prevSize.y;
        renderer.setPixelRatio(prevRatio);
        renderer.setSize(restoreW, restoreH, true);
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      }
    },
    exportActiveAvatarGlb: async () => {
      const extRig = sceneRefs.current.externalRig;
      const target = extRig?.modelRoot || sceneRefs.current.rig?.root;
      if (!target) {
        throw new Error('No active 3D avatar is loaded on the stage yet.');
      }
      target.updateMatrixWorld(true);
      const clips = extRig ? extRig.getClips() : undefined;
      return exportObject3DToGlbBlob(target, clips);
    },
    exportReelWebM: async (
      durationSec: number,
      onProgress?: (pct: number) => void,
      onSeekTime?: (timeSec: number) => void,
      quality?: RenderQuality,
      audioOptions?: ExportAudioOptions
    ) => {
      const { renderer, scene, camera, controls, isSoftwareGl } = sceneRefs.current;
      const container = mountRef.current;
      if (!renderer || !scene || !camera) {
        throw new Error('3D stage is not ready yet.');
      }

      const q = quality || stateRef.current.renderQuality || 'uhd_4k';
      const isCinema = stateRef.current.aspectMode === 'cinema';
      const use4K = q === 'uhd_4k' && !isSoftwareGl;
      const w = isCinema ? (use4K ? 3840 : 1920) : use4K ? 2160 : 1080;
      const h = isCinema ? (use4K ? 2160 : 1080) : use4K ? 3840 : 1920;
      // Scale factor relative to original 960x540 / 540x960 overlay metrics
      const uiScale = isCinema ? w / 960 : w / 540;

      const compCanvas = document.createElement('canvas');
      compCanvas.width = w;
      compCanvas.height = h;
      const ctx = compCanvas.getContext('2d')!;

      const clampedDur = Math.max(2, Math.min(180, durationSec));
      const stream = compCanvas.captureStream(30);

      // Optional Web Audio muxing: bake real AI voiceovers, soundtrack URL, or gentle cinematic ambient score
      let audioCtx: AudioContext | null = null;
      let audioBaseStart = 0;
      let hasAudioTrack = false;
      let bakedExportTracks: BakedFormantTrack[] = [];
      const activeAudioSources: AudioScheduledSourceNode[] = [];
      const activePitchShifters: PitchShifterHandle[] = [];
      const wantsAudio = Boolean(
        audioOptions &&
          (audioOptions.audioBase64 ||
            audioOptions.bgMusicUrl ||
            audioOptions.includeAmbientScore ||
            audioOptions.includeAutoSfx ||
            Boolean(audioOptions.sfxCues && audioOptions.sfxCues.length > 0) ||
            audioOptions.sceneAudioClips?.some((c) => Boolean(c.audioBase64)))
      );

      if (wantsAudio && audioOptions) {
        try {
          const AudioCtor =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioCtx = new AudioCtor();
          const dest = audioCtx.createMediaStreamDestination();
          const masterGain = audioCtx.createGain();
          masterGain.gain.value = 1.0;
          masterGain.connect(dest);

          const decodeBase64Audio = async (b64: string, mime = 'audio/wav'): Promise<AudioBuffer | null> => {
            try {
              const clean = b64.replace(/^data:[^;]+;base64,/, '');
              const bin = atob(clean);
              const bytes = new Uint8Array(bin.length);
              for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
              // Try native AudioContext decoding first
              try {
                return await audioCtx!.decodeAudioData(bytes.buffer.slice(0));
              } catch {
                // Fallback via data URI fetch
                const resp = await fetch(`data:${mime};base64,${clean}`);
                const ab = await resp.arrayBuffer();
                return await audioCtx!.decodeAudioData(ab);
              }
            } catch {
              return null;
            }
          };

          // Freeze audio clock during async decoding so scheduled scene audio never starts in the past
          if (audioCtx.state === 'running') {
            await audioCtx.suspend().catch(() => {});
          }
          const baseStart = audioCtx.currentTime + 0.1;
          audioBaseStart = baseStart;
          const targetVoiceGain = Math.max(0, Math.min(1.25, audioOptions.voiceVolume ?? 1.0));
          const voiceWindows: Array<{ start: number; end: number }> = [];
          let scheduledAnyVoice = false;
          const bakedTracks: BakedFormantTrack[] = [];

          if (audioOptions.sceneAudioClips && audioOptions.sceneAudioClips.length > 0) {
            for (const clip of audioOptions.sceneAudioClips) {
              if (!clip.audioBase64) continue;
              const buf = await decodeBase64Audio(clip.audioBase64, audioOptions.audioMimeType || 'audio/wav');
              if (!buf) continue;
              const bounds = detectAudioBufferTrimBounds(buf);
              const clipPitch = clampVoicePitch(clip.voicePitch ?? audioOptions.voicePitch);
              const clipSpeed = clampVoiceSpeed(clip.voiceSpeed ?? audioOptions.voiceSpeed);
              const src = audioCtx.createBufferSource();
              src.buffer = buf;
              src.playbackRate.value = clipSpeed;
              const shifter = createPitchShifterNode(audioCtx, clipPitch);
              activePitchShifters.push(shifter);
              const g = audioCtx.createGain();
              const startOffset = Math.max(0, clip.startSec);
              const maxDur = Math.min(bounds.durationSec / clipSpeed, Math.max(0.25, clip.durationSec));
              const clipStartAbs = baseStart + startOffset;
              const fadeIn = Math.min(0.012, maxDur * 0.15);
              const fadeOut = Math.min(0.016, maxDur * 0.2);
              g.gain.setValueAtTime(0.0001, clipStartAbs);
              g.gain.linearRampToValueAtTime(targetVoiceGain, clipStartAbs + fadeIn);
              g.gain.setValueAtTime(targetVoiceGain, Math.max(clipStartAbs + fadeIn, clipStartAbs + maxDur - fadeOut));
              g.gain.linearRampToValueAtTime(0.0001, clipStartAbs + maxDur);
              src.connect(shifter.input);
              shifter.output.connect(g);
              g.connect(masterGain);
              src.start(clipStartAbs, bounds.startSec, Math.min(bounds.durationSec, maxDur * clipSpeed));
              voiceWindows.push({ start: startOffset, end: startOffset + maxDur });
              bakedTracks.push(
                extractFormantTrackFromAudioBuffer(buf, startOffset, maxDur, 0.03, clipSpeed, bounds.startSec)
              );
              activeAudioSources.push(src);
              scheduledAnyVoice = true;
            }
          } else if (audioOptions.audioBase64) {
            const buf = await decodeBase64Audio(
              audioOptions.audioBase64,
              audioOptions.audioMimeType || 'audio/wav'
            );
            if (buf) {
              const bounds = detectAudioBufferTrimBounds(buf);
              const clipPitch = clampVoicePitch(audioOptions.voicePitch);
              const clipSpeed = clampVoiceSpeed(audioOptions.voiceSpeed);
              const src = audioCtx.createBufferSource();
              src.buffer = buf;
              src.playbackRate.value = clipSpeed;
              const shifter = createPitchShifterNode(audioCtx, clipPitch);
              activePitchShifters.push(shifter);
              const g = audioCtx.createGain();
              const maxDur = Math.min(bounds.durationSec / clipSpeed, clampedDur);
              const fadeIn = Math.min(0.012, maxDur * 0.15);
              const fadeOut = Math.min(0.016, maxDur * 0.2);
              g.gain.setValueAtTime(0.0001, baseStart);
              g.gain.linearRampToValueAtTime(targetVoiceGain, baseStart + fadeIn);
              g.gain.setValueAtTime(targetVoiceGain, Math.max(baseStart + fadeIn, baseStart + maxDur - fadeOut));
              g.gain.linearRampToValueAtTime(0.0001, baseStart + maxDur);
              src.connect(shifter.input);
              shifter.output.connect(g);
              g.connect(masterGain);
              src.start(baseStart, bounds.startSec, Math.min(bounds.durationSec, maxDur * clipSpeed));
              voiceWindows.push({ start: 0, end: maxDur });
              bakedTracks.push(
                extractFormantTrackFromAudioBuffer(buf, 0, maxDur, 0.03, clipSpeed, bounds.startSec)
              );
              activeAudioSources.push(src);
              scheduledAnyVoice = true;
            }
          }
          // Attach baked formant tracks on a closure-local reference for deterministic export lip-sync
          bakedExportTracks = bakedTracks;

          // Optional attached or timeline-selected instrumental background track with fades & auto-ducking
          if (audioOptions.bgMusicUrl) {
            try {
              const bgRes = await fetch(audioOptions.bgMusicUrl);
              const bgAb = await bgRes.arrayBuffer();
              const bgBuf = await audioCtx.decodeAudioData(bgAb);
              const bgSrc = audioCtx.createBufferSource();
              bgSrc.buffer = bgBuf;
              bgSrc.loop = true;
              const bgGain = audioCtx.createGain();
              const baseMusicVol = Math.max(
                0,
                Math.min(1, audioOptions.bgMusicVolume ?? (scheduledAnyVoice ? 0.16 : 0.42))
              );
              const shouldDuck = (audioOptions.autoDuck ?? true) && scheduledAnyVoice;
              const fadeIn = Math.max(0, Math.min(clampedDur * 0.4, audioOptions.fadeInSec ?? 1.0));
              const fadeOut = Math.max(0, Math.min(clampedDur * 0.4, audioOptions.fadeOutSec ?? 1.8));
              const fullLevel = Math.max(0.0001, baseMusicVol);
              const duckedLevel = Math.max(0.0001, baseMusicVol * 0.38);

              // Sample fade envelope cleanly
              bgGain.gain.setValueAtTime(fadeIn > 0 ? 0.0001 : fullLevel, baseStart);
              if (fadeIn > 0) {
                bgGain.gain.linearRampToValueAtTime(fullLevel, baseStart + fadeIn);
              }
              if (shouldDuck && voiceWindows.length > 0) {
                const sorted = [...voiceWindows].sort((a, b) => a.start - b.start);
                for (const w of sorted) {
                  const s = Math.max(0, Math.min(clampedDur - 0.1, w.start));
                  const e = Math.max(s + 0.1, Math.min(clampedDur, w.end));
                  const atk = Math.max(baseStart, baseStart + s - 0.18);
                  const rel = Math.min(baseStart + clampedDur, baseStart + e + 0.25);
                  bgGain.gain.setValueAtTime(fullLevel, atk);
                  bgGain.gain.linearRampToValueAtTime(duckedLevel, baseStart + s + 0.08);
                  bgGain.gain.setValueAtTime(duckedLevel, Math.max(baseStart + s + 0.1, baseStart + e - 0.05));
                  bgGain.gain.linearRampToValueAtTime(fullLevel, rel);
                }
              }
              if (fadeOut > 0) {
                const fadeOutStart = Math.max(baseStart + 0.1, baseStart + clampedDur - fadeOut);
                bgGain.gain.setValueAtTime(shouldDuck ? duckedLevel : fullLevel, fadeOutStart);
                bgGain.gain.linearRampToValueAtTime(0.0001, baseStart + clampedDur);
              }

              bgSrc.connect(bgGain);
              bgGain.connect(masterGain);
              bgSrc.start(baseStart, 0, clampedDur);
              activeAudioSources.push(bgSrc);
            } catch {
              // Skip unreadable soundtrack silently
            }
          } else if (audioOptions.includeAmbientScore) {
            const moodSegs = audioOptions.sceneMoods || [];
            const ambientNodes = scheduleMovieAmbientScore(
              audioCtx,
              masterGain,
              baseStart,
              clampedDur,
              moodSegs.map((m) => ({
                startSec: m.startSec,
                durationSec: m.durationSec,
                mood: m.mood,
              })),
              scheduledAnyVoice ? 0.08 : 0.14,
              voiceWindows,
              audioOptions.autoDuck ?? true
            );
            activeAudioSources.push(...ambientNodes);
          }

          // Bake synchronized cinematic transition SFX, mood cues & subtle footsteps
          if (audioOptions.includeAutoSfx && audioOptions.sceneMoods && audioOptions.sceneMoods.length > 0) {
            audioOptions.sceneMoods.forEach((sc, idx) => {
              const scStart = Math.max(0, Math.min(clampedDur - 0.1, sc.startSec));
              if (idx > 0) {
                scheduleTransitionSfx(
                  audioCtx!,
                  masterGain,
                  baseStart + scStart,
                  sc.transitionIn || 'seamless_glide',
                  0.13
                );
              }
              scheduleMoodCueSfx(audioCtx!, masterGain, baseStart + scStart + 0.05, sc.mood, 0.075);

              if (sc.action && isLocomotionAction(sc.action)) {
                const isJog = sc.action === 'jog';
                const stepInterval = isJog ? 0.33 : 0.58;
                const walkEnd = Math.min(clampedDur, scStart + Math.max(0.6, sc.durationSec * 0.88));
                for (let ft = scStart + 0.25; ft < walkEnd; ft += stepInterval) {
                  scheduleFootstepSfx(audioCtx!, masterGain, baseStart + ft, isJog, 0.042);
                }
              }
            });
          }

          // Bake custom mixed cinematic SFX soundboard cues directly into exported video audio
          if (audioOptions.sfxCues && audioOptions.sfxCues.length > 0) {
            for (const cue of audioOptions.sfxCues) {
              if (cue.timeSec >= 0 && cue.timeSec < clampedDur) {
                const src = await scheduleLibrarySfxOnContext(
                  audioCtx!,
                  masterGain,
                  cue.sfxId,
                  baseStart + cue.timeSec,
                  cue.volume,
                  { fadeInSec: cue.fadeInSec, fadeOutSec: cue.fadeOutSec }
                );
                if (src) activeAudioSources.push(src);
              }
            }
          }

          // Keep audioCtx suspended until recorder.start(500) so audio & video frame 0 lock together
          const audioTracks = dest.stream.getAudioTracks();
          if (
            audioTracks.length > 0 &&
            (scheduledAnyVoice ||
              audioOptions.bgMusicUrl ||
              audioOptions.includeAmbientScore ||
              audioOptions.includeAutoSfx ||
              Boolean(audioOptions.sfxCues && audioOptions.sfxCues.length > 0))
          ) {
            for (const tr of audioTracks) stream.addTrack(tr);
            hasAudioTrack = true;
          }
        } catch {
          // Graceful fallback to video-only WebM if Web Audio fails
          hasAudioTrack = false;
        }
      }

      const preferredMime = hasAudioTrack
        ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) =>
            MediaRecorder.isTypeSupported(m)
          ) || 'video/webm'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';

      const bitrate = audioOptions?.uploadSafeBitrate
        ? use4K
          ? 10_000_000
          : 4_200_000
        : use4K
          ? 24_000_000
          : 12_000_000;
      const recorder = new MediaRecorder(stream, {
        mimeType: preferredMime,
        videoBitsPerSecond: bitrate,
        ...(hasAudioTrack ? { audioBitsPerSecond: 128_000 } : {}),
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error('Video export recording failed.'));
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      const prevRatio = renderer.getPixelRatio();
      const prevSize = new THREE.Vector2();
      renderer.getSize(prevSize);
      const prevAspect = camera.aspect;

      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      // Support long-form 1+ minute continuous movies cleanly without truncation
      const targetFps = hasAudioTrack
        ? clampedDur > 90
          ? 7
          : clampedDur > 55
            ? 9
            : 12
        : clampedDur <= 12
          ? 16
          : 9;
      const totalFrames = hasAudioTrack
        ? Math.min(960, Math.max(24, Math.round(clampedDur * targetFps)))
        : Math.min(360, Math.max(40, Math.round(clampedDur * targetFps)));
      const frameDelayMs = Math.max(24, Math.round(clampedDur <= 12 ? 42 : clampedDur > 55 ? 24 : 32));
      let lastExportSceneIdx = -1;
      let activeExportTransition: string = 'seamless_glide';
      let transStep = 0;
      const transTotal = Math.max(6, Math.round(targetFps * 0.68));
      let transitionAlpha = 0;
      let transitionColor = '#000000';
      const prevFrameCanvas = document.createElement('canvas');
      prevFrameCanvas.width = w;
      prevFrameCanvas.height = h;
      const prevFrameCtx = prevFrameCanvas.getContext('2d');
      let hasPrevFrame = false;
      const wallStartMs = performance.now();
      let prevExportTime = 0;
      sceneRefs.current.resetAnimClockFn?.();
      sceneRefs.current.exportClockActive = true;
      if (hasAudioTrack && audioCtx && audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      recorder.start(500);

      try {
        for (let i = 0; i < totalFrames; i++) {
          const plannedTime = (i / Math.max(1, totalFrames - 1)) * clampedDur;
          // Lock exportTime monotonically to the real Web Audio clock when audio is muxed so
          // voiceover, lip-sync, gestures, SFX, and captions stay synchronized without ever jumping backwards.
          let exportTime = plannedTime;
          if (hasAudioTrack && audioCtx) {
            const liveAudioTime = audioCtx.currentTime - audioBaseStart;
            if (liveAudioTime < plannedTime - 0.008) {
              const waitMs = Math.min(180, Math.max(4, (plannedTime - liveAudioTime) * 1000));
              await new Promise((r) => setTimeout(r, waitMs));
            }
            const rawAudioTime = audioCtx.currentTime - audioBaseStart;
            exportTime = Math.max(
              prevExportTime,
              Math.min(clampedDur, Math.max(plannedTime * 0.999, rawAudioTime))
            );
          } else {
            exportTime = Math.max(prevExportTime, Math.min(clampedDur, plannedTime));
          }
          const minStep = 1 / Math.max(1, targetFps);
          const exportDt =
            i === 0 ? minStep : Math.max(minStep, Math.min(0.1, exportTime - prevExportTime));
          prevExportTime = exportTime;
          if (onSeekTime) {
            onSeekTime(exportTime);
            await new Promise((r) => setTimeout(r, hasAudioTrack ? 12 : 16));
          }

          // Guarantee updated avatar rig, set, backdrop, baked audio formants & deterministic frame at exportTime
          exportFormantsRef.current =
            bakedExportTracks.length > 0
              ? sampleBakedFormantTracks(bakedExportTracks, exportTime)
              : EMPTY_FORMANTS;
          sceneRefs.current.syncPropsFn?.();
          sceneRefs.current.stepSceneAtFn?.(exportDt, exportTime);

          const s = stateRef.current;
          const grade = COLOR_GRADE_PRESETS.find((g) => g.id === s.cinematicFx.colorGrade) || COLOR_GRADE_PRESETS[0];

          // Snap/glide camera cleanly to active movie scene shot + actor tracking + dolly progress
          if (s.movieScene && controls) {
            const preset = CAMERA_PRESETS[s.avatar.camera] || CAMERA_PRESETS.waist;
            const p = Math.max(0, Math.min(1, s.movieSceneProgress || 0));
            const eased = p * p * (3 - 2 * p);
            const cinemaDistMult =
              (s.aspectMode === 'cinema' ? 1.24 : 1.0) *
              (s.movieScene.shotType === 'two_shot' ? 1.48 : s.movieScene.shotType === 'over_shoulder' ? 1.14 : 1.0);
            let dx = 0;
            let dy = 0;
            let dz = 0;
            if (s.movieScene.cameraMove === 'push_in') dz = -0.34 * eased;
            else if (s.movieScene.cameraMove === 'pull_out') dz = -0.32 * (1 - eased);
            else if (s.movieScene.cameraMove === 'pan_left') dx = 0.24 - 0.48 * eased;
            else if (s.movieScene.cameraMove === 'pan_right') dx = -0.24 + 0.48 * eased;
            if (s.movieScene.mood === 'dramatic') dy = -0.04 * eased;

            const keyframed = interpolateCameraKeyframes(
              CAMERA_PRESETS,
              s.avatar.camera,
              s.movieScene.cameraStart,
              s.movieScene.cameraEnd,
              eased,
              cinemaDistMult
            );

            const leadRootExp = sceneRefs.current.externalRig
              ? sceneRefs.current.externalRig.root
              : sceneRefs.current.rig?.root || null;
            const secRootExp = sceneRefs.current.secondaryRig || null;

            const rawFov = keyframed ? keyframed.fov : preset.fov ?? 33;
            const rawPosX = keyframed ? keyframed.pos[0] : preset.pos[0] + dx;
            const rawPosY = keyframed ? keyframed.pos[1] : preset.pos[1] + dy;
            const rawPosZ = Math.max(0.84, keyframed ? keyframed.pos[2] : preset.pos[2] * cinemaDistMult + dz);
            const rawTargetY = keyframed ? keyframed.target[1] : preset.target[1];
            const rawTargetZ = keyframed ? keyframed.target[2] : preset.target[2];

            const fit = computeFrustumSafeFrame({
              aspect: camera.aspect,
              fovDeg: rawFov,
              leadRoot: leadRootExp,
              secRoot: secRootExp?.root || null,
              shotType: s.movieScene.shotType,
              cameraMode: s.avatar.camera,
              basePosZ: rawPosZ,
              baseTargetY: rawTargetY,
            });
            if (Math.abs(camera.fov - fit.fovDeg) > 0.05) {
              camera.fov = fit.fovDeg;
              camera.updateProjectionMatrix();
            }
            const yOffset = fit.centerY - rawTargetY;
            camera.position.set(rawPosX + fit.centerX, rawPosY + yOffset, fit.safeZ);
            controls.target.set(fit.centerX, fit.centerY, rawTargetZ);
            controls.update();

            if (lastExportSceneIdx !== -1 && s.movieSceneIndex !== lastExportSceneIdx) {
              const txStyle = s.movieScene.transitionIn || s.cinematicFx.transition || 'seamless_glide';
              activeExportTransition = txStyle;
              if (txStyle === 'dip_black' || txStyle === 'flash') {
                transitionColor = txStyle === 'flash' ? '#FFF8EE' : '#000000';
                transitionAlpha = txStyle === 'flash' ? 0.78 : 0.96;
                transStep = 0;
              } else if (txStyle !== 'cut' && hasPrevFrame) {
                transStep = transTotal;
                transitionAlpha = 0;
              } else {
                transStep = 0;
                transitionAlpha = 0;
              }
            }
            lastExportSceneIdx = s.movieSceneIndex;
          }

          renderer.render(scene, camera);

          if (transStep > 0 && hasPrevFrame) {
            const tRaw = 1 - transStep / transTotal; // 0 -> 1
            const t = tRaw * tRaw * (3 - 2 * tRaw);
            ctx.save();
            ctx.filter = grade.cssFilter;
            if (activeExportTransition === 'whip_pan') {
              const shift = Math.round(t * w);
              ctx.drawImage(prevFrameCanvas, -shift, 0, w, h);
              ctx.drawImage(renderer.domElement, w - shift, 0, w, h);
              const streakAlpha = Math.sin(t * Math.PI) * 0.28;
              ctx.fillStyle = `rgba(255,248,235,${streakAlpha.toFixed(3)})`;
              ctx.fillRect(0, 0, w, h);
            } else if (activeExportTransition === 'zoom_through') {
              const zPrev = 1 + t * 0.18;
              const zNext = 0.92 + t * 0.08;
              ctx.globalAlpha = 1 - t;
              ctx.drawImage(prevFrameCanvas, (w - w * zPrev) / 2, (h - h * zPrev) / 2, w * zPrev, h * zPrev);
              ctx.globalAlpha = t;
              ctx.drawImage(renderer.domElement, (w - w * zNext) / 2, (h - h * zNext) / 2, w * zNext, h * zNext);
            } else if (activeExportTransition === 'light_wipe') {
              ctx.drawImage(prevFrameCanvas, 0, 0, w, h);
              ctx.globalAlpha = t;
              ctx.drawImage(renderer.domElement, 0, 0, w, h);
              ctx.globalAlpha = 1;
              const beamX = -w * 0.2 + t * w * 1.4;
              const lg = ctx.createLinearGradient(beamX - w * 0.25, 0, beamX + w * 0.25, 0);
              lg.addColorStop(0, 'rgba(255,220,160,0)');
              lg.addColorStop(0.5, `rgba(255,236,195,${(Math.sin(t * Math.PI) * 0.58).toFixed(3)})`);
              lg.addColorStop(1, 'rgba(255,220,160,0)');
              ctx.fillStyle = lg;
              ctx.fillRect(0, 0, w, h);
            } else {
              // seamless_glide & crossfade: genuine frame-to-frame cross-dissolve (zero black break!)
              ctx.drawImage(prevFrameCanvas, 0, 0, w, h);
              ctx.globalAlpha = t;
              ctx.drawImage(renderer.domElement, 0, 0, w, h);
            }
            ctx.restore();
            transStep -= 1;
          } else {
            ctx.save();
            ctx.filter = grade.cssFilter;
            ctx.drawImage(renderer.domElement, 0, 0, w, h);
            ctx.restore();
          }

          // Cache clean rendered frame for seamless cross-scene blending at next scene boundary
          if (prevFrameCtx) {
            prevFrameCtx.drawImage(renderer.domElement, 0, 0, w, h);
            hasPrevFrame = true;
          }

          // Burn in subtle anamorphic lens flare streak
          if (s.cinematicFx.lensFlare) {
            const flareY = Math.round(h * 0.24);
            const flareH = Math.round(18 * uiScale);
            const flareG = ctx.createLinearGradient(0, flareY, w, flareY);
            flareG.addColorStop(0, 'rgba(0,0,0,0)');
            flareG.addColorStop(0.5, 'rgba(255,245,220,0.16)');
            flareG.addColorStop(0.75, 'rgba(56,189,248,0.12)');
            flareG.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = flareG;
            ctx.fillRect(0, flareY - flareH, w, flareH * 2);
          }

          // Burn in cinematic vignette
          if (s.cinematicFx.vignette) {
            const vg = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
            vg.addColorStop(0, 'rgba(0,0,0,0)');
            vg.addColorStop(1, 'rgba(0,0,0,0.52)');
            ctx.fillStyle = vg;
            ctx.fillRect(0, 0, w, h);
          }

          // Burn in scene cut transition fade/flash
          if (transitionAlpha > 0.02) {
            ctx.save();
            ctx.globalAlpha = transitionAlpha;
            ctx.fillStyle = transitionColor;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
            transitionAlpha = Math.max(0, transitionAlpha - 0.16);
          }

          // Burn in anamorphic 2.39:1 letterbox bars in cinema export
          if (s.cinematicFx.letterbox && isCinema) {
            const barH = Math.round(h * 0.085);
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, barH);
            ctx.fillRect(0, h - barH, w, barH);
          }

          // Burn in movie scene slate when in Movie Mode
          if (s.movieScene && s.movieSceneTotal > 0) {
            const label = `SC ${String(s.movieSceneIndex + 1).padStart(2, '0')}/${String(s.movieSceneTotal).padStart(2, '0')} · ${s.movieScene.title}`.slice(0, 32);
            const sx = 24 * uiScale;
            const sy = 24 * uiScale;
            ctx.fillStyle = 'rgba(10,13,18,0.8)';
            ctx.fillRect(sx, sy, 280 * uiScale, 34 * uiScale);
            ctx.fillStyle = s.brand.accentColor;
            ctx.fillRect(sx, sy, 4 * uiScale, 34 * uiScale);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `600 ${Math.round(13 * uiScale)}px "Noto Sans Devanagari", Outfit, sans-serif`;
            ctx.textAlign = 'left';
            ctx.fillText(label, 36 * uiScale, 46 * uiScale);
          }

          // Burn in channel branding watermark
          if (s.brand.watermarkPosition !== 'hidden') {
            ctx.fillStyle = 'rgba(10,13,18,0.72)';
            const wmX = s.brand.watermarkPosition === 'top-left' && !s.movieScene ? 24 * uiScale : w - 188 * uiScale;
            const wmY = s.brand.watermarkPosition === 'bottom-right' ? h - 84 * uiScale : 24 * uiScale;
            ctx.fillRect(wmX, wmY, 164 * uiScale, 34 * uiScale);
            ctx.fillStyle = s.brand.accentColor;
            ctx.fillRect(wmX, wmY, 4 * uiScale, 34 * uiScale);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `600 ${Math.round(14 * uiScale)}px "Noto Sans Devanagari", Outfit, sans-serif`;
            ctx.textAlign = 'left';
            ctx.fillText((s.brand.handle || '@zedcomai').slice(0, 18), wmX + 12 * uiScale, wmY + 22 * uiScale);
          }

          // Burn in lower-third channel name
          if (s.brand.showLowerThird) {
            const ltY = isCinema ? h - 72 * uiScale : h - 180 * uiScale;
            const ltW = isCinema ? 360 * uiScale : w - 56 * uiScale;
            ctx.fillStyle = 'rgba(10,13,18,0.78)';
            ctx.fillRect(28 * uiScale, ltY, ltW, 50 * uiScale);
            ctx.fillStyle = s.brand.accentColor;
            ctx.fillRect(28 * uiScale, ltY, ltW, 3 * uiScale);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `700 ${Math.round(18 * uiScale)}px "Noto Sans Devanagari", Outfit, sans-serif`;
            ctx.fillText(s.brand.channelName.slice(0, 28), 44 * uiScale, ltY + 32 * uiScale);
          }

          // Burn in active caption cue with animated customizable subtitle highlights
          if (s.brand.captionStyle !== 'off' && (s.activeCaption || s.hookText)) {
            const text = s.activeCaption || s.hookText;
            const isKaraoke = s.brand.captionStyle === 'karaoke';
            const highlightStyle = s.brand.subtitleHighlight || 'pill';
            const hlColor = s.brand.subtitleHighlightColor || s.brand.accentColor || '#E5484D';
            const hlSecondary = getHighlightSecondaryColor(hlColor);
            const darkOnChip = isLightHighlightColor(hlColor);
            const isBoxlessHighlight = highlightStyle === 'underline' || highlightStyle === 'glow_text';

            const captionActive = s.isPlaying || Boolean(sceneRefs.current.exportClockActive);
            const sampleTime =
              captionActive && typeof s.captionTimeSec === 'number'
                ? s.captionTimeSec
                : (i / Math.max(1, totalFrames)) * clampedDur;
            const kStart = captionActive ? s.activeCaptionStartSec : 0;
            const kEnd =
              captionActive && s.activeCaptionEndSec > s.activeCaptionStartSec
                ? s.activeCaptionEndSec
                : Math.max(1.2, clampedDur);
            const { words } = computeKaraokeWordTimings(text, kStart, kEnd, sampleTime);

            const isRtlCaption = shouldUseRtlCaptions(text, s.avatar.language);
            const fontSize = Math.round(
              (isCinema ? (isRtlCaption ? 18 : 20) : isKaraoke ? (isRtlCaption ? 22 : 26) : isRtlCaption ? 20 : 23) *
                uiScale
            );
            ctx.font = isRtlCaption
              ? `700 ${fontSize}px "Noto Nastaliq Urdu", "Noto Sans Devanagari", Outfit, sans-serif`
              : `700 ${fontSize}px "Noto Sans Devanagari", Outfit, sans-serif`;
            ctx.direction = isRtlCaption ? 'rtl' : 'ltr';
            const maxLineW = isCinema ? w - 220 * uiScale : w - 88 * uiScale;
            const wordPadTotal = (isBoxlessHighlight ? 4 : isKaraoke ? 12 : 6) * uiScale;
            const gapW = ctx.measureText(' ').width + (isKaraoke ? 10 : 6) * uiScale;

            // Wrap words into centered lines
            const lines: Array<typeof words> = [];
            let currentLine: typeof words = [];
            let lineW = 0;
            for (const word of words) {
              const ww = ctx.measureText(word.text).width + wordPadTotal;
              if (currentLine.length > 0 && lineW + gapW + ww > maxLineW) {
                lines.push(currentLine);
                currentLine = [word];
                lineW = ww;
              } else {
                lineW = currentLine.length === 0 ? ww : lineW + gapW + ww;
                currentLine.push(word);
              }
            }
            if (currentLine.length > 0) lines.push(currentLine);

            const lineH = fontSize * (isRtlCaption ? 2.0 : 1.48);
            const capH = Math.max((isCinema ? 52 : 76) * uiScale, lines.length * lineH + 28 * uiScale);
            const capY = (isCinema ? h - 134 * uiScale : h - 290 * uiScale) - (capH - (isCinema ? 52 : 84) * uiScale) / 2;
            const capW = isCinema ? w - 200 * uiScale : w - 64 * uiScale;
            const capX = (w - capW) / 2;

            if (s.brand.captionStyle !== 'minimal') {
              ctx.fillStyle = isKaraoke ? 'rgba(10,13,18,0.82)' : 'rgba(10,13,18,0.86)';
              ctx.fillRect(capX, capY, capW, capH);
            }

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            lines.forEach((line, li) => {
              const widths = line.map((wd) => ctx.measureText(wd.text).width);
              const totalW =
                widths.reduce((acc, v) => acc + v + wordPadTotal, 0) +
                Math.max(0, line.length - 1) * gapW;
              // For RTL (Urdu/Kashmiri), place the first spoken word on the right and step leftward
              let cursorX = isRtlCaption ? w / 2 + totalW / 2 : w / 2 - totalW / 2;
              const centerY = capY + 14 * uiScale + lineH * (li + 0.5);

              line.forEach((wd, wi) => {
                const ww = widths[wi];
                const padX = (isBoxlessHighlight ? 2 : isKaraoke ? 6 : 3) * uiScale;
                const drawLeftX = isRtlCaption ? cursorX - (ww + wordPadTotal) : cursorX;
                if (wd.state === 'active') {
                  ctx.save();
                  const boxX = drawLeftX - 2 * uiScale;
                  const boxY = centerY - fontSize * (isRtlCaption ? 0.85 : 0.66);
                  const boxW = ww + padX * 2 + 4 * uiScale;
                  const boxH = fontSize * (isRtlCaption ? 1.7 : 1.32);
                  const rad = 6 * uiScale;

                  if (highlightStyle === 'bounce') {
                    const p = Math.min(1, wd.progress * 2.2);
                    const scale = p < 0.5 ? 0.88 + p * 0.58 : 1.17 - (p - 0.5) * 0.2;
                    const cx = boxX + boxW / 2;
                    ctx.translate(cx, centerY - 2 * uiScale);
                    ctx.scale(scale, scale);
                    ctx.translate(-cx, -centerY);
                    ctx.shadowColor = 'rgba(0,0,0,0.45)';
                    ctx.shadowBlur = 12 * uiScale;
                    ctx.fillStyle = hlColor;
                    ctx.beginPath();
                    ctx.roundRect(boxX, boxY, boxW, boxH, 8 * uiScale);
                    ctx.fill();
                    ctx.shadowBlur = 0;
                    ctx.fillStyle = darkOnChip ? '#0A0D12' : '#FFFFFF';
                    ctx.fillText(wd.text, drawLeftX + padX, centerY);
                  } else if (highlightStyle === 'neon') {
                    ctx.fillStyle = 'rgba(10,13,18,0.72)';
                    ctx.shadowColor = hlColor;
                    ctx.shadowBlur = 20 * uiScale;
                    ctx.beginPath();
                    ctx.roundRect(boxX, boxY, boxW, boxH, rad);
                    ctx.fill();
                    ctx.strokeStyle = hlColor;
                    ctx.lineWidth = Math.max(1.5, 2 * uiScale);
                    ctx.stroke();
                    ctx.shadowBlur = 14 * uiScale;
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillText(wd.text, drawLeftX + padX, centerY);
                  } else if (highlightStyle === 'gradient') {
                    const grad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
                    grad.addColorStop(0, hlColor);
                    grad.addColorStop(1, hlSecondary);
                    ctx.shadowColor = hlColor;
                    ctx.shadowBlur = 12 * uiScale;
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.roundRect(boxX, boxY, boxW, boxH, rad);
                    ctx.fill();
                    ctx.shadowBlur = 0;
                    ctx.fillStyle = darkOnChip ? '#0A0D12' : '#FFFFFF';
                    ctx.fillText(wd.text, drawLeftX + padX, centerY);
                  } else if (highlightStyle === 'underline') {
                    const barW = Math.max(10 * uiScale, ww * Math.max(0.32, wd.progress));
                    const barX = isRtlCaption ? drawLeftX + padX + ww - barW : drawLeftX + padX;
                    const barY = centerY + fontSize * (isRtlCaption ? 0.72 : 0.52);
                    const barH = Math.max(3, 4 * uiScale);
                    const grad = ctx.createLinearGradient(drawLeftX + padX, barY, drawLeftX + padX + ww, barY);
                    grad.addColorStop(0, hlColor);
                    grad.addColorStop(1, hlSecondary);
                    ctx.fillStyle = grad;
                    ctx.shadowColor = hlColor;
                    ctx.shadowBlur = 10 * uiScale;
                    ctx.beginPath();
                    ctx.roundRect(barX, barY, barW, barH, barH / 2);
                    ctx.fill();
                    ctx.shadowBlur = 0;
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillText(wd.text, drawLeftX + padX, centerY);
                  } else if (highlightStyle === 'glow_text') {
                    ctx.shadowColor = hlColor;
                    ctx.shadowBlur = 18 * uiScale;
                    ctx.fillStyle = hlColor;
                    ctx.fillText(wd.text, drawLeftX + padX, centerY);
                  } else {
                    ctx.fillStyle = hlColor;
                    ctx.beginPath();
                    ctx.roundRect(boxX, boxY, boxW, boxH, rad);
                    ctx.fill();
                    ctx.fillStyle = darkOnChip ? '#0A0D12' : '#FFFFFF';
                    ctx.fillText(wd.text, drawLeftX + padX, centerY);
                  }
                  ctx.restore();
                } else {
                  ctx.fillStyle = wd.state === 'spoken' ? '#FFFFFF' : 'rgba(255,255,255,0.58)';
                  ctx.fillText(wd.text, drawLeftX + padX, centerY);
                }
                cursorX += isRtlCaption ? -(ww + wordPadTotal + gapW) : ww + wordPadTotal + gapW;
              });
            });
            ctx.direction = 'ltr';
            ctx.textBaseline = 'alphabetic';
          }

          onProgress?.(Math.round(((i + 1) / totalFrames) * 100));
          if (hasAudioTrack && audioCtx) {
            const nextPlanned = ((i + 1) / Math.max(1, totalFrames - 1)) * clampedDur;
            const liveAudioTime = audioCtx.currentTime - audioBaseStart;
            const remainingMs = (nextPlanned - liveAudioTime) * 1000;
            if (remainingMs > 6) {
              await new Promise((r) => setTimeout(r, Math.min(remainingMs, 160)));
            } else {
              await new Promise((r) => setTimeout(r, 4));
            }
          } else if (hasAudioTrack) {
            const targetElapsedMs = exportTime * 1000;
            const remainingMs = targetElapsedMs - (performance.now() - wallStartMs);
            await new Promise((r) => setTimeout(r, remainingMs > 4 ? Math.min(remainingMs, 160) : 6));
          } else {
            await new Promise((r) => setTimeout(r, frameDelayMs));
          }
          if (exportTime >= clampedDur - 0.001 && i > 0) {
            break;
          }
          if (hasAudioTrack && audioCtx && audioCtx.currentTime - audioBaseStart >= clampedDur) {
            break;
          }
        }

        if (hasAudioTrack) {
          const elapsedAudioSec = audioCtx ? audioCtx.currentTime - audioBaseStart : (performance.now() - wallStartMs) / 1000;
          const tailMs = (clampedDur - elapsedAudioSec) * 1000;
          if (tailMs > 20) {
            await new Promise((r) => setTimeout(r, Math.min(tailMs, 4000)));
          }
        }

        if (recorder.state === 'recording') {
          try {
            recorder.requestData();
          } catch {
            // Ignore if browser rejects manual flush
          }
          recorder.stop();
        }
        return await done;
      } finally {
        sceneRefs.current.exportClockActive = false;
        for (const src of activeAudioSources) {
          try {
            src.stop();
          } catch {
            // Already stopped
          }
        }
        for (const shifter of activePitchShifters) {
          shifter.dispose();
        }
        if (audioCtx) {
          audioCtx.close().catch(() => {});
        }
        const restoreW = container ? Math.max(240, container.clientWidth) : prevSize.x;
        const restoreH = container ? Math.max(180, container.clientHeight) : prevSize.y;
        renderer.setPixelRatio(prevRatio);
        renderer.setSize(restoreW, restoreH, true);
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      }
    },
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(180, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    // Razor-sharp Retina/HiDPI live preview (full 4K/1080p resolution is rendered on export)
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2.0)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    const initialStage = STAGE_PRESETS.find((s) => s.id === stateRef.current.avatar.stage) || STAGE_PRESETS[0];
    const initialIsLight = isLightStageId(initialStage.id);
    renderer.toneMappingExposure = initialIsLight ? 0.99 : 1.02;

    scene.background = new THREE.Color(initialStage.bgHex);
    scene.fog = new THREE.FogExp2(initialStage.bgHex, initialIsLight ? 0.032 : 0.082);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envMap = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envMap;
    scene.environmentIntensity = initialIsLight ? 0.68 : 0.58;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.08, 40);
    const initCam = CAMERA_PRESETS[stateRef.current.avatar.camera] || CAMERA_PRESETS.waist;
    camera.fov = initCam.fov ?? 32;
    camera.position.set(...initCam.pos);
    camera.updateProjectionMatrix();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 0.72;
    controls.maxDistance = 6.2;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.update();

    controls.addEventListener('start', () => {
      sceneRefs.current.userDragging = true;
      sceneRefs.current.transitioningCamera = false;
    });
    controls.addEventListener('end', () => {
      sceneRefs.current.userDragging = false;
    });

    // Studio lighting balanced for both bright Pixar cyclorama & dark broadcast stages
    const hemiLight = new THREE.HemisphereLight(
      initialIsLight ? '#F0F6FF' : '#C8DCFF',
      initialIsLight ? '#C9CED6' : '#3A261A',
      initialIsLight ? 0.92 : 0.48
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initialStage.keyColor, initialIsLight ? 1.48 : 1.52);
    keyLight.position.set(1.75, 2.55, 3.25);
    keyLight.castShadow = !isSoftwareGl;
    // 2048px across the tight [-1.6, 1.6] frustum gives ~1.5mm shadow precision at 4x lower GPU cost
    const shadowSize = 2048;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 2.2;
    keyLight.shadow.camera.bottom = -0.2;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 10;
    keyLight.shadow.bias = -0.00014;
    keyLight.shadow.normalBias = 0.0065;
    keyLight.shadow.radius = 2.4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(initialIsLight ? '#E6F0FF' : '#C2D4F2', initialIsLight ? 0.72 : 0.64);
    fillLight.position.set(-2.3, 1.85, 2.5);
    scene.add(fillLight);

    const bounceLight = new THREE.DirectionalLight('#FFE4CC', initialIsLight ? 0.34 : 0.28);
    bounceLight.position.set(0.1, 0.45, 2.5);
    scene.add(bounceLight);

    const rimLight = new THREE.DirectionalLight(initialStage.rimColor, initialIsLight ? 1.28 : 1.72);
    rimLight.position.set(-1.35, 2.3, -2.85);
    scene.add(rimLight);

    // Overhead crisp hair-crown & shoulder kicker light for sharp studio separation without clipping
    const hairLight = new THREE.DirectionalLight(initialIsLight ? '#FFF2DA' : initialStage.rimColor, initialIsLight ? 1.05 : 1.28);
    hairLight.position.set(0.95, 2.8, -2.35);
    scene.add(hairLight);

    // Cinema-grade RectAreaLight studio softboxes aimed at eyes, lips & sculpted face
    let keySoftbox: THREE.RectAreaLight | null = null;
    let fillSoftbox: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      keySoftbox = new THREE.RectAreaLight(initialStage.keyColor, initialIsLight ? 2.05 : 2.35, 1.5, 1.7);
      keySoftbox.position.set(1.3, 1.7, 2.05);
      keySoftbox.lookAt(0, 1.2, 0);
      scene.add(keySoftbox);

      fillSoftbox = new THREE.RectAreaLight('#DCEBFF', initialIsLight ? 1.15 : 1.08, 1.7, 1.35);
      fillSoftbox.position.set(-1.6, 1.52, 1.9);
      fillSoftbox.lookAt(0, 1.12, 0);
      scene.add(fillSoftbox);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Grounded studio floor
    const floorTex = createStudioFloorTexture(initialStage.floorHex, maxAniso);
    const floorGeo = new THREE.CircleGeometry(12, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: floorTex,
      roughness: initialIsLight ? 0.86 : 0.72,
      metalness: initialIsLight ? 0.04 : 0.14,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Soft contact shadow disc directly under cartoon sneakers (grounded at y = 0.0)
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.CircleGeometry(0.68, 48);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: initialIsLight ? 0.42 : 0.55,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.004;
    scene.add(shadowPlane);

    // Bright smooth studio cyclorama backdrop OR dreamy Golden Hour sunlit bokeh room
    const brightBackdropTex =
      initialStage.id === 'editorial'
        ? createGoldenBokehBackdropTexture(maxAniso)
        : createBrightCycloramaTexture('#B9CADE', '#E2EBF4', maxAniso);
    const brightBackdropGeo = new THREE.PlaneGeometry(14, 9);
    const brightBackdropMat = new THREE.MeshBasicMaterial({
      map: brightBackdropTex,
      depthWrite: true,
    });
    const brightBackdropMesh = new THREE.Mesh(brightBackdropGeo, brightBackdropMat);
    brightBackdropMesh.position.set(0, 2.2, -3.2);
    brightBackdropMesh.visible = initialIsLight;
    scene.add(brightBackdropMesh);

    // Branded acoustic backdrop panel behind the avatar (dark broadcast stages)
    const backdropTex = createBackdropPanelTexture(stateRef.current.brand, maxAniso);
    const backdropGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const backdropMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: backdropTex,
      roughness: 0.85,
      metalness: 0.08,
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 1.55, -1.65);
    backdropMesh.visible = !initialIsLight;
    scene.add(backdropMesh);

    // Volumetric-style radial backlight halo glow behind presenter (dark broadcast stages)
    const haloTex = createHaloGlowTexture(stateRef.current.brand.accentColor || '#E5484D');
    const haloGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.set(0, 1.55, -1.52);
    haloMesh.visible = !initialIsLight;
    scene.add(haloMesh);

    // Architectural studio depth pillars with glowing LED accent strips (dark broadcast stages)
    const pillarCols: THREE.Mesh[] = [];
    const pillarStrips: THREE.Mesh[] = [];
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#141B26', roughness: 0.56, metalness: 0.42 });
    const stripGeo = new THREE.BoxGeometry(0.036, 3.4, 0.02);
    const pillarGeo = new THREE.BoxGeometry(0.16, 3.6, 0.16);
    const pillarCoords: Array<[number, number]> = [
      [-1.38, -1.18],
      [1.38, -1.18],
      [-2.15, -0.58],
      [2.15, -0.58],
    ];
    for (const [px, pz] of pillarCoords) {
      const col = new THREE.Mesh(pillarGeo, pillarMat);
      col.position.set(px, 1.8, pz);
      col.visible = !initialIsLight;
      pillarCols.push(col);
      scene.add(col);

      const stripMat = new THREE.MeshBasicMaterial({
        color: px < 0 ? initialStage.rimColor : stateRef.current.brand.accentColor,
        transparent: true,
        opacity: 0.65,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(px * 0.96, 1.8, pz + 0.09);
      strip.visible = !initialIsLight;
      pillarStrips.push(strip);
      scene.add(strip);
    }

    // Subtle overhead studio truss softbox ring framing dark broadcast stages
    const overheadRingGeo = new THREE.TorusGeometry(1.55, 0.022, 10, 48);
    const overheadRingMat = new THREE.MeshBasicMaterial({
      color: '#E2E8F0',
      transparent: true,
      opacity: 0.35,
    });
    const overheadRing = new THREE.Mesh(overheadRingGeo, overheadRingMat);
    overheadRing.position.set(0, 2.75, -0.1);
    overheadRing.rotation.x = Math.PI / 2;
    overheadRing.visible = !initialIsLight;
    scene.add(overheadRing);

    // Floating cinematic bokeh light dust particles drifting through studio volume
    const particleCount = 64;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleSeeds = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 4.4;
      particlePositions[i * 3 + 1] = 0.2 + Math.random() * 2.2;
      particlePositions[i * 3 + 2] = -1.6 + Math.random() * 2.4;
      particleSeeds[i] = Math.random() * Math.PI * 2;
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const bokehTex = createBokehParticleTexture();
    const bokehMat = new THREE.PointsMaterial({
      map: bokehTex,
      size: 0.075,
      transparent: true,
      opacity: initialIsLight ? 0.22 : 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    bokehPoints.userData = { seeds: particleSeeds, baseY: Float32Array.from(particlePositions.filter((_, idx) => idx % 3 === 1)) };
    bokehPoints.visible = stateRef.current.cinematicFx.particles;
    scene.add(bokehPoints);

    const initialEnvRig = buildStageEnvironment(initialStage.id, maxAniso);
    if (initialEnvRig) {
      scene.add(initialEnvRig.root);
      brightBackdropMesh.visible = false;
      backdropMesh.visible = false;
      haloMesh.visible = false;
      overheadRing.visible = false;
      pillarCols.forEach((col) => {
        col.visible = false;
      });
      pillarStrips.forEach((strip) => {
        strip.visible = false;
      });
    }

    // Build initial composite full-body 3D avatar rig (uses bespoke procedural generator when generatedBlueprint exists)
    const buildAvatarCacheKey = (cfg: AvatarConfig) => {
      const gb = cfg.generatedBlueprint;
      return JSON.stringify({
        id: cfg.id,
        p: cfg.primaryColor,
        a: cfg.accentColor,
        s: cfg.skinTone,
        h: cfg.hairColor,
        e: cfg.eyeColor,
        f: cfg.facialHair,
        r: cfg.realismMode || 'human',
        pm: cfg.portrait?.dataUrl ? cfg.portrait.mode : 'none',
        pl: cfg.portrait?.dataUrl?.length || 0,
        gb: gb
          ? `${gb.id}|${gb.archetype}|${gb.faceOverlayMode}|${gb.surface.finish}|${gb.headStyle.shape}|${gb.headStyle.hairStyle}|${gb.headStyle.eyeStyle}|${gb.headStyle.headgear}|${gb.outfitStyle.torso}|${gb.outfitStyle.bottom}|${gb.outfitStyle.collar}|${gb.backAttachment}|${gb.handProp}|${gb.companion}|${gb.palette.primary}|${gb.palette.accent}|${gb.palette.skin}|${gb.palette.hair}`
          : '',
      });
    };
    const createRigForConfig = (cfg: AvatarConfig) =>
      cfg.generatedBlueprint
        ? buildGeneratedAvatarRig(cfg, cfg.generatedBlueprint, maxAniso)
        : buildAvatarRig(cfg, maxAniso);

    const initialAvatarKey = buildAvatarCacheKey(stateRef.current.avatar);
    const rig = createRigForConfig(stateRef.current.avatar);
    scene.add(rig.root);

    const rigCache = new Map<string, AvatarRig>([[initialAvatarKey, rig]]);
    const secondaryRigCache = new Map<string, AvatarRig>();
    const propRigCache = new Map<string, SetPropRig>();
    const envRigCache = new Map<string, StageEnvironmentRig>();
    if (initialEnvRig) {
      envRigCache.set(stateRef.current.avatar.stage, initialEnvRig);
    }

    const crowdGroup = new THREE.Group();
    scene.add(crowdGroup);

    sceneRefs.current = {
      renderer,
      scene,
      camera,
      controls,
      rig,
      secondaryRig: null,
      propRig: null,
      envRig: initialEnvRig,
      externalRig: null,
      crowdGroup,
      crowdRigs: [],
      crowdExternalRigs: [],
      lastCrowdKey: '',
      crowdLoadToken: 0,
      rigCache,
      secondaryRigCache,
      propRigCache,
      envRigCache,
      maxAniso,
      hemiLight,
      keyLight,
      rimLight,
      hairLight,
      fillLight,
      keySoftbox,
      fillSoftbox,
      isSoftwareGl,
      floorMesh,
      shadowPlane,
      backdropMesh,
      brightBackdropMesh,
      haloMesh,
      overheadRing,
      pillarCols,
      pillarStrips,
      bokehPoints,
      userDragging: false,
      transitioningCamera: false,
      lastAvatarKey: initialAvatarKey,
      lastSecondaryKey: '',
      lastPropKey: '',
      lastStageKey: stateRef.current.avatar.stage,
      lastLightingKey: '',
      lastBrandKey: `${stateRef.current.brand.channelName}|${stateRef.current.brand.handle}|${stateRef.current.brand.accentColor}`,
      lastGradeKey: stateRef.current.cinematicFx.colorGrade,
      requestRenderFn: null,
      syncPropsFn: null,
      stepSceneAtFn: null,
      resetAnimClockFn: null,
      exportClockActive: false,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTimeMs = performance.now();
    let elapsed = 0;
    let primaryBlink = createBlinkState(0);
    let secondaryBlink = createBlinkState(1.35);
    let lastGaitSign = 0;

    sceneRefs.current.resetAnimClockFn = () => {
      primaryBlink = createBlinkState(0);
      secondaryBlink = createBlinkState(1.35);
      lastGaitSign = 0;
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function syncDynamicProps() {
      const sr = sceneRefs.current;
      const st = stateRef.current;
      if (!sr.scene) return;

      const avatarKey = buildAvatarCacheKey(st.avatar);
      if (avatarKey !== sr.lastAvatarKey) {
        if (sr.rig) {
          sr.rig.root.visible = false;
        }
        let nextRig = sr.rigCache.get(avatarKey);
        if (!nextRig) {
          nextRig = createRigForConfig(st.avatar);
          sr.scene.add(nextRig.root);
          // Bound GPU memory if user edits colors many times
          if (sr.rigCache.size >= 8) {
            const oldestKey = sr.rigCache.keys().next().value;
            if (oldestKey && oldestKey !== avatarKey) {
              const oldestRig = sr.rigCache.get(oldestKey);
              if (oldestRig) {
                sr.scene.remove(oldestRig.root);
                oldestRig.dispose();
              }
              sr.rigCache.delete(oldestKey);
            }
          }
          sr.rigCache.set(avatarKey, nextRig);
        }
        sr.rig = nextRig;
        sr.rig.root.visible = !sr.externalRig;
        sr.lastAvatarKey = avatarKey;
      }
      if (sr.rig) {
        sr.rig.root.visible = !sr.externalRig;
        sr.rig.applyRealismParams?.(st.avatar);
        sr.rig.applyPortraitConfig?.(st.avatar.portrait, st.avatar.skinTone);
      }

      // Phase 2: Two-character 3D dialogue staging (secondary listener rig)
      const shotType = st.movieScene?.shotType || 'solo';
      const wantsSecondary =
        !sr.externalRig &&
        shotType !== 'solo' &&
        Boolean(st.movieScene?.secondaryCharacterId) &&
        st.movieScene?.secondaryCharacterId !== st.avatar.id;
      const secId = st.movieScene?.secondaryCharacterId;
      const secCfg =
        wantsSecondary && secId
          ? resolveCharacterAvatarConfig(secId, st.avatar, st.characterOverrides, {
              stage: st.avatar.stage,
              camera: st.avatar.camera,
            })
          : null;
      const secondaryKey = secCfg ? buildAvatarCacheKey(secCfg) : '';
      if (secondaryKey !== sr.lastSecondaryKey) {
        if (sr.secondaryRig) {
          sr.secondaryRig.root.visible = false;
          sr.secondaryRig = null;
        }
        if (secCfg && secondaryKey) {
          let nextSecRig = sr.secondaryRigCache.get(secondaryKey);
          if (!nextSecRig) {
            nextSecRig = createRigForConfig(secCfg);
            sr.scene.add(nextSecRig.root);
            if (sr.secondaryRigCache.size >= 6) {
              const oldestKey = sr.secondaryRigCache.keys().next().value;
              if (oldestKey && oldestKey !== secondaryKey) {
                const oldestRig = sr.secondaryRigCache.get(oldestKey);
                if (oldestRig) {
                  sr.scene.remove(oldestRig.root);
                  oldestRig.dispose();
                }
                sr.secondaryRigCache.delete(oldestKey);
              }
            }
            sr.secondaryRigCache.set(secondaryKey, nextSecRig);
          }
          sr.secondaryRig = nextSecRig;
        }
        sr.lastSecondaryKey = secondaryKey;
      }
      if (sr.secondaryRig && secCfg) {
        sr.secondaryRig.applyRealismParams?.(secCfg);
        sr.secondaryRig.applyPortraitConfig?.(secCfg.portrait, secCfg.skinTone);
      }

      // Show/hide secondary rig cleanly without resetting animated walking root positions every frame
      if (sr.rig) {
        if (shotType !== 'solo' && sr.secondaryRig) {
          sr.secondaryRig.root.visible = true;
        } else {
          if (sr.secondaryRig) sr.secondaryRig.root.visible = false;
          if (!st.movieScene) {
            sr.rig.root.position.set(0, 0, 0);
            sr.rig.root.rotation.y = 0;
          }
        }
      }

      // Phase 2: Procedural 3D set props per scene (cached for instant cuts)
      const propPreset = st.movieScene?.propPreset || 'none';
      const propKey = `${propPreset}|${st.brand.accentColor || '#E5484D'}`;
      if (propKey !== sr.lastPropKey) {
        if (sr.propRig) {
          sr.propRig.root.visible = false;
          sr.propRig = null;
        }
        if (propPreset !== 'none') {
          let nextProp = sr.propRigCache.get(propKey);
          if (!nextProp) {
            const built = buildSetPropGroup(propPreset, st.brand.accentColor || '#E5484D');
            if (built) {
              nextProp = built;
              sr.scene.add(nextProp.root);
              if (sr.propRigCache.size >= 8) {
                const oldestKey = sr.propRigCache.keys().next().value;
                if (oldestKey && oldestKey !== propKey) {
                  const oldestProp = sr.propRigCache.get(oldestKey);
                  if (oldestProp) {
                    sr.scene.remove(oldestProp.root);
                    oldestProp.dispose();
                  }
                  sr.propRigCache.delete(oldestKey);
                }
              }
              sr.propRigCache.set(propKey, nextProp);
            }
          }
          if (nextProp) {
            nextProp.root.visible = true;
            sr.propRig = nextProp;
          }
        }
        sr.lastPropKey = propKey;
      }

      if (st.avatar.stage !== sr.lastStageKey) {
        const preset = STAGE_PRESETS.find((p) => p.id === st.avatar.stage) || STAGE_PRESETS[0];
        const lightStage = isLightStageId(preset.id);
        const customEnv = isCustomEnvironmentStage(preset.id);

        if (sr.envRig) {
          sr.envRig.root.visible = false;
          sr.envRig = null;
        }
        if (customEnv) {
          let nextEnv = sr.envRigCache.get(preset.id);
          if (!nextEnv) {
            const builtEnv = buildStageEnvironment(preset.id, maxAniso);
            if (builtEnv) {
              nextEnv = builtEnv;
              sr.scene.add(nextEnv.root);
              sr.envRigCache.set(preset.id, nextEnv);
            }
          }
          if (nextEnv) {
            nextEnv.root.visible = true;
            sr.envRig = nextEnv;
          }
        }

        const storyLoc = getStoryLocationMeta(preset.id);
        sr.scene.background = new THREE.Color(storyLoc ? storyLoc.bgHex : preset.bgHex);
        sr.scene.fog = new THREE.FogExp2(
          storyLoc ? storyLoc.fogHex : preset.bgHex,
          storyLoc
            ? storyLoc.isLight
              ? 0.028
              : 0.044
            : lightStage
              ? 0.032
              : customEnv
                ? 0.052
                : 0.082
        );
        sr.scene.environmentIntensity = storyLoc
          ? storyLoc.isLight
            ? 0.62
            : 0.54
          : lightStage
            ? 0.56
            : preset.id === 'cyber_neon'
              ? 0.52
              : 0.44;
        if (sr.renderer) {
          sr.renderer.toneMappingExposure = storyLoc
            ? storyLoc.isLight
              ? 1.0
              : 1.07
            : lightStage
              ? 0.99
              : preset.id === 'cyber_neon'
                ? 1.05
                : 1.02;
        }
        if (sr.hemiLight) {
          sr.hemiLight.color.set(
            storyLoc
              ? storyLoc.keyColor
              : preset.id === 'cyber_neon'
                ? '#A5F3FC'
                : preset.id === 'zen_garden'
                  ? '#F2F7EE'
                  : lightStage
                    ? '#F0F6FF'
                    : '#C8DCFF'
          );
          sr.hemiLight.groundColor.set(
            storyLoc
              ? storyLoc.floorHex
              : preset.id === 'cyber_neon'
                ? '#3B0764'
                : preset.id === 'zen_garden'
                  ? '#B4BFAD'
                  : lightStage
                    ? '#C9CED6'
                    : '#3A261A'
          );
          sr.hemiLight.intensity = storyLoc
            ? storyLoc.isLight
              ? 0.96
              : 0.68
            : lightStage
              ? 0.92
              : preset.id === 'cyber_neon'
                ? 0.62
                : 0.48;
        }
        sr.keyLight?.color.set(storyLoc ? storyLoc.keyColor : preset.keyColor);
        if (sr.keyLight) sr.keyLight.intensity = storyLoc ? (storyLoc.isLight ? 1.56 : 1.72) : lightStage ? 1.54 : 1.56;
        sr.rimLight?.color.set(storyLoc ? storyLoc.rimColor : preset.rimColor);
        // Stronger silhouette rim separation keeps hair, shoulders & outfits razor-crisp against dark horror sets
        if (sr.rimLight) {
          sr.rimLight.intensity = storyLoc
            ? storyLoc.isLight
              ? 1.32
              : 2.15
            : preset.id === 'cyber_neon'
              ? 2.05
              : lightStage
                ? 1.24
                : 1.72;
        }
        sr.hairLight?.color.set(storyLoc ? storyLoc.rimColor : lightStage ? '#FFF4DF' : preset.rimColor);
        if (sr.hairLight) sr.hairLight.intensity = storyLoc ? (storyLoc.isLight ? 0.98 : 1.38) : lightStage ? 0.92 : 1.12;
        if (sr.fillLight) {
          sr.fillLight.color.set(
            storyLoc
              ? storyLoc.fillColor
              : preset.id === 'cyber_neon'
                ? '#67E8F9'
                : lightStage
                  ? '#EBF3FF'
                  : '#CBD9F4'
          );
          sr.fillLight.intensity = storyLoc ? (storyLoc.isLight ? 0.85 : 0.74) : lightStage ? 0.8 : preset.id === 'cyber_neon' ? 0.72 : 0.66;
        }
        sr.keySoftbox?.color.set(storyLoc ? storyLoc.keyColor : preset.keyColor);
        if (sr.keySoftbox) sr.keySoftbox.intensity = storyLoc ? (storyLoc.isLight ? 1.95 : 2.2) : lightStage ? 1.9 : 2.1;
        if (sr.fillSoftbox) sr.fillSoftbox.intensity = lightStage ? 1.25 : 1.15;

        if (sr.floorMesh) {
          const mat = sr.floorMesh.material as THREE.MeshStandardMaterial;
          mat.map?.dispose();
          mat.map = createStudioFloorTexture(storyLoc ? storyLoc.floorHex : preset.floorHex, maxAniso);
          mat.roughness =
            preset.id === 'cyber_neon' || preset.id === 'space_station'
              ? 0.34
              : preset.id === 'haunted_jungle'
                ? 0.82
                : preset.id === 'haunted_house' || preset.id === 'indian_street' || preset.id === 'royal_palace'
                  ? 0.48
                  : preset.id === 'obsidian_loft'
                    ? 0.56
                    : lightStage
                      ? 0.82
                      : 0.72;
          mat.metalness =
            preset.id === 'cyber_neon' || preset.id === 'space_station'
              ? 0.42
              : preset.id === 'obsidian_loft' || preset.id === 'royal_palace'
                ? 0.22
                : lightStage
                  ? 0.04
                  : 0.12;
          mat.needsUpdate = true;
        }
        if (sr.shadowPlane) {
          (sr.shadowPlane.material as THREE.MeshBasicMaterial).opacity = lightStage ? 0.42 : 0.58;
        }
        if (sr.brightBackdropMesh) {
          sr.brightBackdropMesh.visible = lightStage && !customEnv;
          if (lightStage && !customEnv) {
            const bm = sr.brightBackdropMesh.material as THREE.MeshBasicMaterial;
            bm.map?.dispose();
            bm.map =
              preset.id === 'editorial'
                ? createGoldenBokehBackdropTexture(maxAniso)
                : createBrightCycloramaTexture('#B9CADE', '#E2EBF4', maxAniso);
            bm.needsUpdate = true;
          }
        }
        const showBroadcast = !lightStage && !customEnv;
        if (sr.backdropMesh) sr.backdropMesh.visible = showBroadcast;
        if (sr.haloMesh) sr.haloMesh.visible = showBroadcast;
        if (sr.overheadRing) sr.overheadRing.visible = showBroadcast;
        sr.pillarCols.forEach((col) => {
          col.visible = showBroadcast;
        });
        sr.pillarStrips.forEach((strip) => {
          strip.visible = showBroadcast;
        });
        if (sr.bokehPoints) {
          const bm = sr.bokehPoints.material as THREE.PointsMaterial;
          bm.opacity = preset.id === 'zen_garden' ? 0.38 : lightStage ? 0.22 : preset.id === 'cyber_neon' ? 0.72 : 0.55;
          bm.color.set(
            preset.id === 'cyber_neon'
              ? '#67E8F9'
              : preset.id === 'zen_garden'
                ? '#FAD2E1'
                : preset.id === 'obsidian_loft'
                  ? '#FDE68A'
                  : '#FFE7B5'
          );
        }
        sr.lastStageKey = st.avatar.stage;
        sr.lastLightingKey = '';
      }

      // Custom Studio Lighting Rig override OR per-scene lighting mood / stage defaults
      const customLight = st.studioLighting;
      const customLightKey = buildStudioLightingCacheKey(customLight);
      const sceneLight = st.movieScene?.lighting;
      const lightingKey = `${customLightKey}||${st.avatar.stage}|${sceneLight?.mood || 'stage_default'}|${sceneLight?.intensity ?? 1}|${sceneLight?.keyColor || ''}|${sceneLight?.rimColor || ''}`;
      if (lightingKey !== sr.lastLightingKey) {
        const stagePreset = STAGE_PRESETS.find((p) => p.id === st.avatar.stage) || STAGE_PRESETS[0];
        const lightStage = isLightStageId(stagePreset.id);

        if (customLight && customLight.enabled) {
          const kelvin = customLight.colorTempKelvin ?? COLOR_TEMP_NEUTRAL;
          const shadowsOn = customLight.shadowsEnabled ?? true;
          const shadowSoftness = Math.max(0.5, Math.min(10, customLight.shadowSoftness ?? 2.4));
          const shadowStrength = Math.max(0.1, Math.min(1.0, customLight.shadowStrength ?? 0.65));

          const tintedKeyColor = applyColorTemperature(customLight.key.color, kelvin, 0.78);
          const tintedFillColor = applyColorTemperature(customLight.fill.color, kelvin, 0.62);
          const tintedAmbientColor = applyColorTemperature(customLight.fill.color, kelvin, 0.45);
          const secRim = customLight.secondaryRim;

          const [kx, ky, kz] = sphericalLightToPosition(customLight.key.azimuthDeg, customLight.key.elevationDeg, 4.2, 1.2);
          const [ksx, ksy, ksz] = sphericalLightToPosition(customLight.key.azimuthDeg, customLight.key.elevationDeg, 2.75, 1.2);
          const [fx, fy, fz] = sphericalLightToPosition(customLight.fill.azimuthDeg, customLight.fill.elevationDeg, 3.85, 1.15);
          const [fsx, fsy, fsz] = sphericalLightToPosition(customLight.fill.azimuthDeg, customLight.fill.elevationDeg, 2.75, 1.12);
          const [rx, ry, rz] = sphericalLightToPosition(customLight.rim.azimuthDeg, customLight.rim.elevationDeg, 3.55, 1.2);
          // Secondary crown hair kicker / opposite neon rim light
          const oppositeAz = Math.abs(customLight.rim.azimuthDeg) > 155
            ? (customLight.rim.azimuthDeg >= 0 ? -146 : 146)
            : -customLight.rim.azimuthDeg;
          const [hx, hy, hz] = secRim
            ? sphericalLightToPosition(secRim.azimuthDeg, secRim.elevationDeg, 3.5, 1.22)
            : sphericalLightToPosition(oppositeAz, Math.min(72, customLight.rim.elevationDeg + 14), 3.4, 1.25);

          if (sr.keyLight) {
            sr.keyLight.color.set(tintedKeyColor);
            sr.keyLight.intensity = customLight.key.intensity;
            sr.keyLight.position.set(kx, ky, kz);
            if (!sr.isSoftwareGl) {
              sr.keyLight.castShadow = shadowsOn;
              sr.keyLight.shadow.radius = shadowSoftness;
              sr.keyLight.shadow.bias = -0.00014 - (1 - shadowStrength) * 0.00018;
              sr.keyLight.shadow.camera.updateProjectionMatrix();
            }
          }
          if (sr.renderer && !sr.isSoftwareGl) {
            sr.renderer.shadowMap.enabled = shadowsOn;
            sr.renderer.shadowMap.needsUpdate = true;
          }
          if (sr.shadowPlane) {
            const baseOpacity = lightStage ? 0.42 : 0.55;
            (sr.shadowPlane.material as THREE.MeshBasicMaterial).opacity = shadowsOn
              ? Math.min(0.92, baseOpacity * (0.45 + shadowStrength * 0.95))
              : 0;
            sr.shadowPlane.visible = shadowsOn;
          }
          if (sr.fillLight) {
            sr.fillLight.color.set(tintedFillColor);
            sr.fillLight.intensity = customLight.fill.intensity;
            sr.fillLight.position.set(fx, fy, fz);
          }
          if (sr.rimLight) {
            sr.rimLight.color.set(customLight.rim.color);
            sr.rimLight.intensity = customLight.rim.intensity;
            sr.rimLight.position.set(rx, ry, rz);
          }
          if (sr.hairLight) {
            sr.hairLight.color.set(secRim ? secRim.color : customLight.rim.color);
            sr.hairLight.intensity = secRim
              ? secRim.intensity
              : customLight.rim.intensity * 0.62;
            sr.hairLight.position.set(hx, hy, hz);
          }
          if (sr.hemiLight) {
            sr.hemiLight.color.set(tintedAmbientColor);
            sr.hemiLight.groundColor.set(lightStage ? '#B8C0CC' : '#261C1A');
            sr.hemiLight.intensity = customLight.ambientIntensity;
          }
          if (sr.keySoftbox) {
            sr.keySoftbox.color.set(tintedKeyColor);
            sr.keySoftbox.intensity = customLight.key.intensity * 1.32;
            sr.keySoftbox.position.set(ksx, ksy, ksz);
            sr.keySoftbox.lookAt(0, 1.2, 0);
          }
          if (sr.fillSoftbox) {
            sr.fillSoftbox.color.set(tintedFillColor);
            sr.fillSoftbox.intensity = customLight.fill.intensity * 1.45;
            sr.fillSoftbox.position.set(fsx, fsy, fsz);
            sr.fillSoftbox.lookAt(0, 1.12, 0);
          }
          if (sr.pillarStrips.length > 0 && customLight.neonRimPresetId && customLight.neonRimPresetId !== 'none') {
            sr.pillarStrips.forEach((strip, idx) => {
              const stripHex = idx % 2 === 0 ? customLight.rim.color : (secRim?.color || customLight.rim.color);
              (strip.material as THREE.MeshBasicMaterial).color.set(stripHex);
            });
          }
          if (sr.renderer) {
            sr.renderer.toneMappingExposure = customLight.exposure;
          }
          sr.lastGradeKey = '';
        } else {
          const lPreset = getSceneLightingPreset(sceneLight?.mood);
          const hasMoodOverride = Boolean(sceneLight && sceneLight.mood !== 'stage_default');
          const mult = Math.max(0.4, Math.min(1.8, sceneLight?.intensity ?? 1));

          const baseHemi = lightStage ? 0.92 : stagePreset.id === 'cyber_neon' ? 0.62 : 0.48;
          const baseKey = lightStage ? 1.54 : 1.56;
          const baseRim = stagePreset.id === 'cyber_neon' ? 2.05 : lightStage ? 1.24 : 1.72;
          const baseFill = lightStage ? 0.8 : stagePreset.id === 'cyber_neon' ? 0.72 : 0.66;

          const keyColor = sceneLight?.keyColor || (hasMoodOverride ? lPreset.keyColor : stagePreset.keyColor);
          const rimColor = sceneLight?.rimColor || (hasMoodOverride ? lPreset.rimColor : stagePreset.rimColor);
          const fillColor = hasMoodOverride
            ? lPreset.fillColor
            : stagePreset.id === 'cyber_neon'
              ? '#67E8F9'
              : lightStage
                ? '#EBF3FF'
                : '#CBD9F4';

          if (sr.keyLight) {
            sr.keyLight.color.set(keyColor);
            sr.keyLight.intensity = baseKey * lPreset.keyScale * mult;
            sr.keyLight.position.set(1.75, 2.55, 3.25);
            if (!sr.isSoftwareGl) {
              sr.keyLight.castShadow = true;
              sr.keyLight.shadow.radius = 2.4;
              sr.keyLight.shadow.bias = -0.00014;
            }
          }
          if (sr.renderer && !sr.isSoftwareGl) {
            sr.renderer.shadowMap.enabled = true;
          }
          if (sr.shadowPlane) {
            sr.shadowPlane.visible = true;
            (sr.shadowPlane.material as THREE.MeshBasicMaterial).opacity = lightStage ? 0.42 : 0.55;
          }
          if (sr.rimLight) {
            sr.rimLight.color.set(rimColor);
            sr.rimLight.intensity = baseRim * lPreset.rimScale * mult;
            sr.rimLight.position.set(-1.35, 2.3, -2.85);
          }
          if (sr.hairLight) {
            sr.hairLight.color.set(hasMoodOverride ? rimColor : lightStage ? '#FFF4DF' : stagePreset.rimColor);
            sr.hairLight.intensity = (lightStage ? 0.92 : 1.12) * lPreset.rimScale * mult;
            sr.hairLight.position.set(0.95, 2.8, -2.35);
          }
          if (sr.fillLight) {
            sr.fillLight.color.set(fillColor);
            sr.fillLight.intensity = baseFill * lPreset.fillScale * mult;
            sr.fillLight.position.set(-2.3, 1.85, 2.5);
          }
          if (sr.hemiLight) {
            if (hasMoodOverride) {
              sr.hemiLight.color.set(lPreset.hemiSky);
              sr.hemiLight.groundColor.set(lPreset.hemiGround);
            } else {
              sr.hemiLight.color.set(
                stagePreset.id === 'cyber_neon'
                  ? '#A5F3FC'
                  : stagePreset.id === 'zen_garden'
                    ? '#F2F7EE'
                    : lightStage
                      ? '#F0F6FF'
                      : '#C8DCFF'
              );
              sr.hemiLight.groundColor.set(
                stagePreset.id === 'cyber_neon'
                  ? '#3B0764'
                  : stagePreset.id === 'zen_garden'
                    ? '#B4BFAD'
                    : lightStage
                      ? '#C9CED6'
                      : '#3A261A'
              );
            }
            sr.hemiLight.intensity = baseHemi * lPreset.hemiScale * mult;
          }
          if (sr.keySoftbox) {
            sr.keySoftbox.color.set(keyColor);
            sr.keySoftbox.intensity = (lightStage ? 1.9 : 2.1) * lPreset.keyScale * mult;
            sr.keySoftbox.position.set(1.3, 1.7, 2.05);
            sr.keySoftbox.lookAt(0, 1.2, 0);
          }
          if (sr.fillSoftbox) {
            sr.fillSoftbox.color.set('#DCEBFF');
            sr.fillSoftbox.intensity = (lightStage ? 1.25 : 1.15) * lPreset.fillScale * mult;
            sr.fillSoftbox.position.set(-1.6, 1.52, 1.9);
            sr.fillSoftbox.lookAt(0, 1.12, 0);
          }
          if (sr.renderer) {
            sr.renderer.toneMappingExposure = lightStage ? 0.99 : stagePreset.id === 'cyber_neon' ? 1.05 : 1.02;
          }
          sr.lastGradeKey = '';
        }
        sr.lastLightingKey = lightingKey;
      }

      const brandKey = `${st.brand.channelName}|${st.brand.handle}|${st.brand.accentColor}`;
      if (brandKey !== sr.lastBrandKey && sr.backdropMesh) {
        const mat = sr.backdropMesh.material as THREE.MeshStandardMaterial;
        mat.map?.dispose();
        mat.map = createBackdropPanelTexture(st.brand, maxAniso);
        mat.needsUpdate = true;
        if (sr.haloMesh) {
          const hm = sr.haloMesh.material as THREE.MeshBasicMaterial;
          hm.map?.dispose();
          hm.map = createHaloGlowTexture(st.brand.accentColor || '#E5484D');
          hm.needsUpdate = true;
        }
        sr.pillarStrips.forEach((strip, idx) => {
          if (idx % 2 === 1) {
            (strip.material as THREE.MeshBasicMaterial).color.set(st.brand.accentColor || '#E5484D');
          }
        });
        sr.lastBrandKey = brandKey;
      }

      if (sr.bokehPoints) {
        sr.bokehPoints.visible = st.cinematicFx.particles;
      }

      const gradeKey = `${st.cinematicFx.colorGrade}|${customLight?.enabled ? 'custom' : 'auto'}`;
      if (gradeKey !== sr.lastGradeKey) {
        const grade = COLOR_GRADE_PRESETS.find((g) => g.id === st.cinematicFx.colorGrade) || COLOR_GRADE_PRESETS[0];
        if (!customLight?.enabled) {
          sr.keyLight?.color.set(grade.keyTint);
          sr.rimLight?.color.set(grade.rimTint);
          sr.keySoftbox?.color.set(grade.keyTint);
          sr.fillSoftbox?.color.set(grade.rimTint);
        }
        sr.pillarStrips.forEach((strip, idx) => {
          if (idx % 2 === 0) {
            (strip.material as THREE.MeshBasicMaterial).color.set(
              customLight?.enabled ? customLight.rim.color : grade.rimTint
            );
          }
        });
        sr.lastGradeKey = gradeKey;
      }
    }

    sceneRefs.current.syncPropsFn = syncDynamicProps;

    function stepSceneAt(dt: number, simElapsed: number) {
      const st = stateRef.current;
      const activeRig = sceneRefs.current.rig;
      const activeMovieScene = st.movieScene;

      // Smoothly transition camera preset OR apply live cinematic dolly/pan motion + actor follow in Movie Mode
      if (activeMovieScene && !sceneRefs.current.userDragging) {
        const preset = CAMERA_PRESETS[st.avatar.camera] || CAMERA_PRESETS.waist;
        const p = Math.max(0, Math.min(1, st.movieSceneProgress || 0));
        const eased = p * p * (3 - 2 * p);
        const activeAction =
          activeMovieScene.action ||
          inferActionFromDirection(
            `${activeMovieScene.stageDirection || ''} ${activeMovieScene.dialogue || ''}`,
            st.movieSceneIndex
          );
        const walkingPullback = isLocomotionAction(activeAction) ? 1.12 : 1.0;
        const cinemaDistMult =
          (st.aspectMode === 'cinema' ? 1.24 : 1.0) *
          (activeMovieScene.shotType === 'two_shot' ? 1.48 : activeMovieScene.shotType === 'over_shoulder' ? 1.14 : 1.0) *
          walkingPullback;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (activeMovieScene.cameraMove === 'push_in') dz = -0.34 * eased;
        else if (activeMovieScene.cameraMove === 'pull_out') dz = -0.32 * (1 - eased);
        else if (activeMovieScene.cameraMove === 'pan_left') dx = 0.24 - 0.48 * eased;
        else if (activeMovieScene.cameraMove === 'pan_right') dx = -0.24 + 0.48 * eased;
        if (activeMovieScene.mood === 'dramatic') dy = -0.04 * eased;

        const leadRootLive = sceneRefs.current.externalRig
          ? sceneRefs.current.externalRig.root
          : activeRig
            ? activeRig.root
            : null;
        const secRootLive = sceneRefs.current.secondaryRig?.root || null;

        const isPov = st.avatar.camera === 'pov';
        const swayAmp = isPov ? 1.55 : 0.85;
        // Subtle organic Steadicam handheld breathing drift during cinematic playback
        const camActive = st.isPlaying || Boolean(sceneRefs.current.exportClockActive);
        const swayX = (camActive ? Math.sin(simElapsed * 0.85) * 0.014 : Math.sin(simElapsed * 0.4) * 0.006) * swayAmp;
        const swayY = (camActive ? Math.cos(simElapsed * 0.62) * 0.01 : Math.cos(simElapsed * 0.35) * 0.004) * swayAmp;

        const isSeamless =
          (activeMovieScene.transitionIn || st.cinematicFx.transition) === 'seamless_glide' ||
          (activeMovieScene.transitionIn || st.cinematicFx.transition) === 'crossfade';
        const camDamp = isSeamless ? 3.2 : 5.2;

        const keyframed = interpolateCameraKeyframes(
          CAMERA_PRESETS,
          st.avatar.camera,
          activeMovieScene.cameraStart,
          activeMovieScene.cameraEnd,
          eased,
          cinemaDistMult
        );

        const rawFov = keyframed ? keyframed.fov : preset.fov ?? 33;
        const rawPosX = keyframed ? keyframed.pos[0] : preset.pos[0] + dx;
        const rawPosY = keyframed ? keyframed.pos[1] : preset.pos[1] + dy;
        const rawPosZ = Math.max(0.84, keyframed ? keyframed.pos[2] : preset.pos[2] * cinemaDistMult + dz);
        const rawTargetY = keyframed ? keyframed.target[1] : preset.target[1];
        const rawTargetZ = keyframed ? keyframed.target[2] : preset.target[2];

        const fit = computeFrustumSafeFrame({
          aspect: camera.aspect,
          fovDeg: rawFov,
          leadRoot: leadRootLive,
          secRoot: secRootLive,
          shotType: activeMovieScene.shotType,
          cameraMode: st.avatar.camera,
          basePosZ: rawPosZ,
          baseTargetY: rawTargetY,
        });

        if (Math.abs(camera.fov - fit.fovDeg) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, fit.fovDeg, camDamp, dt);
          camera.updateProjectionMatrix();
        }
        const yOffset = fit.centerY - rawTargetY;

        _targetPos.set(rawPosX + fit.centerX + swayX, rawPosY + yOffset + swayY, fit.safeZ);
        _targetLook.set(fit.centerX + swayX * 0.3, fit.centerY + swayY * 0.2, rawTargetZ);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, camDamp, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, camDamp, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, camDamp, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, camDamp, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, camDamp, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, camDamp, dt);
      } else if (sceneRefs.current.transitioningCamera && !sceneRefs.current.userDragging) {
        const preset = CAMERA_PRESETS[st.avatar.camera] || CAMERA_PRESETS.waist;
        const cinemaDistMult = st.aspectMode === 'cinema' ? 1.24 : 1.0;
        const leadRootIdle = sceneRefs.current.externalRig
          ? sceneRefs.current.externalRig.root
          : activeRig
            ? activeRig.root
            : null;
        const fit = computeFrustumSafeFrame({
          aspect: camera.aspect,
          fovDeg: preset.fov ?? 33,
          leadRoot: leadRootIdle,
          secRoot: sceneRefs.current.secondaryRig?.root || null,
          shotType: 'solo',
          cameraMode: st.avatar.camera,
          basePosZ: preset.pos[2] * cinemaDistMult,
          baseTargetY: preset.target[1],
        });
        if (Math.abs(camera.fov - fit.fovDeg) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, fit.fovDeg, 6, dt);
          camera.updateProjectionMatrix();
        }
        const yOffset = fit.centerY - preset.target[1];
        _targetPos.set(preset.pos[0] + fit.centerX, preset.pos[1] + yOffset, fit.safeZ);
        _targetLook.set(fit.centerX, fit.centerY, preset.target[2]);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 6, dt);
        if (camera.position.distanceTo(_targetPos) < 0.015 && Math.abs(camera.fov - fit.fovDeg) < 0.1) {
          camera.fov = fit.fovDeg;
          camera.updateProjectionMatrix();
          sceneRefs.current.transitioningCamera = false;
        }
      }

      const extRig = sceneRefs.current.externalRig;
      const secRig = sceneRefs.current.secondaryRig;
      const hasCoStar = Boolean(secRig && secRig.root.visible);

      if (extRig || activeRig) {
        const mood = activeMovieScene?.mood || 'confident';
        const moodMult =
          mood === 'excited' ? 1.28 : mood === 'dramatic' ? 1.18 : mood === 'thoughtful' ? 0.68 : mood === 'warm' ? 0.94 : 1.0;
        const g = st.avatar.gestureIntensity * moodMult;
        const speaking = st.isPlaying || Boolean(sceneRefs.current.exportClockActive);
        const isSong = st.deliveryMode === 'song';
        const captionForExpr = activeMovieScene?.dialogue || st.activeCaption;
        const capStart = st.activeCaptionStartSec || 0;
        const capEnd = st.activeCaptionEndSec || 0;
        const liveClockState =
          !sceneRefs.current.exportClockActive && st.playbackClockRef?.current?.active
            ? st.playbackClockRef.current
            : null;
        const lipClock = liveClockState
          ? liveClockState.timeSec
          : typeof st.captionTimeSec === 'number'
            ? st.captionTimeSec
            : st.currentTimeSec > 0
              ? st.currentTimeSec
              : simElapsed;

        const liveFormants = sceneRefs.current.exportClockActive
          ? exportFormantsRef.current
          : st.audioFormantRef?.current || EMPTY_FORMANTS;

        const visemeRig = evaluatePhoneticVisemeFrame({
          timeSec: lipClock,
          captionStartSec: capStart,
          captionEndSec: capEnd > capStart ? capEnd : capStart + 3.2,
          captionText: st.activeCaption || captionForExpr,
          isSpeaking: speaking,
          deliveryMode: st.deliveryMode,
          language: st.avatar.language,
          formants: liveFormants,
          audioEnergyFallback: st.audioEnergy,
          cuesCache: cuesCacheRef.current,
        });
        const viseme = {
          jawOpen: visemeRig.jawOpen,
          wide: visemeRig.lipWide,
          round: visemeRig.lipRound,
          closedPress: visemeRig.lipPress,
        };
        const lipOpen = visemeRig.jawOpen;

        const effectivePrimaryExpression: FaceExpressionPreset =
          st.expressionOverride && st.expressionOverride !== 'auto'
            ? st.expressionOverride
            : activeMovieScene?.expression && activeMovieScene.expression !== 'auto'
              ? activeMovieScene.expression
              : 'auto';

        const expr = computeHumanFacialExpression({
          elapsed: simElapsed,
          speaking,
          mood,
          captionText: captionForExpr,
          deliveryMode: st.deliveryMode,
          audioEnergy: liveFormants.active ? liveFormants.energy : st.audioEnergy,
          viseme,
          gestureIntensity: g,
          isSecondary: false,
          hasCoStar,
          language: st.avatar.language,
          expressionOverride: effectivePrimaryExpression,
        });

        // Update crisp static DOM readout badge directly (zero React re-renders per frame)
        if (visemeHudRef.current) {
          const nextLabel = speaking
            ? `${visemeRig.activeViseme.toUpperCase()} · ${expr.activeExpression.toUpperCase()}`
            : expr.activeExpression !== 'neutral'
              ? expr.activeExpression.toUpperCase()
              : '';
          if (nextLabel !== lastHudLabelRef.current) {
            lastHudLabelRef.current = nextLabel;
            visemeHudRef.current.textContent = nextLabel;
            visemeHudRef.current.style.opacity = nextLabel ? '1' : '0';
          }
        }

        const primaryHeadYaw = activeRig ? activeRig.headPivot.rotation.y : 0;
        const blinkWeight = stepBlinkState(primaryBlink, dt, simElapsed, primaryHeadYaw, 1, {
          rateMul: expr.blinkRateMul,
          speaking,
          gazeX: expr.gazeX,
          gazeY: expr.gazeY,
          expression: expr.activeExpression,
        });

        const directorContextText = [
          activeMovieScene?.stageDirection || '',
          activeMovieScene?.dialogue || '',
          st.activeCaption || '',
          st.hookText || '',
        ]
          .filter(Boolean)
          .join(' ');
        const directorSelection = selectAnimationForSituation({
          expression: expr.activeExpression,
          text: directorContextText,
          mood,
          speaking,
          isSong,
        });

        if (extRig) {
          const shotType = activeMovieScene?.shotType || 'solo';
          const extBaseX = shotType === 'two_shot' ? -0.52 : shotType === 'over_shoulder' ? 0.18 : 0;
          const extBaseZ = shotType === 'over_shoulder' ? -0.08 : 0;
          const extBaseYaw = shotType === 'two_shot' ? 0.24 : shotType === 'over_shoulder' ? -0.16 : 0;
          const extAction = activeMovieScene?.action
            ? activeMovieScene.action
            : directorSelection.characterAction !== 'idle_talk'
              ? directorSelection.characterAction
              : activeMovieScene
                ? inferActionFromDirection(directorContextText, st.movieSceneIndex)
                : 'idle_talk';
          extRig.update({
            dt,
            elapsed: simElapsed,
            speaking,
            lipOpen,
            blinkWeight,
            gestureIntensity: g,
            isSong,
            expression: expr,
            visemeRig,
            contextText: directorContextText,
            mood,
            action: extAction,
            sceneProgress: activeMovieScene ? st.movieSceneProgress || 0 : 0.5,
            walkDirection: activeMovieScene?.walkDirection || 'left_to_right',
            baseX: extBaseX,
            baseZ: extBaseZ,
            baseYaw: extBaseYaw,
            audioEnergy: liveFormants.active ? liveFormants.energy : st.audioEnergy,
          });
        } else if (activeRig) {
          const moodTiltZ = mood === 'thoughtful' ? 0.045 : mood === 'warm' ? -0.025 : 0;
          const shotType = activeMovieScene?.shotType || 'solo';
          const baseX = shotType === 'two_shot' ? -0.66 : shotType === 'over_shoulder' ? 0.22 : 0;
          const baseZ = shotType === 'over_shoulder' ? -0.1 : 0;
          const baseYaw = shotType === 'two_shot' ? 0.24 : shotType === 'over_shoulder' ? -0.16 : 0;
          const action = activeMovieScene?.action
            ? activeMovieScene.action
            : directorSelection.characterAction !== 'idle_talk'
              ? directorSelection.characterAction
              : activeMovieScene
                ? inferActionFromDirection(directorContextText, st.movieSceneIndex)
                : 'idle_talk';
          const walkDirection = activeMovieScene?.walkDirection || 'left_to_right';

          const genHandles = activeRig.root.userData.generatedRig as GeneratedRigHandles | undefined;
          if (genHandles) {
            // Keep latest animation profile sliders (energy / sway / hover / wingBeat / cape / tail) live without rebuilding mesh
            if (st.avatar.generatedBlueprint) {
              genHandles.blueprint = st.avatar.generatedBlueprint;
            }
            const activeClip: GeneratedAvatarAnimClip =
              st.previewAnimClip ||
              (activeMovieScene &&
              (action === 'walk_in' || action === 'walk_across' || action === 'walk_out' || action === 'jog')
                ? 'walk_stride'
                : activeMovieScene && action === 'wave'
                  ? 'wave_greet'
                  : activeMovieScene && action === 'celebrate'
                    ? 'laugh_cheer'
                    : activeMovieScene && action === 'think'
                      ? 'think_nod'
                      : activeMovieScene && action === 'look_around'
                        ? 'look_scan'
                        : directorSelection.generatedClip !== 'idle_hero'
                          ? directorSelection.generatedClip
                          : genHandles.blueprint.animationProfile.defaultClip);
            applyGeneratedAvatarAnimations(activeRig, genHandles, {
              dt,
              elapsed: simElapsed,
              clip: activeClip,
              speaking,
              lipOpen,
              gestureIntensity: g,
              mood,
              headEmoteX: expr.headEmoteX,
              headEmoteY: expr.headEmoteY,
              headEmoteZ: expr.headEmoteZ,
              audioEnergy: liveFormants.active ? liveFormants.energy : st.audioEnergy,
              vocalOnset: liveFormants.onset,
              baseX,
              baseZ,
              baseYaw,
            });
            lastGaitSign = 0;
          } else {
            const poseResult = applyCharacterActionPose(activeRig, {
              dt,
              elapsed: simElapsed,
              sceneProgress: activeMovieScene ? st.movieSceneProgress || 0 : 0.5,
              action,
              walkDirection,
              baseX,
              baseZ,
              baseYaw,
              speaking,
              lipOpen,
              gestureIntensity: g,
              isSong,
              moodTiltZ,
              mood,
              headEmoteX: expr.headEmoteX,
              headEmoteY: expr.headEmoteY,
              headEmoteZ: expr.headEmoteZ,
              activeExpression: expr.activeExpression,
              audioEnergy: liveFormants.active ? liveFormants.energy : st.audioEnergy,
              vocalOnset: liveFormants.onset,
            });

            // Live subtle studio footstep foley synced to actual walking/jogging stride zero-crossings
            if (
              st.isPlaying &&
              st.autoSfx &&
              !sceneRefs.current.exportClockActive &&
              poseResult.walkingBlend > 0.38
            ) {
              const gaitSign = Math.sin(poseResult.gaitPhase) >= 0 ? 1 : -1;
              if (lastGaitSign !== 0 && gaitSign !== lastGaitSign) {
                playLiveFootstepSfx(action === 'jog', 0.04);
              }
              lastGaitSign = gaitSign;
            } else {
              lastGaitSign = 0;
            }
          }

          // Lifelike gaze convergence, micro-saccades & Bell's phenomenon micro eye-dip during peak blink
          const blinkEyeDip = -primaryBlink.gazeDip * 0.085;
          activeRig.eyePivots.forEach((ep) => {
            ep.rotation.y = THREE.MathUtils.damp(ep.rotation.y, expr.gazeX, 11, dt);
            ep.rotation.x = THREE.MathUtils.damp(ep.rotation.x, expr.gazeY + blinkEyeDip, 13, dt);
          });

          const isPhotoFaceActive = Boolean(
            st.avatar.portrait?.dataUrl &&
              st.avatar.portrait.mode === 'photo_face' &&
              (!st.avatar.generatedBlueprint || st.avatar.generatedBlueprint.faceOverlayMode === 'photo_hybrid')
          );

          // Animate curved 3D still-image portrait overlay (asymmetric blink, 15-viseme lip-sync, micro-expressions)
          activeRig.updatePortraitAnimation?.({
            dt,
            blinkAmt: blinkWeight,
            blinkLeftAmt: primaryBlink.leftWeight,
            blinkRightAmt: primaryBlink.rightWeight,
            blinkGazeDip: primaryBlink.gazeDip,
            jawOpenAmt: speaking ? visemeRig.jawOpen : expr.jawOpen,
            visemeRig,
            smile: expr.smile,
            frown: expr.frown,
            smirk: expr.smirk,
            cheekLift: expr.cheekLift,
            nostrilFlare: expr.nostrilFlare,
            upperLipRaise: expr.upperLipRaise,
            chinRaise: expr.chinRaise,
            jawShiftX: expr.jawShiftX,
            browLift: Math.max(expr.browLeftLift, expr.browRightLift),
            browFurrow: expr.browFurrow,
            eyeSquint: expr.eyeSquint,
            eyeWiden: expr.eyeWiden,
            speaking,
          });

          // Articulated 15-viseme phonetic + emotional lip shapes (seated flush on face — zero protrusion!)
          const mouthRestY = activeRig.mouthRestY ?? -0.095;
          const pressAmt = Math.max(expr.closedPress, speaking ? visemeRig.lipPress : 0);
          const tuckFF = speaking ? visemeRig.lipTuckFF : 0;
          const tongueLift = speaking ? visemeRig.tongueLift : 0;
          const teethShow = speaking ? visemeRig.teethShow : expr.smile > 0.5 ? 0.45 : 0;
          const openDrop = Math.max(0, Math.min(0.016, expr.jawOpen * 0.0155 - pressAmt * 0.0072 - tuckFF * 0.003));
          const smileLift = (expr.smile - expr.frown * 0.9) * 0.0042;
          const lipFunnelShrink = expr.lipFunnel * 0.06;
          const lipWidthTarget = Math.max(
            0.84,
            Math.min(
              1.14,
              1.0 + expr.lipWide * 0.1 + expr.smile * 0.07 - expr.lipRound * 0.12 - lipFunnelShrink - expr.frown * 0.04
            )
          );
          const smirkTilt = expr.smirk * 0.028 * (speaking ? 1 : 0.8);
          const jawLateralX = expr.jawShiftX * 0.0022;
          const upperSnarlLift = expr.upperLipRaise * 0.0024;
          const chinTensionLift = expr.chinRaise * 0.0018;
          // visemeRig.puckerZ is normalized 0..1 — scale strictly to subtle millimeters so lips stay anchored on face!
          const puckerZ = Math.max(
            -0.001,
            Math.min(
              0.0034,
              Math.max(expr.lipRound * 0.0028 + expr.lipFunnel * 0.0012, speaking ? visemeRig.puckerZ * 0.0028 : 0) -
                pressAmt * 0.0008 -
                tuckFF * 0.0014
            )
          );
          const upperZ = Math.max(-0.0008, Math.min(0.0035, puckerZ + tuckFF * 0.0008));

          const isClosureTarget = pressAmt > 0.32 || tuckFF > 0.4;
          const lowerYTarget =
            -openDrop + smileLift * 0.4 + tuckFF * 0.0036 + pressAmt * 0.0028 + chinTensionLift;
          activeRig.mouthLower.position.y = dampVisemeWeight(
            activeRig.mouthLower.position.y,
            lowerYTarget,
            dt,
            isClosureTarget ? 36 : 28,
            18
          );
          activeRig.mouthLower.position.z = THREE.MathUtils.damp(activeRig.mouthLower.position.z, puckerZ, 24, dt);
          activeRig.mouthLower.scale.x = THREE.MathUtils.damp(activeRig.mouthLower.scale.x, lipWidthTarget, 24, dt);
          activeRig.mouthLower.rotation.z = THREE.MathUtils.damp(activeRig.mouthLower.rotation.z, smirkTilt * 0.72, 16, dt);
          activeRig.mouthLower.position.x = THREE.MathUtils.damp(
            activeRig.mouthLower.position.x,
            Math.max(
              -0.0028,
              Math.min(0.0028, mouthRestY * Math.sin(activeRig.mouthLower.rotation.z) * 0.4 + jawLateralX)
            ),
            22,
            dt
          );

          const upperYTarget =
            Math.min(0.0046, expr.jawOpen * 0.0032 + upperSnarlLift) +
            smileLift * 0.72 -
            pressAmt * 0.0024 +
            tuckFF * 0.0012;
          activeRig.mouthUpper.position.y = dampVisemeWeight(
            activeRig.mouthUpper.position.y,
            upperYTarget,
            dt,
            isClosureTarget ? 34 : 26,
            18
          );
          activeRig.mouthUpper.position.z = THREE.MathUtils.damp(activeRig.mouthUpper.position.z, upperZ, 24, dt);
          activeRig.mouthUpper.scale.x = THREE.MathUtils.damp(activeRig.mouthUpper.scale.x, lipWidthTarget, 24, dt);
          activeRig.mouthUpper.rotation.z = THREE.MathUtils.damp(activeRig.mouthUpper.rotation.z, smirkTilt, 16, dt);
          activeRig.mouthUpper.position.x = Math.max(
            -0.0018,
            Math.min(0.0018, mouthRestY * Math.sin(activeRig.mouthUpper.rotation.z) * 0.4)
          );

          if (activeRig.mouthSeam) {
            activeRig.mouthSeam.visible = !isPhotoFaceActive && expr.jawOpen < 0.045 && openDrop < 0.0015;
          }

          // Keep recessed oral cavity, teeth, and tongue strictly inside the lip opening
          activeRig.mouthCavity.visible = !isPhotoFaceActive && (expr.jawOpen > 0.05 || (tuckFF > 0.2 && expr.jawOpen > 0.03));
          activeRig.mouthCavity.position.y = THREE.MathUtils.damp(
            activeRig.mouthCavity.position.y,
            mouthRestY - openDrop * 0.34 + smileLift * 0.4 + upperSnarlLift * 0.3,
            22,
            dt
          );
          activeRig.mouthCavity.scale.y = THREE.MathUtils.damp(
            activeRig.mouthCavity.scale.y,
            0.03 + expr.jawOpen * 0.33 + upperSnarlLift * 8,
            22,
            dt
          );
          activeRig.mouthCavity.scale.x = THREE.MathUtils.damp(
            activeRig.mouthCavity.scale.x,
            0.94 * lipWidthTarget,
            18,
            dt
          );

          // Upper teeth subtle lift on smiles / sibilants / E & I vowels
          activeRig.teethArc.visible =
            !isPhotoFaceActive &&
            (expr.jawOpen > 0.12 || teethShow > 0.28 || expr.smile > 0.56 || expr.upperLipRaise > 0.35);
          if (activeRig.teethArc.userData.restY === undefined) {
            activeRig.teethArc.userData.restY = activeRig.teethArc.position.y;
          }
          const upperTeethRestY = activeRig.teethArc.userData.restY as number;
          activeRig.teethArc.position.y = THREE.MathUtils.damp(
            activeRig.teethArc.position.y,
            upperTeethRestY + Math.max(expr.smile * 0.0012, expr.upperLipRaise * 0.0018, visemeRig.lipWide * 0.001),
            20,
            dt
          );

          if (activeRig.lowerTeethArc) {
            activeRig.lowerTeethArc.visible = !isPhotoFaceActive && (expr.jawOpen > 0.22 || (teethShow > 0.55 && expr.jawOpen > 0.1));
            activeRig.lowerTeethArc.position.y = THREE.MathUtils.damp(
              activeRig.lowerTeethArc.position.y,
              mouthRestY - 0.011 - openDrop * 0.42 + teethShow * 0.0022 + chinTensionLift * 0.5,
              22,
              dt
            );
            activeRig.lowerTeethArc.position.x = THREE.MathUtils.damp(
              activeRig.lowerTeethArc.position.x,
              jawLateralX * 0.72,
              20,
              dt
            );
          }
          if (activeRig.tongueMesh) {
            activeRig.tongueMesh.visible = !isPhotoFaceActive && (expr.jawOpen > 0.16 || tongueLift > 0.26);
            if (activeRig.tongueMesh.userData.restZ === undefined) {
              activeRig.tongueMesh.userData.restZ = activeRig.tongueMesh.position.z;
            }
            const tongueRestZ = activeRig.tongueMesh.userData.restZ as number;
            const tongueReach =
              speaking && (visemeRig.activeViseme === 'TH' || visemeRig.activeViseme === 'DD' || visemeRig.activeViseme === 'nn' || visemeRig.activeViseme === 'RR')
                ? 0.0038 + tongueLift * 0.0036
                : tongueLift * 0.0024;
            activeRig.tongueMesh.position.y = THREE.MathUtils.damp(
              activeRig.tongueMesh.position.y,
              mouthRestY - 0.012 - openDrop * 0.22 + tongueLift * 0.0075 + Math.sin(simElapsed * 14) * 0.0009 * expr.jawOpen,
              24,
              dt
            );
            activeRig.tongueMesh.position.z = THREE.MathUtils.damp(
              activeRig.tongueMesh.position.z,
              tongueRestZ + tongueReach,
              24,
              dt
            );
            activeRig.tongueMesh.position.x = THREE.MathUtils.damp(
              activeRig.tongueMesh.position.x,
              jawLateralX * 0.65,
              20,
              dt
            );
          }

          // Oral commissure mouth-corner dimples follow smile pull, smirk, and lip rounding
          if (activeRig.mouthCornerNodes) {
            const cornerPull = expr.mouthCornerPull;
            activeRig.mouthCornerNodes.forEach((dimple) => {
              const side = (dimple.userData.side as number) || 1;
              const rx = (dimple.userData.restX as number) || 0;
              const ry = (dimple.userData.restY as number) || 0;
              const smirkSide = side > 0 ? Math.max(0, expr.smirk) : Math.max(0, -expr.smirk);
              dimple.position.x = THREE.MathUtils.damp(
                dimple.position.x,
                rx + side * (cornerPull * 0.0044 + expr.lipWide * 0.0028 - expr.lipRound * 0.0042 - expr.lipFunnel * 0.002),
                20,
                dt
              );
              dimple.position.y = THREE.MathUtils.damp(
                dimple.position.y,
                ry + smileLift * 0.92 + smirkSide * 0.0032 - expr.frown * 0.0024,
                20,
                dt
              );
            });
          }

          // Glossy animated rolling teardrops during crying expression
          if (activeRig.tearDrops) {
            const showTears = !isPhotoFaceActive && expr.tearLevel > 0.12;
            activeRig.tearDrops.forEach((drop, idx) => {
              drop.visible = showTears;
              if (showTears) {
                const restY = typeof drop.userData.restY === 'number' ? drop.userData.restY : -0.025;
                const cycle = ((simElapsed * 0.55 + idx * 0.48) % 1);
                drop.position.y = restY - cycle * 0.072;
                const s = Math.sin(Math.min(1, cycle * 1.15) * Math.PI) * 0.9 + 0.18;
                drop.scale.set(0.68 * s, 1.4 * s, 0.68 * s);
              }
            });
          }

          // Asymmetric left/right upper eyelids with vertical gaze-coupled lid follow
          const lidFollow = -expr.gazeY * 0.34;
          const upperOpenOffset = -expr.eyeWiden * 0.08 + expr.eyeSquint * 0.1 + lidFollow;
          activeRig.eyelids.forEach((lid, idx) => {
            const bw = idx === 0 ? primaryBlink.leftWeight : primaryBlink.rightWeight;
            const restRotX = typeof lid.userData.restRotX === 'number' ? lid.userData.restRotX : -0.02;
            lid.rotation.x = restRotX + upperOpenOffset * (1 - bw) + bw * 0.88;
          });
          if (activeRig.lowerEyelids) {
            const lowerLiftAngle = -expr.eyeSquint * 0.16 - expr.cheekSquint * 0.08 - expr.cheekLift * 0.05 + lidFollow * 0.24;
            activeRig.lowerEyelids.forEach((llid) => {
              llid.rotation.x = THREE.MathUtils.damp(llid.rotation.x, lowerLiftAngle, 14, dt);
            });
          }

          // Asymmetric expressive eyebrows with inward draw-in on furrow/concern/sadness
          activeRig.eyebrows.forEach((brow) => {
            const side = (brow.userData.side as number) || 1;
            const restY = typeof brow.userData.restY === 'number' ? brow.userData.restY : 0;
            const restX = typeof brow.userData.restX === 'number' ? brow.userData.restX : brow.position.x;
            const lift = side < 0 ? expr.browLeftLift : expr.browRightLift;
            const targetY = restY + lift * 0.012 - expr.browFurrow * 0.006;
            const targetX = restX - side * expr.browDrawIn * 0.0058;
            const tiltZ = side * (-expr.browFurrow * 0.18 + expr.browInnerLift * 0.16 + lift * 0.04);
            brow.position.y = THREE.MathUtils.damp(brow.position.y, targetY, 13, dt);
            brow.position.x = THREE.MathUtils.damp(brow.position.x, targetX, 13, dt);
            brow.rotation.z = THREE.MathUtils.damp(brow.rotation.z, tiltZ, 13, dt);
          });

          // Subtle nostril breath/emotion flare & lift
          if (activeRig.nostrilWings) {
            activeRig.nostrilWings.forEach((wing) => {
              const side = (wing.userData.side as number) || 1;
              const restX = (wing.userData.restX as number) || wing.position.x;
              const restY = (wing.userData.restY as number) || wing.position.y;
              wing.position.x = THREE.MathUtils.damp(
                wing.position.x,
                restX + side * expr.nostrilFlare * 0.0024,
                14,
                dt
              );
              wing.position.y = THREE.MathUtils.damp(
                wing.position.y,
                restY + expr.upperLipRaise * 0.0012 + expr.nostrilFlare * 0.0007,
                14,
                dt
              );
            });
          }

          // Authentic cheek-raise & warm blush pulse on smiles, joy, and Duchenne squint
          if (activeRig.cheekNodes) {
            activeRig.cheekNodes.forEach((cheek, idx) => {
              const restY =
                typeof cheek.userData.restY === 'number'
                  ? cheek.userData.restY
                  : cheek.position.y;
              cheek.position.y = THREE.MathUtils.damp(
                cheek.position.y,
                restY + expr.cheekLift * 0.008 + expr.cheekSquint * 0.0032,
                12,
                dt
              );
              if (idx === 0) {
                const mat = cheek.material as THREE.MeshStandardMaterial;
                const baseOp = typeof cheek.userData.baseOpacity === 'number' ? cheek.userData.baseOpacity : 0.08;
                const targetOp = Math.min(0.28, baseOp + expr.cheekSquint * 0.08 + expr.smile * 0.04);
                mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOp, 10, dt);
              }
            });
          }

          // Subtle dynamic micro-expression crease overlays (strictly opacity 0 at rest!)
          if (activeRig.glabellaCrease) {
            const gMat = activeRig.glabellaCrease.material as THREE.MeshStandardMaterial;
            const gTarget = isPhotoFaceActive
              ? 0
              : Math.min(0.42, Math.max(0, expr.browFurrow * 0.34 + expr.browDrawIn * 0.24 - 0.04));
            gMat.opacity = THREE.MathUtils.damp(gMat.opacity, gTarget, 10, dt);
          }
          if (activeRig.foreheadLines && activeRig.foreheadLines.length > 0) {
            const fMat = activeRig.foreheadLines[0].material as THREE.MeshStandardMaterial;
            const avgBrowLift = (expr.browLeftLift + expr.browRightLift) * 0.5;
            const fTarget = isPhotoFaceActive
              ? 0
              : Math.min(0.28, Math.max(0, expr.foreheadTension * 0.22 + (avgBrowLift - 0.22) * 0.26));
            fMat.opacity = THREE.MathUtils.damp(fMat.opacity, fTarget, 9, dt);
          }
          if (activeRig.nasolabialNodes && activeRig.nasolabialNodes.length > 0) {
            const nMat = activeRig.nasolabialNodes[0].material as THREE.MeshStandardMaterial;
            const nTarget = isPhotoFaceActive
              ? 0
              : Math.min(0.32, Math.max(0, (expr.cheekSquint * 0.2 + expr.smile * 0.16 + expr.upperLipRaise * 0.28) - 0.05));
            nMat.opacity = THREE.MathUtils.damp(nMat.opacity, nTarget, 10, dt);
          }

          // Audio equalizer bars on front edge of studio desk
          activeRig.deskEqBars.forEach((bar, i) => {
            const phase = Math.sin(simElapsed * 9 + i * 0.9) * 0.5 + 0.5;
            const level = speaking ? 0.35 + (lipOpen * 1.9 + phase * 0.8) : 0.25 + phase * 0.18;
            bar.scale.y = THREE.MathUtils.damp(bar.scale.y, level, 14, dt);
          });

          // Optional floating data prop rotation (Rex persona)
          if (activeRig.floatingProp) {
            activeRig.floatingProp.position.y = 1.56 + Math.sin(simElapsed * 2.1) * 0.045;
            activeRig.floatingProp.rotation.y += dt * 0.9;
          }
        }

        // Animate secondary dialogue co-star with independent blinking, listening nods & warm mirroring
        if (secRig && secRig.root.visible) {
          const shotType = activeMovieScene?.shotType || 'two_shot';
          const secBaseX = shotType === 'over_shoulder' ? -0.58 : 0.66;
          const secBaseZ = shotType === 'over_shoulder' ? 0.56 : -0.06;
          const secBaseYaw = shotType === 'over_shoulder' ? 2.42 : -0.26;
          const secAction =
            activeMovieScene?.secondaryAction ||
            (activeMovieScene?.action === 'walk_across'
              ? 'walk_across'
              : activeMovieScene?.action === 'walk_in'
                ? 'walk_in'
                : 'idle_talk');

          const secExpr = computeHumanFacialExpression({
            elapsed: simElapsed,
            speaking: false,
            mood,
            captionText: captionForExpr,
            deliveryMode: 'talk',
            audioEnergy: st.audioEnergy * 0.4,
            viseme: { jawOpen: 0, wide: 0, round: 0, closedPress: 0 },
            gestureIntensity: 0.6,
            isSecondary: true,
            hasCoStar: true,
            expressionOverride: activeMovieScene?.secondaryExpression || 'auto',
          });

          const secGestureBase =
            (activeMovieScene?.secondaryCharacterId &&
              st.characterOverrides?.[activeMovieScene.secondaryCharacterId]?.gestureIntensity) ||
            1.0;

          const secGenHandles = secRig.root.userData.generatedRig as GeneratedRigHandles | undefined;
          if (secGenHandles) {
            const secOverrideBp =
              activeMovieScene?.secondaryCharacterId
                ? st.characterOverrides?.[activeMovieScene.secondaryCharacterId]?.generatedBlueprint
                : undefined;
            if (secOverrideBp) {
              secGenHandles.blueprint = secOverrideBp;
            }
            const secClip: GeneratedAvatarAnimClip =
              secAction === 'walk_in' || secAction === 'walk_across' || secAction === 'walk_out' || secAction === 'jog'
                ? 'walk_stride'
                : secAction === 'wave'
                  ? 'wave_greet'
                  : secAction === 'celebrate'
                    ? 'laugh_cheer'
                    : secAction === 'think'
                      ? 'think_nod'
                      : secAction === 'look_around'
                        ? 'look_scan'
                        : secGenHandles.blueprint.animationProfile.defaultClip;
            applyGeneratedAvatarAnimations(secRig, secGenHandles, {
              dt,
              elapsed: simElapsed,
              clip: secClip,
              speaking: false,
              lipOpen: 0,
              gestureIntensity: Math.max(0.25, Math.min(0.85, secGestureBase * 0.52)),
              mood,
              headEmoteX: secExpr.headEmoteX,
              headEmoteY: secExpr.headEmoteY,
              headEmoteZ: secExpr.headEmoteZ,
              audioEnergy: st.audioEnergy * 0.25,
              vocalOnset: 0,
              baseX: secBaseX,
              baseZ: secBaseZ,
              baseYaw: secBaseYaw,
            });
          } else {
            applyCharacterActionPose(secRig, {
              dt,
              elapsed: simElapsed,
              sceneProgress: activeMovieScene ? st.movieSceneProgress || 0 : 0.5,
              action: shotType === 'over_shoulder' ? 'idle_talk' : secAction,
              walkDirection: activeMovieScene?.walkDirection || 'left_to_right',
              baseX: secBaseX,
              baseZ: secBaseZ,
              baseYaw: secBaseYaw,
              speaking: false,
              lipOpen: 0,
              gestureIntensity: Math.max(0.25, Math.min(0.85, secGestureBase * 0.52)),
              isSong: false,
              moodTiltZ: 0.02,
              mood,
              headEmoteX: secExpr.headEmoteX,
              headEmoteY: secExpr.headEmoteY,
              headEmoteZ: secExpr.headEmoteZ,
              activeExpression: secExpr.activeExpression,
              isSecondary: true,
            });
          }

          // Hard non-overlap guard so co-star and primary faces/shoulders never collide in two_shot scenes
          const leadRoot = extRig ? extRig.root : activeRig ? activeRig.root : null;
          if (leadRoot && shotType === 'two_shot') {
            const dxLead = secRig.root.position.x - leadRoot.position.x;
            const minSepX = 0.96;
            if (Math.abs(dxLead) < minSepX) {
              secRig.root.position.x = leadRoot.position.x + (dxLead >= 0 ? minSepX : -minSepX);
            }
          }

          const secBlinkWeight = stepBlinkState(
            secondaryBlink,
            dt,
            simElapsed,
            secRig.headPivot.rotation.y,
            7,
            {
              rateMul: secExpr.blinkRateMul,
              speaking: false,
              gazeX: secExpr.gazeX,
              gazeY: secExpr.gazeY,
              expression: secExpr.activeExpression,
            }
          );
          const secLidFollow = -secExpr.gazeY * 0.3;
          const secOpenOffset = -secExpr.eyeWiden * 0.07 + secExpr.eyeSquint * 0.09 + secLidFollow;
          secRig.eyelids.forEach((lid, idx) => {
            const bw = idx === 0 ? secondaryBlink.leftWeight : secondaryBlink.rightWeight;
            const restRotX = typeof lid.userData.restRotX === 'number' ? lid.userData.restRotX : -0.02;
            lid.rotation.x = restRotX + secOpenOffset * (1 - bw) + bw * 0.86;
          });
          if (secRig.lowerEyelids) {
            const secLowerTarget = -secExpr.eyeSquint * 0.14 - secExpr.cheekSquint * 0.06 + secLidFollow * 0.2;
            secRig.lowerEyelids.forEach((llid) => {
              llid.rotation.x = THREE.MathUtils.damp(llid.rotation.x, secLowerTarget, 12, dt);
            });
          }
          const secBlinkEyeDip = -secondaryBlink.gazeDip * 0.08;
          secRig.eyePivots.forEach((ep) => {
            ep.rotation.y = THREE.MathUtils.damp(ep.rotation.y, secExpr.gazeX, 9, dt);
            ep.rotation.x = THREE.MathUtils.damp(ep.rotation.x, secExpr.gazeY + secBlinkEyeDip, 11, dt);
          });
          secRig.eyebrows.forEach((brow) => {
            const side = (brow.userData.side as number) || 1;
            const restY = typeof brow.userData.restY === 'number' ? brow.userData.restY : 0;
            const restX = typeof brow.userData.restX === 'number' ? brow.userData.restX : brow.position.x;
            const lift = side < 0 ? secExpr.browLeftLift : secExpr.browRightLift;
            brow.position.y = THREE.MathUtils.damp(brow.position.y, restY + lift * 0.009 - secExpr.browFurrow * 0.004, 10, dt);
            brow.position.x = THREE.MathUtils.damp(brow.position.x, restX - side * secExpr.browDrawIn * 0.0045, 10, dt);
            brow.rotation.z = THREE.MathUtils.damp(brow.rotation.z, side * (-secExpr.browFurrow * 0.12 + secExpr.browInnerLift * 0.12), 10, dt);
          });
          const secCfgResolved = activeMovieScene?.secondaryCharacterId
            ? resolveCharacterAvatarConfig(
                activeMovieScene.secondaryCharacterId,
                st.avatar,
                st.characterOverrides
              )
            : null;
          const secPhotoActive = Boolean(
            secCfgResolved?.portrait?.dataUrl && secCfgResolved.portrait.mode === 'photo_face'
          );
          if (secRig.glabellaCrease) {
            const gMat = secRig.glabellaCrease.material as THREE.MeshStandardMaterial;
            gMat.opacity = THREE.MathUtils.damp(
              gMat.opacity,
              secPhotoActive ? 0 : Math.min(0.32, Math.max(0, secExpr.browFurrow * 0.28 + secExpr.browDrawIn * 0.2 - 0.04)),
              9,
              dt
            );
          }
          if (secRig.foreheadLines && secRig.foreheadLines.length > 0) {
            const fMat = secRig.foreheadLines[0].material as THREE.MeshStandardMaterial;
            fMat.opacity = THREE.MathUtils.damp(
              fMat.opacity,
              secPhotoActive ? 0 : Math.min(0.22, Math.max(0, secExpr.foreheadTension * 0.18)),
              9,
              dt
            );
          }
          if (secRig.nasolabialNodes && secRig.nasolabialNodes.length > 0) {
            const nMat = secRig.nasolabialNodes[0].material as THREE.MeshStandardMaterial;
            nMat.opacity = THREE.MathUtils.damp(
              nMat.opacity,
              secPhotoActive ? 0 : Math.min(0.26, Math.max(0, secExpr.cheekSquint * 0.18 + secExpr.smile * 0.14 - 0.05)),
              9,
              dt
            );
          }
          secRig.updatePortraitAnimation?.({
            dt,
            blinkAmt: secBlinkWeight,
            blinkLeftAmt: secondaryBlink.leftWeight,
            blinkRightAmt: secondaryBlink.rightWeight,
            blinkGazeDip: secondaryBlink.gazeDip,
            jawOpenAmt: 0,
            smile: secExpr.smile,
            frown: secExpr.frown,
            smirk: secExpr.smirk,
            cheekLift: secExpr.cheekLift,
            nostrilFlare: secExpr.nostrilFlare,
            browLift: Math.max(secExpr.browLeftLift, secExpr.browRightLift),
            browFurrow: secExpr.browFurrow,
            eyeSquint: secExpr.eyeSquint,
            eyeWiden: secExpr.eyeWiden,
            speaking: false,
          });
          const secMouthY = secRig.mouthRestY ?? -0.095;
          secRig.mouthUpper.position.y = THREE.MathUtils.damp(secRig.mouthUpper.position.y, secExpr.smile * 0.0028, 10, dt);
          secRig.mouthUpper.position.x = Math.max(-0.0012, Math.min(0.0012, secMouthY * Math.sin(secRig.mouthUpper.rotation.z) * 0.35));
          if (secRig.mouthSeam) secRig.mouthSeam.visible = !secPhotoActive;
          secRig.mouthCavity.visible = false;
          secRig.teethArc.visible = false;
          if (secRig.lowerTeethArc) secRig.lowerTeethArc.visible = false;
          if (secRig.tongueMesh) secRig.tongueMesh.visible = false;
        }

        // Animate background crowd cast (school crowd / small group / pair) with natural offsets
        if (sceneRefs.current.crowdGroup && sceneRefs.current.crowdGroup.visible) {
          const isCheerMood = mood === 'excited';
          sceneRefs.current.crowdRigs.forEach((cr, idx) => {
            const phase = idx * 1.47 + 0.6;
            const sway = Math.sin(simElapsed * 0.95 + phase) * 0.032;
            const nod =
              Math.sin(simElapsed * (speaking ? 2.6 : 1.15) + phase * 1.2) *
              (speaking ? 0.055 : 0.025);
            cr.bodyPivot.rotation.y = THREE.MathUtils.damp(cr.bodyPivot.rotation.y, sway, 4, dt);
            cr.headPivot.rotation.x = THREE.MathUtils.damp(cr.headPivot.rotation.x, nod, 5, dt);
            cr.headPivot.rotation.y = THREE.MathUtils.damp(
              cr.headPivot.rotation.y,
              Math.sin(simElapsed * 0.65 + phase) * 0.12,
              4,
              dt
            );
            const breathe = Math.sin(simElapsed * 1.9 + phase) * 0.008;
            cr.bodyPivot.position.y = (cr.bodyPivot.userData.baseY || 0) + breathe;
            if (isCheerMood && speaking) {
              const armWave = Math.sin(simElapsed * 5.2 + phase) * 0.25;
              cr.leftArmPivot.rotation.x = THREE.MathUtils.damp(cr.leftArmPivot.rotation.x, -0.55 + armWave, 5, dt);
              cr.rightArmPivot.rotation.x = THREE.MathUtils.damp(cr.rightArmPivot.rotation.x, -0.55 - armWave, 5, dt);
            } else {
              cr.leftArmPivot.rotation.x = THREE.MathUtils.damp(cr.leftArmPivot.rotation.x, Math.sin(simElapsed * 1.3 + phase) * 0.04, 4, dt);
              cr.rightArmPivot.rotation.x = THREE.MathUtils.damp(cr.rightArmPivot.rotation.x, -Math.sin(simElapsed * 1.3 + phase) * 0.04, 4, dt);
            }
          });
          sceneRefs.current.crowdExternalRigs.forEach((extCr, idx) => {
            const phase = idx * 1.9 + 1.1;
            const blink = Math.max(0, Math.sin(simElapsed * 1.3 + phase) > 0.985 ? 1 : 0);
            extCr.update({
              dt,
              elapsed: simElapsed + phase,
              speaking: false,
              lipOpen: 0,
              blinkWeight: blink,
              gestureIntensity: 0.72,
              isSong: false,
              mood: activeMovieScene?.mood || 'warm',
            });
          });
        }

        // Update animated procedural set props & custom environment lights
        sceneRefs.current.propRig?.update(simElapsed, speaking);
        sceneRefs.current.envRig?.update(simElapsed);
      }

      // Drift bokeh dust motes smoothly across studio depth
      const bp = sceneRefs.current.bokehPoints;
      if (bp && bp.visible) {
        const attr = bp.geometry.getAttribute('position') as THREE.BufferAttribute;
        const seeds = bp.userData.seeds as Float32Array;
        for (let i = 0; i < attr.count; i++) {
          const y = attr.getY(i) + dt * 0.045;
          attr.setY(i, y > 3.25 ? 0.55 : y);
          attr.setX(i, attr.getX(i) + Math.sin(simElapsed * 0.6 + seeds[i]) * dt * 0.015);
        }
        attr.needsUpdate = true;
      }

      // Gently breathe backlight halo luminance
      if (sceneRefs.current.haloMesh) {
        const hm = sceneRefs.current.haloMesh.material as THREE.MeshBasicMaterial;
        hm.opacity = 0.44 + Math.sin(simElapsed * 1.4) * 0.05;
      }

      controls.update();
    }

    sceneRefs.current.stepSceneAtFn = stepSceneAt;

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.1, (nowMs - lastTimeMs) / 1000);
      lastTimeMs = nowMs;

      if (!sceneRefs.current.exportClockActive) {
        elapsed += dt;
        syncDynamicProps();
        stepSceneAt(dt, elapsed);
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    if (isSoftwareGl) {
      // Draw first frame immediately then pace cleanly via afterDraw
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      sceneRefs.current.rigCache.forEach((cachedRig) => cachedRig.dispose());
      sceneRefs.current.rigCache.clear();
      sceneRefs.current.rig = null;
      sceneRefs.current.secondaryRigCache.forEach((cachedRig) => cachedRig.dispose());
      sceneRefs.current.secondaryRigCache.clear();
      sceneRefs.current.secondaryRig = null;
      sceneRefs.current.envRigCache.forEach((cachedEnv) => cachedEnv.dispose());
      sceneRefs.current.envRigCache.clear();
      sceneRefs.current.envRig = null;
      sceneRefs.current.propRigCache.forEach((cachedProp) => cachedProp.dispose());
      sceneRefs.current.propRigCache.clear();
      sceneRefs.current.propRig = null;
      if (sceneRefs.current.externalRig) {
        sceneRefs.current.externalRig.dispose();
        sceneRefs.current.externalRig = null;
      }
      sceneRefs.current.crowdRigs.forEach((cr) => cr.dispose());
      sceneRefs.current.crowdRigs = [];
      sceneRefs.current.crowdExternalRigs.forEach((ecr) => ecr.dispose());
      sceneRefs.current.crowdExternalRigs = [];
      if (sceneRefs.current.crowdGroup) {
        scene.remove(sceneRefs.current.crowdGroup);
        sceneRefs.current.crowdGroup = null;
      }
      floorTex.dispose();
      floorMat.dispose();
      floorGeo.dispose();
      shadowTex.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      if (sceneRefs.current.brightBackdropMesh) {
        (sceneRefs.current.brightBackdropMesh.material as THREE.MeshBasicMaterial).map?.dispose();
      }
      brightBackdropMat.dispose();
      brightBackdropGeo.dispose();
      backdropTex.dispose();
      backdropMat.dispose();
      backdropGeo.dispose();
      haloTex.dispose();
      haloMat.dispose();
      haloGeo.dispose();
      pillarGeo.dispose();
      pillarMat.dispose();
      stripGeo.dispose();
      pillarStrips.forEach((s) => (s.material as THREE.Material).dispose());
      overheadRingGeo.dispose();
      overheadRingMat.dispose();
      bokehGeo.dispose();
      bokehMat.dispose();
      bokehTex.dispose();
      envMap.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Trigger smooth damped camera transition when camera preset changes
  useEffect(() => {
    sceneRefs.current.transitioningCamera = true;
  }, [avatar.camera]);

  // Load/replace/clear client-side .glb / .gltf / .vrm custom 3D human character plugin
  useEffect(() => {
    let cancelled = false;
    const sr = sceneRefs.current;

    if (!externalAvatarFile) {
      if (sr.externalRig && sr.scene) {
        sr.scene.remove(sr.externalRig.root);
        sr.externalRig.dispose();
        sr.externalRig = null;
      }
      if (sr.rig) {
        sr.rig.root.visible = true;
      }
      stateRef.current.onExternalAvatarLoaded?.(null);
      return () => {
        cancelled = true;
      };
    }

    loadExternalAvatarFromFile(externalAvatarFile, sr.maxAniso || 8)
      .then((loaded) => {
        if (cancelled || !sceneRefs.current.scene) {
          loaded.dispose();
          return;
        }
        const cur = sceneRefs.current;
        if (cur.externalRig && cur.scene) {
          cur.scene.remove(cur.externalRig.root);
          cur.externalRig.dispose();
        }
        loaded.setFacingFlip(Boolean(stateRef.current.externalAvatarFlip));
        cur.externalRig = loaded;
        cur.scene?.add(loaded.root);
        if (cur.rig) {
          cur.rig.root.visible = false;
        }
        stateRef.current.onExternalAvatarLoaded?.(loaded.info);
      })
      .catch((err) => {
        if (cancelled) return;
        const cur = sceneRefs.current;
        if (cur.rig) {
          cur.rig.root.visible = !cur.externalRig;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Could not read that 3D model file. Please export a valid .glb, .gltf, .vrm, or .fbx file.';
        stateRef.current.onExternalAvatarError?.(message);
      });

    return () => {
      cancelled = true;
    };
  }, [externalAvatarFile]);

  // Toggle 180-degree facing flip for VRM 0.x or backward-facing exports
  useEffect(() => {
    sceneRefs.current.externalRig?.setFacingFlip(Boolean(externalAvatarFlip));
  }, [externalAvatarFlip]);

  // Switch active animation clip on imported .fbx/.glb avatar (defaults to Auto emotion & word matching)
  useEffect(() => {
    const ext = sceneRefs.current.externalRig;
    if (!ext) return;
    if (!externalAvatarClip || externalAvatarClip === AUTO_CLIP_MODE) {
      ext.setAutoAnimationMode(true);
    } else {
      ext.setAutoAnimationMode(false);
      ext.setAnimationClip(externalAvatarClip);
    }
  }, [externalAvatarClip, externalAvatarFile]);

  // Build lightweight staggered crowd extras (school crowd / small group / pair) mixing built-in & saved imported avatars
  useEffect(() => {
    const sr = sceneRefs.current;
    const grp = sr.crowdGroup;
    if (!grp) return;

    const targetMode = crowdMode || 'off';
    const extraFileSig = (crowdExtraFiles || [])
      .filter((f) => f && f.name !== externalAvatarFile?.name)
      .slice(0, 2)
      .map((f) => `${f.name}:${f.size}`)
      .join('|');
    const key = `${targetMode}|${avatar.id}|${sr.isSoftwareGl ? 'sw' : 'hw'}|${extraFileSig}`;
    if (key === sr.lastCrowdKey) return;
    sr.lastCrowdKey = key;

    // Dispose previous crowd cleanly
    sr.crowdLoadToken += 1;
    const token = sr.crowdLoadToken;
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
    sr.crowdRigs.forEach((r) => r.dispose());
    sr.crowdRigs = [];
    sr.crowdExternalRigs.forEach((r) => r.dispose());
    sr.crowdExternalRigs = [];

    if (targetMode === 'off') {
      grp.visible = false;
      return;
    }

    grp.visible = true;
    const maxSlots =
      targetMode === 'pair'
        ? 1
        : targetMode === 'small_group'
          ? 3
          : sr.isSoftwareGl
            ? 3
            : 5;

    const slots: Array<{ x: number; z: number; rotY: number; scale: number }> =
      targetMode === 'pair'
        ? [{ x: 0.98, z: -0.72, rotY: -0.28, scale: 0.94 }]
        : [
            { x: -1.18, z: -0.98, rotY: 0.26, scale: 0.92 },
            { x: 1.2, z: -0.95, rotY: -0.26, scale: 0.93 },
            { x: -1.82, z: -1.52, rotY: 0.34, scale: 0.88 },
            { x: 1.8, z: -1.48, rotY: -0.32, scale: 0.89 },
            { x: -0.52, z: -2.18, rotY: 0.08, scale: 0.84 },
          ];

    const availableExtraFiles = (crowdExtraFiles || [])
      .filter((f) => f && f.name !== externalAvatarFile?.name)
      .slice(0, Math.min(2, maxSlots));

    const palettePresets: Array<{
      id: AvatarId;
      primaryColor: string;
      accentColor: string;
      skinTone: string;
      hairColor: string;
    }> = [
      { id: 'kai', primaryColor: '#2563EB', accentColor: '#38BDF8', skinTone: '#D6A47E', hairColor: '#231914' },
      { id: 'mina', primaryColor: '#DB2777', accentColor: '#F9A8D4', skinTone: '#E8BE9E', hairColor: '#2C1D16' },
      { id: 'rex', primaryColor: '#059669', accentColor: '#34D399', skinTone: '#B87E56', hairColor: '#1B1410' },
      { id: 'nova', primaryColor: '#7C3AED', accentColor: '#C4B5FD', skinTone: '#DFB08A', hairColor: '#1E1612' },
      { id: 'kai', primaryColor: '#D97706', accentColor: '#FCD34D', skinTone: '#C99068', hairColor: '#2A1D15' },
    ];
    const castChoices = palettePresets.filter((p, i) => !(i === 0 && p.id === avatar.id));

    for (let i = 0; i < maxSlots; i += 1) {
      const slot = slots[i];
      if (!slot) break;
      if (i < availableExtraFiles.length) {
        const extraFile = availableExtraFiles[i];
        loadExternalAvatarFromFile(extraFile, Math.min(4, sr.maxAniso || 4))
          .then((loaded) => {
            if (sr.crowdLoadToken !== token || !sr.crowdGroup) {
              loaded.dispose();
              return;
            }
            loaded.root.position.set(slot.x, 0, slot.z);
            loaded.root.rotation.y = slot.rotY;
            loaded.root.scale.setScalar(slot.scale);
            loaded.root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.castShadow = false;
              }
            });
            const defaultClip =
              loaded.info.animationNames.find((n) => /idle|wave|nod/i.test(n)) ||
              loaded.info.animationNames[0];
            if (defaultClip) loaded.setAnimationClip(defaultClip);
            sr.crowdGroup.add(loaded.root);
            sr.crowdExternalRigs.push(loaded);
          })
          .catch(() => {
            // Silently skip unloadable extra file in background crowd
          });
      } else {
        const style = castChoices[i % castChoices.length] || palettePresets[i % palettePresets.length];
        const cfg: AvatarConfig = {
          ...avatar,
          id: style.id,
          primaryColor: style.primaryColor,
          accentColor: style.accentColor,
          skinTone: style.skinTone,
          hairColor: style.hairColor,
          realismMode: 'human',
          portrait: undefined,
          generatedBlueprint: undefined,
        };
        const extraRig = buildAvatarRig(cfg);
        extraRig.root.position.set(slot.x, 0, slot.z);
        extraRig.root.rotation.y = slot.rotY;
        extraRig.root.scale.setScalar(slot.scale);
        extraRig.bodyPivot.userData.baseY = extraRig.bodyPivot.position.y;
        extraRig.root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = false;
          }
        });
        grp.add(extraRig.root);
        sr.crowdRigs.push(extraRig);
      }
    }
  }, [crowdMode, avatar.id, externalAvatarFile, crowdExtraFiles]);

  // Keep live viewport smooth and crisp while reserving full 4K UHD pixel density for exports
  useEffect(() => {
    const { renderer, keyLight, isSoftwareGl } = sceneRefs.current;
    if (!renderer) return;
    const targetRatio = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, renderQuality === 'uhd_4k' ? 1.5 : 1.15);
    renderer.setPixelRatio(targetRatio);
    if (keyLight && !isSoftwareGl && keyLight.shadow.mapSize.x !== 2048) {
      keyLight.shadow.map?.dispose();
      keyLight.shadow.map = null;
      keyLight.shadow.mapSize.set(2048, 2048);
    }
  }, [renderQuality]);

  // Trigger seamless interconnected scene transition effect + synced SFX on scene boundary cut
  useEffect(() => {
    if (movieSceneIndex !== lastSceneIdxRef.current) {
      lastSceneIdxRef.current = movieSceneIndex;
      const el = transitionOverlayRef.current;
      const style = movieScene?.transitionIn || cinematicFx.transition;
      if (isPlaying && autoSfx && movieScene && !sceneRefs.current.exportClockActive) {
        playLiveTransitionSfx(style, 0.11);
        playLiveMoodCueSfx(movieScene.mood, 0.075);
      }
      if (el && movieScene && style !== 'cut') {
        el.style.transition = 'none';
        el.style.transform = 'translateX(0) scale(1)';
        if (style === 'seamless_glide') {
          el.style.background =
            'radial-gradient(circle at 50% 50%, rgba(255,244,225,0.22) 0%, rgba(14,18,24,0.18) 100%)';
          el.style.opacity = '0.55';
        } else if (style === 'whip_pan') {
          el.style.background =
            'linear-gradient(90deg, rgba(10,13,18,0) 0%, rgba(255,242,218,0.42) 50%, rgba(10,13,18,0) 100%)';
          el.style.opacity = '0.88';
          el.style.transform = 'translateX(-45%) scale(1.15)';
        } else if (style === 'light_wipe') {
          el.style.background =
            'linear-gradient(105deg, rgba(255,205,130,0) 10%, rgba(255,232,186,0.72) 50%, rgba(255,205,130,0) 90%)';
          el.style.opacity = '0.9';
          el.style.transform = 'translateX(-60%)';
        } else if (style === 'zoom_through') {
          el.style.background =
            'radial-gradient(circle at 50% 45%, rgba(255,250,240,0.48) 0%, rgba(10,13,18,0.28) 65%, rgba(10,13,18,0.65) 100%)';
          el.style.opacity = '0.82';
          el.style.transform = 'scale(0.82)';
        } else if (style === 'flash') {
          el.style.background = '#FFF8EE';
          el.style.opacity = '0.76';
        } else if (style === 'crossfade') {
          el.style.background = 'rgba(18,22,30,0.42)';
          el.style.opacity = '0.68';
        } else {
          el.style.background = '#000000';
          el.style.opacity = '0.94';
        }
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            el.style.transition =
              style === 'whip_pan' || style === 'light_wipe'
                ? 'transform 420ms ease-out, opacity 520ms ease-out'
                : style === 'zoom_through'
                  ? 'transform 480ms ease-out, opacity 540ms ease-out'
                  : 'opacity 560ms ease-out';
            el.style.opacity = '0';
            if (style === 'whip_pan') el.style.transform = 'translateX(45%) scale(1.15)';
            else if (style === 'light_wipe') el.style.transform = 'translateX(60%)';
            else if (style === 'zoom_through') el.style.transform = 'scale(1.22)';
          });
        });
      }
    }
  }, [movieSceneIndex, movieScene, cinematicFx.transition, isPlaying, autoSfx]);

  // Trigger mixed cinematic SFX soundboard cues in real time during Studio playback
  useEffect(() => {
    if (!isPlaying || sceneRefs.current.exportClockActive || !sfxCues || sfxCues.length === 0) {
      if (!isPlaying) {
        triggeredSfxCueIdsRef.current.clear();
        prevSfxTimeRef.current = currentTimeSec;
      }
      return;
    }
    const prevT = prevSfxTimeRef.current;
    // Detect rewind/seek backwards and clear fired cue set cleanly
    if (currentTimeSec < prevT - 0.15) {
      triggeredSfxCueIdsRef.current.clear();
    }
    for (const cue of sfxCues) {
      if (
        !triggeredSfxCueIdsRef.current.has(cue.id) &&
        currentTimeSec >= cue.timeSec &&
        (prevT <= cue.timeSec || currentTimeSec - cue.timeSec < 0.28)
      ) {
        triggeredSfxCueIdsRef.current.add(cue.id);
        void triggerLiveSoundboardSfx(cue.sfxId, cue.volume, undefined, {
          fadeInSec: cue.fadeInSec,
          fadeOutSec: cue.fadeOutSec,
        });
      }
    }
    prevSfxTimeRef.current = currentTimeSec;
  }, [currentTimeSec, isPlaying, sfxCues]);

  const activeGrade =
    COLOR_GRADE_PRESETS.find((g) => g.id === cinematicFx.colorGrade) || COLOR_GRADE_PRESETS[0];
  const showLetterbox = cinematicFx.letterbox && aspectMode === 'cinema';

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-xl border border-white/10 bg-[#0E1218]"
      data-testid="reel-stage-3d"
    >
      {/* Dedicated isolated container for WebGL canvas with real-time film color grading */}
      <div
        ref={mountRef}
        className="w-full h-full transition-[filter] duration-300"
        style={{ filter: activeGrade.cssFilter }}
      />

      {/* Color grade atmospheric wash overlay */}
      {activeGrade.tintOverlay !== 'transparent' && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-screen opacity-80"
          style={{ background: activeGrade.tintOverlay }}
          aria-hidden="true"
        />
      )}

      {/* Subtle optical anamorphic lens flare streak */}
      {cinematicFx.lensFlare && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[24%] h-12 opacity-45"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${brand.accentColor}22 25%, rgba(255,245,220,0.22) 50%, #38BDF824 75%, transparent 100%)`,
            filter: 'blur(8px)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Subtle optical film vignette */}
      {cinematicFx.vignette && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.58) 100%)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Lightweight procedural film grain texture */}
      {cinematicFx.filmGrain && (
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06] mix-blend-overlay"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          }}
          aria-hidden="true"
        />
      )}

      {/* Static phonetic viseme & facial expression readout (zero React churn, no backdrop-filter) */}
      <div
        ref={visemeHudRef}
        aria-live="off"
        className="pointer-events-none absolute right-2.5 top-2.5 z-10 rounded border border-white/15 bg-[#0A0D12]/90 px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-slate-200 transition-opacity duration-150"
        style={{ opacity: 0 }}
      />

      {/* Scene Cut Transition Overlay (Dip Black / Soft Fade / Cinema Flash) */}
      <div
        ref={transitionOverlayRef}
        className="pointer-events-none absolute inset-0 z-20"
        style={{ opacity: 0, backgroundColor: '#000000' }}
        aria-hidden="true"
      />

      {/* Anamorphic 2.39:1 Cinema Scope Letterbox Bars */}
      {showLetterbox && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[7.5%] bg-black" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[7.5%] bg-black" aria-hidden="true" />
        </>
      )}

      {/* Subtle top-bottom broadcast gradient scrim for caption legibility */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 ${
          isLightStageId(avatar.stage)
            ? 'bg-gradient-to-t from-slate-900/28 via-slate-900/8 to-transparent'
            : 'bg-gradient-to-t from-black/75 via-black/25 to-transparent'
        } ${aspectMode === 'cinema' ? 'h-24' : 'h-36'}`}
      />

      {/* Movie Scene Slate Indicator (top-left, visible when Movie Mode active) */}
      {movieScene && movieSceneTotal > 0 && (
        <div
          className={`pointer-events-none absolute left-3 z-10 flex items-center gap-2 rounded-md bg-[#0A0D12]/85 px-2.5 py-1 text-xs font-medium text-white border border-white/12 ${
            showLetterbox ? 'top-[9%]' : 'top-3'
          }`}
        >
          <span
            className="inline-block h-2.5 w-1 rounded-sm"
            style={{ backgroundColor: brand.accentColor }}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] text-slate-300">
            SC {String(movieSceneIndex + 1).padStart(2, '0')}/{String(movieSceneTotal).padStart(2, '0')}
          </span>
          <span className="max-w-[140px] truncate text-[11px] text-white">{movieScene.title}</span>
        </div>
      )}

      {/* Custom Brand Watermark Overlay (solid translucent rgba, no backdrop-blur) */}
      {brand.watermarkPosition !== 'hidden' && (
        <div
          className={`pointer-events-none absolute z-10 flex items-center gap-2 rounded-md bg-[#0A0D12]/80 px-2.5 py-1 text-xs font-medium text-white border border-white/10 ${
            brand.watermarkPosition === 'top-left' && !movieScene
              ? `${showLetterbox ? 'top-[9%]' : 'top-3'} left-3`
              : brand.watermarkPosition === 'top-right' || (brand.watermarkPosition === 'top-left' && movieScene)
                ? `${showLetterbox ? 'top-[9%]' : 'top-3'} right-3`
                : 'bottom-3 right-3'
          }`}
        >
          <span
            className="inline-block h-2.5 w-1 rounded-sm"
            style={{ backgroundColor: brand.accentColor }}
            aria-hidden="true"
          />
          <span className="font-mono tracking-tight">{brand.handle || '@zedcomai'}</span>
        </div>
      )}

      {/* Synchronized Karaoke Caption Overlay */}
      {brand.captionStyle !== 'off' && (activeCaption || hookText) && (() => {
        const displayText = activeCaption || hookText;
        const effectiveTime = typeof captionTimeSec === 'number' ? captionTimeSec : currentTimeSec;
        const karaoke = computeKaraokeWordTimings(
          displayText,
          activeCaptionStartSec,
          activeCaptionEndSec,
          effectiveTime
        );
        const isKaraoke = brand.captionStyle === 'karaoke';
        const isMinimal = brand.captionStyle === 'minimal';
        const isBold = brand.captionStyle === 'bold';
        const highlightStyle = brand.subtitleHighlight || 'pill';
        const hlColor = brand.subtitleHighlightColor || brand.accentColor || '#E5484D';
        const hlSecondary = getHighlightSecondaryColor(hlColor);
        const darkOnChip = isLightHighlightColor(hlColor);

        const activeAnimClass =
          highlightStyle === 'neon'
            ? 'subtitle-hl-neon px-1.5 py-0.5 text-white'
            : highlightStyle === 'bounce'
              ? 'subtitle-hl-bounce px-2 py-0.5'
              : highlightStyle === 'underline'
                ? 'subtitle-hl-underline relative px-0.5 pb-1 text-white'
                : highlightStyle === 'gradient'
                  ? 'subtitle-hl-gradient px-1.5 py-0.5'
                  : highlightStyle === 'glow_text'
                    ? 'subtitle-hl-glow-text px-0.5'
                    : 'karaoke-active-word px-1.5 py-0.5';

        const isRtlCaption = shouldUseRtlCaptions(displayText, avatar.language);

        return (
          <div
            className={`pointer-events-none absolute inset-x-3 z-10 flex justify-center ${
              aspectMode === 'cinema'
                ? brand.showLowerThird
                  ? showLetterbox
                    ? 'bottom-[18%]'
                    : 'bottom-11'
                  : showLetterbox
                    ? 'bottom-[10%]'
                    : 'bottom-3'
                : 'bottom-20'
            }`}
          >
            <div
              data-testid="karaoke-subtitle-overlay"
              data-highlight-style={highlightStyle}
              dir={isRtlCaption ? 'rtl' : 'ltr'}
              style={
                isRtlCaption
                  ? {
                      fontFamily:
                        '"Noto Nastaliq Urdu", "Noto Sans Devanagari", Outfit, sans-serif',
                    }
                  : undefined
              }
              className={`max-w-[94%] flex flex-wrap items-center justify-center text-center ${
                isRtlCaption ? 'leading-[2.05]' : 'leading-snug'
              } ${
                aspectMode === 'cinema'
                  ? 'gap-x-1 gap-y-0.5 rounded-md bg-[#0A0D12]/86 px-3 py-1.5 text-xs font-display font-bold border border-white/12'
                  : isKaraoke
                    ? 'gap-x-1.5 gap-y-1.5 rounded-xl bg-[#0A0D12]/82 px-3.5 py-2.5 text-[17px] font-display font-extrabold border border-white/15 shadow-lg'
                    : isBold
                      ? 'gap-x-1.5 gap-y-1 rounded-lg bg-[#0A0D12]/88 px-3.5 py-2 text-lg font-display font-bold border border-white/15'
                      : isMinimal
                        ? 'gap-x-1.5 gap-y-1 text-base font-bold'
                        : 'gap-x-1 gap-y-0.5 rounded-md bg-[#0A0D12]/85 px-3 py-1.5 text-sm font-display font-semibold border border-white/10'
              }`}
            >
              {karaoke.words.map((word, idx) => {
                const isActive = word.state === 'active';
                const isSpoken = word.state === 'spoken';
                const chipText = darkOnChip ? '#0A0D12' : '#FFFFFF';
                const activeStyle = isActive
                  ? highlightStyle === 'neon'
                    ? {
                        color: '#FFFFFF',
                        backgroundColor: 'rgba(10,13,18,0.72)',
                        border: `1px solid ${hlColor}`,
                        boxShadow: `0 0 12px ${hlColor}B3, inset 0 0 8px ${hlColor}44`,
                        textShadow: `0 0 8px ${hlColor}, 0 0 18px ${hlColor}AA`,
                      }
                    : highlightStyle === 'bounce'
                      ? {
                          color: chipText,
                          backgroundColor: hlColor,
                          boxShadow: `0 6px 18px ${hlColor}88`,
                          textShadow: darkOnChip ? 'none' : '0 1px 2px rgba(0,0,0,0.45)',
                        }
                      : highlightStyle === 'underline'
                        ? {
                            color: '#FFFFFF',
                            textShadow: '0 2px 6px rgba(0,0,0,0.9)',
                          }
                        : highlightStyle === 'gradient'
                          ? {
                              color: chipText,
                              backgroundImage: `linear-gradient(135deg, ${hlColor}, ${hlSecondary})`,
                              boxShadow: `0 3px 14px ${hlColor}66`,
                              textShadow: darkOnChip ? 'none' : '0 1px 2px rgba(0,0,0,0.4)',
                            }
                          : highlightStyle === 'glow_text'
                            ? {
                                color: hlColor,
                                textShadow: `0 0 10px ${hlColor}CC, 0 0 22px ${hlColor}88, 0 2px 4px rgba(0,0,0,0.92)`,
                              }
                            : {
                                color: chipText,
                                backgroundColor: isKaraoke ? hlColor : `${hlColor}D6`,
                                boxShadow: `0 2px 14px ${hlColor}77`,
                                textShadow: darkOnChip ? 'none' : '0 1px 2px rgba(0,0,0,0.45)',
                              }
                  : undefined;

                return (
                  <span
                    key={`${idx}-${word.text}`}
                    style={activeStyle}
                    className={`inline-block rounded-md transition-colors duration-100 ${
                      isActive
                        ? activeAnimClass
                        : isSpoken
                          ? 'px-0.5 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]'
                          : isMinimal
                            ? 'px-0.5 text-white/60 drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]'
                            : 'px-0.5 text-white/55'
                    }`}
                  >
                    {word.text}
                    {isActive && highlightStyle === 'underline' && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 bottom-0 h-[3px] rounded-full transition-[width] duration-75"
                        style={{
                          width: `${Math.round(Math.max(0.32, word.progress) * 100)}%`,
                          backgroundImage: `linear-gradient(90deg, ${hlColor}, ${hlSecondary})`,
                          boxShadow: `0 0 8px ${hlColor}BB`,
                        }}
                      />
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Broadcast Lower-Third Banner (compact inline bar in 16:9 cinema mode) */}
      {brand.showLowerThird &&
        (aspectMode === 'cinema' ? (
          <div
            className={`pointer-events-none absolute left-3 z-10 flex max-w-[75%] items-center gap-2 rounded-md bg-[#0A0D12]/85 px-2.5 py-1 border border-white/10 ${
              showLetterbox ? 'bottom-[9%]' : 'bottom-2.5'
            }`}
          >
            <span
              className="h-3 w-0.5 shrink-0 rounded-full"
              style={{ backgroundColor: brand.accentColor }}
              aria-hidden="true"
            />
            <span className="truncate font-display text-[11px] font-semibold text-white">
              {brand.channelName}
            </span>
            <span className="hidden truncate text-[10px] text-slate-400 sm:inline">
              · {brand.tagline}
            </span>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-lg bg-[#0A0D12]/88 px-3 py-2 border border-white/10">
            <div
              className="mb-1 h-0.5 w-10 rounded-full"
              style={{ backgroundColor: brand.accentColor }}
              aria-hidden="true"
            />
            <div className="truncate font-display text-xs font-semibold text-white">
              {brand.channelName}
            </div>
            <div className="truncate text-[11px] text-slate-300">
              {brand.tagline}
            </div>
          </div>
        ))}
    </div>
  );
});
