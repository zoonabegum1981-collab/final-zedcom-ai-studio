import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Check,
  Download,
  Film,
  FolderArchive,
  Loader2,
  Palette,
  Play,
  RotateCcw,
  Shirt,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  countCharacterSceneUsage,
  DEFAULT_EYE_COLOR_BY_ID,
  OUTFIT_PRESETS,
  PBR_SLIDER_DEFS,
  REALISM_MODE_OPTIONS,
  resolveCharacterAvatarConfig,
  SKIN_FINISH_OPTIONS,
} from '../data/avatarRigs';
import { AVATAR_PRESETS } from '../data/seedData';
import { FACE_EXPRESSION_PRESETS, type FaceExpressionPreset } from '../three/facialExpressions';
import type { ExistingAvatarSignature, SavedCustomAvatar } from '../utils/imageToCharacter';
import { ImageTo3DPanel } from './ImageTo3DPanel';
import type {
  AvatarConfig,
  AvatarId,
  AvatarRigOverride,
  CameraPreset,
  GeneratedAvatarAnimClip,
  GeneratedAvatarBlueprint,
  MovieScene,
  MovieShotType,
  SceneExpressionId,
} from '../types/studio';

type DrawerTab = 'outfit' | 'rig' | 'scenes';

interface AvatarRigDrawerProps {
  open: boolean;
  onClose: () => void;
  baseAvatar: AvatarConfig;
  characterOverrides?: Partial<Record<AvatarId, AvatarRigOverride>>;
  movieScenes: MovieScene[];
  activeSceneIndex: number | null;
  selectedCharacterId: AvatarId;
  onSelectCharacterId: (id: AvatarId) => void;
  soloPreviewActive: boolean;
  onToggleSoloPreview: (next: boolean) => void;
  expressionOverride: FaceExpressionPreset;
  onExpressionOverrideChange: (expr: FaceExpressionPreset) => void;
  previewCamera: CameraPreset | null;
  onPreviewCameraChange: (cam: CameraPreset | null) => void;
  externalAvatarFileName?: string | null;
  externalAvatarCount?: number;
  exportingAvatarGlb?: boolean;
  exportingAvatarZip?: boolean;
  onImportCustomAvatar: () => void;
  onExportActiveGlb?: () => void;
  onDownloadAvatarZip?: () => void;
  onClearExternalAvatar?: () => void;
  onUpdateCharacterOverride: (characterId: AvatarId, patch: AvatarRigOverride) => void;
  onResetCharacterOverride: (characterId: AvatarId) => void;
  onApplyOutfitToAllCast: (sourceId: AvatarId) => void;
  onApplyRigToAllCast: (sourceId: AvatarId) => void;
  onMakePrimaryHost: (characterId: AvatarId) => void;
  onSetLeadAllScenes: (characterId: AvatarId) => void;
  onSwapCastAcrossScenes: (charA: AvatarId, charB: AvatarId) => void;
  onUpdateScene: (sceneId: string, patch: Partial<MovieScene>) => void;
  onJumpToScene: (index: number) => void;
  onApplyConvertedAvatar?: (
    patch: Partial<AvatarConfig>,
    dnaLabel?: string,
    source?: 'ai_vision' | 'local_palette'
  ) => void;
  savedAvatars?: SavedCustomAvatar[];
  existingAvatars?: ExistingAvatarSignature[];
  onSelectSavedAvatar?: (item: SavedCustomAvatar) => void;
  onDeleteSavedAvatar?: (id: string) => void;
  previewAnimClip?: GeneratedAvatarAnimClip | null;
  onPreviewAnimClip?: (clip: GeneratedAvatarAnimClip | null) => void;
  onUpdateGeneratedBlueprint?: (
    characterId: AvatarId,
    next: GeneratedAvatarBlueprint | undefined
  ) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const SHOT_OPTIONS: Array<{ id: MovieShotType; label: string }> = [
  { id: 'solo', label: 'Solo' },
  { id: 'two_shot', label: 'Two-Shot' },
  { id: 'over_shoulder', label: 'Over-Shoulder' },
];

const SCENE_EXPRESSION_OPTIONS: Array<{ id: SceneExpressionId; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'happy', label: 'Happy' },
  { id: 'laugh', label: 'Laugh' },
  { id: 'giggle', label: 'Giggle' },
  { id: 'sad', label: 'Sad' },
  { id: 'cry', label: 'Cry' },
  { id: 'fear', label: 'Fear' },
  { id: 'shout', label: 'Shout' },
  { id: 'frown', label: 'Frown' },
  { id: 'angry', label: 'Angry' },
  { id: 'surprise', label: 'Surprise' },
  { id: 'smirk', label: 'Smirk' },
  { id: 'neutral', label: 'Neutral' },
];

function ColorSwatchDot({ primary, accent }: { primary: string; accent: string }) {
  return (
    <svg className="h-6 w-6 shrink-0 rounded-full ring-1 ring-white/15" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill={primary} />
      <path d="M12 0 A12 12 0 0 1 12 24 Z" fill={accent} />
    </svg>
  );
}

function DualOutfitSwatch({ primary, accent }: { primary: string; accent: string }) {
  return (
    <svg className="h-5 w-10 shrink-0 rounded-md ring-1 ring-white/15" viewBox="0 0 40 20" aria-hidden="true">
      <rect x="0" y="0" width="24" height="20" fill={primary} />
      <rect x="24" y="0" width="16" height="20" fill={accent} />
    </svg>
  );
}

export function AvatarRigDrawer({
  open,
  onClose,
  baseAvatar,
  characterOverrides,
  movieScenes,
  activeSceneIndex,
  selectedCharacterId,
  onSelectCharacterId,
  soloPreviewActive,
  onToggleSoloPreview,
  expressionOverride,
  onExpressionOverrideChange,
  previewCamera,
  onPreviewCameraChange,
  externalAvatarFileName,
  externalAvatarCount = 0,
  exportingAvatarGlb = false,
  exportingAvatarZip = false,
  onImportCustomAvatar,
  onExportActiveGlb,
  onDownloadAvatarZip,
  onClearExternalAvatar,
  onUpdateCharacterOverride,
  onResetCharacterOverride,
  onApplyOutfitToAllCast,
  onApplyRigToAllCast,
  onMakePrimaryHost,
  onSetLeadAllScenes,
  onSwapCastAcrossScenes,
  onUpdateScene,
  onJumpToScene,
  onApplyConvertedAvatar,
  savedAvatars = [],
  existingAvatars = [],
  onSelectSavedAvatar,
  onDeleteSavedAvatar,
  previewAnimClip,
  onPreviewAnimClip,
  onUpdateGeneratedBlueprint,
  onNotify,
}: AvatarRigDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('outfit');
  const [swapTargetId, setSwapTargetId] = useState<AvatarId>(() =>
    selectedCharacterId === 'kai' ? 'nova' : 'kai'
  );

  useEffect(() => {
    if (swapTargetId === selectedCharacterId) {
      const next = AVATAR_PRESETS.find((p) => p.id !== selectedCharacterId)?.id || 'nova';
      setSwapTargetId(next);
    }
  }, [selectedCharacterId, swapTargetId]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const resolvedSelected = useMemo(
    () => resolveCharacterAvatarConfig(selectedCharacterId, baseAvatar, characterOverrides),
    [selectedCharacterId, baseAvatar, characterOverrides]
  );

  const selectedPreset = useMemo(
    () => AVATAR_PRESETS.find((p) => p.id === selectedCharacterId) || AVATAR_PRESETS[0],
    [selectedCharacterId]
  );

  const usageByChar = useMemo(() => {
    const map: Record<AvatarId, { leadCount: number; coStarCount: number; total: number }> = {
      nova: { leadCount: 0, coStarCount: 0, total: 0 },
      kai: { leadCount: 0, coStarCount: 0, total: 0 },
      mina: { leadCount: 0, coStarCount: 0, total: 0 },
      rex: { leadCount: 0, coStarCount: 0, total: 0 },
    };
    for (const p of AVATAR_PRESETS) {
      map[p.id] = countCharacterSceneUsage(movieScenes, p.id);
    }
    return map;
  }, [movieScenes]);

  const customizedCount = useMemo(
    () =>
      Object.values(characterOverrides || {}).filter((ov) => ov && Object.keys(ov).length > 0).length,
    [characterOverrides]
  );

  const hasSelectedOverride = Boolean(
    characterOverrides?.[selectedCharacterId] &&
      Object.keys(characterOverrides[selectedCharacterId] || {}).length > 0
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end pointer-events-none" aria-hidden={false}>
      {/* Mobile-only backdrop so desktop users can inspect the live 3D stage on the left */}
      <button
        type="button"
        aria-label="Close avatar rig and outfit drawer"
        onClick={onClose}
        className="pointer-events-auto fixed inset-0 bg-black/60 backdrop-blur-[2px] lg:hidden"
      />

      <aside
        role="dialog"
        aria-modal="false"
        aria-label="Avatar Rig & Outfit Manager"
        data-testid="avatar-rig-drawer"
        className="pointer-events-auto relative z-10 flex h-full w-full max-w-[460px] flex-col border-l border-white/12 bg-[#0D1118] text-slate-100 shadow-2xl shadow-black/70"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#11161F] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#E5484D]" />
              <h2 className="font-display text-sm font-semibold tracking-tight text-white">
                Avatar Rigs & Outfits
              </h2>
              {customizedCount > 0 && (
                <span className="rounded bg-[#E5484D]/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#FCA5A5]">
                  {customizedCount} custom
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              Preview, swap, and tune facial rigs & outfits across every scene in real time.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg border border-white/10 bg-[#18202C] p-1.5 text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Live Stage Focus Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-[#10151E] px-5 py-2.5">
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#161D28] p-0.5">
            {(
              [
                { id: 'closeup', label: 'Face Rig' },
                { id: 'portrait', label: 'Upper Body' },
                { id: 'waist', label: 'Full Outfit' },
              ] as const
            ).map((cam) => {
              const active = previewCamera === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onPreviewCameraChange(active ? null : cam.id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#E5484D] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Camera className="h-3 w-3" />
                  {cam.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onToggleSoloPreview(!soloPreviewActive)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              soloPreviewActive
                ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                : 'border-white/10 bg-[#161D28] text-slate-400 hover:border-white/25 hover:text-slate-200'
            }`}
          >
            {soloPreviewActive ? `Isolating ${selectedPreset.name}` : 'Isolate Cast'}
          </button>
        </div>

        {/* Cast Roster Strip */}
        <div className="border-b border-white/10 bg-[#0F141D] px-5 py-3.5">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-300">Cast Roster</span>
            <span className="font-mono text-[10px] text-slate-400">
              {movieScenes.length > 0 ? `${movieScenes.length} scenes` : 'Single reel'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {AVATAR_PRESETS.map((preset) => {
              const cfg = resolveCharacterAvatarConfig(preset.id, baseAvatar, characterOverrides);
              const usage = usageByChar[preset.id];
              const isSelected = selectedCharacterId === preset.id;
              const isPrimaryHost = baseAvatar.id === preset.id;
              const isCustomized = Boolean(
                characterOverrides?.[preset.id] &&
                  Object.keys(characterOverrides[preset.id] || {}).length > 0
              );

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectCharacterId(preset.id)}
                  className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-[#E5484D] bg-[#E5484D]/12'
                      : 'border-white/10 bg-[#161D28] hover:border-white/25'
                  }`}
                >
                  <ColorSwatchDot primary={cfg.primaryColor} accent={cfg.accentColor} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-xs font-semibold text-white">
                        {preset.name}
                      </span>
                      {isPrimaryHost && (
                        <span className="rounded bg-white/10 px-1 py-0.5 text-[9px] font-medium uppercase tracking-wide text-slate-300">
                          Host
                        </span>
                      )}
                      {isCustomized && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E5484D]" title="Customized" />
                      )}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">
                      {movieScenes.length > 0
                        ? `${usage.leadCount} lead · ${usage.coStarCount} co-star`
                        : preset.archetype}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          {savedAvatars.length > 0 && onSelectSavedAvatar && (
            <div className="mt-2.5 border-t border-white/8 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px]">
                <span className="font-medium text-emerald-300">My Saved Human 3D Avatars</span>
                <span className="font-mono text-slate-500">{savedAvatars.length}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {savedAvatars.map((item) => {
                  const thumb = item.patch.portrait?.dataUrl;
                  const active = Boolean(
                    baseAvatar.generatedBlueprint?.id &&
                      item.patch.generatedBlueprint?.id === baseAvatar.generatedBlueprint.id
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectSavedAvatar(item)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border py-1 pl-1 pr-2 text-[10px] font-medium transition-colors ${
                        active
                          ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                          : 'border-white/10 bg-[#161D28] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.label}
                          className="h-5 w-5 rounded object-cover"
                        />
                      ) : (
                        <span
                          className="h-5 w-5 rounded"
                          style={{ backgroundColor: item.patch.primaryColor || '#2563EB' }}
                        />
                      )}
                      <span className="max-w-[84px] truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Cast Actions */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {baseAvatar.id !== selectedCharacterId && (
              <button
                type="button"
                onClick={() => onMakePrimaryHost(selectedCharacterId)}
                className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#18202C] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-[#E5484D]/60 hover:text-white"
              >
                <Check className="h-3 w-3 text-[#E5484D]" />
                Set as Primary Host
              </button>
            )}
            {movieScenes.length > 0 && (
              <button
                type="button"
                onClick={() => onSetLeadAllScenes(selectedCharacterId)}
                className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#18202C] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
              >
                <Film className="h-3 w-3 text-slate-400" />
                Lead All Scenes
              </button>
            )}
            {hasSelectedOverride && (
              <button
                type="button"
                onClick={() => onResetCharacterOverride(selectedCharacterId)}
                className="ml-auto inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-400 transition-colors hover:border-white/25 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset {selectedPreset.name}
              </button>
            )}
          </div>
        </div>

        {/* Drawer Navigation Tabs */}
        <div className="flex border-b border-white/10 bg-[#11161F] px-5">
          {(
            [
              { id: 'outfit', label: 'Outfit & Look', icon: Shirt },
              { id: 'rig', label: 'Facial Rig', icon: Sparkles },
              {
                id: 'scenes',
                label: movieScenes.length > 0 ? `Scenes (${movieScenes.length})` : 'Scenes',
                icon: ArrowLeftRight,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = drawerTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setDrawerTab(t.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#E5484D] text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {drawerTab === 'outfit' && (
            <div className="space-y-5">
              {/* Wardrobe Presets */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Palette className="h-3.5 w-3.5 text-[#E5484D]" />
                    Outfit Presets for {selectedPreset.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => onApplyOutfitToAllCast(selectedCharacterId)}
                    className="rounded-md border border-white/12 bg-[#18202C] px-2 py-1 text-[10px] font-medium text-slate-200 transition-colors hover:border-[#E5484D]/60 hover:text-white"
                  >
                    Apply Outfit to All Cast
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {OUTFIT_PRESETS.map((outfit) => {
                    const active =
                      resolvedSelected.primaryColor.toLowerCase() ===
                        outfit.primaryColor.toLowerCase() &&
                      resolvedSelected.accentColor.toLowerCase() ===
                        outfit.accentColor.toLowerCase();
                    return (
                      <button
                        key={outfit.id}
                        type="button"
                        onClick={() =>
                          onUpdateCharacterOverride(selectedCharacterId, {
                            primaryColor: outfit.primaryColor,
                            accentColor: outfit.accentColor,
                          })
                        }
                        className={`flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#E5484D] bg-[#E5484D]/12'
                            : 'border-white/10 bg-[#161D28] hover:border-white/25'
                        }`}
                      >
                        <DualOutfitSwatch primary={outfit.primaryColor} accent={outfit.accentColor} />
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-semibold text-white">
                            {outfit.label}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">{outfit.note}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Outfit & Character Colors */}
              <div className="border-t border-white/10 pt-4">
                <h3 className="mb-2.5 text-xs font-semibold text-white">Custom Colors</h3>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      { key: 'primaryColor', label: 'Hoodie / Jacket' },
                      { key: 'accentColor', label: 'Accent Trim' },
                      { key: 'skinTone', label: 'Skin Tone' },
                      { key: 'hairColor', label: 'Hair Color' },
                    ] as const
                  ).map((field) => (
                    <label key={field.key} className="block">
                      <span className="mb-1 block text-[11px] text-slate-400">{field.label}</span>
                      <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#18202C] px-2.5 py-1.5">
                        <input
                          type="color"
                          value={resolvedSelected[field.key]}
                          onChange={(e) =>
                            onUpdateCharacterOverride(selectedCharacterId, {
                              [field.key]: e.target.value,
                            })
                          }
                          className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <span className="font-mono text-[11px] text-slate-200">
                          {resolvedSelected[field.key].toUpperCase()}
                        </span>
                      </div>
                    </label>
                  ))}

                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-400">Eye Color</span>
                    <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#18202C] px-2.5 py-1.5">
                      <input
                        type="color"
                        value={
                          resolvedSelected.eyeColor || DEFAULT_EYE_COLOR_BY_ID[selectedCharacterId]
                        }
                        onChange={(e) =>
                          onUpdateCharacterOverride(selectedCharacterId, {
                            eyeColor: e.target.value,
                          })
                        }
                        className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[11px] text-slate-200">
                        {(
                          resolvedSelected.eyeColor || DEFAULT_EYE_COLOR_BY_ID[selectedCharacterId]
                        ).toUpperCase()}
                      </span>
                    </div>
                  </label>

                  <div>
                    <span className="mb-1 block text-[11px] text-slate-400">Facial Hair</span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#18202C] p-1">
                      {(
                        [
                          { id: 'none', label: 'Clean' },
                          { id: 'stubble', label: 'Stubble' },
                        ] as const
                      ).map((opt) => {
                        const active = (resolvedSelected.facialHair || 'none') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdateCharacterOverride(selectedCharacterId, {
                                facialHair: opt.id,
                              })
                            }
                            className={`rounded-md py-1 text-[11px] font-medium transition-colors ${
                              active
                                ? 'bg-[#E5484D] text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Still Image → 3D Animated Character */}
              <ImageTo3DPanel
                compact
                avatar={resolvedSelected}
                savedAvatars={savedAvatars}
                existingAvatars={existingAvatars}
                onSelectSavedAvatar={onSelectSavedAvatar}
                onDeleteSavedAvatar={onDeleteSavedAvatar}
                previewAnimClip={previewAnimClip}
                onPreviewAnimClip={onPreviewAnimClip}
                onUpdateGeneratedBlueprint={(next) => {
                  if (onUpdateGeneratedBlueprint) {
                    onUpdateGeneratedBlueprint(selectedCharacterId, next);
                  } else {
                    onUpdateCharacterOverride(selectedCharacterId, {
                      generatedBlueprint: next,
                    });
                  }
                }}
                onApplyConvertedAvatar={(patch, dnaLabel, source) => {
                  if (onApplyConvertedAvatar) {
                    onApplyConvertedAvatar(patch, dnaLabel, source);
                  } else {
                    onUpdateCharacterOverride(selectedCharacterId, patch);
                  }
                }}
                onUpdatePortrait={(portrait) =>
                  onUpdateCharacterOverride(selectedCharacterId, { portrait })
                }
                onNotify={onNotify}
              />

              {/* External Custom 3D Rig Plugin */}
              <div className="rounded-xl border border-white/10 bg-[#141A24] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-white">Custom .FBX / .GLB / .VRM Rig</h4>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {externalAvatarFileName
                        ? `Active: ${externalAvatarFileName}`
                        : 'Load external rigged 3D avatars or export the pack as .zip.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onImportCustomAvatar}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#E5484D] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#d63d42]"
                  >
                    <Upload className="h-3 w-3" />
                    Import
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {onExportActiveGlb && (
                    <button
                      type="button"
                      disabled={exportingAvatarGlb}
                      onClick={onExportActiveGlb}
                      className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#18202C] px-2.5 py-1 text-[11px] text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-60"
                    >
                      {exportingAvatarGlb ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      {exportingAvatarGlb ? 'Exporting…' : 'Export .GLB'}
                    </button>
                  )}
                  {onDownloadAvatarZip && (
                    <button
                      type="button"
                      disabled={exportingAvatarZip}
                      onClick={onDownloadAvatarZip}
                      className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#18202C] px-2.5 py-1 text-[11px] text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-60"
                    >
                      {exportingAvatarZip ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <FolderArchive className="h-3 w-3" />
                      )}
                      {exportingAvatarZip
                        ? 'Zipping…'
                        : externalAvatarCount > 0
                          ? `Download .ZIP (${externalAvatarCount})`
                          : 'Download .ZIP'}
                    </button>
                  )}
                  {externalAvatarFileName && onClearExternalAvatar && (
                    <button
                      type="button"
                      onClick={onClearExternalAvatar}
                      className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#18202C] px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                      Built-In Cast
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {drawerTab === 'rig' && (
            <div className="space-y-5">
              {/* Live Expression Tester */}
              <div className="rounded-xl border border-white/10 bg-[#141A24] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">Live Facial Expression Test</h3>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    {expressionOverride}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {FACE_EXPRESSION_PRESETS.map((expr) => {
                    const active = expressionOverride === expr.id;
                    return (
                      <button
                        key={expr.id}
                        type="button"
                        onClick={() => onExpressionOverrideChange(expr.id)}
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                            : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {expr.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Proportions Mode */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">
                    Rig Proportions · {selectedPreset.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => onApplyRigToAllCast(selectedCharacterId)}
                    className="rounded-md border border-white/12 bg-[#18202C] px-2 py-1 text-[10px] font-medium text-slate-200 transition-colors hover:border-[#E5484D]/60 hover:text-white"
                  >
                    Apply Rig to All Cast
                  </button>
                </div>
                <div className="space-y-1.5">
                  {REALISM_MODE_OPTIONS.map((mode) => {
                    const active = (resolvedSelected.realismMode || 'human') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          onUpdateCharacterOverride(selectedCharacterId, {
                            realismMode: mode.id,
                          })
                        }
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#E5484D] bg-[#E5484D]/12 text-white'
                            : 'border-white/10 bg-[#161D28] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold">{mode.label}</div>
                          <div className="text-[10px] text-slate-400">{mode.note}</div>
                        </div>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Skin Surface Finish */}
              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-slate-400">
                  Skin Surface Finish
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {SKIN_FINISH_OPTIONS.map((preset) => {
                    const active = (resolvedSelected.skinFinish || 'natural') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateCharacterOverride(selectedCharacterId, {
                            skinFinish: preset.id,
                          })
                        }
                        className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                            : 'border-white/10 bg-[#161D28] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PBR Sliders */}
              <div className="space-y-3 border-t border-white/10 pt-4">
                {PBR_SLIDER_DEFS.map((slider) => {
                  const val =
                    typeof resolvedSelected[slider.key] === 'number'
                      ? (resolvedSelected[slider.key] as number)
                      : slider.fallback;
                  return (
                    <div key={slider.key}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <label htmlFor={`drawer-rig-${slider.key}`} className="text-slate-400">
                          {slider.label}
                        </label>
                        <span className="font-mono tabular-nums text-white">
                          {Math.round(val * 100)}%
                        </span>
                      </div>
                      <input
                        id={`drawer-rig-${slider.key}`}
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={val}
                        onChange={(e) =>
                          onUpdateCharacterOverride(selectedCharacterId, {
                            [slider.key]: Number(e.target.value),
                          })
                        }
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                      />
                    </div>
                  );
                })}

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <label htmlFor="drawer-rig-gesture" className="text-slate-400">
                      Gesture & Head-Nod Energy
                    </label>
                    <span className="font-mono tabular-nums text-white">
                      {resolvedSelected.gestureIntensity.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    id="drawer-rig-gesture"
                    type="range"
                    min={0.3}
                    max={1.5}
                    step={0.1}
                    value={resolvedSelected.gestureIntensity}
                    onChange={(e) =>
                      onUpdateCharacterOverride(selectedCharacterId, {
                        gestureIntensity: Number(e.target.value),
                      })
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2937] accent-[#E5484D]"
                  />
                </div>
              </div>
            </div>
          )}

          {drawerTab === 'scenes' && (
            <div className="space-y-4">
              {movieScenes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#141A24] p-5 text-center">
                  <Film className="mx-auto mb-2 h-6 w-6 text-slate-500" />
                  <h3 className="text-xs font-semibold text-white">No Movie Scenes Yet</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    Generate a 3D Cartoon Movie storyboard from the Script or Movies tab to swap characters, outfits, and facial expressions per scene.
                  </p>
                </div>
              ) : (
                <>
                  {/* Batch Swap A <-> B */}
                  <div className="rounded-xl border border-white/10 bg-[#141A24] p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white">
                      <ArrowLeftRight className="h-3.5 w-3.5 text-[#E5484D]" />
                      Swap Cast Across All Scenes
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 rounded-md border border-white/10 bg-[#18202C] px-2.5 py-1.5 text-[11px] font-medium text-white">
                        {selectedPreset.name}
                      </div>
                      <span className="text-xs text-slate-500">↔</span>
                      <select
                        aria-label="Swap target character"
                        value={swapTargetId}
                        onChange={(e) => setSwapTargetId(e.target.value as AvatarId)}
                        className="flex-1 rounded-md border border-white/10 bg-[#18202C] px-2 py-1.5 text-[11px] text-white focus:border-[#E5484D] focus:outline-none"
                      >
                        {AVATAR_PRESETS.filter((p) => p.id !== selectedCharacterId).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onSwapCastAcrossScenes(selectedCharacterId, swapTargetId)}
                        className="rounded-md bg-[#E5484D] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#d63d42]"
                      >
                        Swap
                      </button>
                    </div>
                  </div>

                  {/* Scene Matrix */}
                  <div className="space-y-2.5">
                    {movieScenes.map((scene, idx) => {
                      const isActiveScene = activeSceneIndex === idx;
                      const isMultiShot =
                        scene.shotType === 'two_shot' || scene.shotType === 'over_shoulder';
                      return (
                        <div
                          key={scene.id}
                          className={`rounded-xl border p-3 transition-colors ${
                            isActiveScene
                              ? 'border-[#E5484D]/70 bg-[#18202C]'
                              : 'border-white/10 bg-[#141A24]'
                          }`}
                        >
                          <div className="mb-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] text-slate-400">
                                  S{idx + 1}
                                </span>
                                <span className="truncate text-xs font-semibold text-white">
                                  {scene.title}
                                </span>
                              </div>
                              <p className="truncate text-[10px] text-slate-400">
                                {scene.dialogue}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onToggleSoloPreview(false);
                                onJumpToScene(idx);
                              }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/12 bg-[#11161F] px-2 py-1 text-[10px] font-medium text-slate-200 transition-colors hover:border-[#E5484D]/60 hover:text-white"
                            >
                              <Play className="h-2.5 w-2.5" />
                              Preview
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <label className="block">
                              <span className="mb-1 block text-[10px] text-slate-400">Lead</span>
                              <select
                                value={scene.characterId}
                                onChange={(e) => {
                                  const nextLead = e.target.value as AvatarId;
                                  const preset = AVATAR_PRESETS.find((p) => p.id === nextLead);
                                  onUpdateScene(scene.id, {
                                    characterId: nextLead,
                                    ...(preset ? { voice: preset.defaults.voice } : {}),
                                    ...(scene.secondaryCharacterId === nextLead
                                      ? {
                                          secondaryCharacterId:
                                            AVATAR_PRESETS.find((p) => p.id !== nextLead)?.id ||
                                            'kai',
                                        }
                                      : {}),
                                  });
                                }}
                                className="w-full rounded-md border border-white/10 bg-[#11161F] px-2 py-1 text-[11px] text-white focus:border-[#E5484D] focus:outline-none"
                              >
                                {AVATAR_PRESETS.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="block">
                              <span className="mb-1 block text-[10px] text-slate-400">Shot</span>
                              <select
                                value={scene.shotType || 'solo'}
                                onChange={(e) => {
                                  const nextShot = e.target.value as MovieShotType;
                                  onUpdateScene(scene.id, {
                                    shotType: nextShot,
                                    ...(nextShot !== 'solo' && !scene.secondaryCharacterId
                                      ? {
                                          secondaryCharacterId:
                                            AVATAR_PRESETS.find((p) => p.id !== scene.characterId)
                                              ?.id || 'kai',
                                        }
                                      : {}),
                                  });
                                }}
                                className="w-full rounded-md border border-white/10 bg-[#11161F] px-2 py-1 text-[11px] text-white focus:border-[#E5484D] focus:outline-none"
                              >
                                {SHOT_OPTIONS.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="block">
                              <span className="mb-1 block text-[10px] text-slate-400">
                                Lead Face
                              </span>
                              <select
                                value={scene.expression || 'auto'}
                                onChange={(e) =>
                                  onUpdateScene(scene.id, {
                                    expression: e.target.value as SceneExpressionId,
                                  })
                                }
                                className="w-full rounded-md border border-white/10 bg-[#11161F] px-2 py-1 text-[11px] text-white focus:border-[#E5484D] focus:outline-none"
                              >
                                {SCENE_EXPRESSION_OPTIONS.map((ex) => (
                                  <option key={ex.id} value={ex.id}>
                                    {ex.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            {isMultiShot ? (
                              <label className="block">
                                <span className="mb-1 block text-[10px] text-slate-400">
                                  Co-Star
                                </span>
                                <select
                                  value={
                                    scene.secondaryCharacterId ||
                                    AVATAR_PRESETS.find((p) => p.id !== scene.characterId)?.id ||
                                    'kai'
                                  }
                                  onChange={(e) =>
                                    onUpdateScene(scene.id, {
                                      secondaryCharacterId: e.target.value as AvatarId,
                                    })
                                  }
                                  className="w-full rounded-md border border-white/10 bg-[#11161F] px-2 py-1 text-[11px] text-white focus:border-[#E5484D] focus:outline-none"
                                >
                                  {AVATAR_PRESETS.filter((p) => p.id !== scene.characterId).map(
                                    (p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name}
                                      </option>
                                    )
                                  )}
                                </select>
                              </label>
                            ) : (
                              <div className="flex items-end pb-1 text-[10px] text-slate-500">
                                Solo frame
                              </div>
                            )}

                            {isMultiShot && (
                              <label className="col-span-2 block">
                                <span className="mb-1 block text-[10px] text-slate-400">
                                  Co-Star Face
                                </span>
                                <select
                                  value={scene.secondaryExpression || 'auto'}
                                  onChange={(e) =>
                                    onUpdateScene(scene.id, {
                                      secondaryExpression: e.target.value as SceneExpressionId,
                                    })
                                  }
                                  className="w-full rounded-md border border-white/10 bg-[#11161F] px-2 py-1 text-[11px] text-white focus:border-[#E5484D] focus:outline-none"
                                >
                                  {SCENE_EXPRESSION_OPTIONS.map((ex) => (
                                    <option key={ex.id} value={ex.id}>
                                      {ex.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#11161F] px-5 py-3">
          <span className="text-[11px] text-slate-400">
            Changes sync across lead, co-star & exported scenes.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#E5484D] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#d63d42]"
          >
            Done
          </button>
        </footer>
      </aside>
    </div>
  );
}
