import { AVATAR_PRESETS } from './seedData';
import type {
  AvatarConfig,
  AvatarId,
  AvatarRigOverride,
  CharacterRealismMode,
  ContentLanguage,
  MovieScene,
  SkinFinishPreset,
} from '../types/studio';

export interface OutfitPreset {
  id: string;
  label: string;
  note: string;
  primaryColor: string;
  accentColor: string;
}

export const OUTFIT_PRESETS: OutfitPreset[] = [
  {
    id: 'streetwear',
    label: 'Streetwear Cream',
    note: 'Clean hoodie & cobalt trim',
    primaryColor: '#EAE2D8',
    accentColor: '#2563EB',
  },
  {
    id: 'cyber_neon',
    label: 'Cyber Neon',
    note: 'Midnight shell & electric pink',
    primaryColor: '#1E1B3A',
    accentColor: '#F43F8E',
  },
  {
    id: 'royal_bollywood',
    label: 'Royal Festive',
    note: 'Deep crimson & gold accent',
    primaryColor: '#7F1D1D',
    accentColor: '#F59E0B',
  },
  {
    id: 'broadcast_suit',
    label: 'Broadcast Slate',
    note: 'Anchor navy & studio red',
    primaryColor: '#1E293B',
    accentColor: '#E5484D',
  },
  {
    id: 'forest_explorer',
    label: 'Forest Explorer',
    note: 'Field teal & warm amber',
    primaryColor: '#1F5F5B',
    accentColor: '#F97316',
  },
  {
    id: 'pastel_pop',
    label: 'Pastel Pop',
    note: 'Soft lavender & rose coral',
    primaryColor: '#DDD6FE',
    accentColor: '#EC4899',
  },
];

export const REALISM_MODE_OPTIONS: Array<{
  id: CharacterRealismMode;
  label: string;
  note: string;
}> = [
  { id: 'stylized', label: 'Stylized Pixar', note: 'Expressive big eyes & classic charm' },
  { id: 'balanced', label: 'Balanced 3D', note: 'Refined cheeks, almond eyes & sleek hair' },
  { id: 'human', label: 'Realistic Human', note: 'Sculpted jaw, cheekbones, pores & nostrils' },
];

export const SKIN_FINISH_OPTIONS: Array<{
  id: SkinFinishPreset;
  label: string;
}> = [
  { id: 'natural', label: 'Velvet Natural' },
  { id: 'dewy', label: 'Dewy Studio' },
  { id: 'matte', label: 'Broadcast Matte' },
  { id: 'golden', label: 'Golden Sunlit' },
];

export const PBR_SLIDER_DEFS: Array<{
  key: 'skinWarmth' | 'skinDetail' | 'hairGloss' | 'eyeSparkle';
  label: string;
  fallback: number;
}> = [
  { key: 'skinWarmth', label: 'Subsurface Warmth', fallback: 0.58 },
  { key: 'skinDetail', label: 'Skin Micro-Detail', fallback: 0.65 },
  { key: 'hairGloss', label: 'Hair Silk & Gloss', fallback: 0.72 },
  { key: 'eyeSparkle', label: 'Eye Catchlight Sparkle', fallback: 0.75 },
];

export const RIG_OVERRIDE_KEYS: Array<keyof AvatarRigOverride> = [
  'primaryColor',
  'accentColor',
  'skinTone',
  'hairColor',
  'eyeColor',
  'facialHair',
  'realismMode',
  'skinFinish',
  'skinWarmth',
  'skinDetail',
  'hairGloss',
  'eyeSparkle',
  'gestureIntensity',
  'portrait',
  'generatedBlueprint',
];

export const DEFAULT_EYE_COLOR_BY_ID: Record<AvatarId, string> = {
  nova: '#5F7C76',
  kai: '#69442B',
  mina: '#4A2A1A',
  rex: '#3D6B5E',
};

export function extractRigOverrideFromAvatar(avatar: Partial<AvatarConfig>): AvatarRigOverride {
  const out: AvatarRigOverride = {};
  for (const key of RIG_OVERRIDE_KEYS) {
    const val = avatar[key];
    if (val !== undefined) {
      (out as Record<string, unknown>)[key] = val;
    }
  }
  return out;
}

export function resolveCharacterAvatarConfig(
  characterId: AvatarId,
  baseAvatar: AvatarConfig,
  overrides?: Partial<Record<AvatarId, AvatarRigOverride>>,
  scenePatch?: Partial<Pick<AvatarConfig, 'stage' | 'camera' | 'voice'>> & {
    language?: ContentLanguage;
  }
): AvatarConfig {
  const preset = AVATAR_PRESETS.find((p) => p.id === characterId) || AVATAR_PRESETS[0];
  const charOverride = overrides?.[characterId];
  const isPrimary = characterId === baseAvatar.id;

  const baseMerged: AvatarConfig = isPrimary
    ? {
        ...preset.defaults,
        ...baseAvatar,
        ...(charOverride || {}),
      }
    : {
        ...preset.defaults,
        stage: baseAvatar.stage,
        camera: baseAvatar.camera,
        language: baseAvatar.language,
        realismMode: baseAvatar.realismMode || preset.defaults.realismMode || 'human',
        ...(charOverride || {}),
      };

  return {
    ...baseMerged,
    id: characterId,
    eyeColor: baseMerged.eyeColor || DEFAULT_EYE_COLOR_BY_ID[characterId] || '#5F7C76',
    ...(scenePatch?.stage ? { stage: scenePatch.stage } : {}),
    ...(scenePatch?.camera ? { camera: scenePatch.camera } : {}),
    ...(scenePatch?.voice ? { voice: scenePatch.voice } : {}),
    ...(scenePatch?.language ? { language: scenePatch.language } : {}),
  };
}

export function countCharacterSceneUsage(
  scenes: MovieScene[],
  characterId: AvatarId
): { leadCount: number; coStarCount: number; total: number } {
  let leadCount = 0;
  let coStarCount = 0;
  for (const sc of scenes) {
    if (sc.characterId === characterId) leadCount += 1;
    if (
      (sc.shotType === 'two_shot' || sc.shotType === 'over_shoulder') &&
      sc.secondaryCharacterId === characterId &&
      sc.characterId !== characterId
    ) {
      coStarCount += 1;
    }
  }
  return { leadCount, coStarCount, total: leadCount + coStarCount };
}
