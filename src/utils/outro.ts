import type { AvatarId, MovieScene, StagePresetId, VoiceId } from '../types/studio';

/**
 * Compulsory spoken call-to-action appended to the end of every video.
 */
export const MANDATORY_OUTRO = 'comment, Follow and Subscribe Kashur giggles';

export const MANDATORY_OUTRO_SCENE_ID = 'scene-mandatory-outro';

const OUTRO_END_PATTERN =
  /comment[\s,.:;!।۔\-]+follow[\s,.:;!।۔\-]+and[\s,.:;!।۔\-]+subscribe[\s,.:;!।۔\-]+kashur[\s,.:;!।۔\-]+giggles[\s,.:;!?।۔؟。！？"'”’)]*$/i;

/**
 * Checks whether a script or scene dialogue already ends with the compulsory outro phrase.
 */
export function endsWithMandatoryOutro(text?: string | null): boolean {
  if (!text) return false;
  return OUTRO_END_PATTERN.test(text.trim());
}

/**
 * Ensures any script or dialogue string ends with the compulsory outro phrase without duplicating it.
 */
export function ensureMandatoryOutro(text?: string | null): string {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return MANDATORY_OUTRO;
  if (endsWithMandatoryOutro(trimmed)) return trimmed;
  const endsWithPunctuation = /[.!?।۔؟。！？]$/.test(trimmed);
  return `${trimmed}${endsWithPunctuation ? ' ' : '. '}${MANDATORY_OUTRO}`;
}

export interface MandatoryOutroDefaults {
  characterId?: AvatarId;
  voice?: VoiceId;
  stage?: StagePresetId;
}

/**
 * Creates a crisp closing 3D outro scene that speaks the compulsory call-to-action.
 */
export function createMandatoryOutroScene(
  defaults: MandatoryOutroDefaults = {}
): MovieScene {
  return {
    id: MANDATORY_OUTRO_SCENE_ID,
    title: 'Outro CTA',
    dialogue: MANDATORY_OUTRO,
    stageDirection: 'Warm closing wave directly to camera delivering the mandatory call-to-action',
    characterId: defaults.characterId || 'nova',
    voice: defaults.voice || 'Kore',
    stage: defaults.stage || 'obsidian',
    camera: 'portrait',
    cameraMove: 'push_in',
    mood: 'warm',
    expression: 'happy',
    action: 'wave',
    walkDirection: 'center',
    transitionIn: 'seamless_glide',
    continuityNote: 'Mandatory closing call-to-action for every video',
    durationSec: 2.8,
    shotType: 'solo',
    propPreset: 'none',
  };
}

/**
 * Ensures a movie storyboard's ending speaks the compulsory outro phrase.
 * - If the final scene already ends with the phrase, returns scenes untouched (preserving audio).
 * - If the final scene has no recorded audio yet, appends smoothly to its dialogue (no extra cut).
 * - If the final scene already has recorded audio, appends a dedicated closing Outro CTA scene
 *   so previously recorded voiceover audio never gets out of sync with the text.
 */
export function ensureMandatoryOutroScenes(
  scenes: MovieScene[],
  defaults: MandatoryOutroDefaults = {}
): MovieScene[] {
  if (!scenes || scenes.length === 0) return scenes;
  const last = scenes[scenes.length - 1];
  if (endsWithMandatoryOutro(last.dialogue)) return scenes;

  if (!last.audioBase64) {
    const nextDialogue = ensureMandatoryOutro(last.dialogue);
    const extraSec = 2.4;
    const updatedLast: MovieScene = {
      ...last,
      dialogue: nextDialogue,
      durationSec: Math.max(2, Math.min(24, Math.round(((last.durationSec || 3) + extraSec) * 10) / 10)),
    };
    return [...scenes.slice(0, -1), updatedLast];
  }

  return [
    ...scenes,
    createMandatoryOutroScene({
      characterId: last.characterId || defaults.characterId,
      voice: last.voice || defaults.voice,
      stage: last.stage || defaults.stage,
    }),
  ];
}
