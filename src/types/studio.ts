export type StudioView =
  | 'studio'
  | 'lab'
  | 'artifacts'
  | 'trends'
  | 'schedule'
  | 'agents'
  | 'comments'
  | 'analytics'
  | 'channels';

export type SocialPlatform = 'youtube' | 'instagram' | 'facebook';

export type AvatarId = 'nova' | 'kai' | 'mina' | 'rex';

export type StagePresetId =
  | 'obsidian'
  | 'editorial'
  | 'cyclorama'
  | 'skyline'
  | 'cyber_neon'
  | 'zen_garden'
  | 'obsidian_loft'
  | 'haunted_jungle'
  | 'haunted_house'
  | 'school_classroom'
  | 'indian_street'
  | 'royal_palace'
  | 'space_station';

export type VoiceId = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type CameraPreset = 'portrait' | 'waist' | 'dynamic' | 'closeup' | 'wide' | 'pov';

export type CaptionStyle = 'karaoke' | 'broadcast' | 'minimal' | 'bold' | 'off';

export type SubtitleHighlightStyle =
  | 'pill'
  | 'neon'
  | 'underline'
  | 'bounce'
  | 'gradient'
  | 'glow_text';

export type ReelStatus = 'draft' | 'scheduled' | 'published' | 'rendering';

export type ContentLanguage =
  | 'ur-IN'
  | 'ks-IN'
  | 'pa-IN'
  | 'hi-IN'
  | 'hinglish'
  | 'en-US'
  | 'es-ES'
  | 'fr-FR'
  | 'ja-JP';

export type DeliveryMode = 'talk' | 'song';

export type RenderQuality = 'hd_1080p' | 'uhd_4k';

export type SceneMood = 'confident' | 'excited' | 'thoughtful' | 'warm' | 'dramatic';

export type SceneExpressionId =
  | 'auto'
  | 'neutral'
  | 'happy'
  | 'laugh'
  | 'giggle'
  | 'sad'
  | 'cry'
  | 'fear'
  | 'shout'
  | 'frown'
  | 'angry'
  | 'surprise'
  | 'smirk';

export type CameraMove = 'static' | 'push_in' | 'pull_out' | 'pan_left' | 'pan_right';

export type ColorGradeId =
  | 'studio'
  | 'teal_orange'
  | 'bollywood_warm'
  | 'cyber_neon'
  | 'golden_hour'
  | 'noir';

export type TransitionStyle =
  | 'seamless_glide'
  | 'whip_pan'
  | 'zoom_through'
  | 'light_wipe'
  | 'crossfade'
  | 'dip_black'
  | 'flash'
  | 'cut';

export type CharacterAction =
  | 'idle_talk'
  | 'walk_in'
  | 'walk_across'
  | 'walk_out'
  | 'jog'
  | 'wave'
  | 'point_explain'
  | 'think'
  | 'celebrate'
  | 'work_desk'
  | 'look_around';

export type WalkDirection = 'left_to_right' | 'right_to_left' | 'to_camera' | 'center';

export interface CinematicFxConfig {
  colorGrade: ColorGradeId;
  letterbox: boolean;
  vignette: boolean;
  filmGrain: boolean;
  lensFlare: boolean;
  particles: boolean;
  transition: TransitionStyle;
}

export type MovieShotType = 'solo' | 'two_shot' | 'over_shoulder';

export type SetPropPreset = 'none' | 'desk_mic' | 'neon_city' | 'holo_screen' | 'bookshelf';

export type SceneLightingMood =
  | 'stage_default'
  | 'golden_hour'
  | 'noir_dramatic'
  | 'neon_cyber'
  | 'studio_bright'
  | 'moonlight';

export interface SceneLightingConfig {
  mood: SceneLightingMood;
  intensity: number; // 0.4 to 1.8
  keyColor?: string;
  rimColor?: string;
}

export type StudioLightingPresetId =
  | 'three_point'
  | 'rembrandt'
  | 'butterfly'
  | 'golden_hour'
  | 'cyber_neon'
  | 'moonlit_noir'
  | 'soft_beauty'
  | 'sunset_rim'
  | 'custom';

export interface StudioLightChannel {
  color: string;
  intensity: number; // 0 to 3.2
  azimuthDeg: number; // -180 to 180 (0 = front camera axis, + = right, - = left)
  elevationDeg: number; // -15 to 85
}

export type NeonRimPresetId =
  | 'none'
  | 'cyber_cyan'
  | 'magenta_pulse'
  | 'electric_violet'
  | 'emerald_synth'
  | 'solar_coral'
  | 'dual_synthwave';

export interface StudioLightingConfig {
  enabled: boolean;
  presetId: StudioLightingPresetId;
  exposure: number; // 0.65 to 1.45
  ambientIntensity: number; // 0.1 to 1.6
  key: StudioLightChannel;
  fill: StudioLightChannel;
  rim: StudioLightChannel;
  /** Optional Kelvin color temperature (2200K warm tungsten to 10000K cool sky; 5600K = neutral daylight). */
  colorTempKelvin?: number;
  /** Toggle directional key shadow casting and contact shadow. */
  shadowsEnabled?: boolean;
  /** Directional shadow blur radius (0.5 crisp to 10 ultra-soft). */
  shadowSoftness?: number;
  /** Contact shadow density / perceived shadow strength (0.1 to 1.0). */
  shadowStrength?: number;
  /** Optional neon rim preset applied on top of the studio lighting rig. */
  neonRimPresetId?: NeonRimPresetId;
  /** Optional opposite-side kicker/rim channel used by dual neon rim presets. */
  secondaryRim?: StudioLightChannel;
}

export interface SceneCameraKeyframe {
  camera: CameraPreset;
  zoomOffset: number; // -0.6 (closer) to +0.8 (wider)
  heightOffset: number; // -0.35 to +0.45
  panOffset: number; // -0.8 to +0.8
  fovOffset?: number; // -10 to +14
}

export interface MovieScene {
  id: string;
  title: string;
  dialogue: string;
  stageDirection: string;
  characterId: AvatarId;
  secondaryCharacterId?: AvatarId;
  shotType?: MovieShotType;
  propPreset?: SetPropPreset;
  action?: CharacterAction;
  secondaryAction?: CharacterAction;
  walkDirection?: WalkDirection;
  transitionIn?: TransitionStyle;
  continuityNote?: string;
  voice: VoiceId;
  stage: StagePresetId;
  camera: CameraPreset;
  cameraMove: CameraMove;
  mood: SceneMood;
  expression?: SceneExpressionId;
  secondaryExpression?: SceneExpressionId;
  durationSec: number;
  audioBase64?: string;
  lighting?: SceneLightingConfig;
  cameraStart?: SceneCameraKeyframe;
  cameraEnd?: SceneCameraKeyframe;
}

export interface BrandConfig {
  channelName: string;
  handle: string;
  tagline: string;
  accentColor: string;
  watermarkPosition: 'top-left' | 'top-right' | 'bottom-right' | 'hidden';
  captionStyle: CaptionStyle;
  subtitleHighlight?: SubtitleHighlightStyle;
  subtitleHighlightColor?: string;
  showLowerThird: boolean;
}

export type CharacterRealismMode = 'stylized' | 'balanced' | 'human';

export type SkinFinishPreset = 'natural' | 'dewy' | 'matte' | 'golden';

export interface VoiceToneSettings {
  pitch: number; // 0.6 to 1.5 (1.0 = natural)
  speed: number; // 0.6 to 1.6 (1.0 = natural)
}

export interface AvatarPortraitConfig {
  dataUrl: string; // Resized JPEG/WebP data URL of selected still image
  mode: 'photo_face' | 'sculpted_clone';
  zoom: number; // 0.7 to 2.2
  offsetX: number; // -0.5 to 0.5
  offsetY: number; // -0.5 to 0.5
  blend: number; // 0.25 to 1.0
  label?: string;
}

export type GeneratedAvatarArchetype =
  | 'humanoid'
  | 'stylized_hero'
  | 'cyber_mech'
  | 'chibi_mascot'
  | 'fantasy_mage'
  | 'royal_warrior'
  | 'forest_spirit'
  | 'street_artist';

export type GeneratedAvatarSurfaceFinish =
  | 'organic_skin'
  | 'matte_vinyl'
  | 'porcelain'
  | 'brushed_metal'
  | 'carbon_mech'
  | 'velvet_fur'
  | 'crystal';

export type GeneratedAvatarHeadShape =
  | 'oval'
  | 'round'
  | 'sculpted_jaw'
  | 'mech_helmet'
  | 'visor_bot'
  | 'chibi_squish';

export type GeneratedAvatarHairStyle =
  | 'none'
  | 'spiky'
  | 'long_flow'
  | 'ponytail'
  | 'bob'
  | 'mohawk'
  | 'curly_afro'
  | 'twin_buns'
  | 'swept_hero';

export type GeneratedAvatarEyeStyle =
  | 'realistic'
  | 'anime_glow'
  | 'visor_bar'
  | 'cyclops_lens'
  | 'sparkle_round';

export type GeneratedAvatarHeadgear =
  | 'none'
  | 'crown'
  | 'halo'
  | 'horns'
  | 'cat_ears'
  | 'rabbit_ears'
  | 'fox_ears'
  | 'antennae'
  | 'wizard_hat'
  | 'cyber_headphones'
  | 'sunglasses'
  | 'visor_glasses'
  | 'beanie'
  | 'samurai_crest';

export type GeneratedAvatarTorsoStyle =
  | 'hoodie'
  | 'armor_plate'
  | 'long_coat'
  | 'robe_tunic'
  | 'sci_fi_suit'
  | 'sweater_vest'
  | 'kimono'
  | 'bomber_jacket';

export type GeneratedAvatarBottomStyle =
  | 'shorts'
  | 'pants'
  | 'pleated_skirt'
  | 'trench_tails'
  | 'armored_greaves'
  | 'robe_hem';

export type GeneratedAvatarCollarStyle =
  | 'none'
  | 'scarf'
  | 'high_collar'
  | 'cape_clasp'
  | 'bow_tie'
  | 'glow_ring';

export type GeneratedAvatarBackAttachment =
  | 'none'
  | 'cape'
  | 'angel_wings'
  | 'bat_wings'
  | 'cyber_wings'
  | 'jetpack'
  | 'backpack'
  | 'tail_fluffy'
  | 'tail_cyber'
  | 'floating_halo_rings'
  | 'katana_sheath';

export type GeneratedAvatarHandProp =
  | 'none'
  | 'magic_staff'
  | 'energy_blade'
  | 'studio_mic'
  | 'holo_tablet'
  | 'floating_orb'
  | 'umbrella'
  | 'guitar';

export type GeneratedAvatarCompanion =
  | 'none'
  | 'floating_drone'
  | 'glow_spirit'
  | 'orbit_crystals';

export type GeneratedAvatarAnimClip =
  | 'idle_hero'
  | 'wave_greet'
  | 'walk_stride'
  | 'bounce_groove'
  | 'power_pose'
  | 'magic_cast'
  | 'fly_hover'
  | 'dance_pop'
  | 'martial_ready'
  | 'laugh_cheer'
  | 'think_nod'
  | 'look_scan';

export type GeneratedAvatarBobStyle = 'calm' | 'bouncy' | 'heroic' | 'floaty' | 'robotic';

export type GeneratedAvatarPersonality =
  | 'heroic'
  | 'playful'
  | 'mystic'
  | 'robotic'
  | 'cool'
  | 'cheerful'
  | 'fierce';

export interface GeneratedAvatarBlueprint {
  id: string;
  name: string;
  description: string;
  source: 'ai_vision' | 'local_palette';
  archetype: GeneratedAvatarArchetype;
  faceOverlayMode: 'sculpted_3d' | 'photo_hybrid';
  proportions: {
    heightScale: number;
    headScale: number;
    shoulderWidth: number;
    torsoWidth: number;
    limbThickness: number;
    armLength: number;
    legLength: number;
  };
  surface: {
    finish: GeneratedAvatarSurfaceFinish;
    roughnessBias: number;
    metalness: number;
    emissiveColor: string;
    emissiveStrength: number;
  };
  palette: {
    skin: string;
    primary: string;
    secondary: string;
    accent: string;
    hair: string;
    eyes: string;
    footwear: string;
  };
  headStyle: {
    shape: GeneratedAvatarHeadShape;
    hairStyle: GeneratedAvatarHairStyle;
    eyeStyle: GeneratedAvatarEyeStyle;
    headgear: GeneratedAvatarHeadgear;
  };
  outfitStyle: {
    torso: GeneratedAvatarTorsoStyle;
    bottom: GeneratedAvatarBottomStyle;
    collar: GeneratedAvatarCollarStyle;
  };
  backAttachment: GeneratedAvatarBackAttachment;
  handProp: GeneratedAvatarHandProp;
  companion: GeneratedAvatarCompanion;
  animationProfile: {
    defaultClip: GeneratedAvatarAnimClip;
    energy: number;
    swaySpeed: number;
    hoverHeight: number;
    wingBeat: boolean;
    capeBillow: boolean;
    tailWag: boolean;
    bobStyle: GeneratedAvatarBobStyle;
    personality: GeneratedAvatarPersonality;
  };
  signatureColors: string[];
}

export interface AvatarConfig {
  id: AvatarId;
  primaryColor: string;
  accentColor: string;
  skinTone: string;
  hairColor: string;
  gestureIntensity: number; // 0.3 to 1.5
  stage: StagePresetId;
  camera: CameraPreset;
  voice: VoiceId;
  voiceStyle: string;
  voicePitch?: number; // 0.6 to 1.5 (1.0 = neutral)
  voiceSpeed?: number; // 0.6 to 1.6 (1.0 = neutral)
  naturalVoice?: boolean; // When true, keeps pitch/speed natural at 1.0x with conversational delivery
  characterVoiceTones?: Partial<Record<AvatarId, VoiceToneSettings>>;
  eyeColor?: string;
  facialHair?: 'none' | 'stubble';
  language?: ContentLanguage;
  realismMode?: CharacterRealismMode;
  skinFinish?: SkinFinishPreset;
  skinWarmth?: number; // 0 to 1
  skinDetail?: number; // 0 to 1
  hairGloss?: number; // 0 to 1
  eyeSparkle?: number; // 0 to 1
  portrait?: AvatarPortraitConfig;
  generatedBlueprint?: GeneratedAvatarBlueprint;
}

export type AvatarRigOverride = Partial<
  Pick<
    AvatarConfig,
    | 'primaryColor'
    | 'accentColor'
    | 'skinTone'
    | 'hairColor'
    | 'eyeColor'
    | 'facialHair'
    | 'realismMode'
    | 'skinFinish'
    | 'skinWarmth'
    | 'skinDetail'
    | 'hairGloss'
    | 'eyeSparkle'
    | 'gestureIntensity'
    | 'portrait'
    | 'generatedBlueprint'
  >
>;

export interface CaptionCue {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
}

export type AudioMixTrackId =
  | 'none'
  | 'cinematic_thriller'
  | 'tech_pulse'
  | 'bollywood_warm'
  | 'inspiring_doc'
  | 'lofi_chill'
  | 'epic_action'
  | 'kashmiri_valley'
  | 'horror_dread'
  | 'kids_wonder'
  | 'suspense_noir'
  | 'emotional_drama'
  | 'high_octane_fight'
  | 'finance_corporate'
  | 'lifestyle_sunny'
  | 'synthwave_scifi'
  | 'romantic_sunset'
  | 'calm_meditation'
  | 'viral_phonk_energy'
  | 'comedy_playful'
  | 'amb_monsoon_rain'
  | 'amb_forest_breeze'
  | 'amb_ocean_waves'
  | 'amb_night_city'
  | 'amb_cosmic_space'
  | 'amb_cyberpunk_hum'
  | 'amb_fireplace'
  | 'amb_vinyl_crackle'
  | 'amb_studio_room'
  | 'amb_cafe_murmur'
  | 'custom';

export type AudioMixMode = 'auto' | 'manual';

export interface AudioMixConfig {
  trackId: AudioMixTrackId;
  mode?: AudioMixMode;
  customLabel?: string;
  musicVolume: number; // 0 to 1
  voiceVolume: number; // 0 to 1
  autoDuck: boolean;
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  bpmOverride?: number;
}

export interface ReelSfxCue {
  id: string;
  sfxId: string;
  label: string;
  timeSec: number;
  volume: number; // 0 to 1
  fadeInSec?: number; // 0 to 2.0
  fadeOutSec?: number; // 0 to 2.5
  color?: string;
}

export interface ReelProject {
  id: string;
  title: string;
  hook: string;
  script: string;
  description: string;
  tags: string[];
  niche: string;
  platforms: SocialPlatform[];
  status: ReelStatus;
  scheduledAt: string; // ISO string
  publishedAt?: string;
  durationSec: number;
  avatar: AvatarConfig;
  brand: BrandConfig;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  subscribersGained: number;
  avgRetentionPct: number;
  viralScore: number;
  audioBase64?: string;
  audioMix?: AudioMixConfig;
  sfxCues?: ReelSfxCue[];
  createdAt: string;
  sourceTrendId?: string;
  youtubeVideoId?: string;
  youtubeWatchUrl?: string;
  language?: ContentLanguage;
  deliveryMode?: DeliveryMode;
  movieScenes?: MovieScene[];
  cinematicFx?: CinematicFxConfig;
  studioLighting?: StudioLightingConfig;
  storyPlot?: StoryPlotOutline;
  autoGenerated?: boolean;
  thumbnailDataUrl?: string;
  seriesId?: string;
  episodeNumber?: number;
  plotQualityScore?: number;
  characterOverrides?: Partial<Record<AvatarId, AvatarRigOverride>>;
  crowdMode?: CrowdMode;
}

export type CrowdMode = 'off' | 'pair' | 'small_group' | 'school_crowd';

export interface SeriesEpisodeRecord {
  episodeNumber: number;
  reelId: string;
  title: string;
  summary: string;
  cliffhanger: string;
  createdAt: string;
  uploadStatus?: 'queued' | 'uploading' | 'uploaded' | 'failed';
  watchUrl?: string;
  uploadedAt?: string;
  downloadName?: string;
}

export interface StorySeries {
  id: string;
  title: string;
  genre: AutoPilotGenre;
  worldLore: string;
  mainCharacters: AvatarId[];
  episodes: SeriesEpisodeRecord[];
  createdAt: string;
}

export interface StoryPerformanceInsights {
  analyzedCount: number;
  topGenre: string | null;
  topLanguage: ContentLanguage | null;
  avgRetentionPct: number;
  avgEngagementPct: number;
  genreRankings: Array<{ genre: string; count: number; avgScore: number; avgViews: number }>;
  winningHookTip: string;
  recommendationSummary: string;
}

export interface StoryPlotOutline {
  logline: string;
  genre: string;
  cliffhanger?: string;
  plotActs: {
    setup: string;
    conflict: string;
    twist: string;
    resolution: string;
  };
}

export type AutoPilotGenre =
  | 'auto'
  | 'suspense'
  | 'horror'
  | 'comedy'
  | 'school'
  | 'sci-fi'
  | 'moral'
  | 'tech'
  | 'mystery'
  | 'motivational'
  | 'adventure';

export interface AutoPilotConfig {
  enabled: boolean;
  intervalMinutes: number;
  genre: AutoPilotGenre;
  topicSeed: string;
  language: ContentLanguage;
  aspectMode: 'vertical' | 'cinema';
  targetMovieDurationSec?: number;
  multiCast: boolean;
  renderQuality: RenderQuality;
  privacyStatus: 'public' | 'unlisted' | 'private';
  autoUpload: boolean;
  includeAmbientScore: boolean;
  autoScorePlot: boolean;
  useAnalyticsLoop: boolean;
  activeSeriesId: string | null;
  lastAutoRunAt: string | null;
  nextAutoRunAt: string | null;
  totalMoviesCreated: number;
  totalUploaded: number;
}

export type AutoPilotStageId =
  | 'idle'
  | 'story'
  | 'plot'
  | 'storyboard'
  | 'voice'
  | 'render'
  | 'upload'
  | 'done'
  | 'error'
  | 'cancelled';

export interface AutoPilotRunState {
  running: boolean;
  stage: AutoPilotStageId;
  stageMessage: string;
  renderPct: number;
  voiceProgress: string;
  latestTitle: string;
  latestPlot: StoryPlotOutline | null;
  latestPlotScore: number | null;
  latestThumbnailUploaded: boolean;
  latestThumbnailUrl: string;
  latestSceneCount: number;
  latestWatchUrl: string;
  latestDownloadUrl: string;
  latestDownloadName: string;
  latestUploadStatus: 'none' | 'uploaded' | 'queued_local' | 'skipped';
  latestUploadNote: string;
  error: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface TrendItem {
  id: string;
  title: string;
  niche: string;
  hook: string;
  angle: string;
  suggestedTags: string[];
  velocityPct: number;
  estViews: string;
  platform: SocialPlatform;
  competition: 'Low' | 'Medium' | 'High';
  sourceUrl?: string;
  sourceTitle?: string;
  detectedAt: string;
}

export interface CommentItem {
  id: string;
  platform: SocialPlatform;
  reelId: string;
  reelTitle: string;
  author: string;
  authorHandle: string;
  text: string;
  sentiment: 'positive' | 'question' | 'neutral' | 'negative';
  likes: number;
  createdAt: string;
  status: 'pending' | 'replied' | 'pinned' | 'hidden';
  replyText?: string;
  repliedAt?: string;
  repliedBy?: 'agent' | 'human';
  externalCommentId?: string;
}

export type AgentId = 'trend_scout' | 'reel_producer' | 'publisher' | 'comment_manager';

export interface AgentConfig {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  enabled: boolean;
  autoExecute: boolean;
  intervalMinutes: number;
  lastRunAt: string | null;
  status: 'idle' | 'running' | 'completed' | 'error';
  totalRuns: number;
  itemsProcessed: number;
  lastSummary: string;
}

export interface AgentLogEntry {
  id: string;
  agentId: AgentId;
  agentName: string;
  timestamp: string;
  outcome: 'success' | 'warning' | 'error';
  message: string;
  detail?: string;
}

export interface PlatformConnection {
  platform: SocialPlatform;
  displayName: string;
  connected: boolean;
  source: 'none' | 'env' | 'manual_server';
  maskedKeyPreview: string;
  maskedOauthPreview?: string;
  accountId: string;
  handle: string;
  apiEndpoint: string;
  webhookUrl: string;
  defaultVisibility: 'public' | 'unlisted' | 'private';
  autoUpload: boolean;
  autoReplyComments: boolean;
  postsPerDay: number;
  lastSyncedAt: string | null;
  followerCount: number;
  deferred?: boolean;
}

export interface AnalyticsPoint {
  date: string;
  views: number;
  subscribers: number;
  likes: number;
  comments: number;
  revenueUsd: number;
  youtubeViews: number;
  instagramViews: number;
  facebookViews: number;
}

export type YouTubeCredentialShape =
  | 'empty'
  | 'api_key'
  | 'oauth_access_token'
  | 'oauth_client_id'
  | 'channel_id'
  | 'https_url'
  | 'handle'
  | 'unknown';

export interface YouTubeDiagnostics {
  shapes: {
    apiKey: YouTubeCredentialShape;
    oauthToken: YouTubeCredentialShape;
    channelId: YouTubeCredentialShape;
    handle: YouTubeCredentialShape;
    apiEndpoint: YouTubeCredentialShape;
    webhookUrl: YouTubeCredentialShape;
  };
  readiness: {
    canSyncPublicStats: boolean;
    canSyncComments: boolean;
    canUploadShorts: boolean;
    canReplyComments: boolean;
    canRefreshOAuth?: boolean;
    canUploadThumbnails?: boolean;
  };
  issues: string[];
  channelTitle?: string;
  channelId?: string;
  subscriberCount?: number;
  viewCount?: number;
  videoCount?: number;
  lastSyncedAt: string | null;
}

export type ArtifactKind =
  | 'subtitles_srt'
  | 'subtitles_vtt'
  | 'storyboard_md'
  | 'seo_pack'
  | 'thumbnail_png'
  | 'project_json'
  | 'video_export';

export interface ProjectArtifact {
  id: string;
  reelId: string;
  reelTitle: string;
  kind: ArtifactKind;
  title: string;
  filename: string;
  mimeType: string;
  content: string; // UTF-8 text/JSON or DataURL for image thumbnails / optional blob URL for video exports
  sizeBytes: number;
  createdAt: string;
  plan: 'free';
}
