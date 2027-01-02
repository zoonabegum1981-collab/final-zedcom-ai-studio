import type {
  CharacterAction,
  GeneratedAvatarAnimClip,
  SceneMood,
} from '../types/studio';
import {
  inferExpressionPresetFromText,
  type FaceExpressionPreset,
} from './facialExpressions';

export const AUTO_CLIP_MODE = '__auto__';

export interface EmotionDirectorInput {
  expression?: Exclude<FaceExpressionPreset, 'auto'>;
  text?: string;
  mood?: SceneMood;
  speaking?: boolean;
  isSong?: boolean;
}

export interface EmotionActionSelection {
  /** Preferred procedural Auto clip name (e.g. 'Auto Fear', 'Auto Happy'). */
  autoClipName: string;
  /** Regex patterns used to match embedded FBX/GLB animation clip names first. */
  embeddedClipPatterns: RegExp[];
  /** Best matching clip for Image-to-3D generated avatars. */
  generatedClip: GeneratedAvatarAnimClip;
  /** Best matching built-in character stage action. */
  characterAction: CharacterAction;
  /** Detected emotion label for display/diagnostics. */
  detectedEmotion: Exclude<FaceExpressionPreset, 'auto'>;
}

/**
 * Resolves the dominant emotional state from an explicit expression override,
 * spoken dialogue/situation text (English, Hinglish, Hindi, Urdu), or scene mood.
 */
export function resolveEmotionForDirector(
  input: EmotionDirectorInput
): Exclude<FaceExpressionPreset, 'auto'> {
  if (input.expression && input.expression !== 'neutral') {
    return input.expression;
  }
  const fromText = inferExpressionPresetFromText(input.text || '');
  if (fromText) return fromText;

  if (input.mood === 'excited') return 'happy';
  if (input.mood === 'warm') return 'happy';
  if (input.mood === 'dramatic') return 'fear';
  if (input.mood === 'thoughtful') return 'frown';
  return input.expression || 'neutral';
}

/**
 * Automatically selects the best 3D animation clip, generated-avatar clip, and stage
 * action for any spoken situation, mood, or emotional words (happy, emotional/sad/cry,
 * fear/horror, angry, shout, surprise, laugh, greeting, thinking, walking).
 */
export function selectAnimationForSituation(
  input: EmotionDirectorInput
): EmotionActionSelection {
  const lower = (input.text || '').toLowerCase();
  const speaking = Boolean(input.speaking);
  const detectedEmotion = resolveEmotionForDirector(input);

  // Explicit physical situation overrides first (walk, jog, wave, celebrate, think)
  if (/(walk|stroll|enter|approach|step|march|चल|टहल|आ रहा|چل)/.test(lower)) {
    return {
      autoClipName: 'Auto Walk',
      embeddedClipPatterns: [/walk|stride|stroll|locomot/i],
      generatedClip: 'walk_stride',
      characterAction: 'walk_across',
      detectedEmotion,
    };
  }
  if (/(hello|hi\b|hey\b|namaste|welcome|goodbye|bye\b|greet|wave|नमस्ते|स्वागत|अलविदा|سلام)/.test(lower)) {
    return {
      autoClipName: 'Auto Wave',
      embeddedClipPatterns: [/wave|greet|hello|salute/i],
      generatedClip: 'wave_greet',
      characterAction: 'wave',
      detectedEmotion: detectedEmotion === 'neutral' ? 'happy' : detectedEmotion,
    };
  }
  if (/(think|wonder|ponder|question|why\?|how\?|clue|plan|remember|सोच|सवाल|क्यों|कैसे|سوچ)/.test(lower)) {
    return {
      autoClipName: 'Auto Think',
      embeddedClipPatterns: [/think|ponder|wonder|inspect|idle/i],
      generatedClip: 'think_nod',
      characterAction: 'think',
      detectedEmotion,
    };
  }
  if (/(dance|groove|music|song|beat|party|नाच|गाना|डांस)/.test(lower) || input.isSong) {
    return {
      autoClipName: 'Auto Cheer',
      embeddedClipPatterns: [/dance|groove|party|cheer/i],
      generatedClip: input.isSong ? 'dance_pop' : 'bounce_groove',
      characterAction: 'celebrate',
      detectedEmotion: detectedEmotion === 'neutral' ? 'happy' : detectedEmotion,
    };
  }

  // Emotion-driven animation mapping
  switch (detectedEmotion) {
    case 'fear':
      return {
        autoClipName: 'Auto Fear',
        embeddedClipPatterns: [/fear|scared|terrif|panic|cower|horror|nervous|afraid/i],
        generatedClip: 'look_scan',
        characterAction: 'look_around',
        detectedEmotion: 'fear',
      };
    case 'cry':
    case 'sad':
      return {
        autoClipName: 'Auto Sad',
        embeddedClipPatterns: [/cry|sob|sad|grief|defeat|emotional|upset|mourn|disappoint/i],
        generatedClip: 'think_nod',
        characterAction: 'think',
        detectedEmotion,
      };
    case 'angry':
      return {
        autoClipName: 'Auto Angry',
        embeddedClipPatterns: [/angry|furious|rage|fight|mad|combat|taunt|argue/i],
        generatedClip: 'martial_ready',
        characterAction: 'point_explain',
        detectedEmotion: 'angry',
      };
    case 'shout':
      return {
        autoClipName: 'Auto Shout',
        embeddedClipPatterns: [/shout|yell|scream|roar|angry|command|cheer/i],
        generatedClip: 'power_pose',
        characterAction: 'point_explain',
        detectedEmotion: 'shout',
      };
    case 'surprise':
      return {
        autoClipName: 'Auto Surprise',
        embeddedClipPatterns: [/surpris|shock|astonish|amazed|startl|gasp/i],
        generatedClip: 'look_scan',
        characterAction: 'look_around',
        detectedEmotion: 'surprise',
      };
    case 'laugh':
    case 'giggle':
      return {
        autoClipName: 'Auto Cheer',
        embeddedClipPatterns: [/laugh|haha|giggle|chuckle|cheer|happy|celebrat/i],
        generatedClip: 'laugh_cheer',
        characterAction: 'celebrate',
        detectedEmotion,
      };
    case 'happy':
      return {
        autoClipName: speaking ? 'Auto Happy' : 'Auto Wave',
        embeddedClipPatterns: speaking
          ? [/happy|joy|excited|celebrat|cheer|talk/i]
          : [/happy|joy|idle|wave|smile/i],
        generatedClip: speaking ? 'bounce_groove' : 'wave_greet',
        characterAction: 'celebrate',
        detectedEmotion: 'happy',
      };
    case 'smirk':
      return {
        autoClipName: speaking ? 'Auto Talk' : 'Auto Nod',
        embeddedClipPatterns: [/smirk|cool|swagger|confident|talk|nod/i],
        generatedClip: 'power_pose',
        characterAction: 'point_explain',
        detectedEmotion: 'smirk',
      };
    case 'frown':
      return {
        autoClipName: 'Auto Think',
        embeddedClipPatterns: [/frown|disappoint|think|shrug|sad|talk/i],
        generatedClip: 'think_nod',
        characterAction: 'think',
        detectedEmotion: 'frown',
      };
    default:
      return {
        autoClipName: speaking ? 'Auto Talk' : 'Auto Idle',
        embeddedClipPatterns: speaking ? [/talk|speak|converse|explain/i] : [/idle|breathe|stand/i],
        generatedClip: speaking ? 'bounce_groove' : 'idle_hero',
        characterAction: 'idle_talk',
        detectedEmotion: 'neutral',
      };
  }
}

/**
 * Picks the actual clip name from an avatar's available clip list (prefers embedded
 * artist animations matching the emotion, then falls back cleanly to our generated
 * `Auto *` emotional animation clips).
 */
export function pickBestAvailableClipName(
  availableClipNames: string[],
  selection: EmotionActionSelection
): string | null {
  if (!availableClipNames || availableClipNames.length === 0) return null;

  // 1. Prefer matching embedded non-auto clips first
  const nonAutoClips = availableClipNames.filter((name) => !name.startsWith('Auto '));
  for (const re of selection.embeddedClipPatterns) {
    const hit = nonAutoClips.find((name) => re.test(name));
    if (hit) return hit;
  }

  // 2. Match exact procedural emotional Auto clip
  const exactAuto = availableClipNames.find(
    (name) => name.toLowerCase() === selection.autoClipName.toLowerCase()
  );
  if (exactAuto) return exactAuto;

  // 3. Fallback matching any clip against patterns
  for (const re of selection.embeddedClipPatterns) {
    const hit = availableClipNames.find((name) => re.test(name));
    if (hit) return hit;
  }

  // 4. Safe fallback to Auto Talk / Auto Idle / first clip
  return (
    availableClipNames.find((n) => /auto talk|talk/i.test(n)) ||
    availableClipNames.find((n) => /auto idle|idle/i.test(n)) ||
    availableClipNames[0] ||
    null
  );
}
