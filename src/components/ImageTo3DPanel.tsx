import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Dices,
  Film,
  ImagePlus,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import {
  convertImageFileToCharacterDna,
  remixGeneratedBlueprint,
  type ExistingAvatarSignature,
  type ImageCharacterDna,
  type SavedCustomAvatar,
} from '../utils/imageToCharacter';
import { GENERATED_ANIM_CLIP_OPTIONS } from '../three/generatedAvatarAnimations';
import type {
  AvatarConfig,
  AvatarPortraitConfig,
  GeneratedAvatarAnimClip,
  GeneratedAvatarArchetype,
  GeneratedAvatarBackAttachment,
  GeneratedAvatarBlueprint,
  GeneratedAvatarCompanion,
  GeneratedAvatarEyeStyle,
  GeneratedAvatarHairStyle,
  GeneratedAvatarHandProp,
  GeneratedAvatarHeadgear,
  GeneratedAvatarHeadShape,
  GeneratedAvatarSurfaceFinish,
  GeneratedAvatarTorsoStyle,
} from '../types/studio';

export interface ImageTo3DPanelProps {
  avatar: AvatarConfig;
  compact?: boolean;
  sceneCount?: number;
  savedAvatars?: SavedCustomAvatar[];
  existingAvatars?: ExistingAvatarSignature[];
  previewAnimClip?: GeneratedAvatarAnimClip | null;
  onPreviewAnimClip?: (clip: GeneratedAvatarAnimClip | null) => void;
  onUpdateGeneratedBlueprint?: (next: GeneratedAvatarBlueprint | undefined) => void;
  onApplyConvertedAvatar: (
    patch: Partial<AvatarConfig>,
    dnaLabel: string,
    source: 'ai_vision' | 'local_palette'
  ) => void;
  onUpdatePortrait: (portrait: AvatarPortraitConfig | undefined) => void;
  onUseInAllScenes?: () => void;
  onSelectSavedAvatar?: (item: SavedCustomAvatar) => void;
  onDeleteSavedAvatar?: (id: string) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const ARCHETYPE_OPTIONS: Array<{ id: GeneratedAvatarArchetype; label: string }> = [
  { id: 'stylized_hero', label: 'Stylized Hero' },
  { id: 'humanoid', label: 'Humanoid' },
  { id: 'cyber_mech', label: 'Cyber Mech' },
  { id: 'chibi_mascot', label: 'Chibi Mascot' },
  { id: 'fantasy_mage', label: 'Fantasy Mage' },
  { id: 'royal_warrior', label: 'Royal Warrior' },
  { id: 'forest_spirit', label: 'Forest Spirit' },
  { id: 'street_artist', label: 'Street Artist' },
];

const FINISH_OPTIONS: Array<{ id: GeneratedAvatarSurfaceFinish; label: string }> = [
  { id: 'organic_skin', label: 'Organic Skin' },
  { id: 'matte_vinyl', label: 'Matte Vinyl' },
  { id: 'porcelain', label: 'Porcelain' },
  { id: 'brushed_metal', label: 'Brushed Metal' },
  { id: 'carbon_mech', label: 'Carbon Mech' },
  { id: 'velvet_fur', label: 'Velvet Fur' },
  { id: 'crystal', label: 'Crystal' },
];

const HEAD_SHAPE_OPTIONS: Array<{ id: GeneratedAvatarHeadShape; label: string }> = [
  { id: 'oval', label: 'Oval' },
  { id: 'round', label: 'Round' },
  { id: 'sculpted_jaw', label: 'Sculpted Jaw' },
  { id: 'mech_helmet', label: 'Mech Helmet' },
  { id: 'visor_bot', label: 'Visor Bot' },
  { id: 'chibi_squish', label: 'Chibi' },
];

const HAIR_STYLE_OPTIONS: Array<{ id: GeneratedAvatarHairStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'long_flow', label: 'Long Flow' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'bob', label: 'Bob' },
  { id: 'mohawk', label: 'Mohawk' },
  { id: 'curly_afro', label: 'Curly Afro' },
  { id: 'twin_buns', label: 'Twin Buns' },
  { id: 'swept_hero', label: 'Swept Hero' },
];

const EYE_STYLE_OPTIONS: Array<{ id: GeneratedAvatarEyeStyle; label: string }> = [
  { id: 'realistic', label: 'Realistic' },
  { id: 'anime_glow', label: 'Anime Glow' },
  { id: 'visor_bar', label: 'Visor Bar' },
  { id: 'cyclops_lens', label: 'Cyclops Lens' },
  { id: 'sparkle_round', label: 'Sparkle Round' },
];

const HEADGEAR_OPTIONS: Array<{ id: GeneratedAvatarHeadgear; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'crown', label: 'Crown' },
  { id: 'halo', label: 'Halo' },
  { id: 'horns', label: 'Horns' },
  { id: 'cat_ears', label: 'Cat Ears' },
  { id: 'rabbit_ears', label: 'Rabbit Ears' },
  { id: 'fox_ears', label: 'Fox Ears' },
  { id: 'antennae', label: 'Antennae' },
  { id: 'wizard_hat', label: 'Wizard Hat' },
  { id: 'cyber_headphones', label: 'Headphones' },
  { id: 'sunglasses', label: 'Sunglasses' },
  { id: 'visor_glasses', label: 'Visor Glasses' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'samurai_crest', label: 'Samurai Crest' },
];

const TORSO_OPTIONS: Array<{ id: GeneratedAvatarTorsoStyle; label: string }> = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'armor_plate', label: 'Armor Plate' },
  { id: 'long_coat', label: 'Long Coat' },
  { id: 'robe_tunic', label: 'Robe Tunic' },
  { id: 'sci_fi_suit', label: 'Sci-Fi Suit' },
  { id: 'sweater_vest', label: 'Sweater Vest' },
  { id: 'kimono', label: 'Kimono' },
  { id: 'bomber_jacket', label: 'Bomber Jacket' },
];

const BACK_ATTACHMENT_OPTIONS: Array<{ id: GeneratedAvatarBackAttachment; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'cape', label: 'Cape' },
  { id: 'angel_wings', label: 'Angel Wings' },
  { id: 'bat_wings', label: 'Bat Wings' },
  { id: 'cyber_wings', label: 'Cyber Wings' },
  { id: 'jetpack', label: 'Jetpack' },
  { id: 'backpack', label: 'Backpack' },
  { id: 'tail_fluffy', label: 'Fluffy Tail' },
  { id: 'tail_cyber', label: 'Cyber Tail' },
  { id: 'floating_halo_rings', label: 'Halo Rings' },
  { id: 'katana_sheath', label: 'Katana Sheath' },
];

const HAND_PROP_OPTIONS: Array<{ id: GeneratedAvatarHandProp; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'magic_staff', label: 'Magic Staff' },
  { id: 'energy_blade', label: 'Energy Blade' },
  { id: 'studio_mic', label: 'Studio Mic' },
  { id: 'holo_tablet', label: 'Holo Tablet' },
  { id: 'floating_orb', label: 'Floating Orb' },
  { id: 'umbrella', label: 'Umbrella' },
  { id: 'guitar', label: 'Guitar' },
];

const COMPANION_OPTIONS: Array<{ id: GeneratedAvatarCompanion; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'floating_drone', label: 'Drone' },
  { id: 'glow_spirit', label: 'Glow Spirit' },
  { id: 'orbit_crystals', label: 'Crystals' },
];

function formatArchetypeLabel(id: GeneratedAvatarArchetype): string {
  return ARCHETYPE_OPTIONS.find((item) => item.id === id)?.label || id.replace(/_/g, ' ');
}

export function ImageTo3DPanel({
  avatar,
  compact = false,
  sceneCount = 0,
  savedAvatars = [],
  existingAvatars = [],
  previewAnimClip = null,
  onPreviewAnimClip,
  onUpdateGeneratedBlueprint,
  onApplyConvertedAvatar,
  onUpdatePortrait,
  onUseInAllScenes,
  onSelectSavedAvatar,
  onDeleteSavedAvatar,
  onNotify,
}: ImageTo3DPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [converting, setConverting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [lastDna, setLastDna] = useState<ImageCharacterDna | null>(null);
  const [showAnatomy, setShowAnatomy] = useState(!compact);

  const portrait = avatar.portrait;
  const blueprint = avatar.generatedBlueprint;
  const activeClip = previewAnimClip || blueprint?.animationProfile.defaultClip || 'idle_hero';

  const processImageFile = async (file: File) => {
    setConverting(true);
    try {
      const preferredMode =
        blueprint?.faceOverlayMode === 'sculpted_3d' && portrait?.mode === 'sculpted_clone'
          ? 'sculpted_clone'
          : 'photo_face';
      const { dna, patch } = await convertImageFileToCharacterDna(
        file,
        preferredMode,
        existingAvatars
      );
      setLastDna(dna);
      onApplyConvertedAvatar(patch, dna.characterLabel, dna.source);
      if (patch.generatedBlueprint) {
        onPreviewAnimClip?.(patch.generatedBlueprint.animationProfile.defaultClip);
      }
      onNotify?.(
        dna.source === 'ai_vision'
          ? `Generated a brand-new 3D "${dna.characterLabel}" avatar with AI Vision & animations.`
          : `Generated a brand-new 3D "${dna.characterLabel}" avatar from image colors & animations.`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not convert image into a 3D avatar.';
      onNotify?.(msg, 'error');
    } finally {
      setConverting(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void processImageFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processImageFile(file);
  };

  const updateFraming = (patch: Partial<AvatarPortraitConfig>) => {
    if (!portrait) return;
    onUpdatePortrait({ ...portrait, ...patch });
  };

  const patchBlueprint = (updater: (prev: GeneratedAvatarBlueprint) => GeneratedAvatarBlueprint) => {
    if (!blueprint || !onUpdateGeneratedBlueprint) return;
    onUpdateGeneratedBlueprint(updater(blueprint));
  };

  const handleModeSwitch = (overlayMode: 'sculpted_3d' | 'photo_hybrid') => {
    const nextPortraitMode = overlayMode === 'photo_hybrid' ? 'photo_face' : 'sculpted_clone';
    if (portrait) {
      onUpdatePortrait({ ...portrait, mode: nextPortraitMode });
    }
    if (blueprint && onUpdateGeneratedBlueprint) {
      onUpdateGeneratedBlueprint({ ...blueprint, faceOverlayMode: overlayMode });
    }
  };

  const handleSelectAnimClip = (clip: GeneratedAvatarAnimClip) => {
    onPreviewAnimClip?.(clip);
    if (blueprint && onUpdateGeneratedBlueprint) {
      onUpdateGeneratedBlueprint({
        ...blueprint,
        animationProfile: {
          ...blueprint.animationProfile,
          defaultClip: clip,
        },
      });
    }
  };

  const handleRemix = (style: 'human' | 'stylized' = 'human') => {
    if (!blueprint || !onUpdateGeneratedBlueprint) return;
    const remixed = remixGeneratedBlueprint(blueprint, style);
    onUpdateGeneratedBlueprint(remixed);
    onPreviewAnimClip?.(remixed.animationProfile.defaultClip);
    onNotify?.(
      style === 'human'
        ? `Refreshed into a new realistic human 3D variant.`
        : `Remixed into a stylized ${formatArchetypeLabel(remixed.archetype)} 3D variant.`,
      'success'
    );
  };

  const handleClearAll = () => {
    onUpdateGeneratedBlueprint?.(undefined);
    onUpdatePortrait(undefined);
    onPreviewAnimClip?.(null);
    setLastDna(null);
    onNotify?.('Removed generated 3D avatar — returned to built-in cast.', 'info');
  };

  const isPhotoHybrid = blueprint
    ? blueprint.faceOverlayMode === 'photo_hybrid'
    : portrait?.mode === 'photo_face';

  const swatches =
    blueprint && blueprint.signatureColors.length > 0
      ? blueprint.signatureColors
      : [
          avatar.skinTone,
          avatar.hairColor,
          avatar.eyeColor || '#4A3423',
          avatar.primaryColor,
          avatar.accentColor,
        ];

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`rounded-xl border transition-colors ${
        dragOver
          ? 'border-[#E5484D] bg-[#E5484D]/10'
          : 'border-[#E5484D]/30 bg-[#121722]'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Wand2 className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
            <h4 className="text-xs font-semibold text-white">
              Import Image → New Human 3D Avatar
            </h4>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            Drop any photo or portrait to save it as a new, lifelike human 3D avatar in your cast
            with realistic skin, eyes, hair, fabric clothing, and 12 animations.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />

        <button
          type="button"
          disabled={converting}
          onClick={() => inputRef.current?.click()}
          data-testid="image-to-3d-btn"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E5484D] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#d63d42] disabled:opacity-60"
        >
          {converting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5" />
          )}
          {converting ? 'Generating…' : blueprint || portrait ? 'New Image' : 'Generate 3D Avatar'}
        </button>
      </div>

      {(blueprint || portrait) && (
        <div className="mt-3 space-y-3 border-t border-white/8 pt-3">
          {/* Header summary card */}
          <div className="flex items-start gap-3">
            {portrait?.dataUrl ? (
              <img
                src={portrait.dataUrl}
                alt={blueprint?.name || portrait.label || 'Generated avatar source'}
                className="h-12 w-12 shrink-0 rounded-lg border border-white/15 object-cover"
              />
            ) : (
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-white/15"
                style={{
                  background: `linear-gradient(135deg, ${avatar.primaryColor}, ${avatar.accentColor})`,
                }}
              >
                <Sparkles className="h-5 w-5 text-white" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate text-xs font-semibold text-white">
                  {blueprint?.name || portrait?.label || 'Generated 3D Avatar'}
                </span>
                {blueprint && (
                  <span className="rounded bg-[#1E293B] px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                    {formatArchetypeLabel(blueprint.archetype)}
                  </span>
                )}
              </div>
              {blueprint?.description && (
                <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">
                  {blueprint.description}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {swatches.slice(0, 6).map((hex, idx) => (
                  <span
                    key={`${hex}-${idx}`}
                    title={hex}
                    style={{ backgroundColor: hex }}
                    className="h-3 w-3 rounded-full ring-1 ring-white/25"
                  />
                ))}
                <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                  <Sparkles className="h-2.5 w-2.5 text-amber-400" />
                  {(blueprint?.source || lastDna?.source) === 'ai_vision'
                    ? 'AI Vision'
                    : 'Color Blueprint'}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {blueprint && onUpdateGeneratedBlueprint && (
                <button
                  type="button"
                  onClick={() => handleRemix('human')}
                  title="Generate a fresh realistic human 3D variant from these colors"
                  className="rounded-lg border border-white/10 bg-[#1A2230] p-1.5 text-slate-300 transition-colors hover:border-sky-400/50 hover:text-sky-300"
                >
                  <Dices className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleClearAll}
                aria-label="Remove generated 3D avatar"
                title="Clear generated 3D avatar"
                className="rounded-lg border border-white/10 bg-[#1A2230] p-1.5 text-slate-400 transition-colors hover:border-[#E5484D]/50 hover:text-[#FCA5A5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Mode Toggle: New Sculpted 3D vs Photo Face + New 3D Body */}
          <div className="flex items-center gap-1 rounded-lg bg-[#0B1018] p-1">
            <button
              type="button"
              onClick={() => handleModeSwitch('sculpted_3d')}
              className={`flex-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                !isPhotoHybrid
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              New 3D Sculpted
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('photo_hybrid')}
              className={`flex-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                isPhotoHybrid
                  ? 'bg-[#E5484D] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Photo Face + 3D Body
            </button>
          </div>

          {/* 12 Playable Custom Animations */}
          {blueprint && (
            <div className="space-y-2 rounded-lg border border-white/8 bg-[#0B1018] p-2.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-200">
                  <Play className="h-3 w-3 text-[#E5484D]" />
                  Custom 3D Animations
                </span>
                <span className="font-mono text-slate-400">
                  {GENERATED_ANIM_CLIP_OPTIONS.find((c) => c.id === activeClip)?.label || activeClip}
                </span>
              </div>

              <div className={`grid gap-1 ${compact ? 'grid-cols-3' : 'grid-cols-4'}`}>
                {GENERATED_ANIM_CLIP_OPTIONS.map((clip) => {
                  const selected = activeClip === clip.id;
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => handleSelectAnimClip(clip.id)}
                      title={clip.label}
                      className={`rounded-md border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                        selected
                          ? 'border-[#E5484D] bg-[#E5484D]/20 text-white'
                          : 'border-white/8 bg-[#121722] text-slate-400 hover:border-white/20 hover:text-slate-200'
                      }`}
                    >
                      {clip.short}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1 text-[10px]">
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Energy</span>
                    <span className="font-mono text-slate-200">
                      {blueprint.animationProfile.energy.toFixed(2)}×
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0.4}
                    max={1.5}
                    step={0.05}
                    value={blueprint.animationProfile.energy}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      patchBlueprint((prev) => ({
                        ...prev,
                        animationProfile: { ...prev.animationProfile, energy: val },
                      }));
                    }}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-[#E5484D]"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Hover</span>
                    <span className="font-mono text-slate-200">
                      {blueprint.animationProfile.hoverHeight.toFixed(2)}m
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={0.28}
                    step={0.01}
                    value={blueprint.animationProfile.hoverHeight}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      patchBlueprint((prev) => ({
                        ...prev,
                        animationProfile: { ...prev.animationProfile, hoverHeight: val },
                      }));
                    }}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-sky-400"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Quick 3D Anatomy Customizer */}
          {blueprint && onUpdateGeneratedBlueprint && (
            <div className="rounded-lg border border-white/8 bg-[#0B1018] p-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowAnatomy((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-200 hover:text-white"
                >
                  <SlidersHorizontal className="h-3 w-3 text-sky-400" />
                  3D Anatomy & Gear
                  <span className="text-slate-500">{showAnatomy ? 'Hide' : 'Customize'}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRemix('human')}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-300 hover:text-emerald-200"
                  >
                    <Dices className="h-3 w-3" />
                    Human
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemix('stylized')}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300 hover:text-sky-200"
                  >
                    <Sparkles className="h-3 w-3" />
                    Stylize
                  </button>
                </div>
              </div>

              {showAnatomy && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 text-[10px]">
                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Archetype</span>
                    <select
                      value={blueprint.archetype}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          archetype: e.target.value as GeneratedAvatarArchetype,
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {ARCHETYPE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Material Finish</span>
                    <select
                      value={blueprint.surface.finish}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          surface: {
                            ...prev.surface,
                            finish: e.target.value as GeneratedAvatarSurfaceFinish,
                          },
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {FINISH_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Head Shape</span>
                    <select
                      value={blueprint.headStyle.shape}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          headStyle: {
                            ...prev.headStyle,
                            shape: e.target.value as GeneratedAvatarHeadShape,
                          },
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {HEAD_SHAPE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Hair Style</span>
                    <select
                      value={blueprint.headStyle.hairStyle}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          headStyle: {
                            ...prev.headStyle,
                            hairStyle: e.target.value as GeneratedAvatarHairStyle,
                          },
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {HAIR_STYLE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Eye Style</span>
                    <select
                      value={blueprint.headStyle.eyeStyle}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          headStyle: {
                            ...prev.headStyle,
                            eyeStyle: e.target.value as GeneratedAvatarEyeStyle,
                          },
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {EYE_STYLE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Headgear</span>
                    <select
                      value={blueprint.headStyle.headgear}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          headStyle: {
                            ...prev.headStyle,
                            headgear: e.target.value as GeneratedAvatarHeadgear,
                          },
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {HEADGEAR_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Torso Outfit</span>
                    <select
                      value={blueprint.outfitStyle.torso}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          outfitStyle: {
                            ...prev.outfitStyle,
                            torso: e.target.value as GeneratedAvatarTorsoStyle,
                          },
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {TORSO_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Back Gear</span>
                    <select
                      value={blueprint.backAttachment}
                      onChange={(e) => {
                        const backAttachment = e.target.value as GeneratedAvatarBackAttachment;
                        patchBlueprint((prev) => ({
                          ...prev,
                          backAttachment,
                          animationProfile: {
                            ...prev.animationProfile,
                            wingBeat:
                              backAttachment === 'angel_wings' ||
                              backAttachment === 'bat_wings' ||
                              backAttachment === 'cyber_wings',
                            capeBillow: backAttachment === 'cape',
                            tailWag:
                              backAttachment === 'tail_fluffy' ||
                              backAttachment === 'tail_cyber',
                          },
                        }));
                      }}
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {BACK_ATTACHMENT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Hand Prop</span>
                    <select
                      value={blueprint.handProp}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          handProp: e.target.value as GeneratedAvatarHandProp,
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {HAND_PROP_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Companion</span>
                    <select
                      value={blueprint.companion}
                      onChange={(e) =>
                        patchBlueprint((prev) => ({
                          ...prev,
                          companion: e.target.value as GeneratedAvatarCompanion,
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#121722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#E5484D] focus:outline-none"
                    >
                      {COMPANION_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Fine Face Framing & Blend Controls (when Photo Face + 3D Body is active) */}
          {portrait && isPhotoHybrid && (
            <div className="space-y-1.5 rounded-lg border border-white/8 bg-[#0B1018] p-2.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-medium text-slate-300">Face Alignment & Blend</span>
                <button
                  type="button"
                  onClick={() =>
                    updateFraming({ zoom: 1.08, offsetX: 0, offsetY: 0.04, blend: 0.96 })
                  }
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Zoom</span>
                    <span className="font-mono text-slate-200">{portrait.zoom.toFixed(2)}×</span>
                  </span>
                  <input
                    type="range"
                    min={0.7}
                    max={2.2}
                    step={0.02}
                    value={portrait.zoom}
                    onChange={(e) => updateFraming({ zoom: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-[#E5484D]"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Blend</span>
                    <span className="font-mono text-slate-200">{Math.round(portrait.blend * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.02}
                    value={portrait.blend}
                    onChange={(e) => updateFraming({ blend: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-[#E5484D]"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Shift X</span>
                    <span className="font-mono text-slate-200">{portrait.offsetX.toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={-0.45}
                    max={0.45}
                    step={0.01}
                    value={portrait.offsetX}
                    onChange={(e) => updateFraming({ offsetX: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-sky-400"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Shift Y</span>
                    <span className="font-mono text-slate-200">{portrait.offsetY.toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={-0.45}
                    max={0.45}
                    step={0.01}
                    value={portrait.offsetY}
                    onChange={(e) => updateFraming({ offsetY: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-sky-400"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
            <span>Lip sync · Expressions · Secondary physics · 4K export</span>
            {onUseInAllScenes && sceneCount > 0 && (
              <button
                type="button"
                onClick={onUseInAllScenes}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5484D]/40 bg-[#E5484D]/12 px-2 py-1 font-semibold text-[#FCA5A5] transition-colors hover:bg-[#E5484D]/20"
              >
                <Film className="h-3 w-3" />
                Use in all {sceneCount} scenes
              </button>
            )}
          </div>
        </div>
      )}

      {savedAvatars.length > 0 && onSelectSavedAvatar && (
        <div className="mt-3 border-t border-white/8 pt-3">
          <div className="mb-2 flex items-center justify-between text-[10px]">
            <span className="font-medium text-slate-300">My Generated 3D Avatars</span>
            <span className="font-mono text-slate-500">{savedAvatars.length} saved</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {savedAvatars.map((item) => {
              const thumb = item.patch.portrait?.dataUrl;
              const isActive = Boolean(
                (item.patch.generatedBlueprint?.id &&
                  blueprint?.id &&
                  item.patch.generatedBlueprint.id === blueprint.id) ||
                  (thumb && portrait?.dataUrl && portrait.dataUrl === thumb)
              );
              return (
                <div
                  key={item.id}
                  className={`group flex items-center gap-1.5 rounded-lg border pr-1 transition-colors ${
                    isActive
                      ? 'border-[#E5484D] bg-[#E5484D]/12'
                      : 'border-white/10 bg-[#0B1018] hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSavedAvatar(item)}
                    className="flex items-center gap-2 py-1 pl-1 pr-1.5 text-left"
                    title={`Use "${item.label}" in video`}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.label}
                        className="h-7 w-7 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <span
                        className="h-7 w-7 shrink-0 rounded-md"
                        style={{ backgroundColor: item.patch.primaryColor || '#2563EB' }}
                      />
                    )}
                    <span className="max-w-[96px] truncate text-[11px] font-medium text-slate-200">
                      {item.label}
                    </span>
                  </button>
                  {onDeleteSavedAvatar && (
                    <button
                      type="button"
                      onClick={() => onDeleteSavedAvatar(item.id)}
                      aria-label={`Remove ${item.label}`}
                      className="rounded p-1 text-slate-500 opacity-70 transition-opacity hover:text-[#FCA5A5] group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
