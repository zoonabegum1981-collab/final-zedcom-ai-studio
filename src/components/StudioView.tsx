import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  CalendarPlus,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  FlipHorizontal2,
  FolderArchive,
  Globe,
  ImagePlus,
  Loader2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { ReelStage3D, type ExportAudioOptions, type ReelStage3DHandle } from './ReelStage3D';
import {
  EXTERNAL_AVATAR_ACCEPT,
  getExternalAvatarFormat,
  isSupportedExternalAvatarFile,
  type ExternalAvatarInfo,
} from '../three/loadExternalAvatar';
import { AUTO_CLIP_MODE } from '../three/emotionDirector';
import {
  buildAvatarPackReadme,
  buildZipBlob,
  formatFileSize,
  triggerBlobDownload,
  type ZipEntry,
} from '../utils/zipBuilder';
import {
  deleteAvatarFileFromDb,
  loadAllAvatarFilesFromDb,
  saveAvatarFileToDb,
} from '../utils/avatarLibraryDb';
import {
  FACE_EXPRESSION_PRESETS,
  inferExpressionPresetFromText,
  type FaceExpressionPreset,
} from '../three/facialExpressions';
import { EMPTY_FORMANTS, extractAudioFormantFeatures, type AudioFormantFeatures } from '../three/phoneticViseme';
import { AvatarRigDrawer } from './AvatarRigDrawer';
import { MovieScenesPanel } from './MovieScenesPanel';
import { TimelineAudioMixer } from './TimelineAudioMixer';
import { TimelineSfxTriggerBar } from './TimelineSfxTriggerBar';
import { ImageTo3DPanel } from './ImageTo3DPanel';
import { StudioLightingPanel } from './StudioLightingPanel';
import {
  convertImageFileToCharacterDna,
  loadSavedCustomAvatars,
  makeUniqueAvatarLabel,
  saveCustomAvatars,
  type ExistingAvatarSignature,
  type SavedCustomAvatar,
} from '../utils/imageToCharacter';
import { AUDIO_LIBRARY_ITEMS, renderLibraryAudioWav, triggerLiveSoundboardSfx } from '../utils/audioLibrary';
import {
  extractRigOverrideFromAvatar,
  resolveCharacterAvatarConfig,
} from '../data/avatarRigs';
import {
  DEFAULT_CINEMATIC_FX,
  EXPORT_QUICK_PRESETS,
  resolveExportQuickPresetId,
  type ExportQuickPresetId,
} from '../data/cinematicFx';
import { DEFAULT_STUDIO_LIGHTING } from '../data/studioLighting';
import { FREE_READY_AVATARS, type FreeAvatarPreset } from '../data/freeAvatars';
import {
  findPreferredSpeechVoice,
  getLanguageMeta,
  LANGUAGE_OPTIONS,
} from '../data/languages';
import {
  AVATAR_GENRE_OPTIONS,
  AVATAR_PRESETS,
  STAGE_PRESETS,
  type AvatarGenreFilter,
} from '../data/seedData';
import {
  getHighlightSecondaryColor,
  isLightHighlightColor,
  SUBTITLE_COLOR_SWATCHES,
  SUBTITLE_HIGHLIGHT_PRESETS,
} from '../data/subtitleStyles';
import { pickStageForStory } from '../data/storyLocations';
import {
  buildAutoSfxPlanForScenes,
  pickSoundtrackMoodForMovie,
  renderProceduralSoundtrack,
  SOUNDTRACK_MOODS,
  startLiveAmbientBed,
  stopLiveAmbientBed,
  unlockLiveSfxAudio,
  type SoundtrackMoodId,
} from '../utils/musicSynth';
import {
  buildCaptionCues,
  buildLocalMovieStoryboard,
  computeMusicGainAtTime,
  DEFAULT_AUDIO_MIX,
  estimateScriptDurationSec,
  formatTimecode,
  getActiveMovieScene,
  getTotalMovieDuration,
  scoreTagsForReach,
} from '../utils/studioLogic';
import {
  SCENE_GAP_SEC,
  tightenScenesToAudio,
  trimWavSilenceBase64,
} from '../utils/audioTiming';
import {
  MANDATORY_OUTRO,
  ensureMandatoryOutro,
  ensureMandatoryOutroScenes,
} from '../utils/outro';
import {
  buildVoiceToneStyleHint,
  clampVoicePitch,
  clampVoiceSpeed,
  createPitchShifterNode,
  DEFAULT_VOICE_TONE,
  formatVoicePitchLabel,
  formatVoiceSpeedLabel,
  isNaturalVoiceTone,
  resolveCharacterVoiceTone,
  VOICE_PITCH_MAX,
  VOICE_PITCH_MIN,
  VOICE_SPEED_MAX,
  VOICE_SPEED_MIN,
  type PitchShifterHandle,
} from '../utils/voiceTone';
import type {
  AudioMixConfig,
  AudioMixMode,
  AudioMixTrackId,
  AvatarConfig,
  AvatarId,
  AvatarPortraitConfig,
  AvatarRigOverride,
  BrandConfig,
  CameraPreset,
  CaptionStyle,
  CinematicFxConfig,
  ContentLanguage,
  CrowdMode,
  DeliveryMode,
  GeneratedAvatarAnimClip,
  GeneratedAvatarBlueprint,
  MovieScene,
  ProjectArtifact,
  ReelProject,
  RenderQuality,
  SocialPlatform,
  StudioLightingConfig,
  VoiceId,
  VoiceToneSettings,
} from '../types/studio';
import {
  buildThumbnailArtifact,
  buildVideoExportArtifact,
  generateFreeArtifactBundle,
} from '../utils/artifacts';

export interface StudioViewHandle {
  exportMovieBlob: (opts: {
    scenes?: MovieScene[];
    durationSec?: number;
    aspectMode: 'vertical' | 'cinema';
    renderQuality: RenderQuality;
    includeAmbientScore?: boolean;
    audioBase64?: string;
    uploadSafeBitrate?: boolean;
    onProgress?: (pct: number) => void;
  }) => Promise<Blob>;
  captureThumbnailDataUrl: () => string | null;
}

interface StudioViewProps {
  activeReel: ReelProject;
  deferredPlatforms?: SocialPlatform[];
  soundtrackUrl?: string | null;
  soundtrackLabel?: string;
  autoPilotBanner?: { message: string; renderPct?: number; onStop?: () => void } | null;
  onUpdateReel: (updated: ReelProject) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onScheduleReel: (reel: ReelProject) => void;
  onSaveArtifacts?: (items: ProjectArtifact[]) => void;
  onOpenArtifacts?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type InspectorTab = 'script' | 'movies' | 'avatar' | 'brand' | 'tags';

const VOICES: Array<{ id: VoiceId; label: string; note: string }> = [
  { id: 'Kore', label: 'Kore', note: 'Female anchor' },
  { id: 'Puck', label: 'Puck', note: 'Conversational' },
  { id: 'Zephyr', label: 'Zephyr', note: 'Editorial' },
  { id: 'Fenrir', label: 'Fenrir', note: 'Tech analyst' },
  { id: 'Charon', label: 'Charon', note: 'Documentary' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'waist', label: 'Full Body' },
  { id: 'portrait', label: 'Half Body' },
  { id: 'dynamic', label: 'Hero 3/4' },
  { id: 'closeup', label: 'Close-Up' },
  { id: 'wide', label: 'Wide Shot' },
  { id: 'pov', label: 'POV' },
];

const QUICK_CAMERA_ANGLES: Array<{ id: CameraPreset; label: string }> = [
  { id: 'closeup', label: 'Close-Up' },
  { id: 'wide', label: 'Wide Shot' },
  { id: 'pov', label: 'POV' },
];

const QUICK_STAGE_PRESETS: Array<{ id: AvatarConfig['stage']; label: string; swatch: string; accent: string }> = [
  { id: 'haunted_jungle', label: 'Haunted Jungle', swatch: '#07110D', accent: '#5EEAD4' },
  { id: 'haunted_house', label: 'Haunted House', swatch: '#0A0F18', accent: '#93C5FD' },
  { id: 'school_classroom', label: 'Classroom', swatch: '#D9D5C7', accent: '#D97706' },
  { id: 'indian_street', label: 'Market Street', swatch: '#1D1410', accent: '#F59E0B' },
  { id: 'royal_palace', label: 'Royal Palace', swatch: '#18110B', accent: '#FBBF24' },
  { id: 'space_station', label: 'Space Station', swatch: '#070E19', accent: '#38BDF8' },
  { id: 'cyber_neon', label: 'Cyber Neon City', swatch: '#09091A', accent: '#F43F8E' },
  { id: 'zen_garden', label: 'Zen Garden', swatch: '#CFD8CE', accent: '#A93226' },
  { id: 'obsidian_loft', label: 'Tech Loft', swatch: '#0E1116', accent: '#60A5FA' },
];

const CAPTION_OPTIONS: Array<{ id: CaptionStyle; label: string }> = [
  { id: 'karaoke', label: 'Karaoke' },
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'bold', label: 'Bold Reel' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'off', label: 'Off' },
];

export const StudioView = forwardRef<StudioViewHandle, StudioViewProps>(function StudioView(
  {
    activeReel,
    deferredPlatforms = [],
    soundtrackUrl = null,
    soundtrackLabel = '',
    autoPilotBanner = null,
    onUpdateReel,
    canUndo = false,
    canRedo = false,
    onUndo,
    onRedo,
    onScheduleReel,
    onSaveArtifacts,
    onOpenArtifacts,
    onNotify,
  },
  ref
) {
  const stageRef = useRef<ReelStage3DHandle | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const wavBlobCacheRef = useRef<Map<string, string>>(new Map());
  const getOrCreateWavBlobUrl = (audioBase64: string): string => {
    const cache = wavBlobCacheRef.current;
    const existing = cache.get(audioBase64);
    if (existing) return existing;
    try {
      const clean = audioBase64.replace(/^data:[^;]+;base64,/, '');
      const bin = atob(clean);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      // Cap cache size to prevent unbounded memory usage
      if (cache.size >= 40) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) {
          const oldestUrl = cache.get(oldestKey);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          cache.delete(oldestKey);
        }
      }
      cache.set(audioBase64, url);
      return url;
    } catch {
      return `data:audio/wav;base64,${audioBase64}`;
    }
  };
  const analyserRef = useRef<{
    ctx: AudioContext;
    analyser: AnalyserNode;
    pitchShifter: PitchShifterHandle;
    data: Uint8Array<ArrayBuffer>;
  } | null>(null);
  const audioFormantRef = useRef<AudioFormantFeatures>(EMPTY_FORMANTS);
  const liveLipClockRef = useRef<{ active: boolean; timeSec: number }>({
    active: false,
    timeSec: 0,
  });
  const prevEnergyRef = useRef(0);
  const ttsPulseRef = useRef<{
    energy: number;
    onset: number;
    low: number;
    f1: number;
    f2Low: number;
    f2High: number;
    sibilance: number;
    updatedAtMs: number;
  }>({
    energy: 0,
    onset: 0,
    low: 0,
    f1: 0,
    f2Low: 0,
    f2High: 0,
    sibilance: 0,
    updatedAtMs: 0,
  });
  const utterSceneIdRef = useRef<string | null>(null);
  const ttsAdvanceTimerRef = useRef<number | null>(null);
  const advanceSceneHandlerRef = useRef<(finishedSceneId?: string) => void>(() => {});
  const clearTtsAdvanceTimer = () => {
    if (ttsAdvanceTimerRef.current !== null) {
      window.clearTimeout(ttsAdvanceTimerRef.current);
      ttsAdvanceTimerRef.current = null;
    }
  };
  const cancelSpeechSynthesis = () => {
    utterSceneIdRef.current = null;
    clearTtsAdvanceTimer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore browser TTS cancel errors
      }
    }
  };
  const attachTtsSyncCallbacks = (utter: SpeechSynthesisUtterance, sceneId?: string) => {
    const pulse = (
      energy: number,
      onset: number,
      hint?: { low?: number; f1?: number; f2Low?: number; f2High?: number; sibilance?: number }
    ) => {
      ttsPulseRef.current = {
        energy,
        onset,
        low: hint?.low ?? energy * 0.55,
        f1: hint?.f1 ?? energy * 0.65,
        f2Low: hint?.f2Low ?? energy * 0.4,
        f2High: hint?.f2High ?? energy * 0.45,
        sibilance: hint?.sibilance ?? energy * 0.14,
        updatedAtMs: performance.now(),
      };
    };
    utterSceneIdRef.current = sceneId ?? null;
    clearTtsAdvanceTimer();
    utter.onstart = () => pulse(0.62, 0.72);
    utter.onboundary = (event: SpeechSynthesisEvent) => {
      const idx = typeof event.charIndex === 'number' ? Math.max(0, event.charIndex) : 0;
      const len = typeof event.charLength === 'number' && event.charLength > 0 ? event.charLength : 2;
      const slice = (utter.text || '').slice(idx, idx + Math.max(1, len)).toLowerCase();
      if (/^[pbmपफबभमپبم]/.test(slice)) {
        pulse(0.7, 0.96, { low: 0.78, f1: 0.22, sibilance: 0.08 });
      } else if (/^(sh|ch|s|z|f|v|स|श|च|س|ش|ف)/.test(slice)) {
        pulse(0.68, 0.58, { f1: 0.26, f2High: 0.72, sibilance: 0.76 });
      } else if (/^[ouउऊओऔو]/.test(slice)) {
        pulse(0.78, 0.66, { f1: 0.58, f2Low: 0.82, f2High: 0.22, sibilance: 0.1 });
      } else if (/^[eiइईएऐےی]/.test(slice)) {
        pulse(0.76, 0.64, { f1: 0.42, f2Low: 0.24, f2High: 0.84, sibilance: 0.14 });
      } else if (/^[aअआاآ]/.test(slice)) {
        pulse(0.84, 0.74, { f1: 0.88, f2Low: 0.48, f2High: 0.34, sibilance: 0.08 });
      } else {
        pulse(0.74, 0.82);
      }
    };
    utter.onend = () => {
      pulse(0, 0);
      if (sceneId && utterSceneIdRef.current === sceneId) {
        utterSceneIdRef.current = null;
        clearTtsAdvanceTimer();
        // Immediate seamless advance to the next scene
        advanceSceneHandlerRef.current(sceneId);
      }
    };
    utter.onerror = (ev) => {
      pulse(0, 0);
      const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
      // Harmless cancel/interrupt events happen on normal scene cuts — ignore cleanly
      if (errCode === 'canceled' || errCode === 'interrupted') {
        return;
      }
      if (sceneId && utterSceneIdRef.current === sceneId) {
        utterSceneIdRef.current = null;
        // Never stall on a broken TTS utterance — continue playing as one clip
      }
    };
  };
  const [expressionOverride, setExpressionOverride] = useState<FaceExpressionPreset>('auto');
  const [previewAnimClip, setPreviewAnimClip] = useState<GeneratedAvatarAnimClip | null>(null);
  const [selectedToneCharacterId, setSelectedToneCharacterId] = useState<AvatarId>(activeReel.avatar.id);
  const [rigDrawerOpen, setRigDrawerOpen] = useState(false);
  const [drawerCharacterId, setDrawerCharacterId] = useState<AvatarId>(activeReel.avatar.id);
  const [drawerPreviewCamera, setDrawerPreviewCamera] = useState<CameraPreset | null>(null);
  const [drawerSoloPreview, setDrawerSoloPreview] = useState(false);
  const [avatarGenreFilter, setAvatarGenreFilter] = useState<AvatarGenreFilter>('all');
  const [avatarExpressionFilter, setAvatarExpressionFilter] = useState<'all' | Exclude<FaceExpressionPreset, 'auto'>>('all');
  const [avatarLightingFilter, setAvatarLightingFilter] = useState<'all' | AvatarConfig['stage']>('all');
  const quickImageInputRef = useRef<HTMLInputElement | null>(null);
  const [quickConvertingImage, setQuickConvertingImage] = useState(false);
  const [savedCustomAvatars, setSavedCustomAvatars] = useState<SavedCustomAvatar[]>(() =>
    loadSavedCustomAvatars()
  );

  const existingAvatarSignatures = useMemo<ExistingAvatarSignature[]>(() => {
    const builtIns: ExistingAvatarSignature[] = AVATAR_PRESETS.map((p) => ({
      name: p.name,
      headShape: p.id === 'kai' || p.id === 'rex' ? 'sculpted_jaw' : 'oval',
      hairStyle: p.id === 'nova' ? 'long_flow' : p.id === 'mina' ? 'bob' : 'swept_hero',
      torso: p.id === 'rex' ? 'bomber_jacket' : 'hoodie',
      bottom: 'pants',
      primaryColor: p.defaults.primaryColor,
      accentColor: p.defaults.accentColor,
    }));
    const saved: ExistingAvatarSignature[] = savedCustomAvatars.map((item) => ({
      name: item.label,
      headShape: item.patch.generatedBlueprint?.headStyle.shape,
      hairStyle: item.patch.generatedBlueprint?.headStyle.hairStyle,
      torso: item.patch.generatedBlueprint?.outfitStyle.torso,
      bottom: item.patch.generatedBlueprint?.outfitStyle.bottom,
      primaryColor: item.patch.primaryColor,
      accentColor: item.patch.accentColor,
    }));
    return [...builtIns, ...saved];
  }, [savedCustomAvatars]);

  const avatarGenreCounts = useMemo(() => {
    const counts = Object.fromEntries(
      AVATAR_GENRE_OPTIONS.map((opt) => [opt.id, 0])
    ) as Record<AvatarGenreFilter, number>;
    counts.all = AVATAR_PRESETS.length;
    for (const preset of AVATAR_PRESETS) {
      for (const genre of preset.genres) {
        counts[genre] = (counts[genre] || 0) + 1;
      }
    }
    return counts;
  }, []);

  const filteredAvatarPresets = useMemo(() => {
    let list = AVATAR_PRESETS.filter((preset) => {
      if (avatarGenreFilter !== 'all' && !preset.genres.includes(avatarGenreFilter)) return false;
      if (avatarExpressionFilter !== 'all' && !preset.expressions.includes(avatarExpressionFilter)) {
        return false;
      }
      if (avatarLightingFilter !== 'all' && !preset.lightingStyles.includes(avatarLightingFilter)) {
        return false;
      }
      return true;
    });
    if (avatarGenreFilter !== 'all') {
      list = [...list].sort(
        (a, b) => a.genres.indexOf(avatarGenreFilter) - b.genres.indexOf(avatarGenreFilter)
      );
    } else if (avatarExpressionFilter !== 'all') {
      list = [...list].sort(
        (a, b) =>
          a.expressions.indexOf(avatarExpressionFilter) -
          b.expressions.indexOf(avatarExpressionFilter)
      );
    } else if (avatarLightingFilter !== 'all') {
      list = [...list].sort(
        (a, b) =>
          a.lightingStyles.indexOf(avatarLightingFilter) -
          b.lightingStyles.indexOf(avatarLightingFilter)
      );
    }
    return list;
  }, [avatarGenreFilter, avatarExpressionFilter, avatarLightingFilter]);

  const hasActiveAvatarFilter =
    avatarGenreFilter !== 'all' ||
    avatarExpressionFilter !== 'all' ||
    avatarLightingFilter !== 'all';

  const [tab, setTab] = useState<InspectorTab>('script');
  const [aspectMode, setAspectMode] = useState<'vertical' | 'cinema'>('vertical');
  const [renderQuality, setRenderQuality] = useState<RenderQuality>('uhd_4k');
  const [movieModeEnabled, setMovieModeEnabled] = useState(true);
  const [multiCast, setMultiCast] = useState(false);
  const [generatingScenes, setGeneratingScenes] = useState(false);
  const [generatingLongMovie, setGeneratingLongMovie] = useState(false);
  const [generatingCartoonMovie, setGeneratingCartoonMovie] = useState(false);
  const [cartoonDurationSec, setCartoonDurationSec] = useState<number>(45);
  const [cartoonCastMulti, setCartoonCastMulti] = useState<boolean>(true);
  const [synthesizingSceneId, setSynthesizingSceneId] = useState<string | null>(null);
  const [synthesizingAllVoices, setSynthesizingAllVoices] = useState(false);
  const lastSpokenSceneRef = useRef<string | null>(null);
  const lastAdvanceAtMsRef = useRef<number>(0);
  const activeAudioBase64Ref = useRef<string | undefined>(undefined);
  const activeAvatarRef = useRef(activeReel.avatar);
  activeAvatarRef.current = activeReel.avatar;
  const audioMixRef = useRef(activeReel.audioMix);
  audioMixRef.current = activeReel.audioMix;
  const wallClockAnchorRef = useRef<{ startedAtMs: number; startTimeSec: number }>({
    startedAtMs: 0,
    startTimeSec: 0,
  });
  const pendingSeekSecRef = useRef<number | null>(null);
  const activeSceneStartRef = useRef(0);
  const activeSceneEndRef = useRef(0);
  const lastAudioSrcKeyRef = useRef<string>('');
  const liveBedActiveRef = useRef(false);
  const [audioMutedNotice, setAudioMutedNotice] = useState(false);
  const [exportScenesOverride, setExportScenesOverride] = useState<MovieScene[] | null>(null);
  const externalFileInputRef = useRef<HTMLInputElement | null>(null);
  const [externalAvatarFile, setExternalAvatarFile] = useState<File | null>(null);
  const [externalAvatarLibrary, setExternalAvatarLibrary] = useState<File[]>([]);
  const [externalAvatarInfo, setExternalAvatarInfo] = useState<ExternalAvatarInfo | null>(null);
  const [externalAvatarFlip, setExternalAvatarFlip] = useState(false);
  const [externalAvatarClip, setExternalAvatarClip] = useState<string>(AUTO_CLIP_MODE);
  const [externalAvatarLoading, setExternalAvatarLoading] = useState(false);
  const [exportingAvatarGlb, setExportingAvatarGlb] = useState(false);
  const [exportingAvatarZip, setExportingAvatarZip] = useState(false);
  const [loadingFreeAvatarId, setLoadingFreeAvatarId] = useState<string | null>(null);

  // Hydrate saved imported .fbx / .glb / .vrm avatars from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadAllAvatarFilesFromDb()
      .then((savedFiles) => {
        if (!active || savedFiles.length === 0) return;
        setExternalAvatarLibrary((prev) => {
          const next = [...prev];
          for (const file of savedFiles) {
            if (!next.some((f) => f.name.toLowerCase() === file.name.toLowerCase())) {
              next.push(file);
            }
          }
          return next;
        });
      })
      .catch(() => {
        // Ignore IndexedDB unavailability
      });
    return () => {
      active = false;
    };
  }, []);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioEnergy, setAudioEnergy] = useState(0);
  const [synthesizing, setSynthesizing] = useState(false);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [optimizingTags, setOptimizingTags] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [topicPrompt, setTopicPrompt] = useState('');

  // Studio Undo / Redo keyboard shortcuts (skip focused inputs so native text undo stays intact)
  useEffect(() => {
    if (!onUndo && !onRedo) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (canUndo && onUndo) {
          e.preventDefault();
          onUndo();
          onNotify('Undid last Studio change', 'info');
        }
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (canRedo && onRedo) {
          e.preventDefault();
          onRedo();
          onNotify('Redid Studio change', 'info');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUndo, canRedo, onUndo, onRedo, onNotify]);
  const [tagDraft, setTagDraft] = useState('');
  const [copiedTags, setCopiedTags] = useState(false);
  const [rationale, setRationale] = useState('');
  const [synthTrackCache, setSynthTrackCache] = useState<Record<string, string>>({});
  const synthCacheRef = useRef<Record<string, string>>({});
  const [synthesizingMusic, setSynthesizingMusic] = useState(false);
  const [customUploadUrl, setCustomUploadUrl] = useState<string | null>(null);
  const customUploadUrlRef = useRef<string | null>(null);
  const lastSoundtrackUrlRef = useRef<string | null>(soundtrackUrl);
  const [autoMovieAudio, setAutoMovieAudio] = useState(true);
  const [autoShuffleOffset, setAutoShuffleOffset] = useState(0);
  const [previewingTrackId, setPreviewingTrackId] = useState<AudioMixTrackId | null>(null);
  const previewTrackAudioRef = useRef<HTMLAudioElement | null>(null);

  const language: ContentLanguage = activeReel.language || activeReel.avatar.language || 'hi-IN';
  const langMeta = getLanguageMeta(language);
  const deliveryMode: DeliveryMode = activeReel.deliveryMode || 'talk';
  const naturalVoiceEnabled = activeReel.avatar.naturalVoice !== false;
  const rawMovieScenes = activeReel.movieScenes || [];
  const effectiveScript = useMemo(
    () => ensureMandatoryOutro(activeReel.script),
    [activeReel.script]
  );
  const movieScenes = useMemo(
    () =>
      ensureMandatoryOutroScenes(rawMovieScenes, {
        characterId: activeReel.avatar.id,
        voice: activeReel.avatar.voice,
        stage: activeReel.avatar.stage,
      }),
    [rawMovieScenes, activeReel.avatar.id, activeReel.avatar.voice, activeReel.avatar.stage]
  );
  const playbackMovieScenes = exportScenesOverride ?? movieScenes;
  const cinematicFx: CinematicFxConfig = activeReel.cinematicFx || DEFAULT_CINEMATIC_FX;
  const studioLighting: StudioLightingConfig = activeReel.studioLighting || DEFAULT_STUDIO_LIGHTING;
  const isMovieActive = movieModeEnabled && playbackMovieScenes.length > 0;
  const audioMix: AudioMixConfig = useMemo(
    () => ({ ...DEFAULT_AUDIO_MIX, ...(activeReel.audioMix || {}) }),
    [activeReel.audioMix]
  );
  const autoModeEnabled = useMemo(() => {
    if (audioMix.mode === 'auto') return true;
    if (audioMix.mode === 'manual') return false;
    return autoMovieAudio && audioMix.trackId === 'none';
  }, [audioMix.mode, audioMix.trackId, autoMovieAudio]);

  // Clean up generated object URLs, pitch shifter, and live fallback audio on unmount
  useEffect(() => {
    return () => {
      clearTtsAdvanceTimer();
      cancelSpeechSynthesis();
      stopLiveAmbientBed();
      liveBedActiveRef.current = false;
      previewTrackAudioRef.current?.pause();
      previewTrackAudioRef.current = null;
      analyserRef.current?.pitchShifter.dispose();
      Object.values(synthCacheRef.current).forEach((u) => URL.revokeObjectURL(u));
      wavBlobCacheRef.current.forEach((u) => URL.revokeObjectURL(u));
      wavBlobCacheRef.current.clear();
      if (customUploadUrlRef.current) URL.revokeObjectURL(customUploadUrlRef.current);
    };
  }, []);

  // Keep selected voice-tone target synced when active reel changes
  useEffect(() => {
    setSelectedToneCharacterId(activeReel.avatar.id);
  }, [activeReel.id, activeReel.avatar.id]);

  // Automatically select newly attached tracks coming from Free Media Lab
  useEffect(() => {
    if (soundtrackUrl && soundtrackUrl !== lastSoundtrackUrlRef.current) {
      lastSoundtrackUrlRef.current = soundtrackUrl;
      onUpdateReel({
        ...activeReel,
        audioMix: {
          ...audioMix,
          mode: 'manual',
          trackId: 'custom',
          customLabel: soundtrackLabel || 'Free Media Lab Track',
          muted: false,
        },
      });
    } else if (!soundtrackUrl) {
      lastSoundtrackUrlRef.current = null;
    }
  }, [soundtrackUrl, soundtrackLabel]);

  const autoSelectedMoodId = useMemo<SoundtrackMoodId | null>(() => {
    if (!autoModeEnabled) return null;
    const baseMood = pickSoundtrackMoodForMovie(
      movieScenes.length > 0
        ? movieScenes
        : [{ mood: 'confident', title: activeReel.title, dialogue: effectiveScript }],
      `${activeReel.niche} ${activeReel.title} ${activeReel.hook}`
    );
    if (autoShuffleOffset === 0) return baseMood;
    const baseIdx = Math.max(0, SOUNDTRACK_MOODS.findIndex((m) => m.id === baseMood));
    return SOUNDTRACK_MOODS[(baseIdx + autoShuffleOffset) % SOUNDTRACK_MOODS.length].id;
  }, [autoModeEnabled, movieScenes, activeReel.niche, activeReel.title, activeReel.hook, effectiveScript, autoShuffleOffset]);

  const activeTrackIdForPlayback: AudioMixTrackId | null = useMemo(() => {
    if (autoModeEnabled) return autoSelectedMoodId;
    if (audioMix.trackId === 'none') return null;
    return audioMix.trackId;
  }, [autoModeEnabled, autoSelectedMoodId, audioMix.trackId]);

  const effectiveBgMusicUrl = useMemo(() => {
    if (!activeTrackIdForPlayback) return null;
    if (activeTrackIdForPlayback === 'custom') return customUploadUrl || soundtrackUrl || null;
    if (activeTrackIdForPlayback.startsWith('amb_')) {
      return synthTrackCache[activeTrackIdForPlayback] || null;
    }
    const preset = SOUNDTRACK_MOODS.find((m) => m.id === activeTrackIdForPlayback);
    if (!preset) return null;
    const bpm = autoModeEnabled ? preset.defaultBpm : (audioMix.bpmOverride ?? preset.defaultBpm);
    return synthTrackCache[`${preset.id}_${bpm}`] || null;
  }, [activeTrackIdForPlayback, autoModeEnabled, audioMix.bpmOverride, customUploadUrl, soundtrackUrl, synthTrackCache]);

  // Auto-render preset, ambient bed, or mood-matched reel/movie soundtrack seamlessly in the background
  useEffect(() => {
    if (!activeTrackIdForPlayback || activeTrackIdForPlayback === 'custom') return;
    let cancelled = false;
    if (activeTrackIdForPlayback.startsWith('amb_')) {
      const key = activeTrackIdForPlayback;
      if (synthCacheRef.current[key]) return;
      setSynthesizingMusic(true);
      renderLibraryAudioWav(key, 24)
        .then((rendered) => {
          if (cancelled) {
            URL.revokeObjectURL(rendered.url);
            return;
          }
          synthCacheRef.current[key] = rendered.url;
          setSynthTrackCache((prev) => ({ ...prev, [key]: rendered.url }));
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSynthesizingMusic(false);
        });
      return () => {
        cancelled = true;
      };
    }
    const preset = SOUNDTRACK_MOODS.find((m) => m.id === activeTrackIdForPlayback);
    if (!preset) return;
    const bpm = Math.max(
      64,
      Math.min(
        148,
        Math.round(autoModeEnabled ? preset.defaultBpm : (audioMix.bpmOverride ?? preset.defaultBpm))
      )
    );
    const key = `${preset.id}_${bpm}`;
    if (synthCacheRef.current[key]) return;
    setSynthesizingMusic(true);
    renderProceduralSoundtrack({ mood: preset.id, durationSec: 24, bpm, intensity: 0.72 })
      .then((rendered) => {
        if (cancelled) {
          URL.revokeObjectURL(rendered.url);
          return;
        }
        synthCacheRef.current[key] = rendered.url;
        setSynthTrackCache((prev) => ({ ...prev, [key]: rendered.url }));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSynthesizingMusic(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTrackIdForPlayback, autoModeEnabled, audioMix.bpmOverride]);

  const baseDurationSec = useMemo(
    () => Math.max(activeReel.durationSec || 0, estimateScriptDurationSec(effectiveScript, language) || 12),
    [activeReel.durationSec, effectiveScript, language]
  );

  const durationSec = useMemo(
    () => (isMovieActive ? Math.max(1, getTotalMovieDuration(playbackMovieScenes)) : baseDurationSec),
    [isMovieActive, playbackMovieScenes, baseDurationSec]
  );

  const activeMovieInfo = useMemo(
    () => (isMovieActive ? getActiveMovieScene(playbackMovieScenes, currentTime) : null),
    [isMovieActive, playbackMovieScenes, currentTime]
  );

  // Helper to immediately launch audio/TTS for a specific movie scene (zero React round-trip delay)
  const playSceneAudioImmediate = (sc: MovieScene, seekSec = 0) => {
    const tone =
      activeAvatarRef.current.naturalVoice !== false
        ? { ...DEFAULT_VOICE_TONE }
        : resolveCharacterVoiceTone(activeAvatarRef.current, sc.characterId);
    const muted = Boolean(audioMix.muted);
    const voiceVol = Math.max(0, Math.min(1, muted ? 0 : audioMix.voiceVolume));

    if (sc.audioBase64 && audioRef.current) {
      cancelSpeechSynthesis();
      const el = audioRef.current;
      el.muted = muted;
      el.volume = voiceVol;
      (el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
      (el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
      el.playbackRate = tone.speed;
      analyserRef.current?.pitchShifter.setPitch(tone.pitch);

      const blobUrl = getOrCreateWavBlobUrl(sc.audioBase64);
      if (lastAudioSrcKeyRef.current !== sc.audioBase64 || el.src !== blobUrl) {
        lastAudioSrcKeyRef.current = sc.audioBase64;
        pendingSeekSecRef.current = seekSec > 0.04 ? seekSec : null;
        el.src = blobUrl;
        el.load();
      } else {
        try {
          el.currentTime = seekSec;
        } catch {
          pendingSeekSecRef.current = seekSec;
        }
      }

      lastSpokenSceneRef.current = sc.id;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            ensureAudioAnalyser().catch(() => {});
          })
          .catch(() => {
            // AbortError or autoplay block — keep visual playback flowing smoothly
          });
      }
      return;
    }

    audioRef.current?.pause();
    lastAudioSrcKeyRef.current = '';
    if ('speechSynthesis' in window && sc.dialogue.trim() && !muted) {
      cancelSpeechSynthesis();
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
      const utter = new SpeechSynthesisUtterance(sc.dialogue);
      utter.lang = langMeta.ttsLang;
      const voices = window.speechSynthesis.getVoices();
      const preferred = findPreferredSpeechVoice(voices, language);
      if (preferred) utter.voice = preferred;
      const baseRate = deliveryMode === 'song' ? 1.0 : langMeta.speechRate;
      utter.rate = Math.max(0.5, Math.min(2.0, baseRate * tone.speed));
      utter.pitch = Math.max(0.5, Math.min(2.0, tone.pitch));
      lastSpokenSceneRef.current = sc.id;
      attachTtsSyncCallbacks(utter, sc.id);
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        utterSceneIdRef.current = null;
      }
    } else {
      lastSpokenSceneRef.current = sc.id;
    }
  };

  // Keep live scene-advance handler current so audio/TTS end jumps straight to the next scene with zero pause
  advanceSceneHandlerRef.current = (finishedSceneId?: string) => {
    if (!isPlaying || exporting || !isMovieActive || !activeMovieInfo) return;
    if (finishedSceneId && activeMovieInfo.scene.id !== finishedSceneId) return;
    const nowMs = performance.now();
    // Guard against double-advance from near-simultaneous timeupdate + ended events
    if (nowMs - lastAdvanceAtMsRef.current < 120) return;
    lastAdvanceAtMsRef.current = nowMs;

    const nextIdx = activeMovieInfo.index + 1;
    if (nextIdx >= playbackMovieScenes.length) {
      setIsPlaying(false);
      lastSpokenSceneRef.current = null;
      audioRef.current?.pause();
      bgMusicRef.current?.pause();
      if (liveBedActiveRef.current) {
        stopLiveAmbientBed();
        liveBedActiveRef.current = false;
      }
      cancelSpeechSynthesis();
      setCurrentTime(0);
      return;
    }
    const nextScene = playbackMovieScenes[nextIdx];
    const nextStartSec = activeMovieInfo.endSec;
    activeSceneStartRef.current = nextStartSec;
    activeSceneEndRef.current = nextStartSec + Math.max(0.5, nextScene.durationSec);
    wallClockAnchorRef.current = {
      startedAtMs: nowMs,
      startTimeSec: nextStartSec,
    };
    // Start next scene audio immediately before React re-renders so cuts sound like ONE clip
    playSceneAudioImmediate(nextScene, 0);
    setCurrentTime(nextStartSec);
  };

  const effectiveAvatar: AvatarConfig = useMemo(() => {
    const previewCamPatch = rigDrawerOpen && drawerPreviewCamera ? { camera: drawerPreviewCamera } : {};
    if (rigDrawerOpen && drawerSoloPreview) {
      return resolveCharacterAvatarConfig(
        drawerCharacterId,
        activeReel.avatar,
        activeReel.characterOverrides,
        {
          stage: activeMovieInfo?.scene.stage || activeReel.avatar.stage,
          camera: drawerPreviewCamera || activeMovieInfo?.scene.camera || activeReel.avatar.camera,
          language,
        }
      );
    }
    if (!activeMovieInfo) {
      return resolveCharacterAvatarConfig(
        activeReel.avatar.id,
        activeReel.avatar,
        activeReel.characterOverrides,
        previewCamPatch
      );
    }
    const sc = activeMovieInfo.scene;
    return resolveCharacterAvatarConfig(
      sc.characterId,
      activeReel.avatar,
      activeReel.characterOverrides,
      {
        stage: sc.stage,
        camera: drawerPreviewCamera || sc.camera,
        voice: sc.voice,
        language,
      }
    );
  }, [
    activeMovieInfo,
    activeReel.avatar,
    activeReel.characterOverrides,
    language,
    rigDrawerOpen,
    drawerSoloPreview,
    drawerCharacterId,
    drawerPreviewCamera,
  ]);

  const activeAudioBase64 = activeMovieInfo
    ? activeMovieInfo.scene.audioBase64
    : activeReel.audioBase64;

  const cues = useMemo(
    () => buildCaptionCues(effectiveScript, baseDurationSec),
    [effectiveScript, baseDurationSec]
  );

  const activeMovieCues = useMemo(
    () =>
      activeMovieInfo
        ? buildCaptionCues(activeMovieInfo.scene.dialogue, activeMovieInfo.scene.durationSec)
        : [],
    [activeMovieInfo]
  );

  const activeCueMeta = useMemo(() => {
    if (activeMovieInfo) {
      const found = activeMovieCues.find(
        (c) => activeMovieInfo.localTimeSec >= c.startSec && activeMovieInfo.localTimeSec < c.endSec
      );
      const fallback = activeMovieCues[activeMovieCues.length - 1];
      if (found) {
        return {
          text: found.text,
          startSec: found.startSec,
          endSec: found.endSec,
          timeSec: activeMovieInfo.localTimeSec,
        };
      }
      return {
        text: fallback?.text || activeMovieInfo.scene.dialogue,
        startSec: fallback?.startSec ?? 0,
        endSec: fallback?.endSec ?? Math.max(1, activeMovieInfo.scene.durationSec),
        timeSec: activeMovieInfo.localTimeSec,
      };
    }

    const found = cues.find((c) => currentTime >= c.startSec && currentTime < c.endSec);
    if (found) {
      return {
        text: found.text,
        startSec: found.startSec,
        endSec: found.endSec,
        timeSec: currentTime,
      };
    }
    if (currentTime === 0 && cues.length > 0) {
      return {
        text: cues[0].text,
        startSec: cues[0].startSec,
        endSec: cues[0].endSec,
        timeSec: 0,
      };
    }
    const last = cues[cues.length - 1];
    return {
      text: currentTime === 0 ? activeReel.hook : last?.text || '',
      startSec: last?.startSec ?? 0,
      endSec: last?.endSec ?? Math.max(1, baseDurationSec),
      timeSec: currentTime,
    };
  }, [activeMovieInfo, activeMovieCues, cues, currentTime, activeReel.hook, baseDurationSec]);

  const activeCue = activeCueMeta.text;

  const tagScore = useMemo(
    () => scoreTagsForReach(activeReel.tags, activeReel.title, activeReel.hook),
    [activeReel.tags, activeReel.title, activeReel.hook]
  );

  // Keep scene boundary & audio refs aligned for glitch-free Movie Mode A/V sync
  activeSceneStartRef.current = activeMovieInfo ? activeMovieInfo.startSec : 0;
  activeSceneEndRef.current = activeMovieInfo ? activeMovieInfo.endSec : durationSec;
  activeAudioBase64Ref.current = activeAudioBase64;

  // Lookahead-preload the NEXT scene's audio Blob URL so scene cuts trigger instantly with zero buffer delay
  useEffect(() => {
    if (!isMovieActive) return;
    const nextIdx = activeMovieInfo ? activeMovieInfo.index + 1 : 0;
    const nextScene = playbackMovieScenes[nextIdx];
    const nextB64 = nextScene?.audioBase64;
    if (!nextB64 || !preloadAudioRef.current) return;
    const url = getOrCreateWavBlobUrl(nextB64);
    if (preloadAudioRef.current.src !== url) {
      preloadAudioRef.current.src = url;
      preloadAudioRef.current.load();
    }
  }, [isMovieActive, activeMovieInfo?.index, playbackMovieScenes]);

  // Pre-warm all movie scene WAV Blob URLs when the storyboard updates
  useEffect(() => {
    if (!isMovieActive) return;
    for (const sc of playbackMovieScenes) {
      if (sc.audioBase64) getOrCreateWavBlobUrl(sc.audioBase64);
    }
  }, [isMovieActive, playbackMovieScenes]);

  // Auto-speak / play per-scene audio when crossing scene boundaries in Movie Mode
  useEffect(() => {
    if (!isPlaying || exporting || !activeMovieInfo) {
      if (!isPlaying) lastSpokenSceneRef.current = null;
      return;
    }
    const sc = activeMovieInfo.scene;
    if (lastSpokenSceneRef.current === sc.id) return;
    wallClockAnchorRef.current = {
      startedAtMs: performance.now(),
      startTimeSec: activeMovieInfo.startSec + Math.max(0, activeMovieInfo.localTimeSec),
    };
    playSceneAudioImmediate(sc, Math.max(0, activeMovieInfo.localTimeSec));
  }, [
    isPlaying,
    exporting,
    activeMovieInfo?.scene.id,
    language,
    deliveryMode,
    audioMix.muted,
    audioMix.voiceVolume,
  ]);

  // Sync background instrumental bed playback, looping, fades, and voiceover auto-ducking
  // with an instant Web Audio ambient pad fallback if the WAV track is still rendering or blocked.
  useEffect(() => {
    const el = bgMusicRef.current;
    const hasAutoTrack = Boolean(autoModeEnabled && autoSelectedMoodId);
    const wantsMusic = Boolean(
      isPlaying && !exporting && !audioMix.muted && (activeTrackIdForPlayback || hasAutoTrack)
    );

    if (!wantsMusic) {
      el?.pause();
      if (liveBedActiveRef.current) {
        stopLiveAmbientBed();
        liveBedActiveRef.current = false;
      }
      return;
    }

    const ttsSpeaking =
      typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking;
    const isVoiceActive = Boolean(
      (activeAudioBase64 && audioRef.current && !audioRef.current.paused) || ttsSpeaking
    );
    const effectiveMix: AudioMixConfig = hasAutoTrack
      ? {
          ...audioMix,
          trackId: autoSelectedMoodId || 'inspiring_doc',
          musicVolume: Math.min(0.28, audioMix.musicVolume || 0.24),
          autoDuck: true,
        }
      : audioMix;
    const targetVol = computeMusicGainAtTime(effectiveMix, currentTime, durationSec, isVoiceActive);

    if (el && effectiveBgMusicUrl) {
      el.muted = false;
      el.volume = Math.max(0, Math.min(1, targetVol));
      if (el.paused) {
        const loopDur = Number.isFinite(el.duration) && el.duration > 0.2 ? el.duration : 24;
        try {
          if (el.readyState >= 1) {
            el.currentTime = currentTime % loopDur;
          }
        } catch {
          // Wait until audio metadata is loaded
        }
        el.play()
          .then(() => {
            if (liveBedActiveRef.current) {
              stopLiveAmbientBed();
              liveBedActiveRef.current = false;
            }
          })
          .catch(() => {
            // Browser blocked <audio>.play(); keep Web Audio ambient bed audible
            if (!liveBedActiveRef.current) {
              startLiveAmbientBed(activeMovieInfo?.scene.mood || 'confident', Math.max(0.05, targetVol * 0.45));
              liveBedActiveRef.current = true;
            }
          });
      } else if (liveBedActiveRef.current) {
        stopLiveAmbientBed();
        liveBedActiveRef.current = false;
      }
    } else if (!liveBedActiveRef.current) {
      // WAV soundtrack is still rendering — play live procedural chord pad right away
      startLiveAmbientBed(activeMovieInfo?.scene.mood || 'confident', Math.max(0.05, targetVol * 0.45));
      liveBedActiveRef.current = true;
    }
  }, [
    isPlaying,
    exporting,
    effectiveBgMusicUrl,
    audioMix,
    autoModeEnabled,
    autoSelectedMoodId,
    activeTrackIdForPlayback,
    currentTime,
    durationSec,
    activeAudioBase64,
    activeMovieInfo?.scene.mood,
  ]);

  const activeSpeakingCharacterId: AvatarId = activeMovieInfo
    ? activeMovieInfo.scene.characterId
    : activeReel.avatar.id;
  const activePlaybackVoiceTone = useMemo(() => {
    if (naturalVoiceEnabled) return { ...DEFAULT_VOICE_TONE };
    return resolveCharacterVoiceTone(activeReel.avatar, activeSpeakingCharacterId);
  }, [naturalVoiceEnabled, activeReel.avatar, activeSpeakingCharacterId]);
  const selectedToneProfile = useMemo(
    () =>
      naturalVoiceEnabled
        ? { ...DEFAULT_VOICE_TONE }
        : resolveCharacterVoiceTone(activeReel.avatar, selectedToneCharacterId),
    [naturalVoiceEnabled, activeReel.avatar, selectedToneCharacterId]
  );

  // Keep voiceover element volume, mute, pitch-preserving speed & real-time pitch shifter synchronized
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.muted = Boolean(audioMix.muted);
      el.volume = Math.max(0, Math.min(1, audioMix.muted ? 0 : audioMix.voiceVolume));
      (el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
      (el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
      el.playbackRate = activePlaybackVoiceTone.speed;
    }
    analyserRef.current?.pitchShifter.setPitch(activePlaybackVoiceTone.pitch);
    if (!audioMix.muted) setAudioMutedNotice(false);
  }, [audioMix.voiceVolume, audioMix.muted, activeAudioBase64, activePlaybackVoiceTone]);

  const updateCharacterVoiceTone = (characterId: AvatarId, patch: Partial<VoiceToneSettings>) => {
    const current = resolveCharacterVoiceTone(activeReel.avatar, characterId);
    const next: VoiceToneSettings = {
      pitch: clampVoicePitch(patch.pitch ?? current.pitch),
      speed: clampVoiceSpeed(patch.speed ?? current.speed),
    };
    const nextMap: Partial<Record<AvatarId, VoiceToneSettings>> = {
      ...(activeReel.avatar.characterVoiceTones || {}),
      [characterId]: next,
    };
    const isNatural = isNaturalVoiceTone(next);
    updateAvatar({
      naturalVoice: isNatural ? activeReel.avatar.naturalVoice : false,
      characterVoiceTones: nextMap,
      ...(characterId === activeReel.avatar.id
        ? { voicePitch: next.pitch, voiceSpeed: next.speed }
        : {}),
    });
  };

  const handleSetNaturalVoice = (enabled: boolean) => {
    if (enabled) {
      const nextMap: Partial<Record<AvatarId, VoiceToneSettings>> = {
        ...(activeReel.avatar.characterVoiceTones || {}),
        [selectedToneCharacterId]: { ...DEFAULT_VOICE_TONE },
      };
      updateAvatar({
        naturalVoice: true,
        voicePitch: 1.0,
        voiceSpeed: 1.0,
        characterVoiceTones: nextMap,
      });
      onNotify('Natural voice tone locked (1.0× natural pitch & speed).', 'success');
    } else {
      updateAvatar({ naturalVoice: false });
      onNotify('Custom pitch & speed unlocked for this reel.', 'info');
    }
  };

  const handlePreviewVoiceTone = (characterId: AvatarId) => {
    if (!('speechSynthesis' in window)) {
      onNotify('Voice preview is not supported in this browser.', 'error');
      return;
    }
    unlockLiveSfxAudio();
    const preset = AVATAR_PRESETS.find((p) => p.id === characterId);
    const tone = naturalVoiceEnabled
      ? { ...DEFAULT_VOICE_TONE }
      : resolveCharacterVoiceTone(activeReel.avatar, characterId);
    const charName = preset?.name || 'Character';
    const sampleText = langMeta.sampleLine(charName);
    cancelSpeechSynthesis();
    try {
      window.speechSynthesis.resume();
    } catch {
      // Ignore
    }
    const utter = new SpeechSynthesisUtterance(sampleText);
    utter.lang = langMeta.ttsLang;
    const voices = window.speechSynthesis.getVoices();
    const preferred = findPreferredSpeechVoice(voices, language);
    if (preferred) utter.voice = preferred;
    const baseRate = deliveryMode === 'song' ? 1.0 : langMeta.speechRate;
    utter.rate = Math.max(0.5, Math.min(2.0, baseRate * tone.speed));
    utter.pitch = Math.max(0.5, Math.min(2.0, tone.pitch));
    window.speechSynthesis.speak(utter);
  };

  const updateAudioMix = (patch: Partial<AudioMixConfig>) => {
    onUpdateReel({
      ...activeReel,
      audioMix: { ...audioMix, ...patch },
    });
  };

  const ensureSynthTrack = async (moodId: SoundtrackMoodId, bpmOverride?: number) => {
    const preset = SOUNDTRACK_MOODS.find((m) => m.id === moodId);
    if (!preset) return;
    const bpm = Math.max(64, Math.min(148, Math.round(bpmOverride ?? preset.defaultBpm)));
    const key = `${moodId}_${bpm}`;
    if (synthCacheRef.current[key]) {
      return synthCacheRef.current[key];
    }
    setSynthesizingMusic(true);
    try {
      const rendered = await renderProceduralSoundtrack({
        mood: moodId,
        durationSec: 24,
        bpm,
        intensity: 0.72,
      });
      synthCacheRef.current[key] = rendered.url;
      setSynthTrackCache((prev) => ({ ...prev, [key]: rendered.url }));
      onNotify(`Ready: ${preset.label} (${bpm} BPM) mixed into 3D Studio timeline.`, 'success');
      return rendered.url;
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not render instrumental track.', 'error');
      return null;
    } finally {
      setSynthesizingMusic(false);
    }
  };

  const ensureAmbientTrack = async (ambientId: string) => {
    if (synthCacheRef.current[ambientId]) return synthCacheRef.current[ambientId];
    const item = AUDIO_LIBRARY_ITEMS.find((entry) => entry.id === ambientId);
    if (!item) return null;
    setSynthesizingMusic(true);
    try {
      const rendered = await renderLibraryAudioWav(ambientId, 24);
      synthCacheRef.current[ambientId] = rendered.url;
      setSynthTrackCache((prev) => ({ ...prev, [ambientId]: rendered.url }));
      onNotify(`Ready: ${item.title} added to your reel timeline.`, 'success');
      return rendered.url;
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not render ambient track.', 'error');
      return null;
    } finally {
      setSynthesizingMusic(false);
    }
  };

  const handleChangeMusicMode = (mode: AudioMixMode) => {
    if (mode === 'auto') {
      setAutoMovieAudio(true);
      updateAudioMix({ mode: 'auto', muted: false });
      onNotify('Automatic background music enabled — matched to your reel.', 'info');
    } else {
      const nextTrack =
        audioMix.trackId === 'none'
          ? (autoSelectedMoodId || 'inspiring_doc')
          : audioMix.trackId;
      updateAudioMix({ mode: 'manual', trackId: nextTrack, muted: false });
      if (nextTrack.startsWith('amb_')) {
        void ensureAmbientTrack(nextTrack);
      } else if (nextTrack !== 'custom') {
        const preset = SOUNDTRACK_MOODS.find((m) => m.id === nextTrack);
        if (preset) void ensureSynthTrack(preset.id, audioMix.bpmOverride ?? preset.defaultBpm);
      }
    }
  };

  const handleShuffleAutoTrack = () => {
    setAutoShuffleOffset((prev) => (prev + 1) % SOUNDTRACK_MOODS.length);
  };

  const handlePreviewMixTrack = async (trackId: AudioMixTrackId) => {
    if (previewingTrackId === trackId) {
      previewTrackAudioRef.current?.pause();
      previewTrackAudioRef.current = null;
      setPreviewingTrackId(null);
      return;
    }
    previewTrackAudioRef.current?.pause();
    previewTrackAudioRef.current = null;
    let url: string | null = null;
    if (trackId.startsWith('amb_')) {
      url = (await ensureAmbientTrack(trackId)) ?? null;
    } else if (trackId !== 'none' && trackId !== 'custom') {
      const preset = SOUNDTRACK_MOODS.find((m) => m.id === trackId);
      if (preset) {
        url = (await ensureSynthTrack(preset.id, preset.defaultBpm)) ?? null;
      }
    }
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = Math.max(0.25, Math.min(0.65, audioMix.musicVolume || 0.35));
    audio.onended = () => {
      setPreviewingTrackId(null);
      previewTrackAudioRef.current = null;
    };
    previewTrackAudioRef.current = audio;
    setPreviewingTrackId(trackId);
    audio.play().catch(() => {
      setPreviewingTrackId(null);
      previewTrackAudioRef.current = null;
    });
  };

  const handleSelectMixTrack = async (trackId: AudioMixTrackId) => {
    previewTrackAudioRef.current?.pause();
    previewTrackAudioRef.current = null;
    setPreviewingTrackId(null);
    if (trackId === 'none') {
      updateAudioMix({ mode: 'manual', trackId: 'none' });
      return;
    }
    if (trackId === 'custom') {
      updateAudioMix({
        mode: 'manual',
        trackId: 'custom',
        customLabel: audioMix.customLabel || soundtrackLabel || 'Custom Audio Track',
        muted: false,
      });
      return;
    }
    if (trackId.startsWith('amb_')) {
      updateAudioMix({ mode: 'manual', trackId, muted: false });
      await ensureAmbientTrack(trackId);
      return;
    }
    const preset = SOUNDTRACK_MOODS.find((m) => m.id === trackId);
    updateAudioMix({
      mode: 'manual',
      trackId,
      bpmOverride: preset?.defaultBpm,
      muted: false,
    });
    if (preset) {
      await ensureSynthTrack(preset.id, preset.defaultBpm);
    }
  };

  const handleUploadLocalMusic = (file: File) => {
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name)) {
      onNotify('Select a valid audio file (.mp3, .wav, .ogg, .m4a).', 'error');
      return;
    }
    if (customUploadUrlRef.current) {
      URL.revokeObjectURL(customUploadUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    customUploadUrlRef.current = url;
    setCustomUploadUrl(url);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 42);
    updateAudioMix({
      mode: 'manual',
      trackId: 'custom',
      customLabel: cleanName,
      muted: false,
    });
    onNotify(`Loaded "${cleanName}" into the 3D Studio audio timeline.`, 'success');
  };

  const handleApplyMixBpm = async () => {
    const preset = SOUNDTRACK_MOODS.find((m) => m.id === audioMix.trackId);
    if (!preset) return;
    await ensureSynthTrack(preset.id, audioMix.bpmOverride ?? preset.defaultBpm);
  };

  // Advance playback timer in true 1.0x continuous real-time clock across all scenes (zero restart stutter)
  useEffect(() => {
    if (!isPlaying || exporting) {
      setAudioEnergy(0);
      audioFormantRef.current = EMPTY_FORMANTS;
      liveLipClockRef.current.active = false;
      prevEnergyRef.current = 0;
      return;
    }

    wallClockAnchorRef.current = {
      startedAtMs: performance.now(),
      startTimeSec: currentTime,
    };

    let rafId = 0;
    let lastUiUpdate = performance.now();

    const loop = (now: number) => {
      const el = audioRef.current;
      const hasSceneAudio = Boolean(activeAudioBase64Ref.current);
      const audioPlaying = Boolean(
        el && !el.paused && !el.ended && el.readyState >= 2 && hasSceneAudio
      );

      // Update continuous sub-frame lip-sync clock every rAF (zero React re-renders!)
      const frameAnchor = wallClockAnchorRef.current;
      const frameWallTime = frameAnchor.startTimeSec + (now - frameAnchor.startedAtMs) / 1000;
      if (audioPlaying && el && el.currentTime > 0.005) {
        liveLipClockRef.current = {
          active: true,
          timeSec: el.currentTime,
        };
      } else {
        const localWall = isMovieActive
          ? Math.max(0, frameWallTime - activeSceneStartRef.current)
          : frameWallTime;
        liveLipClockRef.current = {
          active: true,
          timeSec: localWall,
        };
      }

      // Extract real-time phonetic formants every animation frame with zero React re-renders
      if (audioPlaying && analyserRef.current && analyserRef.current.ctx.state === 'running') {
        const { analyser, data } = analyserRef.current;
        const feats = extractAudioFormantFeatures(analyser, data, prevEnergyRef.current);
        prevEnergyRef.current = feats.energy;
        audioFormantRef.current = feats;
      } else if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        window.speechSynthesis.speaking
      ) {
        const ageSec = Math.max(0, (now - ttsPulseRef.current.updatedAtMs) / 1000);
        const decay = Math.exp(-ageSec * 5.2);
        const tp = ttsPulseRef.current;
        const energy = Math.max(0.14, tp.energy * decay + Math.abs(Math.sin(now * 0.014)) * 0.14);
        const onset = ageSec < 0.12 ? tp.onset * (1 - ageSec / 0.12) : 0;
        audioFormantRef.current = {
          energy,
          low: Math.min(1, tp.low * decay + energy * 0.18),
          f1: Math.min(1, tp.f1 * decay + energy * 0.22),
          f2Low: Math.min(1, tp.f2Low * decay + energy * 0.14),
          f2High: Math.min(1, tp.f2High * decay + energy * 0.14),
          sibilance: Math.min(1, tp.sibilance * decay),
          onset,
          active: true,
        };
      } else {
        audioFormantRef.current = EMPTY_FORMANTS;
      }

      // Lookahead seamless scene cut when WAV clip is within 55ms of ending (zero dead pause)
      if (
        isMovieActive &&
        audioPlaying &&
        el &&
        Number.isFinite(el.duration) &&
        el.duration > 0.35 &&
        el.currentTime >= el.duration - 0.055
      ) {
        advanceSceneHandlerRef.current();
      }

      const elapsedSinceUi = now - lastUiUpdate;
      if (elapsedSinceUi >= 45) {
        if (audioFormantRef.current.active) {
          setAudioEnergy(audioFormantRef.current.energy);
        }

        const anchor = wallClockAnchorRef.current;
        const wallTime = anchor.startTimeSec + (now - anchor.startedAtMs) / 1000;
        let nextTime: number;

        if (audioPlaying && el && el.currentTime > 0.01) {
          const audioTime = isMovieActive
            ? activeSceneStartRef.current + el.currentTime
            : el.currentTime;
          // Keep playback smoothly monotonic inside each scene while locked to real audio progress
          nextTime = Math.max(audioTime, Math.min(audioTime + 0.12, wallTime));
          wallClockAnchorRef.current = {
            startedAtMs: now,
            startTimeSec: nextTime,
          };
        } else {
          nextTime = wallTime;
        }

        if (nextTime >= durationSec) {
          setIsPlaying(false);
          lastSpokenSceneRef.current = null;
          audioRef.current?.pause();
          bgMusicRef.current?.pause();
          if (liveBedActiveRef.current) {
            stopLiveAmbientBed();
            liveBedActiveRef.current = false;
          }
          cancelSpeechSynthesis();
          setCurrentTime(0);
          return;
        }

        setCurrentTime(nextTime);
        lastUiUpdate = now;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, exporting, durationSec, isMovieActive]);

  const ensureAudioAnalyser = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (analyserRef.current) {
      if (analyserRef.current.ctx.state === 'suspended') {
        await analyserRef.current.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      // CRITICAL: Only route <audio> through createMediaElementSource if AudioContext is
      // actively running — otherwise a suspended AudioContext permanently mutes <audio>.
      if (ctx.state !== 'running') {
        ctx.close().catch(() => {});
        return;
      }
      const source = ctx.createMediaElementSource(el);
      const pitchShifter = createPitchShifterNode(ctx, activePlaybackVoiceTone.pitch);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.28;
      source.connect(pitchShifter.input);
      pitchShifter.output.connect(analyser);
      analyser.connect(ctx.destination);
      analyserRef.current = {
        ctx,
        analyser,
        pitchShifter,
        data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      };
    } catch {
      // Leave native <audio> playback untouched if Web Audio graph creation fails
    }
  };

  const handleTogglePlay = async () => {
    if (isPlaying) {
      setIsPlaying(false);
      lastSpokenSceneRef.current = null;
      audioRef.current?.pause();
      bgMusicRef.current?.pause();
      if (liveBedActiveRef.current) {
        stopLiveAmbientBed();
        liveBedActiveRef.current = false;
      }
      cancelSpeechSynthesis();
      return;
    }

    // Stop any library track preview so it doesn't overlap with reel playback
    previewTrackAudioRef.current?.pause();
    previewTrackAudioRef.current = null;
    setPreviewingTrackId(null);

    // Unlock Web Audio SFX + speech synthesis synchronously inside the user click gesture
    unlockLiveSfxAudio();
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
    }

    const startTime = currentTime >= durationSec - 0.5 ? 0 : currentTime;
    if (startTime !== currentTime) setCurrentTime(0);
    wallClockAnchorRef.current = { startedAtMs: performance.now(), startTimeSec: startTime };
    setAudioMutedNotice(Boolean(audioMix.muted));

    // Unlock & start background soundtrack directly inside the user gesture so browsers never block it
    const hasAutoTrack = Boolean(autoModeEnabled && autoSelectedMoodId);
    const wantsMusic = !audioMix.muted && (Boolean(activeTrackIdForPlayback) || hasAutoTrack);
    if (wantsMusic) {
      const bgEl = bgMusicRef.current;
      if (bgEl && effectiveBgMusicUrl) {
        bgEl.muted = false;
        const effectiveMix: AudioMixConfig = hasAutoTrack
          ? {
              ...audioMix,
              trackId: autoSelectedMoodId || 'inspiring_doc',
              musicVolume: Math.min(0.28, audioMix.musicVolume || 0.24),
              autoDuck: true,
            }
          : audioMix;
        bgEl.volume = Math.max(0, Math.min(1, computeMusicGainAtTime(effectiveMix, startTime, durationSec, false)));
        const loopDur = Number.isFinite(bgEl.duration) && bgEl.duration > 0.2 ? bgEl.duration : 24;
        try {
          if (bgEl.readyState >= 1) bgEl.currentTime = startTime % loopDur;
        } catch {
          // Wait for metadata
        }
        bgEl.play().catch(() => {
          if (!liveBedActiveRef.current) {
            startLiveAmbientBed(activeMovieInfo?.scene.mood || 'confident', 0.09);
            liveBedActiveRef.current = true;
          }
        });
      } else if (!liveBedActiveRef.current) {
        startLiveAmbientBed(activeMovieInfo?.scene.mood || 'confident', 0.09);
        liveBedActiveRef.current = true;
      }
    }

    // Start active voiceover directly inside the click gesture (always aligned to playbackMovieScenes)
    const startMovieInfo = isMovieActive ? getActiveMovieScene(playbackMovieScenes, startTime) : null;
    const startAudioBase64 = startMovieInfo ? startMovieInfo.scene.audioBase64 : activeReel.audioBase64;
    const startSeekSec = startMovieInfo ? Math.max(0, startMovieInfo.localTimeSec) : startTime;
    const startDialogue = startMovieInfo ? startMovieInfo.scene.dialogue : effectiveScript;

    if (startMovieInfo) {
      activeSceneStartRef.current = startMovieInfo.startSec;
      activeSceneEndRef.current = startMovieInfo.endSec;
      playSceneAudioImmediate(startMovieInfo.scene, startSeekSec);
    } else if (startAudioBase64 && audioRef.current) {
      const startTone = naturalVoiceEnabled
        ? { ...DEFAULT_VOICE_TONE }
        : resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id);
      const el = audioRef.current;
      el.muted = Boolean(audioMix.muted);
      el.volume = Math.max(0, Math.min(1, audioMix.muted ? 0 : audioMix.voiceVolume));
      (el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
      (el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
      el.playbackRate = startTone.speed;
      analyserRef.current?.pitchShifter.setPitch(startTone.pitch);
      const blobUrl = getOrCreateWavBlobUrl(startAudioBase64);
      if (lastAudioSrcKeyRef.current !== startAudioBase64 || el.src !== blobUrl) {
        lastAudioSrcKeyRef.current = startAudioBase64;
        pendingSeekSecRef.current = startSeekSec > 0.04 ? startSeekSec : null;
        el.src = blobUrl;
        el.load();
      } else {
        try {
          el.currentTime = startSeekSec;
        } catch {
          pendingSeekSecRef.current = startSeekSec;
        }
      }
      el.play()
        .then(() => {
          ensureAudioAnalyser().catch(() => {});
        })
        .catch(() => {
          // Proceed with visual playback if browser blocks audio
        });
    } else if ('speechSynthesis' in window && startDialogue.trim() && !audioMix.muted) {
      const startTone = naturalVoiceEnabled
        ? { ...DEFAULT_VOICE_TONE }
        : resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id);
      cancelSpeechSynthesis();
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
      const utter = new SpeechSynthesisUtterance(startDialogue);
      utter.lang = langMeta.ttsLang;
      const voices = window.speechSynthesis.getVoices();
      const preferred = findPreferredSpeechVoice(voices, language);
      if (preferred) utter.voice = preferred;
      const baseRate = deliveryMode === 'song' ? 1.0 : langMeta.speechRate;
      utter.rate = Math.max(0.5, Math.min(2.0, baseRate * startTone.speed));
      utter.pitch = Math.max(0.5, Math.min(2.0, startTone.pitch));
      attachTtsSyncCallbacks(utter);
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore
      }
    }

    setIsPlaying(true);
  };

  const handleResetPlayback = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    setAudioEnergy(0);
    lastSpokenSceneRef.current = null;
    pendingSeekSecRef.current = null;
    wallClockAnchorRef.current = { startedAtMs: performance.now(), startTimeSec: 0 };
    if (audioRef.current) {
      audioRef.current.pause();
      try {
        audioRef.current.currentTime = 0;
      } catch {
        // Ignore if not yet loaded
      }
    }
    if (bgMusicRef.current) {
      bgMusicRef.current.pause();
      try {
        bgMusicRef.current.currentTime = 0;
      } catch {
        // Ignore if not yet loaded
      }
    }
    if (liveBedActiveRef.current) {
      stopLiveAmbientBed();
      liveBedActiveRef.current = false;
    }
    cancelSpeechSynthesis();
  };

  const updateAvatar = (patch: Partial<AvatarConfig>) => {
    const nextAvatar = { ...activeReel.avatar, ...patch };
    const rigPatch = extractRigOverrideFromAvatar(patch);
    const hasRigPatch = Object.keys(rigPatch).length > 0;
    const nextOverrides = hasRigPatch
      ? {
          ...(activeReel.characterOverrides || {}),
          [nextAvatar.id]: {
            ...(activeReel.characterOverrides?.[nextAvatar.id] || {}),
            ...rigPatch,
          },
        }
      : activeReel.characterOverrides;
    onUpdateReel({
      ...activeReel,
      avatar: nextAvatar,
      ...(hasRigPatch ? { characterOverrides: nextOverrides } : {}),
    });
  };

  const openRigDrawer = (focusCharId?: AvatarId) => {
    const target = focusCharId || activeMovieInfo?.scene.characterId || activeReel.avatar.id;
    setDrawerCharacterId(target);
    setRigDrawerOpen(true);
  };

  const closeRigDrawer = () => {
    setRigDrawerOpen(false);
    setDrawerPreviewCamera(null);
    setDrawerSoloPreview(false);
  };

  const handleUpdateCharacterOverride = (characterId: AvatarId, patch: AvatarRigOverride) => {
    const nextOverrides = {
      ...(activeReel.characterOverrides || {}),
      [characterId]: {
        ...(activeReel.characterOverrides?.[characterId] || {}),
        ...patch,
      },
    };
    const nextAvatar =
      characterId === activeReel.avatar.id ? { ...activeReel.avatar, ...patch } : activeReel.avatar;
    onUpdateReel({
      ...activeReel,
      avatar: nextAvatar,
      characterOverrides: nextOverrides,
    });
  };

  const handleResetCharacterOverride = (characterId: AvatarId) => {
    const nextOverrides = { ...(activeReel.characterOverrides || {}) };
    delete nextOverrides[characterId];
    const preset = AVATAR_PRESETS.find((p) => p.id === characterId);
    const nextAvatar =
      characterId === activeReel.avatar.id && preset
        ? {
            ...preset.defaults,
            stage: activeReel.avatar.stage,
            camera: activeReel.avatar.camera,
            characterVoiceTones: activeReel.avatar.characterVoiceTones,
            voicePitch: activeReel.avatar.voicePitch,
            voiceSpeed: activeReel.avatar.voiceSpeed,
          }
        : activeReel.avatar;
    onUpdateReel({
      ...activeReel,
      avatar: nextAvatar,
      characterOverrides: nextOverrides,
    });
    if (preset) {
      onNotify(`Reset ${preset.name}'s outfit and facial rig to defaults.`, 'info');
    }
  };

  const handleApplyOutfitToAllCast = (sourceId: AvatarId) => {
    const src = resolveCharacterAvatarConfig(
      sourceId,
      activeReel.avatar,
      activeReel.characterOverrides
    );
    const outfitPatch: AvatarRigOverride = {
      primaryColor: src.primaryColor,
      accentColor: src.accentColor,
    };
    const nextOverrides: Partial<Record<AvatarId, AvatarRigOverride>> = {
      ...(activeReel.characterOverrides || {}),
    };
    for (const p of AVATAR_PRESETS) {
      nextOverrides[p.id] = { ...(nextOverrides[p.id] || {}), ...outfitPatch };
    }
    onUpdateReel({
      ...activeReel,
      avatar: { ...activeReel.avatar, ...outfitPatch },
      characterOverrides: nextOverrides,
    });
    onNotify('Applied outfit colors to all cast members across every scene.', 'success');
  };

  const handleApplyRigToAllCast = (sourceId: AvatarId) => {
    const src = resolveCharacterAvatarConfig(
      sourceId,
      activeReel.avatar,
      activeReel.characterOverrides
    );
    const rigPatch: AvatarRigOverride = {
      realismMode: src.realismMode,
      skinFinish: src.skinFinish,
      skinWarmth: src.skinWarmth,
      skinDetail: src.skinDetail,
      hairGloss: src.hairGloss,
      eyeSparkle: src.eyeSparkle,
      gestureIntensity: src.gestureIntensity,
    };
    const nextOverrides: Partial<Record<AvatarId, AvatarRigOverride>> = {
      ...(activeReel.characterOverrides || {}),
    };
    for (const p of AVATAR_PRESETS) {
      nextOverrides[p.id] = { ...(nextOverrides[p.id] || {}), ...rigPatch };
    }
    onUpdateReel({
      ...activeReel,
      avatar: { ...activeReel.avatar, ...rigPatch },
      characterOverrides: nextOverrides,
    });
    onNotify('Applied facial rig style & PBR finish to all cast members.', 'success');
  };

  const getAvatarSlug = () => {
    const raw = externalAvatarInfo?.fileName
      ? externalAvatarInfo.fileName.replace(/\.(glb|gltf|vrm|fbx)$/i, '')
      : activeReel.avatar.generatedBlueprint?.name || activeReel.avatar.id || 'zedcom-avatar';
    return raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'zedcom-avatar';
  };

  const handleImportExternalAvatarFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    const valid: File[] = [];
    let skippedUnsupported = 0;
    let skippedOversize = 0;

    for (const file of list) {
      if (!isSupportedExternalAvatarFile(file.name)) {
        skippedUnsupported += 1;
        continue;
      }
      if (file.size > 120 * 1024 * 1024) {
        skippedOversize += 1;
        continue;
      }
      valid.push(file);
    }

    if (skippedUnsupported > 0) {
      onNotify(
        'Only .fbx, .glb, .gltf, and .vrm 3D avatar files are supported.',
        valid.length > 0 ? 'info' : 'error'
      );
    }
    if (skippedOversize > 0) {
      onNotify(
        'Each 3D avatar file must be under 120 MB for smooth browser playback.',
        valid.length > 0 ? 'info' : 'error'
      );
    }
    if (valid.length === 0) return;

    setExternalAvatarLibrary((prev) => {
      const next = [...prev];
      for (const file of valid) {
        const existingIdx = next.findIndex(
          (item) => item.name.toLowerCase() === file.name.toLowerCase()
        );
        if (existingIdx >= 0) {
          next[existingIdx] = file;
        } else {
          next.push(file);
        }
        // Persist imported avatar file to IndexedDB so it stays available after reload
        void saveAvatarFileToDb(file);
      }
      return next;
    });

    const latest = valid[valid.length - 1];
    setExternalAvatarLoading(true);
    setExternalAvatarFlip(false);
    setExternalAvatarClip(AUTO_CLIP_MODE);
    setExternalAvatarFile(latest);

    if (valid.length > 1) {
      onNotify(`Saved ${valid.length} auto-animated 3D avatars to library. Loading ${latest.name}…`, 'info');
    }
  };

  const handleLoadFreeAvatar = async (preset: FreeAvatarPreset) => {
    if (loadingFreeAvatarId || externalAvatarLoading) return;
    const cached = externalAvatarLibrary.find(
      (item) => item.name.toLowerCase() === preset.fileName.toLowerCase()
    );
    if (cached) {
      setExternalAvatarLoading(true);
      setExternalAvatarFlip(false);
      setExternalAvatarFile(cached);
      onNotify(`Loaded ${preset.name} onto the 3D stage.`, 'success');
      return;
    }

    setLoadingFreeAvatarId(preset.id);
    try {
      const response = await fetch(preset.url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const mime = preset.fileName.toLowerCase().endsWith('.fbx')
        ? 'application/octet-stream'
        : 'model/gltf-binary';
      const file = new File([blob], preset.fileName, { type: mime });
      handleImportExternalAvatarFiles([file]);
      onNotify(`Imported ${preset.name} (${preset.sourceLabel}) and added it to your pack.`, 'success');
    } catch {
      onNotify(`Could not load ${preset.name}. Please try again.`, 'error');
    } finally {
      setLoadingFreeAvatarId(null);
    }
  };

  const handleRemoveExternalAvatarFromLibrary = (fileName: string) => {
    setExternalAvatarLibrary((prev) => prev.filter((item) => item.name !== fileName));
    void deleteAvatarFileFromDb(fileName);
    if (externalAvatarFile?.name === fileName) {
      setExternalAvatarFile(null);
      setExternalAvatarInfo(null);
      setExternalAvatarFlip(false);
      setExternalAvatarClip(AUTO_CLIP_MODE);
    }
  };

  const handleDownloadActiveAvatarGlb = async () => {
    if (!stageRef.current) {
      onNotify('3D stage is still loading. Try again in a moment.', 'error');
      return;
    }
    setExportingAvatarGlb(true);
    try {
      const blob = await stageRef.current.exportActiveAvatarGlb();
      const filename = `${getAvatarSlug()}.glb`;
      triggerBlobDownload(blob, filename);
      onNotify(`Exported 3D avatar as ${filename} (${formatFileSize(blob.size)}).`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not export active 3D avatar as .glb.';
      onNotify(msg, 'error');
    } finally {
      setExportingAvatarGlb(false);
    }
  };

  const handleDownloadAvatarPackZip = async () => {
    setExportingAvatarZip(true);
    try {
      const entries: ZipEntry[] = [];
      const manifest: Array<{ path: string; format: string; sizeBytes: number; note?: string }> = [];
      const usedNames = new Set<string>();

      for (const file of externalAvatarLibrary) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const safeName = file.name.replace(/[\\/]+/g, '_');
        usedNames.add(safeName.toLowerCase());
        const fmt = getExternalAvatarFormat(file.name) || 'bin';
        const archivePath = `models/${safeName}`;
        entries.push({
          name: archivePath,
          data: bytes,
          modified: new Date(file.lastModified || Date.now()),
        });
        manifest.push({
          path: archivePath,
          format: fmt,
          sizeBytes: bytes.byteLength,
          note: fmt === 'fbx' ? 'Imported FBX avatar' : `Imported ${fmt.toUpperCase()} avatar`,
        });
      }

      // Also include a fresh .glb export of the active avatar (built-in or converted from .fbx)
      // when there are no .glb files yet or when a built-in avatar is currently active.
      const hasAnyGlbInLibrary = externalAvatarLibrary.some(
        (f) => getExternalAvatarFormat(f.name) === 'glb'
      );
      if (stageRef.current && (!externalAvatarFile || !hasAnyGlbInLibrary)) {
        try {
          const glbBlob = await stageRef.current.exportActiveAvatarGlb();
          const glbBytes = new Uint8Array(await glbBlob.arrayBuffer());
          const baseSlug = getAvatarSlug();
          let glbName = `${baseSlug}.glb`;
          if (usedNames.has(glbName.toLowerCase())) {
            glbName = `${baseSlug}-exported.glb`;
          }
          const archivePath = `models/${glbName}`;
          entries.push({
            name: archivePath,
            data: glbBytes,
            modified: new Date(),
          });
          manifest.push({
            path: archivePath,
            format: 'glb',
            sizeBytes: glbBytes.byteLength,
            note: externalAvatarFile
              ? `GLB export of active ${externalAvatarInfo?.format.toUpperCase() || '3D'} avatar`
              : 'Exported active studio 3D avatar',
          });
        } catch (exportErr) {
          if (entries.length === 0) {
            throw exportErr;
          }
        }
      }

      if (entries.length === 0) {
        onNotify('No 3D avatar files available to package yet.', 'error');
        return;
      }

      entries.push({
        name: 'README.txt',
        data: buildAvatarPackReadme(manifest),
        modified: new Date(),
      });

      const zipBlob = buildZipBlob(entries);
      const zipName = `zedcom-3d-avatars-${getAvatarSlug()}.zip`;
      triggerBlobDownload(zipBlob, zipName);
      onNotify(
        `Downloaded ${zipName} with ${manifest.length} model file${manifest.length > 1 ? 's' : ''} (${formatFileSize(zipBlob.size)}).`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not build avatar .zip package.';
      onNotify(msg, 'error');
    } finally {
      setExportingAvatarZip(false);
    }
  };

  const handleMakePrimaryHost = (characterId: AvatarId) => {
    if (externalAvatarFile) {
      setExternalAvatarFile(null);
      setExternalAvatarInfo(null);
      setExternalAvatarFlip(false);
    }
    const preset = AVATAR_PRESETS.find((p) => p.id === characterId);
    if (!preset) return;
    const savedTone = resolveCharacterVoiceTone(activeReel.avatar, characterId);
    const resolved = resolveCharacterAvatarConfig(
      characterId,
      activeReel.avatar,
      activeReel.characterOverrides,
      { stage: activeReel.avatar.stage, camera: activeReel.avatar.camera }
    );
    onUpdateReel({
      ...activeReel,
      avatar: {
        ...resolved,
        characterVoiceTones: activeReel.avatar.characterVoiceTones,
        voicePitch: savedTone.pitch,
        voiceSpeed: savedTone.speed,
      },
    });
    onNotify(`${preset.name} is now the primary host.`, 'success');
  };

  const handleSetLeadAllScenes = (characterId: AvatarId) => {
    const preset = AVATAR_PRESETS.find((p) => p.id === characterId);
    if (!preset || movieScenes.length === 0) return;
    const nextScenes = movieScenes.map((sc) => ({
      ...sc,
      characterId,
      voice: preset.defaults.voice,
      ...(sc.secondaryCharacterId === characterId
        ? {
            secondaryCharacterId:
              AVATAR_PRESETS.find((p) => p.id !== characterId)?.id || 'kai',
          }
        : {}),
    }));
    onUpdateReel({ ...activeReel, movieScenes: nextScenes });
    onNotify(`${preset.name} assigned as lead in all ${nextScenes.length} scenes.`, 'success');
  };

  const handleApplyConvertedAvatar = (
    patch: Partial<AvatarConfig>,
    dnaLabel: string,
    source: 'ai_vision' | 'local_palette',
    applyToAllScenes = false
  ) => {
    if (externalAvatarFile) {
      setExternalAvatarFile(null);
      setExternalAvatarInfo(null);
      setExternalAvatarFlip(false);
    }

    const targetId = patch.id || activeReel.avatar.id;
    const uniqueLabel = makeUniqueAvatarLabel(
      patch.generatedBlueprint?.name || dnaLabel || 'Human 3D Avatar',
      savedCustomAvatars
    );
    const savedBlueprint = patch.generatedBlueprint
      ? {
          ...patch.generatedBlueprint,
          name: uniqueLabel,
          faceOverlayMode: 'sculpted_3d' as const,
        }
      : undefined;
    const savedPortrait = patch.portrait
      ? {
          ...patch.portrait,
          label: uniqueLabel,
          mode: 'sculpted_clone' as const,
        }
      : undefined;
    const enrichedPatch: Partial<AvatarConfig> = {
      ...patch,
      id: targetId,
      realismMode: 'human',
      facialHair: patch.facialHair ?? 'none',
      ...(savedBlueprint ? { generatedBlueprint: savedBlueprint } : {}),
      ...(savedPortrait ? { portrait: savedPortrait } : {}),
    };

    // Build a clean standalone AvatarConfig (never merge old avatar face/style traits)
    const mergedAvatar: AvatarConfig = {
      id: targetId,
      primaryColor: enrichedPatch.primaryColor || '#2563EB',
      accentColor: enrichedPatch.accentColor || '#E5484D',
      skinTone: enrichedPatch.skinTone || '#D4A582',
      hairColor: enrichedPatch.hairColor || '#2C221E',
      eyeColor: enrichedPatch.eyeColor || '#4A3423',
      facialHair: enrichedPatch.facialHair || 'none',
      realismMode: 'human',
      skinFinish: enrichedPatch.skinFinish || 'natural',
      skinWarmth: enrichedPatch.skinWarmth,
      skinDetail: enrichedPatch.skinDetail,
      hairGloss: enrichedPatch.hairGloss,
      eyeSparkle: enrichedPatch.eyeSparkle,
      gestureIntensity: enrichedPatch.gestureIntensity ?? 0.9,
      voice: enrichedPatch.voice || activeReel.avatar.voice,
      voiceStyle: enrichedPatch.voiceStyle || activeReel.avatar.voiceStyle,
      stage: activeReel.avatar.stage,
      camera: activeReel.avatar.camera,
      language: activeReel.avatar.language,
      characterVoiceTones: activeReel.avatar.characterVoiceTones,
      ...(savedBlueprint ? { generatedBlueprint: savedBlueprint } : {}),
      ...(savedPortrait ? { portrait: savedPortrait } : {}),
    };

    const nextScenes =
      applyToAllScenes && movieScenes.length > 0
        ? movieScenes.map((sc) => ({
            ...sc,
            characterId: targetId,
            ...(enrichedPatch.voice ? { voice: enrichedPatch.voice } : {}),
            ...(sc.secondaryCharacterId === targetId
              ? {
                  secondaryCharacterId:
                    AVATAR_PRESETS.find((p) => p.id !== targetId)?.id || 'kai',
                }
              : {}),
          }))
        : activeReel.movieScenes;

    // Keep built-in preset overrides pristine so importing creates a brand-new standalone avatar
    onUpdateReel({
      ...activeReel,
      avatar: mergedAvatar,
      movieScenes: nextScenes,
    });
    setPreviewAnimClip(savedBlueprint?.animationProfile.defaultClip || null);

    if (savedPortrait?.dataUrl || savedBlueprint) {
      const nextEntry: SavedCustomAvatar = {
        id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        label: uniqueLabel,
        baseAvatarId: targetId,
        source,
        createdAt: new Date().toISOString(),
        patch: { ...enrichedPatch, id: targetId },
      };
      setSavedCustomAvatars((prev) => {
        const nextList = [nextEntry, ...prev].slice(0, 24);
        saveCustomAvatars(nextList);
        return nextList;
      });
    }
  };

  const syncActiveSavedAvatar = (patch: Partial<AvatarConfig>) => {
    const activeBpId = activeReel.avatar.generatedBlueprint?.id;
    const activePhotoUrl = activeReel.avatar.portrait?.dataUrl;
    if (!activeBpId && !activePhotoUrl) return;
    setSavedCustomAvatars((prev) => {
      let changed = false;
      const nextList = prev.map((item) => {
        const matchBp = Boolean(activeBpId && item.patch.generatedBlueprint?.id === activeBpId);
        const matchPhoto = Boolean(
          !activeBpId && activePhotoUrl && item.patch.portrait?.dataUrl === activePhotoUrl
        );
        if (!matchBp && !matchPhoto) return item;
        changed = true;
        return {
          ...item,
          label: patch.generatedBlueprint?.name || item.label,
          patch: { ...item.patch, ...patch },
        };
      });
      if (changed) saveCustomAvatars(nextList);
      return changed ? nextList : prev;
    });
  };

  const handleSelectSavedAvatar = (item: SavedCustomAvatar) => {
    if (externalAvatarFile) {
      setExternalAvatarFile(null);
      setExternalAvatarInfo(null);
      setExternalAvatarFlip(false);
    }
    const targetId = item.patch.id || item.baseAvatarId || activeReel.avatar.id;
    const normalizedBlueprint = item.patch.generatedBlueprint
      ? { ...item.patch.generatedBlueprint, faceOverlayMode: 'sculpted_3d' as const }
      : undefined;
    const normalizedPortrait = item.patch.portrait
      ? { ...item.patch.portrait, mode: 'sculpted_clone' as const }
      : undefined;
    onUpdateReel({
      ...activeReel,
      avatar: {
        id: targetId,
        primaryColor: item.patch.primaryColor || '#2563EB',
        accentColor: item.patch.accentColor || '#E5484D',
        skinTone: item.patch.skinTone || '#D4A582',
        hairColor: item.patch.hairColor || '#2C221E',
        eyeColor: item.patch.eyeColor || '#4A3423',
        facialHair: item.patch.facialHair || 'none',
        realismMode: item.patch.realismMode || 'human',
        skinFinish: item.patch.skinFinish || 'natural',
        skinWarmth: item.patch.skinWarmth,
        skinDetail: item.patch.skinDetail,
        hairGloss: item.patch.hairGloss,
        eyeSparkle: item.patch.eyeSparkle,
        gestureIntensity: item.patch.gestureIntensity ?? 0.9,
        voice: item.patch.voice || activeReel.avatar.voice,
        voiceStyle: item.patch.voiceStyle || activeReel.avatar.voiceStyle,
        stage: activeReel.avatar.stage,
        camera: activeReel.avatar.camera,
        language: activeReel.avatar.language,
        characterVoiceTones: activeReel.avatar.characterVoiceTones,
        ...(normalizedBlueprint ? { generatedBlueprint: normalizedBlueprint } : {}),
        ...(normalizedPortrait ? { portrait: normalizedPortrait } : {}),
      },
    });
    setPreviewAnimClip(normalizedBlueprint?.animationProfile.defaultClip || null);
    onNotify(`Loaded standalone "${item.label}" 3D avatar onto the stage.`, 'success');
  };

  const handleUpdateGeneratedBlueprint = (
    characterId: AvatarId,
    next: GeneratedAvatarBlueprint | undefined
  ) => {
    const colorPatch = next
      ? {
          primaryColor: next.palette.primary,
          accentColor: next.palette.accent,
          skinTone: next.palette.skin,
          hairColor: next.palette.hair,
          eyeColor: next.palette.eyes,
        }
      : {};
    if (characterId === activeReel.avatar.id) {
      const nextAvatar: AvatarConfig = {
        ...activeReel.avatar,
        ...colorPatch,
        generatedBlueprint: next,
      };
      onUpdateReel({
        ...activeReel,
        avatar: nextAvatar,
      });
      if (next) {
        syncActiveSavedAvatar({ ...colorPatch, generatedBlueprint: next });
      }
    } else {
      handleUpdateCharacterOverride(characterId, {
        ...colorPatch,
        generatedBlueprint: next,
      });
    }
    if (!next) {
      setPreviewAnimClip(null);
    }
  };

  const handleUpdateActivePortrait = (portrait: AvatarPortraitConfig | undefined) => {
    onUpdateReel({
      ...activeReel,
      avatar: {
        ...activeReel.avatar,
        portrait,
      },
    });
    if (portrait) {
      syncActiveSavedAvatar({ portrait });
    }
  };

  const handleDeleteSavedAvatar = (id: string) => {
    setSavedCustomAvatars((prev) => {
      const nextList = prev.filter((item) => item.id !== id);
      saveCustomAvatars(nextList);
      return nextList;
    });
    onNotify('Removed saved avatar from your library.', 'info');
  };

  const handleQuickImageTo3DChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQuickConvertingImage(true);
    try {
      const { dna, patch } = await convertImageFileToCharacterDna(
        file,
        'sculpted_clone',
        existingAvatarSignatures
      );
      handleApplyConvertedAvatar(patch, dna.characterLabel, dna.source, true);
      setTab('avatar');
      onNotify(
        movieScenes.length > 0
          ? `Created standalone 3D "${dna.characterLabel}" avatar from scratch and applied to all ${movieScenes.length} scenes.`
          : `Created standalone 3D "${dna.characterLabel}" avatar from scratch — ready for video.`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not convert image into a 3D avatar.';
      onNotify(msg, 'error');
    } finally {
      setQuickConvertingImage(false);
    }
  };

  const handleSwapCastAcrossScenes = (charA: AvatarId, charB: AvatarId) => {
    if (charA === charB || movieScenes.length === 0) return;
    const presetA = AVATAR_PRESETS.find((p) => p.id === charA);
    const presetB = AVATAR_PRESETS.find((p) => p.id === charB);
    const swapId = (id?: AvatarId) => (id === charA ? charB : id === charB ? charA : id);
    const nextScenes = movieScenes.map((sc) => {
      const nextLead = swapId(sc.characterId) || sc.characterId;
      const nextSec = swapId(sc.secondaryCharacterId);
      const voicePreset = AVATAR_PRESETS.find((p) => p.id === nextLead);
      return {
        ...sc,
        characterId: nextLead,
        ...(sc.secondaryCharacterId ? { secondaryCharacterId: nextSec } : {}),
        ...(nextLead !== sc.characterId && voicePreset ? { voice: voicePreset.defaults.voice } : {}),
      };
    });
    onUpdateReel({ ...activeReel, movieScenes: nextScenes });
    onNotify(
      `Swapped ${presetA?.name || charA} and ${presetB?.name || charB} across all scenes.`,
      'success'
    );
  };

  const updateBrand = (patch: Partial<BrandConfig>) => {
    onUpdateReel({ ...activeReel, brand: { ...activeReel.brand, ...patch } });
  };

  const handleSynthesizeVoiceover = async () => {
    const scriptWithOutro = ensureMandatoryOutro(activeReel.script);
    setSynthesizing(true);
    try {
      const tone = naturalVoiceEnabled
        ? { ...DEFAULT_VOICE_TONE }
        : resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id);
      const naturalBaseStyle =
        deliveryMode === 'song'
          ? activeReel.avatar.voiceStyle
          : `${activeReel.avatar.voiceStyle}, natural expressive human actor with realistic warmth, subtle breaths, and unhurried phrasing`;
      const detectedEmotion = inferExpressionPresetFromText(scriptWithOutro) || undefined;
      const res = await fetch('/api/ai/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: scriptWithOutro,
          voice: activeReel.avatar.voice,
          emotion: detectedEmotion,
          style: buildVoiceToneStyleHint(naturalBaseStyle, tone),
          language,
          deliveryMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voiceover request failed.');
      const trimmed = trimWavSilenceBase64(String(data.audioBase64 || ''));
      const tightDur =
        trimmed.durationSec && trimmed.durationSec > 0.3
          ? Math.max(1, Math.round((trimmed.durationSec / tone.speed + 0.12) * 100) / 100)
          : activeReel.durationSec;
      onUpdateReel({
        ...activeReel,
        script: scriptWithOutro,
        audioBase64: trimmed.audioBase64,
        durationSec: tightDur,
      });
      const modeLabel = deliveryMode === 'song' ? 'song' : 'voiceover';
      onNotify(`Synchronized ${langMeta.name} ${modeLabel} (${data.voice}) ready.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Voiceover generation failed.', 'error');
    } finally {
      setSynthesizing(false);
    }
  };

  const handleGenerateScript = async () => {
    const prompt = topicPrompt.trim();
    if (!prompt) {
      onNotify('Enter a topic or trend idea first.', 'error');
      return;
    }
    setGeneratingScript(true);
    try {
      const res = await fetch('/api/ai/generate-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: prompt,
          channelName: activeReel.brand.channelName,
          niche: activeReel.niche,
          language,
          deliveryMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Script generation failed.');
      const scriptWithOutro = ensureMandatoryOutro(data.script);
      onUpdateReel({
        ...activeReel,
        title: data.title,
        hook: data.hook,
        script: scriptWithOutro,
        description: data.description,
        tags: data.tags,
        language,
        deliveryMode,
        durationSec: estimateScriptDurationSec(scriptWithOutro, language),
        audioBase64: undefined,
      });
      setCurrentTime(0);
      setTopicPrompt('');
      onNotify(
        deliveryMode === 'song'
          ? 'New Hindi song reel lyrics loaded into studio.'
          : 'New viral script loaded into studio.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Script generation failed.', 'error');
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleOptimizeTags = async () => {
    setOptimizingTags(true);
    try {
      const res = await fetch('/api/ai/optimize-tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeReel.title,
          script: activeReel.script,
          tags: activeReel.tags,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tag optimization failed.');
      onUpdateReel({
        ...activeReel,
        title: data.optimizedTitle || activeReel.title,
        hook: data.optimizedHook || activeReel.hook,
        tags: data.tags || activeReel.tags,
      });
      setRationale(data.rationale || '');
      onNotify('Tags, title, and hook optimized for Shorts/Reels reach.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tag optimization failed.', 'error');
    } finally {
      setOptimizingTags(false);
    }
  };

  const buildAudioExportOptions = (
    scenesToUse: MovieScene[],
    fallbackAudioBase64?: string,
    includeAmbient = false,
    uploadSafeBitrate = false
  ): ExportAudioOptions => {
    const clips: NonNullable<ExportAudioOptions['sceneAudioClips']> = [];
    const sceneMoods: NonNullable<ExportAudioOptions['sceneMoods']> = [];
    let cursor = 0;
    for (const sc of scenesToUse) {
      const dur = Math.max(0.8, sc.durationSec || 3);
      const scTone = naturalVoiceEnabled
        ? { ...DEFAULT_VOICE_TONE }
        : resolveCharacterVoiceTone(activeReel.avatar, sc.characterId);
      if (sc.audioBase64) {
        clips.push({
          startSec: cursor,
          durationSec: dur,
          audioBase64: sc.audioBase64,
          voicePitch: scTone.pitch,
          voiceSpeed: scTone.speed,
        });
      }
      sceneMoods.push({
        startSec: cursor,
        durationSec: dur,
        mood: sc.mood,
        transitionIn: sc.transitionIn,
        action: sc.action,
      });
      cursor += dur;
    }
    const baseTone = naturalVoiceEnabled
      ? { ...DEFAULT_VOICE_TONE }
      : resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id);
    const useAutoBg = Boolean(autoModeEnabled && autoSelectedMoodId);
    const musicUrlToBake =
      !audioMix.muted && (Boolean(activeTrackIdForPlayback) || useAutoBg)
        ? effectiveBgMusicUrl || soundtrackUrl || null
        : null;
    const resolvedSfxCues =
      !audioMix.muted && activeReel.sfxCues && activeReel.sfxCues.length > 0
        ? activeReel.sfxCues
        : !audioMix.muted
          ? buildAutoSfxPlanForScenes(
              scenesToUse.length > 0
                ? scenesToUse
                : [
                    {
                      mood: 'confident',
                      title: activeReel.title,
                      dialogue: effectiveScript,
                      durationSec: baseDurationSec,
                    },
                  ],
              `${activeReel.niche} ${activeReel.title} ${activeReel.hook} ${
                activeReel.crowdMode === 'school_crowd' ? 'school crowd' : ''
              }`
            )
          : undefined;
    return {
      sceneAudioClips: clips.length > 0 ? clips : undefined,
      sceneMoods: sceneMoods.length > 0 ? sceneMoods : undefined,
      audioBase64: clips.length === 0 ? fallbackAudioBase64 : undefined,
      voicePitch: baseTone.pitch,
      voiceSpeed: baseTone.speed,
      bgMusicUrl: musicUrlToBake,
      bgMusicVolume: useAutoBg ? Math.min(0.24, audioMix.musicVolume || 0.2) : audioMix.musicVolume,
      voiceVolume: audioMix.voiceVolume,
      autoDuck: audioMix.autoDuck,
      fadeInSec: audioMix.fadeInSec,
      fadeOutSec: audioMix.fadeOutSec,
      includeAmbientScore: (includeAmbient || useAutoBg) && !musicUrlToBake,
      includeAutoSfx: !audioMix.muted && (autoMovieAudio || scenesToUse.length > 0),
      sfxCues: resolvedSfxCues,
      uploadSafeBitrate,
    };
  };

  useImperativeHandle(ref, () => ({
    captureThumbnailDataUrl: () =>
      stageRef.current?.captureSnapshotDataUrl('hd_1080p', 'jpeg') ?? null,
    exportMovieBlob: async (opts) => {
      if (!stageRef.current) {
        throw new Error('3D stage is not mounted yet.');
      }
      setAspectMode(opts.aspectMode);
      setRenderQuality(opts.renderQuality);
      const rawScenes = opts.scenes && opts.scenes.length > 0 ? opts.scenes : movieScenes;
      let preparedScenes = ensureMandatoryOutroScenes(rawScenes, {
        characterId: activeReel.avatar.id,
        voice: activeReel.avatar.voice,
        stage: activeReel.avatar.stage,
      });
      const hasScenes = preparedScenes.length > 0;
      if (hasScenes) {
        const lastIdx = preparedScenes.length - 1;
        const anyVoiced = preparedScenes.some((s) => Boolean(s.audioBase64));
        if (anyVoiced && !preparedScenes[lastIdx].audioBase64) {
          try {
            const vo = await synthesizeSingleScene(preparedScenes[lastIdx]);
            preparedScenes = [
              ...preparedScenes.slice(0, lastIdx),
              { ...preparedScenes[lastIdx], audioBase64: vo.audioBase64, durationSec: vo.durationSec },
            ];
          } catch {
            // Proceed cleanly offline if outro voice synthesis fails
          }
        }
      }
      const useScenes = hasScenes
        ? tightenScenesToAudio(
            preparedScenes,
            (sc) => resolveCharacterVoiceTone(activeReel.avatar, sc.characterId).speed,
            SCENE_GAP_SEC
          )
        : [];
      if (hasScenes) {
        setMovieModeEnabled(true);
        setExportScenesOverride(useScenes);
      }

      // Give React + Three.js one brief frame cycle to apply aspect, tightened scenes, and avatar
      await new Promise((r) => setTimeout(r, 220));

      const targetDuration = Math.min(
        180,
        Math.max(
          2,
          hasScenes
            ? getTotalMovieDuration(useScenes)
            : opts.durationSec ?? baseDurationSec
        )
      );

      audioRef.current?.pause();
      bgMusicRef.current?.pause();
      if (liveBedActiveRef.current) {
        stopLiveAmbientBed();
        liveBedActiveRef.current = false;
      }
      cancelSpeechSynthesis();
      setExporting(true);
      setExportPct(0);
      setIsPlaying(false);
      setCurrentTime(0);
      lastSpokenSceneRef.current = null;
      try {
        const audioOpts = buildAudioExportOptions(
          hasScenes ? useScenes : [],
          opts.audioBase64 ?? activeReel.audioBase64,
          Boolean(opts.includeAmbientScore),
          Boolean(opts.uploadSafeBitrate)
        );
        return await stageRef.current.exportReelWebM(
          targetDuration,
          (pct) => {
            setExportPct(pct);
            opts.onProgress?.(pct);
          },
          (t) => setCurrentTime(t),
          opts.renderQuality,
          audioOpts
        );
      } finally {
        setExportScenesOverride(null);
        setExporting(false);
        setExportPct(0);
        setIsPlaying(false);
        setCurrentTime(0);
      }
    },
  }));

  const handleExportVideo = async () => {
    if (!stageRef.current || exporting) return;
    const prevTime = currentTime;
    const wasPlaying = isPlaying;
    audioRef.current?.pause();
    bgMusicRef.current?.pause();
    if (liveBedActiveRef.current) {
      stopLiveAmbientBed();
      liveBedActiveRef.current = false;
    }
    cancelSpeechSynthesis();
    lastSpokenSceneRef.current = null;
    setExporting(true);
    setExportPct(0);
    setIsPlaying(false);
    setCurrentTime(0);
    let preparedExportScenes = isMovieActive
      ? ensureMandatoryOutroScenes(movieScenes, {
          characterId: activeReel.avatar.id,
          voice: activeReel.avatar.voice,
          stage: activeReel.avatar.stage,
        })
      : [];
    if (isMovieActive && preparedExportScenes.length > 0) {
      const lastIdx = preparedExportScenes.length - 1;
      const anyVoiced = preparedExportScenes.some((s) => Boolean(s.audioBase64));
      if (anyVoiced && !preparedExportScenes[lastIdx].audioBase64) {
        try {
          const vo = await synthesizeSingleScene(preparedExportScenes[lastIdx]);
          preparedExportScenes = [
            ...preparedExportScenes.slice(0, lastIdx),
            { ...preparedExportScenes[lastIdx], audioBase64: vo.audioBase64, durationSec: vo.durationSec },
          ];
        } catch {
          // Proceed cleanly offline if outro voice synthesis fails
        }
      }
    }
    const tightScenes = isMovieActive
      ? tightenScenesToAudio(
          preparedExportScenes,
          (sc) => resolveCharacterVoiceTone(activeReel.avatar, sc.characterId).speed,
          SCENE_GAP_SEC
        )
      : [];
    if (isMovieActive) {
      setExportScenesOverride(tightScenes);
      await new Promise((r) => setTimeout(r, 60));
    }
    const targetDuration = isMovieActive
      ? Math.min(180, Math.max(2, getTotalMovieDuration(tightScenes)))
      : Math.min(18, Math.max(2, durationSec));
    const resLabel = renderQuality === 'uhd_4k' ? '4K UHD' : '1080p HD';
    const dimLabel =
      renderQuality === 'uhd_4k'
        ? aspectMode === 'cinema'
          ? '3840×2160'
          : '2160×3840'
        : aspectMode === 'cinema'
          ? '1920×1080'
          : '1080×1920';
    try {
      const audioOpts = buildAudioExportOptions(
        isMovieActive ? tightScenes : [],
        activeReel.audioBase64,
        isMovieActive && autoMovieAudio,
        false
      );
      const blob = await stageRef.current.exportReelWebM(
        targetDuration,
        (pct) => setExportPct(pct),
        (t) => setCurrentTime(t),
        renderQuality,
        audioOpts
      );
      const url = URL.createObjectURL(blob);
      const exportName = `${activeReel.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 42) || 'zedcom-reel'}-${renderQuality === 'uhd_4k' ? '4k' : '1080p'}.webm`;
      const a = document.createElement('a');
      a.href = url;
      a.download = exportName;
      a.click();
      if (onSaveArtifacts) {
        onSaveArtifacts([buildVideoExportArtifact(activeReel, exportName, blob.size, url)]);
      } else {
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      onNotify(
        isMovieActive
          ? `Exported ${resLabel} (${dimLabel}) ${aspectMode === 'cinema' ? '16:9' : '9:16'} 3D movie (${tightScenes.length} scenes, ${Math.round(targetDuration * 10) / 10}s).`
          : `Exported ${resLabel} (${dimLabel}) 9:16 3D reel (.webm).`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Video export failed.', 'error');
    } finally {
      setExportScenesOverride(null);
      setExporting(false);
      setExportPct(0);
      setIsPlaying(wasPlaying);
      setCurrentTime(prevTime);
    }
  };

  const handleCaptureThumbnail = () => {
    const dataUrl = stageRef.current?.captureSnapshotDataUrl(renderQuality);
    if (!dataUrl) {
      onNotify('3D preview not ready yet.', 'error');
      return;
    }
    const resLabel = renderQuality === 'uhd_4k' ? '4K UHD' : '1080p HD';
    const dimLabel =
      renderQuality === 'uhd_4k'
        ? aspectMode === 'cinema'
          ? '3840×2160'
          : '2160×3840'
        : aspectMode === 'cinema'
          ? '1920×1080'
          : '1080×1920';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${activeReel.id}-${renderQuality === 'uhd_4k' ? '4k' : '1080p'}-thumbnail.png`;
    a.click();
    if (onSaveArtifacts) {
      onSaveArtifacts([buildThumbnailArtifact(activeReel, dataUrl, `${resLabel} Snapshot`)]);
    }
    onNotify(`Downloaded ${resLabel} PNG snapshot (${dimLabel}) & saved to Artifacts.`, 'success');
  };

  const handleSaveFreeArtifactsBundle = () => {
    if (!onSaveArtifacts) return;
    const snap = stageRef.current?.captureSnapshotDataUrl('hd_1080p', 'jpeg');
    const items = generateFreeArtifactBundle(activeReel, snap);
    onSaveArtifacts(items);
    onNotify(`Saved ${items.length} free artifacts (SRT, VTT, Storyboard, SEO, JSON${snap ? ', Snapshot' : ''}).`, 'success');
  };

  const togglePlatform = (p: SocialPlatform) => {
    const has = activeReel.platforms.includes(p);
    const next = has
      ? activeReel.platforms.filter((item) => item !== p)
      : [...activeReel.platforms, p];
    if (next.length === 0) return;
    onUpdateReel({ ...activeReel, platforms: next });
  };

  const handleAddTag = () => {
    const clean = tagDraft.replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, '');
    if (!clean || activeReel.tags.includes(clean)) {
      setTagDraft('');
      return;
    }
    onUpdateReel({ ...activeReel, tags: [...activeReel.tags, clean].slice(0, 15) });
    setTagDraft('');
  };

  const handleCopyTags = () => {
    const formatted = activeReel.tags.map((t) => `#${t}`).join(' ');
    navigator.clipboard?.writeText(formatted).catch(() => {});
    setCopiedTags(true);
    setTimeout(() => setCopiedTags(false), 1800);
    onNotify('Copied hashtags to clipboard.', 'success');
  };

  const handleAutoSplitMovie = () => {
    if (!activeReel.script.trim()) {
      onNotify('Write or generate a script first.', 'error');
      return;
    }
    const scenes = buildLocalMovieStoryboard(activeReel.script, activeReel.avatar, language, multiCast);
    onUpdateReel({ ...activeReel, movieScenes: scenes });
    setMovieModeEnabled(true);
    setCurrentTime(0);
    lastSpokenSceneRef.current = null;
    onNotify(`Created ${scenes.length} 3D movie scenes from your script.`, 'success');
  };

  const handleGenerateAiMovieScenes = async () => {
    if (!activeReel.script.trim()) {
      onNotify('Write or generate a script first.', 'error');
      return;
    }
    setGeneratingScenes(true);
    try {
      const res = await fetch('/api/ai/generate-movie-storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeReel.title,
          script: activeReel.script,
          primaryAvatarId: activeReel.avatar.id,
          primaryVoice: activeReel.avatar.voice,
          language,
          multiCast,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate movie scenes.');
      const rawApiScenes: MovieScene[] = Array.isArray(data.scenes) ? data.scenes : [];
      if (rawApiScenes.length === 0) throw new Error('No scenes returned. Try Auto-Split Script.');
      const scenes = ensureMandatoryOutroScenes(rawApiScenes, {
        characterId: activeReel.avatar.id,
        voice: activeReel.avatar.voice,
        stage: activeReel.avatar.stage,
      });
      onUpdateReel({ ...activeReel, movieScenes: scenes });
      setMovieModeEnabled(true);
      setAspectMode('cinema');
      setCurrentTime(0);
      lastSpokenSceneRef.current = null;
      onNotify(`Directed ${scenes.length} cinematic 3D movie scenes.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Storyboard generation failed.', 'error');
    } finally {
      setGeneratingScenes(false);
    }
  };

  const handleGenerateLongMovie = async (topic: string, targetDurationSec: number) => {
    setGeneratingLongMovie(true);
    try {
      const res = await fetch('/api/ai/long-movie-director', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          targetDurationSec,
          language,
          multiCast,
          channelName: activeReel.brand.channelName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not generate long movie.');
      const rawLongScenes: MovieScene[] = Array.isArray(data.scenes) ? data.scenes : [];
      if (rawLongScenes.length === 0) throw new Error('No scenes returned. Try a more detailed topic.');
      const scenes = ensureMandatoryOutroScenes(rawLongScenes, {
        characterId: activeReel.avatar.id,
        voice: activeReel.avatar.voice,
        stage: activeReel.avatar.stage,
      });
      const totalDur = Math.max(
        targetDurationSec,
        Number(data.totalDurationSec) || getTotalMovieDuration(scenes)
      );
      onUpdateReel({
        ...activeReel,
        title: String(data.title || activeReel.title).slice(0, 110),
        hook: String(data.hook || activeReel.hook),
        script: ensureMandatoryOutro(String(data.script || activeReel.script)),
        description: String(data.description || activeReel.description),
        tags: Array.isArray(data.tags) && data.tags.length > 0 ? data.tags : activeReel.tags,
        durationSec: totalDur,
        movieScenes: scenes,
        cinematicFx: { ...cinematicFx, transition: 'seamless_glide' },
      });
      setMovieModeEnabled(true);
      setAspectMode('cinema');
      setCurrentTime(0);
      lastSpokenSceneRef.current = null;
      onNotify(
        `Directed ${scenes.length} interconnected scenes (${totalDur}s movie) with walking, activities & seamless transitions.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Long movie generation failed.', 'error');
    } finally {
      setGeneratingLongMovie(false);
    }
  };

  const handleGenerateCartoonMovie = async (sourceText?: string) => {
    const prompt = (sourceText ?? topicPrompt).trim();
    if (!prompt) {
      onNotify('Enter your story idea or text first.', 'error');
      return;
    }
    setGeneratingCartoonMovie(true);
    try {
      const res = await fetch('/api/ai/script-to-cartoon-movie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userText: prompt,
          language,
          multiCast: cartoonCastMulti,
          targetDurationSec: cartoonDurationSec,
          primaryAvatarId: activeReel.avatar.id,
          channelName: activeReel.brand.channelName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not generate 3D cartoon movie.');
      const rawCartoonScenes: MovieScene[] = Array.isArray(data.scenes) ? data.scenes : [];
      if (rawCartoonScenes.length === 0) throw new Error('No animated scenes returned. Try adding more detail to your text.');
      const scenes = ensureMandatoryOutroScenes(rawCartoonScenes, {
        characterId: activeReel.avatar.id,
        voice: activeReel.avatar.voice,
        stage: activeReel.avatar.stage,
      });
      const totalDur = Math.max(20, Number(data.totalDurationSec) || getTotalMovieDuration(scenes));
      onUpdateReel({
        ...activeReel,
        title: String(data.title || activeReel.title).slice(0, 110),
        hook: String(data.hook || activeReel.hook),
        script: ensureMandatoryOutro(String(data.script || activeReel.script)),
        description: String(data.description || activeReel.description),
        tags: Array.isArray(data.tags) && data.tags.length > 0 ? data.tags : activeReel.tags,
        language,
        durationSec: totalDur,
        audioBase64: undefined,
        avatar: {
          ...activeReel.avatar,
          realismMode: activeReel.avatar.realismMode || 'human',
        },
        movieScenes: scenes,
        cinematicFx: { ...cinematicFx, transition: 'seamless_glide' },
      });
      setMultiCast(cartoonCastMulti);
      setExpressionOverride('auto');
      setMovieModeEnabled(true);
      setAspectMode('cinema');
      setCurrentTime(0);
      lastSpokenSceneRef.current = null;
      setTab('movies');
      onNotify(
        `Created script & ${scenes.length}-scene 3D cartoon movie (${totalDur}s) with expressions! Click Voice All or Play.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '3D cartoon movie generation failed.', 'error');
    } finally {
      setGeneratingCartoonMovie(false);
    }
  };

  const updateCinematicFx = (patch: Partial<CinematicFxConfig>) => {
    onUpdateReel({
      ...activeReel,
      cinematicFx: { ...cinematicFx, ...patch },
    });
  };

  const updateStudioLighting = (next: StudioLightingConfig) => {
    onUpdateReel({
      ...activeReel,
      studioLighting: next,
    });
  };

  const handleUpdateScene = (sceneId: string, patch: Partial<MovieScene>) => {
    const next = movieScenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s));
    onUpdateReel({ ...activeReel, movieScenes: next });
  };

  const handleAddScene = () => {
    const newScene: MovieScene = {
      id: `scene-${Date.now()}`,
      title:
        language === 'ur-IN'
          ? `منظر ${movieScenes.length + 1}`
          : language === 'ks-IN'
            ? `منظر ${movieScenes.length + 1}`
            : language === 'pa-IN'
              ? `ਦ੍ਰਿਸ਼ ${movieScenes.length + 1}`
              : language === 'hi-IN' || language === 'hinglish'
                ? `दृश्य ${movieScenes.length + 1}`
                : language === 'es-ES'
                  ? `Escena ${movieScenes.length + 1}`
                  : language === 'fr-FR'
                    ? `Scène ${movieScenes.length + 1}`
                    : language === 'ja-JP'
                      ? `シーン ${movieScenes.length + 1}`
                      : `Scene ${movieScenes.length + 1}`,
      dialogue:
        language === 'ur-IN'
          ? 'اس منظر کا مکالمہ یہاں لکھیں۔'
          : language === 'ks-IN'
            ? 'یہِ منظرُک مکالمہٕ یَتھ جایہِ لؠکھو۔'
            : language === 'pa-IN'
              ? 'ਇਸ ਦ੍ਰਿਸ਼ ਦਾ ਸੰਵਾਦ ਇੱਥੇ ਲਿਖੋ।'
              : language === 'hi-IN' || language === 'hinglish'
                ? 'इस दृश्य का संवाद यहाँ लिखें।'
                : language === 'es-ES'
                  ? 'Escribe el diálogo para esta escena.'
                  : language === 'fr-FR'
                    ? 'Écrivez le dialogue de cette scène.'
                    : language === 'ja-JP'
                      ? 'このシーンのセリフを入力してください。'
                      : 'Write the dialogue for this scene.',
      stageDirection:
        language === 'ur-IN'
          ? 'پُراعتماد انداز کے ساتھ آہستہ زوم ان'
          : language === 'ks-IN'
            ? 'نرم زوٗم اِن تہٕ گرم اظہار'
            : language === 'pa-IN'
              ? 'ਹੌਲੀ ਜ਼ੂਮ-ਇਨ ਨਾਲ ਗਰਮਜੋਸ਼ੀ ਭਰੀ ਪੇਸ਼ਕਾਰੀ'
              : language === 'hi-IN' || language === 'hinglish'
                ? 'धीमे ज़ूम के साथ आत्मविश्वास भरी प्रस्तुति'
                : language === 'es-ES'
                  ? 'Acercamiento suave con entrega cálida'
                  : language === 'fr-FR'
                    ? 'Lent zoom avant avec un ton chaleureux'
                    : language === 'ja-JP'
                      ? 'ゆっくりズームインしながら温かい表情で話す'
                      : 'Slow push-in with warm delivery',
      characterId: activeReel.avatar.id,
      voice: activeReel.avatar.voice,
      stage: activeReel.avatar.stage,
      camera: 'portrait',
      cameraMove: 'push_in',
      mood: 'confident',
      durationSec: 5,
    };
    onUpdateReel({ ...activeReel, movieScenes: [...movieScenes, newScene] });
    setMovieModeEnabled(true);
  };

  const handleDeleteScene = (sceneId: string) => {
    const next = movieScenes.filter((s) => s.id !== sceneId);
    onUpdateReel({ ...activeReel, movieScenes: next });
    if (next.length === 0) setCurrentTime(0);
  };

  const handleMoveScene = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= movieScenes.length) return;
    const copy = [...movieScenes];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onUpdateReel({ ...activeReel, movieScenes: copy });
  };

  const handleJumpToScene = (index: number) => {
    let cursor = 0;
    for (let i = 0; i < index && i < movieScenes.length; i++) {
      cursor += Math.max(0.8, movieScenes[i].durationSec || 3);
    }
    setMovieModeEnabled(true);
    setCurrentTime(cursor);
    wallClockAnchorRef.current = { startedAtMs: performance.now(), startTimeSec: cursor };
    lastSpokenSceneRef.current = null;
  };

  const synthesizeSingleScene = async (
    scene: MovieScene
  ): Promise<{ audioBase64: string; durationSec: number }> => {
    const scTone = naturalVoiceEnabled
      ? { ...DEFAULT_VOICE_TONE }
      : resolveCharacterVoiceTone(activeReel.avatar, scene.characterId);
    const baseStyle = `${
      scene.mood === 'dramatic'
        ? 'Natural, grounded dramatic human film actor'
        : scene.mood === 'excited'
          ? 'Warm, genuine upbeat human speaker'
          : activeReel.avatar.voiceStyle
    }, authentic conversational voice with natural breathing pauses and expressive emotional inflection`;
    const detectedEmotion = inferExpressionPresetFromText(scene.dialogue) || undefined;
    const res = await fetch('/api/ai/voiceover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: scene.dialogue,
        voice: scene.voice,
        mood: scene.mood,
        emotion: detectedEmotion,
        style: buildVoiceToneStyleHint(baseStyle, scTone),
        language,
        deliveryMode,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Scene voiceover failed.');
    const trimmed = trimWavSilenceBase64(String(data.audioBase64 || ''));
    const tightDur =
      trimmed.durationSec && trimmed.durationSec > 0.15
        ? Math.max(0.8, Math.round((trimmed.durationSec / scTone.speed + SCENE_GAP_SEC) * 100) / 100)
        : Math.max(0.8, scene.durationSec || 3);
    return { audioBase64: trimmed.audioBase64, durationSec: tightDur };
  };

  const handleGenerateSceneVoice = async (sceneId: string) => {
    const target = movieScenes.find((s) => s.id === sceneId);
    if (!target || !target.dialogue.trim()) return;
    setSynthesizingSceneId(sceneId);
    try {
      const result = await synthesizeSingleScene(target);
      handleUpdateScene(sceneId, {
        audioBase64: result.audioBase64,
        durationSec: result.durationSec,
      });
      onNotify(`Voice ready for ${target.title} (${result.durationSec.toFixed(1)}s).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Scene voice generation failed.', 'error');
    } finally {
      setSynthesizingSceneId(null);
    }
  };

  const handleGenerateAllSceneVoices = async () => {
    if (movieScenes.length === 0) return;
    setSynthesizingAllVoices(true);
    const updated = [...movieScenes];
    let voiced = 0;
    try {
      for (let i = 0; i < updated.length; i++) {
        if (updated[i].audioBase64) {
          const scTone = resolveCharacterVoiceTone(activeReel.avatar, updated[i].characterId);
          const trimmed = trimWavSilenceBase64(updated[i].audioBase64!);
          if (trimmed.durationSec && trimmed.durationSec > 0.15) {
            updated[i] = {
              ...updated[i],
              audioBase64: trimmed.audioBase64,
              durationSec: Math.max(
                0.8,
                Math.round((trimmed.durationSec / scTone.speed + SCENE_GAP_SEC) * 100) / 100
              ),
            };
          }
          voiced++;
          continue;
        }
        setSynthesizingSceneId(updated[i].id);
        const result = await synthesizeSingleScene(updated[i]);
        updated[i] = {
          ...updated[i],
          audioBase64: result.audioBase64,
          durationSec: result.durationSec,
        };
        voiced++;
      }
      onUpdateReel({ ...activeReel, movieScenes: updated });
      onNotify(`Generated tightly synced voiceovers for ${voiced} movie scenes.`, 'success');
    } catch (err) {
      onUpdateReel({ ...activeReel, movieScenes: updated });
      onNotify(err instanceof Error ? err.message : 'Voice generation paused.', 'error');
    } finally {
      setSynthesizingSceneId(null);
      setSynthesizingAllVoices(false);
    }
  };

  return (
    <div
      className={`grid grid-cols-1 gap-6 items-start ${
        aspectMode === 'cinema'
          ? 'xl:grid-cols-[minmax(440px,540px)_1fr]'
          : 'xl:grid-cols-[minmax(320px,410px)_1fr]'
      }`}
    >
      {/* Imperatively managed synchronized audio element (no React src prop to prevent AbortError on scene cuts) */}
      <audio
        ref={audioRef}
        preload="auto"
        onLoadedMetadata={(e) => {
          if (pendingSeekSecRef.current !== null) {
            const target = Math.max(0, pendingSeekSecRef.current);
            pendingSeekSecRef.current = null;
            try {
              e.currentTarget.currentTime = target;
            } catch {
              // Ignore seek errors
            }
          }
        }}
        onError={() => {
          // Never stall or surface an error overlay if a single scene audio buffer fails to decode
          lastAudioSrcKeyRef.current = '';
        }}
        onEnded={() => {
          if (exporting) return;
          if (isMovieActive) {
            advanceSceneHandlerRef.current(activeMovieInfo?.scene.id);
          } else {
            setIsPlaying(false);
            setCurrentTime(0);
            bgMusicRef.current?.pause();
            if (liveBedActiveRef.current) {
              stopLiveAmbientBed();
              liveBedActiveRef.current = false;
            }
          }
        }}
      />
      {/* Hidden lookahead audio preloader so next scene audio starts instantaneously */}
      <audio ref={preloadAudioRef} preload="auto" muted aria-hidden="true" className="hidden" />

      {/* Hidden looping free or uploaded background instrumental bed */}
      {effectiveBgMusicUrl && (
        <audio
          ref={bgMusicRef}
          src={effectiveBgMusicUrl}
          loop
          preload="auto"
          aria-label={audioMix.customLabel || soundtrackLabel || 'Background instrumental track'}
        />
      )}

      {/* Left column: 3D Reel / Movie Preview + Playback Dock */}
      <section className="flex flex-col gap-3">
        {autoPilotBanner && (
          <div
            className={`mx-auto flex w-full items-center justify-between gap-2 rounded-lg border border-[#E5484D]/45 bg-[#1B1215] px-3 py-2 text-xs text-slate-100 ${
              aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5484D] shrink-0" />
              <span className="truncate">{autoPilotBanner.message}</span>
            </div>
            {autoPilotBanner.onStop && (
              <button
                type="button"
                onClick={autoPilotBanner.onStop}
                className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-200 hover:bg-white/10 shrink-0"
              >
                Stop
              </button>
            )}
          </div>
        )}

        {/* Aspect Ratio & 4K UHD Quality Toolbar */}
        <div
          className={`mx-auto flex w-full flex-wrap items-center justify-between gap-2 ${
            aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
          }`}
        >
          <div className="flex items-center gap-1 rounded-lg bg-[#11161F] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setAspectMode('vertical')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                aspectMode === 'vertical' ? 'bg-[#1C2432] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              9:16 Reel
            </button>
            <button
              type="button"
              onClick={() => setAspectMode('cinema')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                aspectMode === 'cinema' ? 'bg-[#E5484D] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              16:9 Movie
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              role="group"
              aria-label="Render resolution quality"
              className="flex items-center gap-1 rounded-lg bg-[#11161F] p-1 border border-white/10"
            >
              <button
                type="button"
                onClick={() => setRenderQuality('hd_1080p')}
                className={`rounded-md px-2 py-1 text-[11px] font-mono font-medium transition-colors whitespace-nowrap ${
                  renderQuality === 'hd_1080p' ? 'bg-[#1C2432] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1080p
              </button>
              <button
                type="button"
                onClick={() => setRenderQuality('uhd_4k')}
                className={`rounded-md px-2 py-1 text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ${
                  renderQuality === 'uhd_4k' ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                4K UHD
              </button>
            </div>

            <select
              aria-label="Quick export preset"
              data-testid="export-preset-select"
              value={resolveExportQuickPresetId(renderQuality, cinematicFx)}
              onChange={(e) => {
                const preset = EXPORT_QUICK_PRESETS.find((p) => p.id === (e.target.value as ExportQuickPresetId));
                if (!preset) return;
                setRenderQuality(preset.renderQuality);
                updateCinematicFx(preset.cinematicFx);
                onNotify(`Applied ${preset.label} export preset.`, 'success');
              }}
              title="Quickly apply resolution and cinematic export grading"
              className="rounded-lg border border-blue-500/40 bg-[#111C2F] px-2 py-1.5 text-[11px] font-medium text-blue-100 hover:border-blue-400 focus:border-blue-400 focus:outline-none"
            >
              {EXPORT_QUICK_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>

            {movieScenes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMovieModeEnabled((v) => !v);
                  setCurrentTime(0);
                }}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  movieModeEnabled
                    ? 'border-[#E5484D]/50 bg-[#E5484D]/12 text-[#F87171]'
                    : 'border-white/10 bg-[#11161F] text-slate-400 hover:text-slate-200'
                }`}
              >
                {movieModeEnabled ? `Movie (${movieScenes.length})` : 'Movie Off'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setTab('avatar')}
              data-testid="quick-photo-to-3d-btn"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                tab === 'avatar'
                  ? 'border-[#E5484D] bg-[#E5484D]/18 text-white'
                  : 'border-[#E5484D]/35 bg-[#E5484D]/10 text-[#FCA5A5] hover:border-[#E5484D] hover:text-white'
              }`}
            >
              <Wand2 className="h-3 w-3" />
              Photo → 3D
            </button>

            <button
              type="button"
              onClick={() => openRigDrawer()}
              data-testid="open-rig-drawer-btn"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                rigDrawerOpen
                  ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                  : 'border-white/10 bg-[#11161F] text-slate-300 hover:border-[#E5484D]/50 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              Rigs & Outfits
            </button>

            {(onUndo || onRedo) && (
              <div
                role="group"
                aria-label="Studio history"
                className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#11161F] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onUndo?.();
                    onNotify('Undid last Studio change', 'info');
                  }}
                  disabled={!canUndo}
                  aria-label="Undo last change"
                  title="Undo (Ctrl+Z)"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-300 transition-colors hover:bg-[#1C2432] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRedo?.();
                    onNotify('Redid Studio change', 'info');
                  }}
                  disabled={!canRedo}
                  aria-label="Redo change"
                  title="Redo (Ctrl+Shift+Z)"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-300 transition-colors hover:bg-[#1C2432] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div
          className={`mx-auto w-full relative transition-all ${
            aspectMode === 'cinema' ? 'max-w-[540px] aspect-[16/9]' : 'max-w-[380px] aspect-[9/16]'
          }`}
        >
          <ReelStage3D
            ref={stageRef}
            avatar={effectiveAvatar}
            brand={activeReel.brand}
            isPlaying={isPlaying}
            currentTimeSec={currentTime}
            activeCaption={activeCue}
            activeCaptionStartSec={activeCueMeta.startSec}
            activeCaptionEndSec={activeCueMeta.endSec}
            captionTimeSec={activeCueMeta.timeSec}
            playbackClockRef={liveLipClockRef}
            hookText={activeReel.hook}
            audioEnergy={audioEnergy}
            audioFormantRef={audioFormantRef}
            expressionOverride={expressionOverride}
            previewAnimClip={previewAnimClip}
            deliveryMode={deliveryMode}
            movieScene={rigDrawerOpen && drawerSoloPreview ? null : activeMovieInfo?.scene || null}
            movieSceneIndex={activeMovieInfo?.index || 0}
            movieSceneTotal={isMovieActive && !(rigDrawerOpen && drawerSoloPreview) ? movieScenes.length : 0}
            movieSceneProgress={activeMovieInfo?.progress || 0}
            aspectMode={aspectMode}
            renderQuality={renderQuality}
            cinematicFx={cinematicFx}
            studioLighting={studioLighting}
            autoSfx={autoMovieAudio && !audioMix.muted}
            sfxCues={audioMix.muted ? undefined : activeReel.sfxCues}
            externalAvatarFile={externalAvatarFile}
            externalAvatarFlip={externalAvatarFlip}
            externalAvatarClip={externalAvatarClip}
            crowdMode={activeReel.crowdMode || 'off'}
            crowdExtraFiles={externalAvatarLibrary}
            characterOverrides={activeReel.characterOverrides}
            onExternalAvatarLoaded={(info) => {
              setExternalAvatarLoading(false);
              setExternalAvatarInfo(info);
              if (info) {
                setExternalAvatarClip(AUTO_CLIP_MODE);
                onNotify(
                  `Loaded & saved ${info.fileName}${
                    info.autoAnimated
                      ? ` · Auto-generated ${info.animationCount} emotional animations`
                      : info.animationCount > 0
                        ? ` · ${info.animationCount} animation clips ready`
                        : ''
                  }`,
                  'success'
                );
              }
            }}
            onExternalAvatarError={(msg) => {
              setExternalAvatarLoading(false);
              setExternalAvatarFile(null);
              setExternalAvatarInfo(null);
              setExternalAvatarClip(AUTO_CLIP_MODE);
              onNotify(msg, 'error');
            }}
          />
        </div>

        {/* Active Reel Camera Angle Switcher */}
        <div
          className={`mx-auto w-full rounded-xl border border-white/10 bg-[#11161F] px-3 py-2.5 ${
            aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
          }`}
          data-testid="camera-angle-switcher"
        >
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Camera className="h-3.5 w-3.5 text-[#E5484D]" />
              Camera Angle
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {CAMERA_OPTIONS.find((c) => c.id === effectiveAvatar.camera)?.label || effectiveAvatar.camera}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Camera angle switcher">
            {QUICK_CAMERA_ANGLES.map((angle) => {
              const active = effectiveAvatar.camera === angle.id;
              return (
                <button
                  key={angle.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    updateAvatar({ camera: angle.id });
                    if (activeMovieInfo) {
                      handleUpdateScene(activeMovieInfo.scene.id, { camera: angle.id });
                    }
                  }}
                  className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#E5484D] bg-[#E5484D]/18 text-white'
                      : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {angle.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cast & Crowd Mode Selector (Solo / Pair / Small Group / School Crowd) */}
        <div
          className={`mx-auto w-full rounded-xl border border-white/10 bg-[#11161F] px-3 py-2.5 ${
            aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
          }`}
          data-testid="crowd-mode-selector"
        >
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Users className="h-3.5 w-3.5 text-[#E5484D]" />
              Cast &amp; Crowd Mode
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {externalAvatarLibrary.length > 0
                ? `Mixes ${externalAvatarLibrary.length} saved 3D avatar${externalAvatarLibrary.length > 1 ? 's' : ''}`
                : 'Built-in cast'}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Crowd mode selector">
            {(
              [
                { id: 'off', label: 'Solo' },
                { id: 'pair', label: 'Pair' },
                { id: 'small_group', label: 'Group (4)' },
                { id: 'school_crowd', label: 'School (6)' },
              ] as Array<{ id: CrowdMode; label: string }>
            ).map((opt) => {
              const active = (activeReel.crowdMode || 'off') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateReel({ ...activeReel, crowdMode: opt.id })}
                  className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#E5484D] bg-[#E5484D]/18 text-white'
                      : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Background Stage Environment Preset Selector */}
        <div
          className={`mx-auto w-full rounded-xl border border-white/10 bg-[#11161F] px-3 py-2.5 ${
            aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
          }`}
          data-testid="stage-environment-selector"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Story Location &amp; Stage</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const text = activeMovieInfo
                    ? `${activeReel.title} ${activeMovieInfo.scene.title} ${activeMovieInfo.scene.stageDirection} ${activeMovieInfo.scene.dialogue}`
                    : `${activeReel.title} ${activeReel.hook} ${activeReel.script}`;
                  const matched = pickStageForStory(text, undefined, effectiveAvatar.stage);
                  updateAvatar({ stage: matched });
                  if (activeMovieInfo) {
                    handleUpdateScene(activeMovieInfo.scene.id, { stage: matched });
                  }
                  const label = STAGE_PRESETS.find((s) => s.id === matched)?.label || matched;
                  onNotify(`Location matched to story: ${label}`, 'success');
                }}
                className="rounded border border-cyan-500/30 bg-cyan-500/12 px-2 py-0.5 text-[10px] font-medium text-cyan-200 transition-colors hover:border-cyan-400/50 hover:bg-cyan-500/20"
              >
                Auto Match
              </button>
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                {STAGE_PRESETS.find((s) => s.id === effectiveAvatar.stage)?.label || effectiveAvatar.stage}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stage environment preset selector">
            {QUICK_STAGE_PRESETS.map((env) => {
              const active = effectiveAvatar.stage === env.id;
              return (
                <button
                  key={env.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    updateAvatar({ stage: env.id });
                    if (activeMovieInfo) {
                      handleUpdateScene(activeMovieInfo.scene.id, { stage: env.id });
                    }
                  }}
                  className={`inline-flex flex-1 min-w-[105px] items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#E5484D] bg-[#E5484D]/18 text-white'
                      : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/20"
                    style={{ background: `linear-gradient(135deg, ${env.swatch} 48%, ${env.accent} 52%)` }}
                  />
                  <span>{env.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cinematic Studio Lighting Presets & Custom Key/Fill/Rim Control Panel */}
        <StudioLightingPanel
          value={studioLighting}
          onChange={updateStudioLighting}
          className={`mx-auto w-full ${
            aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
          }`}
        />

        {/* Interactive Facial Expression Picker */}
        <div
          className={`mx-auto w-full rounded-xl border border-white/10 bg-[#11161F] px-3 py-2.5 ${
            aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
          }`}
        >
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Face Expression</span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {expressionOverride}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Character facial expression">
            {FACE_EXPRESSION_PRESETS.map((preset) => {
              const active = expressionOverride === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setExpressionOverride(preset.id)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-[#E5484D]/70 bg-[#E5484D] text-white'
                      : 'border-white/10 bg-[#0A0D12] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact Timeline & Transport Controls */}
        <div
          className={`mx-auto w-full rounded-xl border border-white/10 bg-[#11161F] p-3.5 ${
            aspectMode === 'cinema' ? 'max-w-[540px]' : 'max-w-[380px]'
          }`}
        >
          <div className="mb-2.5 flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono tabular-nums text-slate-200">
              {formatTimecode(currentTime)} / {formatTimecode(durationSec)}
            </span>
            <span>
              {effectiveAvatar.voice} · {langMeta.shortLabel}
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              {activeMovieInfo
                ? `SC ${activeMovieInfo.index + 1}/${movieScenes.length}`
                : deliveryMode === 'song'
                  ? 'Song'
                  : 'Talk'}
            </span>
          </div>

          <div className="mb-3">
            <input
              type="range"
              aria-label="Timeline scrubber"
              min={0}
              max={durationSec}
              step={0.1}
              value={Math.min(currentTime, durationSec)}
              onChange={(e) => {
                const val = Number(e.target.value);
                setCurrentTime(val);
                wallClockAnchorRef.current = { startedAtMs: performance.now(), startTimeSec: val };
                lastSpokenSceneRef.current = null;
                if (!isMovieActive && audioRef.current && activeReel.audioBase64) {
                  try {
                    audioRef.current.currentTime = val;
                  } catch {
                    pendingSeekSecRef.current = val;
                  }
                }
              }}
              className="block h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
            />
            {activeReel.sfxCues && activeReel.sfxCues.length > 0 && (
              <div className="relative mt-1 h-2 w-full" aria-label="Pinned SFX cue markers">
                {activeReel.sfxCues.map((cue) => {
                  const pct = Math.max(1, Math.min(99, (cue.timeSec / Math.max(1, durationSec)) * 100));
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => {
                        setCurrentTime(cue.timeSec);
                        wallClockAnchorRef.current = {
                          startedAtMs: performance.now(),
                          startTimeSec: cue.timeSec,
                        };
                        lastSpokenSceneRef.current = null;
                        void triggerLiveSoundboardSfx(cue.sfxId, cue.volume, undefined, {
                          fadeInSec: cue.fadeInSec,
                          fadeOutSec: cue.fadeOutSec,
                        });
                      }}
                      title={`SFX: ${cue.label} at ${formatTimecode(cue.timeSec)}`}
                      style={{
                        left: `${pct}%`,
                        backgroundColor: cue.color || '#E5484D',
                      }}
                      className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-[#11161F] transition-transform hover:scale-150"
                    />
                  );
                })}
              </div>
            )}
            {isMovieActive && movieScenes.length > 1 && (
              <div className="mt-2 flex items-center gap-1">
                {movieScenes.map((sc, idx) => {
                  const widthPct = Math.max(8, (Math.max(0.8, sc.durationSec || 3) / durationSec) * 100);
                  const active = activeMovieInfo?.index === idx;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => handleJumpToScene(idx)}
                      style={{ flexBasis: `${widthPct}%` }}
                      title={`Jump to Scene ${idx + 1}: ${sc.title}`}
                      className={`h-5 rounded text-[10px] font-mono transition-colors ${
                        active
                          ? 'bg-[#E5484D]/25 text-[#FCA5A5] ring-1 ring-[#E5484D]/50'
                          : 'bg-[#18202C] text-slate-400 hover:bg-[#222C3B] hover:text-slate-200'
                      }`}
                    >
                      S{idx + 1}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {isMovieActive && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#151B26] px-2.5 py-1.5 text-[11px]">
              <div className="flex min-w-0 items-center gap-1.5 text-slate-300">
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#F87171]" />
                <span className="truncate">
                  {audioMix.trackId === 'none' && autoSelectedMoodId
                    ? `Auto Score: ${SOUNDTRACK_MOODS.find((m) => m.id === autoSelectedMoodId)?.label || 'Cinematic'} + SFX`
                    : autoMovieAudio
                      ? 'Auto Transition SFX & Footsteps On'
                      : 'Auto Movie Score & SFX Off'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAutoMovieAudio((prev) => !prev)}
                className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  autoMovieAudio
                    ? 'bg-[#E5484D]/25 text-[#FCA5A5] ring-1 ring-[#E5484D]/40'
                    : 'bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                {autoMovieAudio ? 'On' : 'Off'}
              </button>
            </div>
          )}

          <TimelineAudioMixer
            audioMix={audioMix}
            autoSelectedMoodId={autoSelectedMoodId}
            autoModeEnabled={autoModeEnabled}
            durationSec={durationSec}
            currentTimeSec={currentTime}
            isSynthesizing={synthesizingMusic}
            isPlaying={isPlaying}
            previewingTrackId={previewingTrackId}
            hasAttachedLabTrack={Boolean(soundtrackUrl)}
            attachedLabLabel={soundtrackLabel}
            hasCustomUpload={Boolean(customUploadUrl)}
            onChangeMix={updateAudioMix}
            onChangeMode={handleChangeMusicMode}
            onShuffleAutoTrack={handleShuffleAutoTrack}
            onSelectTrack={handleSelectMixTrack}
            onPreviewTrack={handlePreviewMixTrack}
            onUploadFile={handleUploadLocalMusic}
            onApplyBpm={handleApplyMixBpm}
            onSeek={(val) => {
              setCurrentTime(val);
              wallClockAnchorRef.current = { startedAtMs: performance.now(), startTimeSec: val };
              lastSpokenSceneRef.current = null;
              if (!isMovieActive && audioRef.current && activeReel.audioBase64) {
                try {
                  audioRef.current.currentTime = val;
                } catch {
                  pendingSeekSecRef.current = val;
                }
              }
              if (bgMusicRef.current && effectiveBgMusicUrl) {
                const loopDur =
                  Number.isFinite(bgMusicRef.current.duration) && bgMusicRef.current.duration > 0.2
                    ? bgMusicRef.current.duration
                    : 24;
                try {
                  bgMusicRef.current.currentTime = val % loopDur;
                } catch {
                  // Metadata loading
                }
              }
            }}
          />

          <TimelineSfxTriggerBar
            cues={activeReel.sfxCues ?? []}
            durationSec={durationSec}
            currentTimeSec={currentTime}
            muted={audioMix.muted}
            onUpdateCues={(nextCues) =>
              onUpdateReel({
                ...activeReel,
                sfxCues: nextCues,
              })
            }
            onSeek={(val) => {
              setCurrentTime(val);
              wallClockAnchorRef.current = { startedAtMs: performance.now(), startTimeSec: val };
              lastSpokenSceneRef.current = null;
              if (!isMovieActive && audioRef.current && activeReel.audioBase64) {
                try {
                  audioRef.current.currentTime = val;
                } catch {
                  pendingSeekSecRef.current = val;
                }
              }
              if (bgMusicRef.current && effectiveBgMusicUrl) {
                const loopDur =
                  Number.isFinite(bgMusicRef.current.duration) && bgMusicRef.current.duration > 0.2
                    ? bgMusicRef.current.duration
                    : 24;
                try {
                  bgMusicRef.current.currentTime = val % loopDur;
                } catch {
                  // Metadata loading
                }
              }
            }}
            onNotify={onNotify}
          />

          {audioMutedNotice && audioMix.muted && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
              <span>Audio mixer is muted — playback is silent.</span>
              <button
                type="button"
                onClick={() => {
                  updateAudioMix({ muted: false });
                  setAudioMutedNotice(false);
                }}
                className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-400/30"
              >
                Unmute
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5484D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#d53f44] transition-colors whitespace-nowrap"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? 'Pause' : isMovieActive ? 'Play Movie' : 'Play'}
              </button>
              <button
                type="button"
                onClick={handleResetPlayback}
                aria-label="Restart preview"
                className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#18202C] p-2 text-slate-300 hover:text-white transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCaptureThumbnail}
                aria-label="Download thumbnail"
                title={`Save ${renderQuality === 'uhd_4k' ? '4K UHD' : '1080p HD'} PNG snapshot`}
                className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#18202C] p-2 text-slate-300 hover:text-white transition-colors"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <input
                ref={quickImageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleQuickImageTo3DChange(e)}
              />
              <button
                type="button"
                disabled={quickConvertingImage}
                onClick={() => quickImageInputRef.current?.click()}
                data-testid="quick-image-to-3d-btn"
                title="One-click import image and convert to a full-featured 3D avatar for your video"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5484D]/45 bg-[#E5484D]/12 px-2.5 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[#E5484D]/22 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {quickConvertingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                {quickConvertingImage ? 'Converting…' : 'Image → 3D'}
              </button>
              {onSaveArtifacts && (
                <button
                  type="button"
                  onClick={handleSaveFreeArtifactsBundle}
                  aria-label="Save free artifacts"
                  title="Save SRT, VTT, Storyboard, SEO Pack, JSON & Snapshot to Free Artifacts"
                  className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#18202C] p-2 text-slate-300 hover:border-emerald-400/45 hover:text-emerald-300 transition-colors"
                >
                  <FolderArchive className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportVideo}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#18202C] px-3 py-2 text-xs font-medium text-slate-100 hover:bg-[#222C3B] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              {exporting
                ? `Exporting ${exportPct}%`
                : aspectMode === 'cinema'
                  ? `Export ${renderQuality === 'uhd_4k' ? '4K' : 'HD'} Movie`
                  : `Export ${renderQuality === 'uhd_4k' ? '4K' : 'HD'} .webm`}
            </button>
          </div>

          {onSaveArtifacts && onOpenArtifacts && (
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/8 pt-2 text-[11px] text-slate-400">
              <span>Free Plan Artifacts · Zero API cost</span>
              <button
                type="button"
                onClick={onOpenArtifacts}
                className="font-medium text-slate-200 hover:text-[#FCA5A5] transition-colors"
              >
                Open Library →
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right column: Studio Production Inspector */}
      <section className="rounded-xl border border-white/10 bg-[#11161F]">
        {/* Segmented Inspector Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 px-4 py-3">
          <div role="tablist" aria-label="Studio inspector tabs" className="flex items-center gap-1 rounded-lg bg-[#0A0D12] p-1 overflow-x-auto">
            {(
              [
                { id: 'script', label: 'Script', aria: 'Script & Voice' },
                { id: 'movies', label: movieScenes.length > 0 ? `Movie (${movieScenes.length})` : 'Movie Scenes', aria: 'Movie Scenes' },
                { id: 'avatar', label: '3D Avatar', aria: '3D Avatar' },
                { id: 'brand', label: 'Brand', aria: 'Brand & Stage' },
                { id: 'tags', label: 'Tags', aria: 'Tags & Schedule' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-label={item.aria}
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-[#1C2432] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onScheduleReel(activeReel)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5484D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d53f44] transition-colors whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Queue
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {tab === 'script' && (
            <div className="space-y-5">
              {activeReel.storyPlot && (
                <div className="rounded-lg border border-[#E5484D]/25 bg-[#0D121A] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#FCA5A5]">
                      Auto-Pilot Story Plot · {activeReel.storyPlot.genre}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200">{activeReel.storyPlot.logline}</p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded bg-[#11161F] p-2">
                      <span className="block font-mono text-[10px] text-slate-500">SETUP</span>
                      <span className="text-slate-300">{activeReel.storyPlot.plotActs.setup}</span>
                    </div>
                    <div className="rounded bg-[#11161F] p-2">
                      <span className="block font-mono text-[10px] text-slate-500">CONFLICT</span>
                      <span className="text-slate-300">{activeReel.storyPlot.plotActs.conflict}</span>
                    </div>
                    <div className="rounded bg-[#11161F] p-2">
                      <span className="block font-mono text-[10px] text-slate-500">TWIST</span>
                      <span className="text-slate-300">{activeReel.storyPlot.plotActs.twist}</span>
                    </div>
                    <div className="rounded bg-[#11161F] p-2">
                      <span className="block font-mono text-[10px] text-slate-500">RESOLUTION</span>
                      <span className="text-slate-300">{activeReel.storyPlot.plotActs.resolution}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Language & Delivery Mode Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#0D121A] px-4 py-3">
                <label className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                    <Globe className="h-3.5 w-3.5 text-[#E5484D]" />
                    Language
                  </span>
                  <select
                    aria-label="Voiceover and subtitle language"
                    data-testid="studio-language-select"
                    value={language}
                    onChange={(e) => {
                      const nextLang = e.target.value as ContentLanguage;
                      onUpdateReel({
                        ...activeReel,
                        language: nextLang,
                        avatar: { ...activeReel.avatar, language: nextLang },
                        durationSec: estimateScriptDurationSec(activeReel.script, nextLang),
                        audioBase64: undefined,
                      });
                    }}
                    className="rounded-lg border border-white/12 bg-[#161D28] px-3 py-1.5 text-xs font-medium text-white focus:border-[#E5484D] focus:outline-none"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-slate-400">Delivery</span>
                  <div className="flex items-center gap-1 rounded-lg bg-[#161D28] p-1">
                    {(
                      [
                        { id: 'talk', label: 'Voice Talk' },
                        {
                          id: 'song',
                          label:
                            language === 'hi-IN' || language === 'hinglish'
                              ? 'Hindi Song'
                              : `${langMeta.name} Song`,
                        },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onUpdateReel({
                            ...activeReel,
                            deliveryMode: m.id,
                            audioBase64: undefined,
                          })
                        }
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          deliveryMode === m.id
                            ? 'bg-[#1C2432] text-white ring-1 ring-white/15'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick AI Script / 3D Cartoon Movie Generator */}
              <div className="rounded-lg border border-[#E5484D]/30 bg-[#121620] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label htmlFor="topic-prompt" className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Sparkles className="h-3.5 w-3.5 text-[#E5484D]" />
                      {deliveryMode === 'song'
                        ? 'AI Song Lyrics & 3D Animated Reel'
                        : 'AI Text → Script & 3D Cartoon Movie'}
                    </label>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Describe any idea or paste your text—AI writes the script and converts it into a 3D cartoon movie with matched facial expressions for every scene.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Cartoon movie duration"
                      value={cartoonDurationSec}
                      onChange={(e) => setCartoonDurationSec(Number(e.target.value) || 45)}
                      className="rounded-md border border-white/10 bg-[#18202C] px-2 py-1 text-[11px] text-white focus:border-[#E5484D] focus:outline-none"
                    >
                      <option value={30}>~30s Short</option>
                      <option value={45}>~45s Movie</option>
                      <option value={65}>~65s Story</option>
                      <option value={90}>~90s Film</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setCartoonCastMulti((v) => !v)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        cartoonCastMulti
                          ? 'border-[#E5484D]/50 bg-[#E5484D]/12 text-[#FCA5A5]'
                          : 'border-white/10 bg-[#18202C] text-slate-300'
                      }`}
                    >
                      {cartoonCastMulti ? 'Multi-Cast (4)' : 'Solo Star'}
                    </button>
                  </div>
                </div>
                <textarea
                  id="topic-prompt"
                  rows={2}
                  value={topicPrompt}
                  onChange={(e) => setTopicPrompt(e.target.value)}
                  placeholder={
                    deliveryMode === 'song'
                      ? language === 'ur-IN'
                        ? 'مثال: AI سے روزانہ ریلز بنانے پر ایک خوشگوار اردو گانا'
                        : language === 'ks-IN'
                          ? 'مثال: کشمیر کس خوبصورتی تہٕ دوستی پیٹھ اَکھ خوبصورت کٲشُر بٲتھ'
                          : language === 'pa-IN'
                            ? 'ਉਦਾਹਰਨ: ਦੋਸਤੀ ਅਤੇ ਖੁਸ਼ੀਆਂ ਉੱਤੇ ਇੱਕ ਮਜ਼ੇਦਾਰ ਪੰਜਾਬੀ ਗੀਤ'
                            : language === 'hi-IN' || language === 'hinglish'
                              ? 'जैसे: AI से रोज़ रील्स बनाने पर मज़ेदार हिंदी गाना'
                              : `Example: Upbeat ${langMeta.name} jingle about creating 3D animated Shorts`
                      : language === 'ur-IN'
                        ? 'مثال: ایک چھوٹا روبوٹ بارش میں ایک گمشدہ کتے کے بچے سے ملتا ہے اور دوستی سیکھتا ہے'
                        : language === 'ks-IN'
                          ? 'مثال: ڈَل جھیل پیٹھ اَکھ لۆکُٹ شکرہ والا تہٕ دوستی ہُنٛد خوبصورت قصہٕ'
                          : language === 'pa-IN'
                            ? 'ਉਦਾਹਰਨ: ਇੱਕ ਛੋਟਾ ਰੋਬੋਟ ਮੀਂਹ ਵਿੱਚ ਗੁਆਚੇ ਕਤੂਰੇ ਨੂੰ ਮਿਲਦਾ ਹੈ ਅਤੇ ਦੋਸਤੀ ਸਿੱਖਦਾ ਹੈ'
                            : language === 'es-ES'
                              ? 'Ejemplo: Un pequeño robot encuentra un cachorro perdido bajo la lluvia y aprende a reír'
                              : language === 'fr-FR'
                                ? 'Exemple : Un petit robot trouve un chiot perdu sous la pluie et apprend à rire'
                                : language === 'ja-JP'
                                  ? '例：雨の中で迷子の子犬を見つけた小さなロボットが笑顔を学ぶ物語'
                                  : language === 'en-US'
                                    ? 'Example: A shy robot finds a lost puppy in the rain and learns how to laugh and make friends'
                                    : 'जैसे: एक छोटा रोबोट बारिश में एक खोए हुए पिल्ले से मिलता है और दोस्ती व हंसना सीखता है'
                  }
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#161D28] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#E5484D] focus:outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGenerateCartoonMovie()}
                    disabled={generatingCartoonMovie || generatingScript}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E5484D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d53f44] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {generatingCartoonMovie ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
                    {generatingCartoonMovie
                      ? 'Creating Script & 3D Cartoon Movie...'
                      : 'Generate Script & 3D Cartoon Movie'}
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateScript}
                    disabled={generatingScript || generatingCartoonMovie}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-[#1F2937] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2A374A] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {generatingScript ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                    {generatingScript ? 'Writing...' : 'Script Only'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="reel-title" className="mb-1.5 block text-xs font-medium text-slate-400">
                    Reel Title
                  </label>
                  <input
                    id="reel-title"
                    type="text"
                    value={activeReel.title}
                    onChange={(e) => onUpdateReel({ ...activeReel, title: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-sm text-white focus:border-[#E5484D] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reel-hook" className="mb-1.5 block text-xs font-medium text-slate-400">
                    Opening 3-Second Hook
                  </label>
                  <input
                    id="reel-hook"
                    type="text"
                    value={activeReel.hook}
                    onChange={(e) => onUpdateReel({ ...activeReel, hook: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-sm text-white focus:border-[#E5484D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="reel-script" className="font-medium text-slate-400">
                    {deliveryMode === 'song' ? 'Hindi Song / Jingle Lyrics' : 'Spoken Voiceover Script'}
                  </label>
                  <span className="font-mono tabular-nums text-slate-400">
                    {activeReel.script.trim().split(/\s+/).filter(Boolean).length} words
                    <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                    ~{estimateScriptDurationSec(activeReel.script, language)}s runtime
                  </span>
                </div>
                <textarea
                  id="reel-script"
                  rows={5}
                  value={activeReel.script}
                  onChange={(e) =>
                    onUpdateReel({
                      ...activeReel,
                      script: e.target.value,
                      durationSec: estimateScriptDurationSec(e.target.value, language),
                    })
                  }
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 focus:border-[#E5484D] focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-amber-200/85">
                    Compulsory ending on every video:{' '}
                    <span className="font-semibold text-white">&ldquo;{MANDATORY_OUTRO}&rdquo;</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleGenerateCartoonMovie(activeReel.script)}
                    disabled={generatingCartoonMovie || !activeReel.script.trim()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E5484D]/40 bg-[#E5484D]/12 px-3 py-1.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#E5484D]/22 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {generatingCartoonMovie ? <Loader2 className="h-3 w-3 animate-spin" /> : <Film className="h-3 w-3" />}
                    Convert This Script to 3D Cartoon Movie
                  </button>
                </div>
              </div>

              {/* Synchronized Voiceover Synthesis Controls */}
              <div className="border-t border-white/10 pt-5">
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white">
                      {deliveryMode === 'song'
                        ? `Synchronized ${langMeta.name} Song Voice`
                        : `Synchronized ${langMeta.name} Voiceover`}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Generates studio {langMeta.name} ({langMeta.ttsLang}) WAV audio synced to cartoon lip-sync and character gestures.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSynthesizeVoiceover}
                    disabled={synthesizing}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#E5484D]/50 bg-[#E5484D]/15 px-4 py-2 text-xs font-semibold text-[#F87171] hover:bg-[#E5484D]/25 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {synthesizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Volume2 className="h-3.5 w-3.5" />}
                    {synthesizing
                      ? 'Synthesizing...'
                      : deliveryMode === 'song'
                        ? `Generate ${langMeta.name} Song Voice`
                        : `Generate ${langMeta.name} Voiceover`}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {VOICES.map((v) => {
                    const active = activeReel.avatar.voice === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => updateAvatar({ voice: v.id })}
                        className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#E5484D] bg-[#E5484D]/12 text-white'
                            : 'border-white/8 bg-[#18202C] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div className="text-xs font-semibold">{v.label}</div>
                        <div className="truncate text-[11px] text-slate-400">{v.note}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Per-Character Voice Pitch & Speed Control */}
                <div
                  className="mt-4 space-y-3.5 rounded-xl border border-white/10 bg-[#141A24] p-3.5"
                  data-testid="voice-tone-panel"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-2 text-xs font-semibold text-white">
                        Character Voice Pitch & Speed
                        {naturalVoiceEnabled && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                            Natural 1.0×
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {naturalVoiceEnabled
                          ? 'Locked to natural human tone (1.0×) so voices feel warm and realistic.'
                          : 'Customize vocal tone and delivery tempo for each character individually.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="natural-voice-toggle-btn"
                        onClick={() => handleSetNaturalVoice(!naturalVoiceEnabled)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          naturalVoiceEnabled
                            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                            : 'border-white/12 bg-[#1B2330] text-slate-300 hover:border-emerald-400/40 hover:text-emerald-200'
                        }`}
                      >
                        {naturalVoiceEnabled ? 'Natural Locked' : 'Keep Natural'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePreviewVoiceTone(selectedToneCharacterId)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5484D]/45 bg-[#E5484D]/15 px-2.5 py-1 text-[11px] font-medium text-[#FCA5A5] transition-colors hover:bg-[#E5484D]/25"
                      >
                        <Volume2 className="h-3 w-3" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetNaturalVoice(true)}
                        className="rounded-md border border-white/12 bg-[#1B2330] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  {/* Character target selector */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {AVATAR_PRESETS.map((preset) => {
                      const active = selectedToneCharacterId === preset.id;
                      const presetTone = resolveCharacterVoiceTone(activeReel.avatar, preset.id);
                      const customized =
                        Math.abs(presetTone.pitch - 1.0) >= 0.02 ||
                        Math.abs(presetTone.speed - 1.0) >= 0.02;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setSelectedToneCharacterId(preset.id)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                              : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {preset.name}
                          {customized && (
                            <span className="ml-1.5 font-mono text-[10px] text-amber-300">
                              {presetTone.pitch.toFixed(1)}/{presetTone.speed.toFixed(1)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <label htmlFor="voice-pitch-range" className="text-slate-300">
                          Voice Pitch
                        </label>
                        <span className="font-mono tabular-nums text-[11px] text-white">
                          {formatVoicePitchLabel(selectedToneProfile.pitch)}
                        </span>
                      </div>
                      <input
                        id="voice-pitch-range"
                        type="range"
                        min={VOICE_PITCH_MIN}
                        max={VOICE_PITCH_MAX}
                        step={0.02}
                        value={selectedToneProfile.pitch}
                        onChange={(e) =>
                          updateCharacterVoiceTone(selectedToneCharacterId, {
                            pitch: Number(e.target.value),
                          })
                        }
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                      />
                      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                        <span>Deep</span>
                        <span>Natural</span>
                        <span>Bright</span>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <label htmlFor="voice-speed-range" className="text-slate-300">
                          Delivery Speed
                        </label>
                        <span className="font-mono tabular-nums text-[11px] text-white">
                          {formatVoiceSpeedLabel(selectedToneProfile.speed)}
                        </span>
                      </div>
                      <input
                        id="voice-speed-range"
                        type="range"
                        min={VOICE_SPEED_MIN}
                        max={VOICE_SPEED_MAX}
                        step={0.02}
                        value={selectedToneProfile.speed}
                        onChange={(e) =>
                          updateCharacterVoiceTone(selectedToneCharacterId, {
                            speed: Number(e.target.value),
                          })
                        }
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                      />
                      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                        <span>Slow</span>
                        <span>Normal</span>
                        <span>Fast</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Timed Caption Preview List */}
              <div className="border-t border-white/10 pt-4">
                <div className="mb-2 text-xs font-medium text-slate-400">
                  Synced Subtitle Cues ({cues.length})
                </div>
                <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                  {cues.map((cue) => {
                    const active = currentTime >= cue.startSec && currentTime < cue.endSec;
                    return (
                      <button
                        key={cue.id}
                        type="button"
                        onClick={() => setCurrentTime(cue.startSec)}
                        className={`flex w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                          active ? 'bg-[#E5484D]/18 text-white' : 'text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                          {formatTimecode(cue.startSec)}
                        </span>
                        <span className="truncate">{cue.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'movies' && (
            <MovieScenesPanel
              scenes={movieScenes}
              activeSceneIndex={activeMovieInfo?.index ?? -1}
              multiCast={multiCast}
              language={language}
              cinematicFx={cinematicFx}
              generatingScenes={generatingScenes}
              generatingLongMovie={generatingLongMovie}
              synthesizingSceneId={synthesizingSceneId}
              synthesizingAllVoices={synthesizingAllVoices}
              exporting={exporting}
              exportPct={exportPct}
              onToggleMultiCast={setMultiCast}
              onUpdateCinematicFx={updateCinematicFx}
              onGenerateLongMovie={handleGenerateLongMovie}
              onGenerateAiScenes={handleGenerateAiMovieScenes}
              onAutoSplitLocal={handleAutoSplitMovie}
              onGenerateAllVoices={handleGenerateAllSceneVoices}
              onGenerateSceneVoice={handleGenerateSceneVoice}
              onExportMovie={handleExportVideo}
              onJumpToScene={handleJumpToScene}
              onUpdateScene={handleUpdateScene}
              onAddScene={handleAddScene}
              onDeleteScene={handleDeleteScene}
              onMoveScene={handleMoveScene}
              renderQuality={renderQuality}
              onApplyExportPreset={(presetId) => {
                const preset = EXPORT_QUICK_PRESETS.find((p) => p.id === presetId);
                if (!preset) return;
                setRenderQuality(preset.renderQuality);
                updateCinematicFx(preset.cinematicFx);
                onNotify(`Applied ${preset.label} export preset.`, 'success');
              }}
            />
          )}

          {tab === 'avatar' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5484D]/25 bg-[#161D28] px-4 py-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white">
                    Cast Rig & Outfit Manager Drawer
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Preview facial rigs, swap outfits, test expressions, and reassign cast across all scenes side-by-side.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openRigDrawer()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E5484D] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#d63d42]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Open Drawer
                </button>
              </div>

              <ImageTo3DPanel
                avatar={activeReel.avatar}
                sceneCount={movieScenes.length}
                savedAvatars={savedCustomAvatars}
                existingAvatars={existingAvatarSignatures}
                previewAnimClip={previewAnimClip}
                onPreviewAnimClip={setPreviewAnimClip}
                onUpdateGeneratedBlueprint={(next) =>
                  handleUpdateGeneratedBlueprint(activeReel.avatar.id, next)
                }
                onApplyConvertedAvatar={(patch, dnaLabel, source) =>
                  handleApplyConvertedAvatar(patch, dnaLabel, source, false)
                }
                onUpdatePortrait={handleUpdateActivePortrait}
                onUseInAllScenes={() => handleSetLeadAllScenes(activeReel.avatar.id)}
                onSelectSavedAvatar={handleSelectSavedAvatar}
                onDeleteSavedAvatar={handleDeleteSavedAvatar}
                onNotify={onNotify}
              />

              <div className="rounded-xl border border-white/10 bg-[#141A24] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white">
                      3D Avatar Files (.FBX / .GLB / .GLTF / .VRM)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      Import rigged <span className="text-slate-200">.fbx</span>,{' '}
                      <span className="text-slate-200">.glb</span>,{' '}
                      <span className="text-slate-200">.gltf</span>, or{' '}
                      <span className="text-slate-200">.vrm</span> avatars onto the stage (multi-select
                      supported). Export the active rig as <span className="text-slate-200">.glb</span> or
                      download all avatar files together as a <span className="text-slate-200">.zip</span>.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={externalFileInputRef}
                      type="file"
                      multiple
                      accept={EXTERNAL_AVATAR_ACCEPT}
                      className="hidden"
                      onChange={(e: ChangeEvent<HTMLInputElement>) => {
                        const files = e.target.files;
                        if (files && files.length > 0) {
                          handleImportExternalAvatarFiles(files);
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={externalAvatarLoading}
                      onClick={() => externalFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5484D] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#d63d42] disabled:opacity-60"
                    >
                      {externalAvatarLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {externalAvatarLoading ? 'Loading…' : 'Import .FBX / .GLB'}
                    </button>
                    <button
                      type="button"
                      disabled={exportingAvatarGlb}
                      onClick={handleDownloadActiveAvatarGlb}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1B2330] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-60"
                      title="Export the currently active 3D avatar as a binary .glb file"
                    >
                      {exportingAvatarGlb ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {exportingAvatarGlb ? 'Exporting…' : 'Export .GLB'}
                    </button>
                    <button
                      type="button"
                      disabled={exportingAvatarZip}
                      onClick={handleDownloadAvatarPackZip}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1B2330] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-60"
                      title="Download all imported .fbx/.glb avatar files plus active .glb export as a .zip archive"
                    >
                      {exportingAvatarZip ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderArchive className="h-3.5 w-3.5" />
                      )}
                      {exportingAvatarZip
                        ? 'Zipping…'
                        : externalAvatarLibrary.length > 0
                          ? `Download .ZIP (${externalAvatarLibrary.length})`
                          : 'Download .ZIP'}
                    </button>
                  </div>
                </div>

                {externalAvatarInfo && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#1B2330] px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 rounded bg-[#E5484D]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#ff8b8f]">
                          {externalAvatarInfo.format}
                        </span>
                        <span className="truncate font-mono text-xs text-white">
                          {externalAvatarInfo.fileName}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span>
                          {externalAvatarInfo.meshCount} meshes
                          {externalAvatarInfo.hasBones ? ' · Hand & Head Gestures' : ''}
                          {externalAvatarInfo.hasLipSync
                            ? externalAvatarInfo.hasNativeVisemes
                              ? ' · 15-Viseme Lip-Sync'
                              : externalAvatarInfo.hasJawBone && !externalAvatarInfo.hasFaceMorphs
                                ? ' · Jaw Lip-Sync'
                                : ' · Lip-Sync'
                            : ''}
                          {externalAvatarInfo.hasFaceMorphs ? ' · Face Morphs' : ''}
                          {externalAvatarInfo.hasEyeBones ? ' · Eye Gaze' : ''}
                          {externalAvatarInfo.hasBlink ? ' · Blink' : ''}
                          {externalAvatarInfo.animationCount > 0
                            ? ` · ${externalAvatarInfo.animationCount} clip${externalAvatarInfo.animationCount > 1 ? 's' : ''}`
                            : ''}
                        </span>
                        {externalAvatarInfo.autoAnimated && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                            Auto-Animated &amp; Saved
                          </span>
                        )}
                      </div>
                      {!externalAvatarInfo.hasFaceMorphs && !externalAvatarInfo.hasJawBone && (
                        <p className="mt-1.5 rounded border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
                          Hand gestures, head acting, and wrist/finger motion are live. This file has no facial blendshapes or jaw bone—for visible mouth lip-sync &amp; face impressions, import a face-rigged <span className="font-mono">.glb</span> (Ready Player Me, Avaturn, or ARKit/VRM).
                        </p>
                      )}
                      {externalAvatarInfo.animationNames && externalAvatarInfo.animationNames.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <label htmlFor="ext-avatar-clip-select" className="text-[10px] uppercase tracking-wider text-slate-400">
                            Animation
                          </label>
                          <select
                            id="ext-avatar-clip-select"
                            value={externalAvatarClip || AUTO_CLIP_MODE}
                            onChange={(e) => setExternalAvatarClip(e.target.value)}
                            className="rounded-md border border-white/12 bg-[#141A24] px-2 py-1 text-[11px] text-slate-100 focus:border-[#E5484D] focus:outline-none"
                          >
                            <option value={AUTO_CLIP_MODE}>Auto (Match Words &amp; Emotion)</option>
                            {externalAvatarInfo.animationNames.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExternalAvatarFlip((prev) => !prev)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          externalAvatarFlip
                            ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                            : 'border-white/12 bg-[#141A24] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <FlipHorizontal2 className="h-3 w-3" />
                        Flip 180°
                      </button>
                      {externalAvatarFile && (
                        <button
                          type="button"
                          onClick={() => triggerBlobDownload(externalAvatarFile, externalAvatarFile.name)}
                          className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#141A24] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                        >
                          <Download className="h-3 w-3" />
                          .{externalAvatarInfo.format.toUpperCase()}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setExternalAvatarFile(null);
                          setExternalAvatarInfo(null);
                          setExternalAvatarFlip(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#141A24] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        Use Built-In Cast
                      </button>
                    </div>
                  </div>
                )}

                {externalAvatarLibrary.length > 0 && (
                  <div className="mt-3 space-y-1.5 rounded-lg border border-white/8 bg-[#0E131B] p-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-300">
                        Pack Library ({externalAvatarLibrary.length} file
                        {externalAvatarLibrary.length > 1 ? 's' : ''})
                      </span>
                      <span className="text-slate-500">Click any file to load on stage</span>
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {externalAvatarLibrary.map((file) => {
                        const fmt = getExternalAvatarFormat(file.name) || 'glb';
                        const isActive = externalAvatarFile?.name === file.name;
                        return (
                          <div
                            key={`${file.name}-${file.size}`}
                            className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-[11px] transition-colors ${
                              isActive
                                ? 'border-[#E5484D]/70 bg-[#E5484D]/12 text-white'
                                : 'border-white/8 bg-[#141A24] text-slate-300 hover:border-white/20'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (!isActive) {
                                  setExternalAvatarLoading(true);
                                  setExternalAvatarFlip(false);
                                  setExternalAvatarFile(file);
                                }
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <span className="shrink-0 rounded bg-white/8 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-slate-200">
                                {fmt}
                              </span>
                              <span className="truncate font-mono">{file.name}</span>
                              <span className="shrink-0 text-[10px] text-slate-500">
                                {formatFileSize(file.size)}
                              </span>
                            </button>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => triggerBlobDownload(file, file.name)}
                                className="rounded p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                                title={`Download ${file.name}`}
                              >
                                <Download className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveExternalAvatarFromLibrary(file.name)}
                                className="rounded p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-[#ff8b8f]"
                                title={`Remove ${file.name}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mt-3 space-y-2 border-t border-white/8 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-white">
                        Free 3D Characters (Ready to Load)
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Verified rigged <span className="text-slate-200">.fbx</span> &amp; <span className="text-slate-200">.glb</span> models from Mixamo, Ready Player Me &amp; Three.js — click any character to load directly onto the stage with lip-sync, actions, emotions &amp; hand gestures.
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {FREE_READY_AVATARS.map((preset) => {
                      const isActive =
                        externalAvatarFile?.name.toLowerCase() === preset.fileName.toLowerCase();
                      const isLoadingThis = loadingFreeAvatarId === preset.id;
                      const inPack = externalAvatarLibrary.some(
                        (item) => item.name.toLowerCase() === preset.fileName.toLowerCase()
                      );
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={Boolean(loadingFreeAvatarId) || externalAvatarLoading}
                          onClick={() => handleLoadFreeAvatar(preset)}
                          className={`group flex items-start justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-60 ${
                            isActive
                              ? 'border-[#E5484D] bg-[#E5484D]/14 text-white'
                              : 'border-white/10 bg-[#18202C] text-slate-200 hover:border-white/25 hover:bg-[#1E2735]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                                style={{ backgroundColor: preset.accentColor }}
                                aria-hidden="true"
                              />
                              <span className="truncate text-xs font-semibold text-white">
                                {preset.name}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-slate-400">
                                {preset.sizeLabel}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {preset.subtitle}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                                  preset.formatLabel === 'FBX'
                                    ? 'bg-violet-500/20 text-violet-200 border border-violet-400/30'
                                    : 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/25'
                                }`}
                              >
                                {preset.formatLabel}
                              </span>
                              <span className="rounded bg-white/6 px-1.5 py-0.5 font-mono text-slate-300">
                                {preset.sourceLabel}
                              </span>
                              {inPack && !isActive && (
                                <span className="text-emerald-300">In Pack</span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`mt-0.5 shrink-0 rounded-md border px-2 py-1 text-[10px] font-medium ${
                              isActive
                                ? 'border-[#E5484D]/70 bg-[#E5484D]/25 text-white'
                                : 'border-white/12 bg-[#11161F] text-slate-300 group-hover:border-white/25 group-hover:text-white'
                            }`}
                          >
                            {isLoadingThis ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : isActive ? (
                              'Active'
                            ) : (
                              'Use'
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/8 px-3 py-2.5 text-[11px] leading-relaxed text-slate-300">
                    <div className="font-semibold text-cyan-200">
                      For 100% Photorealistic Human Faces, Hair &amp; Cloth
                    </div>
                    <p className="mt-1 text-slate-300">
                      Import any sculpted humanoid <span className="font-mono text-white">.glb</span> or{' '}
                      <span className="font-mono text-white">.fbx</span> from{' '}
                      <span className="text-white">Mixamo</span>,{' '}
                      <span className="text-white">Ready Player Me</span>,{' '}
                      <span className="text-white">Avaturn</span>, or{' '}
                      <span className="text-white">Sketchfab (CC0)</span>. Imported humans automatically receive realistic skin, double-sided hair cards, glossy eye catchlights, matte fabric shading, viseme lip-sync, and emotion-matched animations.
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/8 pt-2.5 text-[11px] text-slate-400">
                  <span className="text-slate-500">More free websites:</span>
                  {[
                    { label: 'Mixamo', href: 'https://www.mixamo.com/' },
                    { label: 'Ready Player Me', href: 'https://readyplayer.me/' },
                    { label: 'VRoid Studio', href: 'https://vroid.com/en/studio' },
                    { label: 'Sketchfab CC0', href: 'https://sketchfab.com/features/free-3d-models' },
                    { label: 'Blender', href: 'https://www.blender.org/' },
                  ].map((tool) => (
                    <a
                      key={tool.label}
                      href={tool.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-300 transition-colors hover:text-white"
                    >
                      {tool.label}
                      <ExternalLink className="h-2.5 w-2.5 text-slate-500" />
                    </a>
                  ))}
                </div>

                <p className="mt-2 text-[11px] text-slate-500">
                  Free-tier Gemini AI scripts, storyboards, and voiceover stay 100% free — add your{' '}
                  <span className="font-mono text-slate-400">GEMINI_API_KEY</span> in Settings → Secrets.
                </p>
              </div>

              {savedCustomAvatars.length > 0 && (
                <div className="rounded-xl border border-emerald-500/25 bg-[#101820] p-3.5">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      My Saved Human 3D Avatars
                    </h3>
                    <span className="font-mono text-[11px] tabular-nums text-emerald-300">
                      {savedCustomAvatars.length} saved
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {savedCustomAvatars.map((item) => {
                      const isActive = Boolean(
                        !externalAvatarInfo &&
                          ((item.patch.generatedBlueprint?.id &&
                            activeReel.avatar.generatedBlueprint?.id ===
                              item.patch.generatedBlueprint.id) ||
                            (item.patch.portrait?.dataUrl &&
                              activeReel.avatar.portrait?.dataUrl === item.patch.portrait.dataUrl))
                      );
                      const thumb = item.patch.portrait?.dataUrl;
                      return (
                        <div
                          key={item.id}
                          className={`group flex items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                            isActive
                              ? 'border-[#E5484D] bg-[#E5484D]/10'
                              : 'border-white/10 bg-[#151E2A] hover:border-white/25'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectSavedAvatar(item)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={item.label}
                                className="h-12 w-12 shrink-0 rounded-lg border border-white/15 object-cover"
                              />
                            ) : (
                              <span
                                className="h-12 w-12 shrink-0 rounded-lg border border-white/15"
                                style={{
                                  backgroundColor: item.patch.primaryColor || '#2563EB',
                                }}
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-display text-xs font-semibold text-white">
                                  {item.label}
                                </span>
                                {isActive && (
                                  <span className="rounded bg-[#E5484D]/25 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#FCA5A5]">
                                    Active
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                                <span className="truncate">
                                  {item.patch.generatedBlueprint
                                    ? `${item.patch.generatedBlueprint.headStyle.hairStyle.replace(/_/g, ' ')} · ${item.patch.generatedBlueprint.outfitStyle.torso.replace(/_/g, ' ')}`
                                    : 'Human 3D'}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  {[
                                    item.patch.skinTone,
                                    item.patch.hairColor,
                                    item.patch.primaryColor,
                                  ]
                                    .filter(Boolean)
                                    .map((hex, idx) => (
                                      <span
                                        key={`${item.id}-${idx}`}
                                        style={{ backgroundColor: hex }}
                                        className="h-2.5 w-2.5 rounded-full ring-1 ring-white/20"
                                      />
                                    ))}
                                </span>
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedAvatar(item.id)}
                            aria-label={`Delete ${item.label}`}
                            title="Delete saved avatar"
                            className="shrink-0 rounded-lg border border-white/10 bg-[#1A2432] p-1.5 text-slate-400 opacity-80 transition-colors hover:border-[#E5484D]/50 hover:text-[#FCA5A5] group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Select 3D Cartoon Character</h3>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">
                    {filteredAvatarPresets.length} of {AVATAR_PRESETS.length} shown
                  </span>
                </div>

                {/* Quick-filter genre bar + Expression & Lighting dropdowns */}
                <div className="mb-3 space-y-2">
                  <div
                    role="tablist"
                    aria-label="Filter avatars by genre"
                    className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/8 bg-[#101620] p-1.5"
                  >
                    {AVATAR_GENRE_OPTIONS.map((option) => {
                      const active = avatarGenreFilter === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-testid={`avatar-genre-pill-${option.id}`}
                          onClick={() => setAvatarGenreFilter(option.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                            active
                              ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                              : 'border-white/8 bg-[#151C28] text-slate-400 hover:border-white/20 hover:text-slate-200'
                          }`}
                        >
                          <span>{option.label}</span>
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              active ? 'text-[#FCA5A5]' : 'text-slate-500'
                            }`}
                          >
                            {avatarGenreCounts[option.id]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                        Expression
                      </span>
                      <select
                        aria-label="Filter avatars by expression"
                        data-testid="avatar-expression-filter"
                        value={avatarExpressionFilter}
                        onChange={(e) => {
                          const next = e.target.value as 'all' | Exclude<FaceExpressionPreset, 'auto'>;
                          setAvatarExpressionFilter(next);
                          setExpressionOverride(next === 'all' ? 'auto' : next);
                        }}
                        className="w-full rounded-lg border border-white/10 bg-[#101620] px-2.5 py-1.5 text-xs text-white focus:border-[#E5484D] focus:outline-none"
                      >
                        <option value="all">All Expressions (Auto)</option>
                        {FACE_EXPRESSION_PRESETS.filter((p) => p.id !== 'auto').map((expr) => (
                          <option key={expr.id} value={expr.id}>
                            {expr.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                        Lighting Style
                      </span>
                      <select
                        aria-label="Filter avatars by lighting style"
                        data-testid="avatar-lighting-filter"
                        value={avatarLightingFilter}
                        onChange={(e) => {
                          const next = e.target.value as 'all' | AvatarConfig['stage'];
                          setAvatarLightingFilter(next);
                          if (next !== 'all') {
                            updateAvatar({ stage: next });
                          }
                        }}
                        className="w-full rounded-lg border border-white/10 bg-[#101620] px-2.5 py-1.5 text-xs text-white focus:border-[#E5484D] focus:outline-none"
                      >
                        <option value="all">All Lighting Styles</option>
                        {STAGE_PRESETS.map((stage) => (
                          <option key={stage.id} value={stage.id}>
                            {stage.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    {hasActiveAvatarFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarGenreFilter('all');
                          setAvatarExpressionFilter('all');
                          setAvatarLightingFilter('all');
                          setExpressionOverride('auto');
                        }}
                        className="inline-flex h-[32px] items-center justify-center gap-1 rounded-lg border border-white/12 bg-[#18202C] px-2.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {filteredAvatarPresets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/12 bg-[#101620] px-4 py-6 text-center">
                    <p className="text-xs text-slate-300">
                      No avatar presets match this genre, expression, and lighting combination.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarGenreFilter('all');
                        setAvatarExpressionFilter('all');
                        setAvatarLightingFilter('all');
                        setExpressionOverride('auto');
                      }}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-md border border-[#E5484D]/45 bg-[#E5484D]/15 px-3 py-1 text-[11px] font-semibold text-[#FCA5A5] transition-colors hover:bg-[#E5484D]/25"
                    >
                      Clear Filters
                    </button>
                  </div>
                ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filteredAvatarPresets.map((preset) => {
                    const active =
                      !externalAvatarInfo &&
                      !activeReel.avatar.generatedBlueprint &&
                      !activeReel.avatar.portrait &&
                      activeReel.avatar.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (externalAvatarFile) {
                            setExternalAvatarFile(null);
                            setExternalAvatarInfo(null);
                            setExternalAvatarFlip(false);
                          }
                          setPreviewAnimClip(null);
                          const savedTone = resolveCharacterVoiceTone(activeReel.avatar, preset.id);
                          const savedCustom = activeReel.characterOverrides?.[preset.id];
                          onUpdateReel({
                            ...activeReel,
                            avatar: {
                              ...preset.defaults,
                              ...(savedCustom || {}),
                              id: preset.id,
                              generatedBlueprint: undefined,
                              portrait: undefined,
                              stage: activeReel.avatar.stage,
                              camera: activeReel.avatar.camera,
                              characterVoiceTones: activeReel.avatar.characterVoiceTones,
                              voicePitch: savedTone.pitch,
                              voiceSpeed: savedTone.speed,
                            },
                          });
                        }}
                        className={`rounded-xl border p-4 text-left transition-colors ${
                          active
                            ? 'border-[#E5484D] bg-[#E5484D]/10'
                            : 'border-white/8 bg-[#18202C] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-sm font-semibold text-white">
                            {preset.name}
                          </span>
                          <span className="text-[11px] text-slate-400">{preset.archetype}</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {preset.description}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium uppercase tracking-wider text-slate-500">
                          {(() => {
                            const ordered =
                              avatarGenreFilter !== 'all' &&
                              preset.genres.includes(avatarGenreFilter)
                                ? [
                                    avatarGenreFilter,
                                    ...preset.genres.filter((g) => g !== avatarGenreFilter),
                                  ]
                                : preset.genres;
                            const visible = ordered.slice(0, 4);
                            const remaining = ordered.length - visible.length;
                            return (
                              <>
                                {visible.map((genre) => {
                                  const label =
                                    AVATAR_GENRE_OPTIONS.find((opt) => opt.id === genre)?.label ||
                                    genre;
                                  const isMatched = avatarGenreFilter === genre;
                                  return (
                                    <span
                                      key={genre}
                                      className={isMatched ? 'text-[#FCA5A5]' : 'text-slate-500'}
                                    >
                                      {label}
                                    </span>
                                  );
                                })}
                                {remaining > 0 && (
                                  <span className="font-mono text-slate-600">+{remaining}</span>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </button>
                    );
                  })}
                </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-5 sm:grid-cols-3 lg:grid-cols-5">
                {(
                  [
                    { label: 'Hoodie / Jacket', key: 'primaryColor' },
                    { label: 'Accent Trim', key: 'accentColor' },
                    { label: 'Skin Tone', key: 'skinTone' },
                    { label: 'Hair Color', key: 'hairColor' },
                  ] as const
                ).map((field) => (
                  <label key={field.key} className="block">
                    <span className="mb-1.5 block text-xs text-slate-400">{field.label}</span>
                    <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#18202C] px-2.5 py-1.5">
                      <input
                        type="color"
                        value={activeReel.avatar[field.key]}
                        onChange={(e) => updateAvatar({ [field.key]: e.target.value })}
                        className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[11px] text-slate-300">
                        {activeReel.avatar[field.key].toUpperCase()}
                      </span>
                    </div>
                  </label>
                ))}
                <label className="block">
                  <span className="mb-1.5 block text-xs text-slate-400">Eye Color</span>
                  <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#18202C] px-2.5 py-1.5">
                    <input
                      type="color"
                      value={
                        activeReel.avatar.eyeColor ||
                        (activeReel.avatar.id === 'nova'
                          ? '#5F7C76'
                          : activeReel.avatar.id === 'kai'
                            ? '#69442B'
                            : activeReel.avatar.id === 'mina'
                              ? '#4A2A1A'
                              : '#3D6B5E')
                      }
                      onChange={(e) => updateAvatar({ eyeColor: e.target.value })}
                      className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-[11px] text-slate-300">
                      {(
                        activeReel.avatar.eyeColor ||
                        (activeReel.avatar.id === 'nova'
                          ? '#5F7C76'
                          : activeReel.avatar.id === 'kai'
                            ? '#69442B'
                            : activeReel.avatar.id === 'mina'
                              ? '#4A2A1A'
                              : '#3D6B5E')
                      ).toUpperCase()}
                    </span>
                  </div>
                </label>
              </div>

              {/* Human-Like Realism & PBR Finish Controls */}
              <div
                className="space-y-4 rounded-xl border border-white/10 bg-[#141A24] p-4"
                data-testid="human-realism-panel"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-white">
                      Human Realism & Skin Finish
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Tune character proportions, subsurface warmth, micro-detail, hair silk sheen, and eye sparkle in real time.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateAvatar({
                        realismMode: 'human',
                        skinFinish: 'natural',
                        skinWarmth: 0.58,
                        skinDetail: 0.65,
                        hairGloss: 0.72,
                        eyeSparkle: 0.75,
                      })
                    }
                    className="rounded-md border border-white/12 bg-[#1B2330] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                  >
                    Reset
                  </button>
                </div>

                {/* Proportions Mode Toggle */}
                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-slate-400">
                    Character Proportions
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 'stylized', label: 'Stylized Pixar', note: 'Expressive big eyes & classic charm' },
                        { id: 'balanced', label: 'Balanced 3D', note: 'Refined cheeks, almond eyes & sleek hair' },
                        { id: 'human', label: 'Realistic Human', note: 'Sculpted jaw, cheekbones, pores & nostrils' },
                      ] as const
                    ).map((mode) => {
                      const active = (activeReel.avatar.realismMode || 'human') === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => updateAvatar({ realismMode: mode.id })}
                          className={`rounded-lg border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-[#E5484D] bg-[#E5484D]/12 text-white'
                              : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold">{mode.label}</div>
                          <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                            {mode.note}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Skin Finish Presets */}
                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-slate-400">
                    Skin Surface Finish
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {(
                      [
                        { id: 'natural', label: 'Velvet Natural' },
                        { id: 'dewy', label: 'Dewy Studio' },
                        { id: 'matte', label: 'Broadcast Matte' },
                        { id: 'golden', label: 'Golden Sunlit' },
                      ] as const
                    ).map((preset) => {
                      const active = (activeReel.avatar.skinFinish || 'natural') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updateAvatar({ skinFinish: preset.id })}
                          className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                              : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4 Live PBR Sliders */}
                <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                  {(
                    [
                      { key: 'skinWarmth', label: 'Subsurface Warmth', fallback: 0.58 },
                      { key: 'skinDetail', label: 'Skin Micro-Detail', fallback: 0.65 },
                      { key: 'hairGloss', label: 'Hair Silk & Gloss', fallback: 0.72 },
                      { key: 'eyeSparkle', label: 'Eye Catchlight Sparkle', fallback: 0.75 },
                    ] as const
                  ).map((slider) => {
                    const value =
                      typeof activeReel.avatar[slider.key] === 'number'
                        ? (activeReel.avatar[slider.key] as number)
                        : slider.fallback;
                    return (
                      <div key={slider.key}>
                        <div className="mb-1.5 flex items-center justify-between text-[11px]">
                          <label htmlFor={`realism-${slider.key}`} className="text-slate-400">
                            {slider.label}
                          </label>
                          <span className="font-mono tabular-nums text-white">
                            {Math.round(value * 100)}%
                          </span>
                        </div>
                        <input
                          id={`realism-${slider.key}`}
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={value}
                          onChange={(e) =>
                            updateAvatar({ [slider.key]: Number(e.target.value) })
                          }
                          className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 border-t border-white/10 pt-5 sm:grid-cols-2">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <label htmlFor="gesture-range" className="text-slate-400">
                      Gesture & Head-Nod Energy
                    </label>
                    <span className="font-mono tabular-nums text-white">
                      {activeReel.avatar.gestureIntensity.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    id="gesture-range"
                    type="range"
                    min={0.3}
                    max={1.5}
                    step={0.1}
                    value={activeReel.avatar.gestureIntensity}
                    onChange={(e) => updateAvatar({ gestureIntensity: Number(e.target.value) })}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                  />
                </div>

                <div>
                  <span className="mb-2 block text-xs text-slate-400">Camera Framing</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CAMERA_OPTIONS.map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => updateAvatar({ camera: cam.id })}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          activeReel.avatar.camera === cam.id
                            ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                            : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label htmlFor="avatar-voice-pitch-range" className="text-slate-400">
                        Voice Pitch ({AVATAR_PRESETS.find((p) => p.id === activeReel.avatar.id)?.name || 'Character'})
                      </label>
                      <span className="font-mono tabular-nums text-[11px] text-white">
                        {formatVoicePitchLabel(resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id).pitch)}
                      </span>
                    </div>
                    <input
                      id="avatar-voice-pitch-range"
                      type="range"
                      min={VOICE_PITCH_MIN}
                      max={VOICE_PITCH_MAX}
                      step={0.02}
                      value={resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id).pitch}
                      onChange={(e) =>
                        updateCharacterVoiceTone(activeReel.avatar.id, { pitch: Number(e.target.value) })
                      }
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label htmlFor="avatar-voice-speed-range" className="text-slate-400">
                        Voice Speed
                      </label>
                      <span className="font-mono tabular-nums text-[11px] text-white">
                        {formatVoiceSpeedLabel(resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id).speed)}
                      </span>
                    </div>
                    <input
                      id="avatar-voice-speed-range"
                      type="range"
                      min={VOICE_SPEED_MIN}
                      max={VOICE_SPEED_MAX}
                      step={0.02}
                      value={resolveCharacterVoiceTone(activeReel.avatar, activeReel.avatar.id).speed}
                      onChange={(e) =>
                        updateCharacterVoiceTone(activeReel.avatar.id, { speed: Number(e.target.value) })
                      }
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'brand' && (
            <div className="space-y-6">
              <div>
                <h3 className="mb-3 text-sm font-semibold text-white">3D Studio Stage Lighting</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {STAGE_PRESETS.map((stage) => {
                    const active = activeReel.avatar.stage === stage.id;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => updateAvatar({ stage: stage.id })}
                        className={`rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#E5484D] bg-[#E5484D]/12 text-white'
                            : 'border-white/8 bg-[#18202C] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div className="mb-2 flex items-center gap-1.5">
                          <span className="h-3.5 w-3.5 rounded-sm border border-white/15" style={{ backgroundColor: stage.bgHex }} />
                          <span className="h-3.5 w-3.5 rounded-sm border border-white/15" style={{ backgroundColor: stage.rimColor }} />
                        </div>
                        <div className="text-xs font-semibold">{stage.label}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4">
                  <StudioLightingPanel
                    value={studioLighting}
                    onChange={updateStudioLighting}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="brand-channel" className="mb-1.5 block text-xs text-slate-400">
                    Channel Name
                  </label>
                  <input
                    id="brand-channel"
                    type="text"
                    value={activeReel.brand.channelName}
                    onChange={(e) => updateBrand({ channelName: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-sm text-white focus:border-[#E5484D] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="brand-handle" className="mb-1.5 block text-xs text-slate-400">
                    Channel Handle Watermark
                  </label>
                  <input
                    id="brand-handle"
                    type="text"
                    value={activeReel.brand.handle}
                    onChange={(e) => updateBrand({ handle: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-sm font-mono text-white focus:border-[#E5484D] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="brand-tagline" className="mb-1.5 block text-xs text-slate-400">
                    Lower-Third Tagline
                  </label>
                  <input
                    id="brand-tagline"
                    type="text"
                    value={activeReel.brand.tagline}
                    onChange={(e) => updateBrand({ tagline: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-sm text-white focus:border-[#E5484D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 border-t border-white/10 pt-5 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs text-slate-400">Brand Accent</span>
                  <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#18202C] px-2.5 py-1.5">
                    <input
                      type="color"
                      value={activeReel.brand.accentColor}
                      onChange={(e) => updateBrand({ accentColor: e.target.value })}
                      className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-slate-300">
                      {activeReel.brand.accentColor.toUpperCase()}
                    </span>
                  </div>
                </label>

                <div>
                  <label htmlFor="wm-pos" className="mb-1.5 block text-xs text-slate-400">
                    Watermark Placement
                  </label>
                  <select
                    id="wm-pos"
                    value={activeReel.brand.watermarkPosition}
                    onChange={(e) =>
                      updateBrand({ watermarkPosition: e.target.value as BrandConfig['watermarkPosition'] })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3 py-2 text-xs text-white focus:border-[#E5484D] focus:outline-none"
                  >
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs text-slate-400">Caption Style</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CAPTION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateBrand({ captionStyle: opt.id })}
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                          activeReel.brand.captionStyle === opt.id
                            ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                            : 'border-white/10 bg-[#18202C] text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* YouTube Shorts Subtitle Highlight Style Customizer */}
              {(() => {
                const activeHighlight = activeReel.brand.subtitleHighlight || 'pill';
                const hlColor =
                  activeReel.brand.subtitleHighlightColor ||
                  activeReel.brand.accentColor ||
                  '#E5484D';
                const hlSecondary = getHighlightSecondaryColor(hlColor);
                const darkOnChip = isLightHighlightColor(hlColor);
                const captionsOff = activeReel.brand.captionStyle === 'off';

                const getSampleWordStyle = (styleId: typeof activeHighlight) => {
                  const chipInk = darkOnChip ? '#0A0D12' : '#FFFFFF';
                  if (styleId === 'neon') {
                    return {
                      color: '#FFFFFF',
                      backgroundColor: 'rgba(10,13,18,0.75)',
                      border: `1px solid ${hlColor}`,
                      boxShadow: `0 0 10px ${hlColor}AA, inset 0 0 6px ${hlColor}44`,
                      textShadow: `0 0 8px ${hlColor}`,
                    };
                  }
                  if (styleId === 'bounce') {
                    return {
                      color: chipInk,
                      backgroundColor: hlColor,
                      boxShadow: `0 4px 12px ${hlColor}77`,
                      transform: 'translateY(-1px) scale(1.06)',
                    };
                  }
                  if (styleId === 'underline') {
                    return {
                      color: '#FFFFFF',
                    };
                  }
                  if (styleId === 'gradient') {
                    return {
                      color: chipInk,
                      backgroundImage: `linear-gradient(135deg, ${hlColor}, ${hlSecondary})`,
                      boxShadow: `0 2px 10px ${hlColor}66`,
                    };
                  }
                  if (styleId === 'glow_text') {
                    return {
                      color: hlColor,
                      textShadow: `0 0 10px ${hlColor}CC, 0 0 18px ${hlColor}77`,
                    };
                  }
                  return {
                    color: chipInk,
                    backgroundColor: hlColor,
                    boxShadow: `0 2px 10px ${hlColor}66`,
                  };
                };

                return (
                  <div
                    className={`space-y-4 border-t border-white/10 pt-5 ${
                      captionsOff ? 'opacity-50' : ''
                    }`}
                    data-testid="subtitle-highlight-picker"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-semibold text-white">
                          Subtitle Highlight Style
                        </h4>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Customize how each active word stands out in YouTube Shorts preview and exports.
                        </p>
                      </div>
                      <div
                        data-testid="subtitle-highlight-preview"
                        className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0A0D12] px-3 py-1.5 font-display text-xs font-bold"
                      >
                        <span className="text-white">Watch</span>
                        <span
                          className={`relative inline-block rounded px-1.5 py-0.5 ${
                            activeHighlight === 'underline' ? 'pb-1' : ''
                          }`}
                          style={getSampleWordStyle(activeHighlight)}
                        >
                          Viral
                          {activeHighlight === 'underline' && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 bottom-0 h-[3px] w-full rounded-full"
                              style={{
                                backgroundImage: `linear-gradient(90deg, ${hlColor}, ${hlSecondary})`,
                                boxShadow: `0 0 6px ${hlColor}AA`,
                              }}
                            />
                          )}
                        </span>
                        <span className="text-white/50">Shorts</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {SUBTITLE_HIGHLIGHT_PRESETS.map((preset) => {
                        const selected = activeHighlight === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={captionsOff}
                            onClick={() => updateBrand({ subtitleHighlight: preset.id })}
                            className={`rounded-lg border p-2.5 text-left transition-colors disabled:cursor-not-allowed ${
                              selected
                                ? 'border-[#E5484D] bg-[#E5484D]/12'
                                : 'border-white/10 bg-[#18202C] hover:border-white/25'
                            }`}
                          >
                            <div className="mb-2 flex h-8 items-center justify-center rounded-md bg-[#0A0D12] px-2 font-display text-xs font-bold">
                              <span
                                className={`relative inline-block rounded px-1.5 py-0.5 ${
                                  preset.id === 'underline' ? 'pb-1' : ''
                                }`}
                                style={getSampleWordStyle(preset.id)}
                              >
                                Pop
                                {preset.id === 'underline' && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-0 bottom-0 h-[3px] w-full rounded-full"
                                    style={{
                                      backgroundImage: `linear-gradient(90deg, ${hlColor}, ${hlSecondary})`,
                                      boxShadow: `0 0 6px ${hlColor}AA`,
                                    }}
                                  />
                                )}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-white">
                              {preset.label}
                            </div>
                            <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                              {preset.description}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#141A24] px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-slate-400">Highlight Color</span>
                        <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-[#18202C] px-2 py-1">
                          <input
                            type="color"
                            disabled={captionsOff}
                            value={hlColor}
                            onChange={(e) =>
                              updateBrand({ subtitleHighlightColor: e.target.value })
                            }
                            className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                          <span className="font-mono text-[10px] text-slate-300">
                            {hlColor.toUpperCase()}
                          </span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          {SUBTITLE_COLOR_SWATCHES.map((swatch) => {
                            const isSwatchActive =
                              hlColor.toUpperCase() === swatch.hex.toUpperCase();
                            return (
                              <button
                                key={swatch.hex}
                                type="button"
                                disabled={captionsOff}
                                title={swatch.label}
                                aria-label={`Set highlight color to ${swatch.label}`}
                                onClick={() =>
                                  updateBrand({ subtitleHighlightColor: swatch.hex })
                                }
                                className={`h-5 w-5 rounded-full border transition-transform ${
                                  isSwatchActive
                                    ? 'scale-110 border-white ring-1 ring-white/60'
                                    : 'border-white/20 hover:scale-105'
                                }`}
                                style={{ backgroundColor: swatch.hex }}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {activeReel.brand.subtitleHighlightColor && (
                        <button
                          type="button"
                          disabled={captionsOff}
                          onClick={() => updateBrand({ subtitleHighlightColor: undefined })}
                          className="text-[11px] font-medium text-slate-400 transition-colors hover:text-white"
                        >
                          Match Brand Accent
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeReel.brand.showLowerThird}
                  onChange={(e) => updateBrand({ showLowerThird: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#E5484D]"
                />
                Display branded lower-third banner in preview and exported video
              </label>
            </div>
          )}

          {tab === 'tags' && (
            <div className="space-y-5">
              {/* Target Publishing Platforms */}
              <div>
                <h3 className="mb-2.5 text-sm font-semibold text-white">Target Distribution Channels</h3>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'youtube', label: 'YouTube Shorts' },
                      { id: 'instagram', label: 'Instagram Reels' },
                      { id: 'facebook', label: 'Facebook Reels' },
                    ] as const
                  ).map((p) => {
                    const selected = activeReel.platforms.includes(p.id);
                    const isDeferred = deferredPlatforms.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePlatform(p.id)}
                        className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                            : 'border-white/10 bg-[#18202C] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {selected ? '✓ ' : ''}
                        {p.label}
                        {isDeferred && (
                          <span className="ml-1.5 text-[10px] font-normal text-amber-300/90">
                            · Later
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scheduled Publish Slot */}
              <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="schedule-dt" className="mb-1.5 block text-xs text-slate-400">
                    Scheduled Release Time
                  </label>
                  <input
                    id="schedule-dt"
                    type="datetime-local"
                    value={activeReel.scheduledAt.slice(0, 16)}
                    onChange={(e) => {
                      const d = new Date(e.target.value);
                      if (!Number.isNaN(d.getTime())) {
                        onUpdateReel({ ...activeReel, scheduledAt: d.toISOString() });
                      }
                    }}
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-xs font-mono text-white focus:border-[#E5484D] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reel-niche" className="mb-1.5 block text-xs text-slate-400">
                    Content Niche
                  </label>
                  <input
                    id="reel-niche"
                    type="text"
                    value={activeReel.niche}
                    onChange={(e) => onUpdateReel({ ...activeReel, niche: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-xs text-white focus:border-[#E5484D] focus:outline-none"
                  />
                </div>
              </div>

              {/* Reach Optimizer & Tags */}
              <div className="border-t border-white/10 pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      SEO & Tag Reach Optimization
                    </h3>
                    <p className="text-xs text-slate-400 tabular-nums">
                      Estimated tag reach readiness: <span className="font-mono font-semibold text-white">{tagScore.score}/100</span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                      {activeReel.tags.length} tags
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyTags}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#18202C] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#222C3B]"
                    >
                      {copiedTags ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy Tags
                    </button>
                    <button
                      type="button"
                      onClick={handleOptimizeTags}
                      disabled={optimizingTags}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F2937] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2A374A] disabled:opacity-60"
                    >
                      {optimizingTags ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Optimize with AI
                    </button>
                  </div>
                </div>

                <div className="mb-3 flex gap-2">
                  <input
                    type="text"
                    aria-label="Add hashtag"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTag())}
                    placeholder="Add tag (e.g. youtubeautomation)"
                    className="flex-1 rounded-lg border border-white/10 bg-[#18202C] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-[#E5484D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#222C3B]"
                  >
                    Add
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300">
                  {activeReel.tags.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 font-mono">
                      #{tag}
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() =>
                          onUpdateReel({
                            ...activeReel,
                            tags: activeReel.tags.filter((t) => t !== tag),
                          })
                        }
                        className="text-slate-500 hover:text-red-400"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                {rationale && (
                  <p className="mt-3 text-xs leading-relaxed text-emerald-300/90">
                    {rationale}
                  </p>
                )}

                {tagScore.feedback.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-slate-400">
                    {tagScore.feedback.map((tip) => (
                      <li key={tip}>— {tip}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-white/10 pt-4">
                <label htmlFor="reel-desc" className="mb-1.5 block text-xs text-slate-400">
                  Upload Description
                </label>
                <textarea
                  id="reel-desc"
                  rows={3}
                  value={activeReel.description}
                  onChange={(e) => onUpdateReel({ ...activeReel, description: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-[#18202C] px-3.5 py-2 text-xs leading-relaxed text-slate-100 focus:border-[#E5484D] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <AvatarRigDrawer
        open={rigDrawerOpen}
        onClose={closeRigDrawer}
        baseAvatar={activeReel.avatar}
        characterOverrides={activeReel.characterOverrides}
        movieScenes={movieScenes}
        activeSceneIndex={activeMovieInfo ? activeMovieInfo.index : null}
        selectedCharacterId={drawerCharacterId}
        onSelectCharacterId={(id) => {
          setDrawerCharacterId(id);
          setDrawerSoloPreview(true);
        }}
        soloPreviewActive={drawerSoloPreview}
        onToggleSoloPreview={setDrawerSoloPreview}
        expressionOverride={expressionOverride}
        onExpressionOverrideChange={setExpressionOverride}
        previewCamera={drawerPreviewCamera}
        onPreviewCameraChange={setDrawerPreviewCamera}
        externalAvatarFileName={externalAvatarInfo?.fileName || null}
        externalAvatarCount={externalAvatarLibrary.length}
        exportingAvatarGlb={exportingAvatarGlb}
        exportingAvatarZip={exportingAvatarZip}
        onImportCustomAvatar={() => externalFileInputRef.current?.click()}
        onExportActiveGlb={handleDownloadActiveAvatarGlb}
        onDownloadAvatarZip={handleDownloadAvatarPackZip}
        onClearExternalAvatar={
          externalAvatarInfo
            ? () => {
                setExternalAvatarFile(null);
                setExternalAvatarInfo(null);
                setExternalAvatarFlip(false);
              }
            : undefined
        }
        onUpdateCharacterOverride={handleUpdateCharacterOverride}
        onResetCharacterOverride={handleResetCharacterOverride}
        onApplyOutfitToAllCast={handleApplyOutfitToAllCast}
        onApplyRigToAllCast={handleApplyRigToAllCast}
        onMakePrimaryHost={handleMakePrimaryHost}
        onSetLeadAllScenes={handleSetLeadAllScenes}
        onSwapCastAcrossScenes={handleSwapCastAcrossScenes}
        onUpdateScene={handleUpdateScene}
        onJumpToScene={handleJumpToScene}
        onApplyConvertedAvatar={(patch, dnaLabel, source) =>
          handleApplyConvertedAvatar(
            patch,
            dnaLabel || patch.generatedBlueprint?.name || patch.portrait?.label || 'Custom 3D Avatar',
            source || patch.generatedBlueprint?.source || 'local_palette',
            false
          )
        }
        savedAvatars={savedCustomAvatars}
        existingAvatars={existingAvatarSignatures}
        onSelectSavedAvatar={handleSelectSavedAvatar}
        onDeleteSavedAvatar={handleDeleteSavedAvatar}
        previewAnimClip={previewAnimClip}
        onPreviewAnimClip={setPreviewAnimClip}
        onUpdateGeneratedBlueprint={handleUpdateGeneratedBlueprint}
        onNotify={onNotify}
      />
    </div>
  );
});
