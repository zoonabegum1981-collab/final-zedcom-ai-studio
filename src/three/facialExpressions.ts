import type { ContentLanguage, DeliveryMode, SceneMood } from '../types/studio';

export interface VisemeWeights {
  /** Overall mouth jaw opening (0..1) */
  jawOpen: number;
  /** Lip horizontal stretch for E / I / happy smile sounds (0..1) */
  wide: number;
  /** Lip rounding / pucker for O / U / W sounds (0..1) */
  round: number;
  /** Brief bilabial press for M / B / P sounds (0..1) */
  closedPress: number;
}

export interface EmotionCues {
  joy: number;
  surprise: number;
  concern: number;
  focus: number;
  emphasis: number;
  warmth: number;
}

export type FaceExpressionPreset =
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

export const FACE_EXPRESSION_PRESETS: Array<{ id: FaceExpressionPreset; label: string }> = [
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

export interface FacialExpressionState {
  jawOpen: number;
  lipWide: number;
  lipRound: number;
  closedPress: number;
  smile: number;
  frown: number;
  smirk: number;
  browLeftLift: number;
  browRightLift: number;
  browFurrow: number;
  browInnerLift: number;
  eyeWiden: number;
  eyeSquint: number;
  cheekLift: number;
  nostrilFlare: number;
  pupilScale: number;
  tearLevel: number;
  gazeX: number;
  gazeY: number;
  headEmoteX: number;
  headEmoteY: number;
  headEmoteZ: number;
  /** AU9/AU10 subtle upper lip raise (sneer/passion/laugh/shout) */
  upperLipRaise: number;
  /** AU17 subtle mentalis chin lift / dimple tension (frown/sad/angry/lip press) */
  chinRaise: number;
  /** Subtle lateral jaw swing (mm-scale normalized -1..1) during expressive speech/smirk */
  jawShiftX: number;
  /** AU6 orbicularis oculi cheek-squeeze micro-expression */
  cheekSquint: number;
  /** AU12/AU15 mouth corner vertical curl (-1 frown .. +1 smile) */
  mouthCornerPull: number;
  /** AU4 inward brow draw-together weight (0..1) */
  browDrawIn: number;
  /** Dynamic forehead/glabella wrinkle tension (0..1) */
  foreheadTension: number;
  /** Tight lip funnel pucker distinct from relaxed O rounding (0..1) */
  lipFunnel: number;
  /** Contextual blink cadence multiplier (0.7 calm .. 1.6 alert/fear) */
  blinkRateMul: number;
  /** Subtle breathing modulation (0..1) for living idle micro-motion */
  microBreath: number;
  activeExpression: Exclude<FaceExpressionPreset, 'auto'>;
}

const ZERO_EMOTION: EmotionCues = {
  joy: 0,
  surprise: 0,
  concern: 0,
  focus: 0,
  emphasis: 0,
  warmth: 0,
};

/**
 * Infers subtle human micro-emotions directly from spoken Hindi, Hinglish, or English text.
 */
/**
 * Infers specific dominant named facial expression from English, Hinglish, or Hindi dialogue.
 */
export function inferExpressionPresetFromText(text: string): Exclude<FaceExpressionPreset, 'auto'> | null {
  const s = (text || '').trim();
  if (!s) return null;
  const lower = s.toLowerCase();

  if (/(haha|hahaha|lol|rofl|lmao|laugh|hilarious|crack up|हाहा|हंस|हंसी|ठहाक|लोटपोट|ہنس|قہقہ)/.test(lower)) {
    return 'laugh';
  }
  if (/(hehe|giggle|chuckle|snicker|teehee|हीही|खिलखिला|मुस्कुराहट|चुटकुल|مسکر)/.test(lower)) {
    return 'giggle';
  }
  if (/(cry|sobbing|sob|tears|teary|weep|heartbreak|emotional|touched|choked up|रो |रोना|रोने|आंसू|आँसू|सिसक|टूट गया|भावुक|رونا|آنسو|جذباتی)/.test(lower)) {
    return 'cry';
  }
  if (/(shout|yell|scream|roar|चिल्ला|चीख|जोर से|چیخ)/.test(lower)) {
    return 'shout';
  }
  if (/(fear|afraid|scared|terrified|terrifying|ghost|horror|panic|danger|nightmare|trembl|shiver|nervous|goosebump|creepy|haunted|डर|घबरा|खौफ|भूत|खतरा|डरावना|कांप|خوف|ڈرو|بھوت)/.test(lower)) {
    return 'fear';
  }
  if (/(hey!|stop!|run!|भागो!|रुको!)/.test(lower)) {
    return 'shout';
  }
  if (/(angry|furious|mad|rage|hate|annoyed|unfair|disgust|betray|गुस्सा|क्रोध|नाराज|नफरत|बदमाश|غصہ|ناراض)/.test(lower)) {
    return 'angry';
  }
  if (/(frown|disappoint|ugh|sigh|boring|awful|bad news|worried|concern|निराश|बेकार|उफ|अफसोस|खराब|चिंता)/.test(lower)) {
    return 'frown';
  }
  if (/(sad|sorry|lost|miss|lonely|hurt|pain|fail|unfortunate|grief|broken|alone|दुख|उदास|माफ|दर्द|अकेला|खो दिया|बुरा लगा|اداس|غم|درد)/.test(lower)) {
    return 'sad';
  }
  if (/(wow|shock|omg|whoa|unbeliev|sudden|twist|reveal|what\?!|speechless|no way|अरे|वाह|हैरान|चौंक|अचानक|सच में\?|حیران)/.test(lower)) {
    return 'surprise';
  }
  if (/(happy|great|awesome|love|win|won|victory|celebrat|amazing|joy|fun|party|yay|proud|smile|excited|wonderful|blessed|खुश|शानदार|जीत|जश्न|कमाल|मज़ेदार|बधाई|ख़ुशी|خوش|شاندار)/.test(lower)) {
    return 'happy';
  }
  if (/(smirk|clever|secret|wink|plot|heh|actually|confident|watch this|चालाक|राज|समझे|देखना)/.test(lower)) {
    return 'smirk';
  }
  return null;
}

export function pickExpressionForMood(
  mood: SceneMood,
  dialogue = ''
): Exclude<FaceExpressionPreset, 'auto'> {
  const fromText = inferExpressionPresetFromText(dialogue);
  if (fromText) return fromText;
  if (mood === 'excited') return 'happy';
  if (mood === 'warm') return 'happy';
  if (mood === 'dramatic') return 'fear';
  if (mood === 'thoughtful') return 'frown';
  return 'smirk';
}

export function inferEmotionFromText(text: string): EmotionCues {
  const s = (text || '').trim();
  if (!s) return ZERO_EMOTION;
  const lower = s.toLowerCase();

  const hasExclaim = /[!]/.test(s);
  const hasQuestion = /[?]|(क्या|क्यों|कैसे|कब|कहाँ|कौन)\b/.test(s);
  const joy =
    /(happy|great|awesome|love|win|won|victory|celebrat|laugh|haha|giggle|hehe|smile|amazing|joy|fun|party|yay|खुश|शानदार|जीत|जश्न|मज़ेदार|हंसी|कमाल|वाह|बधाई)/.test(
      lower
    )
      ? 0.85
      : 0;
  const surprise =
    /(wow|shock|omg|secret|unbeliev|sudden|wait|twist|reveal|incredible|magic|चौंक|अरे|वाह|रहस्य|हैरान|अचानक|यकीन|कमाल)/.test(
      lower
    )
      ? 0.8
      : hasQuestion && hasExclaim
        ? 0.72
        : hasQuestion
          ? 0.28
          : 0;
  const concern =
    /(sad|sorry|lost|fail|danger|warning|fear|afraid|scared|problem|trouble|mistake|cry|sob|hurt|pain|दुख|डर|खतरा|समस्या|गलती|माफ|मुश्किल|चिंता|रोना)/.test(
      lower
    )
      ? 0.78
      : 0;
  const focus =
    /(listen|watch|look|remember|think|plan|focus|truth|fact|step|how|why|note|देखो|सुनो|सोचो|याद|समझो|ध्यान|सच|योजना|तरीका)/.test(
      lower
    )
      ? 0.7
      : 0;
  const warmth =
    /(thank|friend|family|home|welcome|together|heart|kind|hello|hi |namaste|love|dear|दोस्त|धन्यवाद|नमस्ते|दिल|परिवार|स्वागत|साथ|प्यार)/.test(
      lower
    )
      ? 0.75
      : 0;
  const emphasis = hasExclaim ? 0.75 : /(never|always|must|now|stop|big|huge|best|shout|yell|बिलकुल|कभी|हमेशा|अभी|रुको|सबसे|बड़ा)/.test(lower) ? 0.55 : 0;

  return { joy, surprise, concern, focus, emphasis, warmth };
}

/**
 * Computes syllable-aware viseme shapes (jawOpen, wide, round, closedPress)
 * from the active caption text and playback time so lips visibly round for O/U,
 * stretch for E/I, press for M/B/P, and open for A vowels across Hindi & English.
 */
export function computeVisemeWeights(
  timeSec: number,
  isSpeaking: boolean,
  captionText = '',
  deliveryMode: DeliveryMode = 'talk',
  audioEnergy = 0
): VisemeWeights {
  if (!isSpeaking) {
    return { jawOpen: 0.02, wide: 0.06, round: 0, closedPress: 0 };
  }

  const cleaned = captionText.replace(/\s+/g, ' ').trim();
  const isSong = deliveryMode === 'song';
  const energy = Math.max(0, Math.min(1, audioEnergy));

  // Estimate dominant vowel shape by sweeping across characters in the current caption window
  let roundTarget = 0;
  let wideTarget = 0;
  let pressTarget = 0;
  let openBias = 0.72;

  if (cleaned.length > 0) {
    const rate = isSong ? 6.2 : 10.5;
    const idx = Math.floor(timeSec * rate) % cleaned.length;
    const slice = cleaned.slice(idx, idx + 2).toLowerCase();
    const ch = slice[0] || '';

    // Bilabial lip presses (M/B/P and Hindi प/फ/ब/भ/म)
    if (/[mbpपफबभम]/.test(ch)) {
      pressTarget = 0.85;
      openBias = 0.16;
    } else if (/[ouqwओऔउऊोौुू]/.test(slice)) {
      // Rounded vowel shapes
      roundTarget = 0.9;
      openBias = 0.58;
    } else if (/[eiyएऐइईेैिी]/.test(slice)) {
      // Wide / spread vowel shapes
      wideTarget = 0.86;
      openBias = 0.48;
    } else if (/[aआा]/.test(slice)) {
      // Open vowel shape
      openBias = 1.0;
    } else if (/[\s,.;:!?।]/.test(ch)) {
      // Brief natural micro-pause between words
      openBias = 0.12;
      pressTarget = 0.25;
    }
  }

  // Natural syllabic modulation layered with real Web Audio amplitude when available
  const oscA = Math.abs(Math.sin(timeSec * (isSong ? 6.4 : 11.2)));
  const oscB = Math.abs(Math.sin(timeSec * (isSong ? 3.9 : 7.4) + 1.1));
  const synthEnv = Math.min(1, oscA * 0.58 + oscB * 0.34 + (isSong ? 0.16 : 0.06));
  const drivenEnv = energy > 0.03 ? Math.min(1, energy * (isSong ? 1.55 : 1.42)) : synthEnv;

  const jawOpen = Math.max(
    0.02,
    Math.min(1, drivenEnv * (0.35 + openBias * 0.68) * (1 - pressTarget * 0.65))
  );
  const wide = Math.max(0, Math.min(1, wideTarget * (0.4 + drivenEnv * 0.6)));
  const round = Math.max(0, Math.min(1, roundTarget * (0.42 + drivenEnv * 0.58)));
  const closedPress = pressTarget * (energy > 0.18 ? 0.35 : 0.8);

  return { jawOpen, wide, round, closedPress };
}

/**
 * Generates an organic human blink cycle with full blinks, occasional quick double-blinks,
 * natural half-blinks during speech, subtle left/right eyelid asymmetry, gaze-shift &
 * head-turn reflex blinks, and emotion-modulated blink cadence.
 */
export interface BlinkControllerState {
  nextBlinkAt: number;
  blinkTimer: number;
  blinkPhase: 'idle' | 'closing' | 'hold' | 'opening' | 'gap' | 'closing2' | 'opening2';
  willDoubleBlink: boolean;
  /** Peak lid closure for the current blink (1.0 full, 0.45..0.68 micro/half blink) */
  targetPeak: number;
  /** Subtle left-vs-right closing time asymmetry (-0.014..0.014s) */
  asymLag: number;
  /** Last blink output for left & right eyelids independently */
  leftWeight: number;
  rightWeight: number;
  /** Bell's phenomenon subtle downward eye micro-dip during blink (0..1) */
  gazeDip: number;
  lastHeadYaw: number;
  lastGazeX: number;
  lastGazeY: number;
  lastSpeaking: boolean;
}

export function createBlinkState(offsetSec = 0): BlinkControllerState {
  return {
    nextBlinkAt: 1.9 + offsetSec,
    blinkTimer: 0,
    blinkPhase: 'idle',
    willDoubleBlink: false,
    targetPeak: 1.0,
    asymLag: 0,
    leftWeight: 0,
    rightWeight: 0,
    gazeDip: 0,
    lastHeadYaw: 0,
    lastGazeX: 0,
    lastGazeY: 0,
    lastSpeaking: false,
  };
}

function easeBlinkClose(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  // Fast accelerating orbicularis closure
  return c * c * (2.4 - 1.4 * c);
}

function easeBlinkOpen(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  // Smooth decelerating levator lid lift
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

export function stepBlinkState(
  state: BlinkControllerState,
  dt: number,
  elapsed: number,
  headYaw: number,
  seed = 1,
  options?: {
    rateMul?: number;
    speaking?: boolean;
    gazeX?: number;
    gazeY?: number;
    expression?: Exclude<FaceExpressionPreset, 'auto'>;
  }
): number {
  const rateMul = Math.max(0.55, Math.min(1.85, options?.rateMul ?? 1.0));
  const speaking = Boolean(options?.speaking);
  const gazeX = options?.gazeX ?? state.lastGazeX;
  const gazeY = options?.gazeY ?? state.lastGazeY;
  const expr = options?.expression ?? 'neutral';

  // Real human blink kinematics: ~65-80ms close, ~18ms hold, ~135-175ms soft open
  const closeDur = expr === 'fear' || expr === 'surprise' ? 0.062 : expr === 'sad' || expr === 'cry' ? 0.11 : 0.074;
  const holdDur = expr === 'sad' || expr === 'cry' ? 0.045 : 0.02;
  const openDur = expr === 'fear' || expr === 'surprise' ? 0.115 : expr === 'sad' || expr === 'cry' ? 0.21 : 0.148;

  const yawSpeed = dt > 0.001 ? Math.abs(headYaw - state.lastHeadYaw) / dt : 0;
  const gazeJump =
    dt > 0.001 ? Math.hypot(gazeX - state.lastGazeX, gazeY - state.lastGazeY) : 0;
  const endedPhrase = state.lastSpeaking && !speaking;

  state.lastHeadYaw = headYaw;
  state.lastGazeX = gazeX;
  state.lastGazeY = gazeY;
  state.lastSpeaking = speaking;

  const pseudoRand = (salt = 0) => {
    const x = Math.sin(elapsed * 12.9898 + seed * 78.233 + state.nextBlinkAt * 43.123 + salt * 19.7) * 43758.5453;
    return x - Math.floor(x);
  };

  const scheduleNext = (minSec: number, spanSec: number) => {
    const base = minSec + pseudoRand(3) * spanSec;
    state.nextBlinkAt = elapsed + base / rateMul;
  };

  const startBlink = (allowHalf: boolean) => {
    state.blinkPhase = 'closing';
    state.blinkTimer = 0;
    const r = pseudoRand(1);
    const isHalf = allowHalf && speaking && r < 0.14;
    state.targetPeak = isHalf ? 0.48 + pseudoRand(2) * 0.22 : 1.0;
    state.willDoubleBlink = !isHalf && r > 0.78;
    state.asymLag = (pseudoRand(4) - 0.5) * 0.016;
  };

  let raw = 0;
  if (state.blinkPhase === 'idle') {
    const reflexTurn = yawSpeed > 1.25 && elapsed > state.nextBlinkAt - 1.5;
    const reflexSaccade = gazeJump > 0.068 && elapsed > state.nextBlinkAt - 1.2;
    const phraseBlink = endedPhrase && pseudoRand(5) < 0.42 && elapsed > state.nextBlinkAt - 1.4;
    if (elapsed >= state.nextBlinkAt || reflexTurn || reflexSaccade || phraseBlink) {
      startBlink(!reflexTurn);
    }
    state.leftWeight = 0;
    state.rightWeight = 0;
    state.gazeDip = 0;
    return 0;
  }

  state.blinkTimer += dt;
  if (state.blinkPhase === 'closing') {
    const u = Math.min(1, state.blinkTimer / closeDur);
    raw = easeBlinkClose(u) * state.targetPeak;
    const uL = Math.max(0, Math.min(1, (state.blinkTimer + state.asymLag) / closeDur));
    const uR = Math.max(0, Math.min(1, (state.blinkTimer - state.asymLag) / closeDur));
    state.leftWeight = easeBlinkClose(uL) * state.targetPeak;
    state.rightWeight = easeBlinkClose(uR) * state.targetPeak;
    if (u >= 1) {
      state.blinkPhase = state.targetPeak >= 0.9 ? 'hold' : 'opening';
      state.blinkTimer = 0;
    }
  } else if (state.blinkPhase === 'hold') {
    raw = state.targetPeak;
    state.leftWeight = state.targetPeak;
    state.rightWeight = state.targetPeak;
    if (state.blinkTimer >= holdDur) {
      state.blinkPhase = 'opening';
      state.blinkTimer = 0;
    }
  } else if (state.blinkPhase === 'opening') {
    const u = Math.min(1, state.blinkTimer / openDur);
    raw = (1 - easeBlinkOpen(u)) * state.targetPeak;
    const uL = Math.max(0, Math.min(1, (state.blinkTimer - state.asymLag * 0.7) / openDur));
    const uR = Math.max(0, Math.min(1, (state.blinkTimer + state.asymLag * 0.7) / openDur));
    state.leftWeight = (1 - easeBlinkOpen(uL)) * state.targetPeak;
    state.rightWeight = (1 - easeBlinkOpen(uR)) * state.targetPeak;
    if (u >= 1) {
      if (state.willDoubleBlink) {
        state.blinkPhase = 'gap';
        state.blinkTimer = 0;
      } else {
        state.blinkPhase = 'idle';
        scheduleNext(2.3, 3.1);
      }
    }
  } else if (state.blinkPhase === 'gap') {
    raw = 0.04;
    state.leftWeight = 0.04;
    state.rightWeight = 0.04;
    if (state.blinkTimer >= 0.082) {
      state.blinkPhase = 'closing2';
      state.blinkTimer = 0;
      state.targetPeak = 0.94;
    }
  } else if (state.blinkPhase === 'closing2') {
    const u = Math.min(1, state.blinkTimer / (closeDur * 0.9));
    raw = easeBlinkClose(u) * state.targetPeak;
    state.leftWeight = raw;
    state.rightWeight = raw;
    if (u >= 1) {
      state.blinkPhase = 'opening2';
      state.blinkTimer = 0;
    }
  } else {
    // opening2
    const u = Math.min(1, state.blinkTimer / (openDur * 0.96));
    raw = (1 - easeBlinkOpen(u)) * state.targetPeak;
    state.leftWeight = raw;
    state.rightWeight = raw;
    if (u >= 1) {
      state.blinkPhase = 'idle';
      state.willDoubleBlink = false;
      state.targetPeak = 1.0;
      scheduleNext(2.7, 3.2);
    }
  }

  // Bell's phenomenon micro eye-dip during peak blink closure
  state.gazeDip = Math.max(0, Math.min(1, raw * raw));
  return raw;
}

/**
 * Evaluates a rich, FACS-inspired human facial expression state blending scene mood,
 * spoken dialogue emotions, real-time audio energy, visemes, and subtle alive asymmetry.
 */
export function computeHumanFacialExpression(params: {
  elapsed: number;
  speaking: boolean;
  mood: SceneMood;
  captionText: string;
  deliveryMode: DeliveryMode;
  audioEnergy: number;
  viseme: VisemeWeights;
  gestureIntensity: number;
  isSecondary?: boolean;
  hasCoStar?: boolean;
  language?: ContentLanguage;
  expressionOverride?: FaceExpressionPreset;
}): FacialExpressionState {
  const {
    elapsed,
    speaking,
    mood,
    captionText,
    deliveryMode,
    audioEnergy,
    viseme,
    gestureIntensity,
    isSecondary = false,
    hasCoStar = false,
    expressionOverride = 'auto',
  } = params;

  const isSong = deliveryMode === 'song';
  const g = Math.max(0.35, Math.min(1.5, gestureIntensity));
  const cues = inferEmotionFromText(captionText);
  const pulse = speaking ? Math.min(1, audioEnergy * 1.45 + viseme.jawOpen * 0.4) : 0;

  // Determine active named expression (explicit override > auto-inferred from dialogue > mood fallback)
  const inferred = !isSecondary ? inferExpressionPresetFromText(captionText) : null;
  const hasExplicit = expressionOverride && expressionOverride !== 'auto';
  const activeExpr: Exclude<FaceExpressionPreset, 'auto'> = hasExplicit
    ? expressionOverride
    : inferred
      ? inferred
      : mood === 'excited'
        ? 'happy'
        : mood === 'dramatic'
          ? 'frown'
          : mood === 'warm'
            ? 'happy'
            : mood === 'thoughtful'
              ? 'neutral'
              : 'neutral';

  // Base emotional profile per scene mood
  let smile = 0.24;
  let frown = 0;
  let smirk = 0;
  let browBase = 0;
  let browFurrow = 0;
  let browInnerLift = 0;
  let browAsym = 0;
  let eyeWiden = 0;
  let eyeSquint = 0;
  let cheekLift = 0.08;
  let jawBonus = 0;
  let wideBonus = 0;
  let roundBonus = 0;
  let pressBonus = 0;
  let tearLevel = 0;
  let headEmoteX = 0;
  let headEmoteY = 0;
  let headEmoteZ = 0;
  let nostrilExtra = 0;

  if (mood === 'excited') {
    smile = 0.62;
    browBase = 0.42;
    eyeWiden = 0.34;
    cheekLift = 0.42;
    browAsym = 0.14;
    headEmoteX = -0.025;
  } else if (mood === 'warm') {
    smile = 0.56;
    browBase = 0.16;
    browInnerLift = 0.18;
    eyeSquint = 0.28;
    cheekLift = 0.46;
    headEmoteZ = -0.04;
  } else if (mood === 'thoughtful') {
    smile = 0.08;
    smirk = 0.16;
    browBase = -0.05;
    browFurrow = 0.28;
    browAsym = 0.34;
    eyeSquint = 0.2;
    headEmoteZ = 0.055;
    headEmoteX = 0.035;
  } else if (mood === 'dramatic') {
    smile = 0.0;
    frown = 0.34;
    browBase = -0.18;
    browFurrow = 0.62;
    eyeSquint = 0.32;
    headEmoteX = 0.055;
  } else {
    smile = 0.34;
    smirk = 0.24;
    browBase = 0.12;
    browAsym = 0.18;
    cheekLift = 0.22;
  }

  // Layer text-driven micro-emotions (only when auto mode)
  if (!hasExplicit) {
    const cueScale = isSecondary ? 0.38 : 1.0;
    smile = Math.min(1, smile + (cues.joy * 0.45 + cues.warmth * 0.28) * cueScale);
    frown = Math.min(1, frown + cues.concern * 0.52 * cueScale);
    browInnerLift = Math.min(1, browInnerLift + cues.concern * 0.48 * cueScale);
    browFurrow = Math.min(1, browFurrow + (cues.focus * 0.35 + cues.emphasis * 0.25) * cueScale);
    browBase = Math.max(-0.4, Math.min(0.85, browBase + (cues.surprise * 0.52 + cues.joy * 0.22) * cueScale));
    eyeWiden = Math.min(1, eyeWiden + cues.surprise * 0.58 * cueScale);
    cheekLift = Math.min(1, cheekLift + cues.joy * 0.36 * cueScale);
  }

  // Apply dramatic, unmistakably human anatomical preset overlays for all named emotions!
  // Co-star (secondary) characters also react when given an explicit directed expression (without lip-syncing speaker words).
  const applyNamed = (hasExplicit && (!isSecondary || activeExpr !== 'neutral')) || (!isSecondary && inferred !== null);
  if (applyNamed) {
    if (activeExpr === 'happy') {
      smile = 0.88;
      frown = 0;
      smirk = 0.05;
      browBase = 0.32;
      browFurrow = 0;
      browInnerLift = 0.12;
      eyeSquint = 0.34;
      eyeWiden = 0.08;
      cheekLift = 0.72;
      wideBonus = 0.32;
      jawBonus = speaking ? 0.14 : 0.24;
      headEmoteZ = Math.sin(elapsed * 1.4) * 0.035;
    } else if (activeExpr === 'laugh') {
      const haBounce = Math.abs(Math.sin(elapsed * 11.5));
      smile = 1.0;
      frown = 0;
      smirk = 0;
      browBase = 0.44 + haBounce * 0.14;
      browFurrow = 0;
      browInnerLift = 0.08;
      eyeSquint = 0.78;
      eyeWiden = 0;
      cheekLift = 0.96;
      jawBonus = 0.56 + haBounce * 0.36;
      wideBonus = 0.68;
      nostrilExtra = 0.38;
      headEmoteX = -0.09 + haBounce * 0.11;
      headEmoteZ = Math.sin(elapsed * 3.8) * 0.065;
    } else if (activeExpr === 'giggle') {
      const gig = Math.abs(Math.sin(elapsed * 14.0));
      smile = 0.95;
      frown = 0;
      smirk = 0.16;
      browBase = 0.28 + gig * 0.08;
      browFurrow = 0;
      eyeSquint = 0.68;
      eyeWiden = 0;
      cheekLift = 0.88;
      jawBonus = 0.16 + gig * 0.16;
      wideBonus = 0.56;
      headEmoteZ = 0.085 + Math.sin(elapsed * 6.5) * 0.035;
      headEmoteY = Math.sin(elapsed * 2.5) * 0.07;
      headEmoteX = 0.025 + gig * 0.04;
    } else if (activeExpr === 'sad') {
      smile = 0;
      frown = 0.82;
      smirk = 0;
      browBase = -0.18;
      browFurrow = 0.22;
      browInnerLift = 0.86;
      eyeSquint = 0.26;
      eyeWiden = 0;
      cheekLift = 0;
      jawBonus = 0.06;
      headEmoteX = 0.12;
      headEmoteZ = Math.sin(elapsed * 0.9) * 0.035;
    } else if (activeExpr === 'cry') {
      const sob = Math.max(0, Math.sin(elapsed * 7.8));
      const tremble = Math.sin(elapsed * 24.0) * 0.015;
      smile = 0;
      frown = 0.98;
      smirk = 0;
      browBase = -0.14;
      browFurrow = 0.42 + sob * 0.18;
      browInnerLift = 1.0;
      eyeSquint = 0.62 + sob * 0.22;
      eyeWiden = 0;
      cheekLift = 0.26;
      jawBonus = 0.28 + sob * 0.32;
      wideBonus = 0.38;
      roundBonus = 0.22;
      tearLevel = 1.0;
      nostrilExtra = 0.45 + sob * 0.2;
      headEmoteX = 0.14 + sob * 0.055;
      headEmoteZ = tremble + Math.sin(elapsed * 1.4) * 0.045;
    } else if (activeExpr === 'fear') {
      const shiver = Math.sin(elapsed * 29.0) * 0.012;
      smile = 0;
      frown = 0.72;
      smirk = 0;
      browBase = 0.68;
      browFurrow = 0.16;
      browInnerLift = 0.88;
      eyeWiden = 0.98;
      eyeSquint = 0;
      cheekLift = 0;
      jawBonus = 0.34 + Math.abs(Math.sin(elapsed * 16.0)) * 0.1;
      wideBonus = 0.48;
      roundBonus = 0.28;
      nostrilExtra = 0.62;
      headEmoteX = -0.05;
      headEmoteY = shiver * 1.8;
      headEmoteZ = shiver;
    } else if (activeExpr === 'shout') {
      const roarPulse = Math.abs(Math.sin(elapsed * 6.5));
      smile = 0;
      frown = 0.68;
      smirk = 0;
      browBase = -0.34;
      browFurrow = 0.94;
      browInnerLift = 0;
      eyeWiden = 0.44;
      eyeSquint = 0.24;
      cheekLift = 0.18;
      jawBonus = 0.88 + roarPulse * 0.12;
      wideBonus = 0.44;
      nostrilExtra = 0.82;
      headEmoteX = -0.075 + Math.sin(elapsed * 11.0) * 0.03;
      headEmoteZ = Math.sin(elapsed * 9.0) * 0.025;
    } else if (activeExpr === 'frown') {
      smile = 0;
      frown = 0.92;
      smirk = 0;
      browBase = -0.28;
      browFurrow = 0.74;
      browInnerLift = 0.18;
      eyeSquint = 0.3;
      eyeWiden = 0;
      cheekLift = 0;
      pressBonus = 0.42;
      headEmoteX = 0.06;
    } else if (activeExpr === 'angry') {
      smile = 0;
      frown = 0.84;
      smirk = 0;
      browBase = -0.42;
      browFurrow = 1.0;
      browInnerLift = 0;
      eyeSquint = 0.46;
      eyeWiden = 0;
      cheekLift = 0.12;
      pressBonus = 0.56;
      nostrilExtra = 0.78;
      headEmoteX = 0.07;
      headEmoteZ = Math.sin(elapsed * 10.0) * 0.012;
    } else if (activeExpr === 'surprise') {
      smile = 0.08;
      frown = 0;
      smirk = 0;
      browBase = 0.92;
      browFurrow = 0;
      browInnerLift = 0.32;
      eyeWiden = 0.96;
      eyeSquint = 0;
      cheekLift = 0.04;
      jawBonus = 0.52;
      roundBonus = 0.78;
      nostrilExtra = 0.42;
      headEmoteX = -0.085;
    } else if (activeExpr === 'smirk') {
      smile = 0.28;
      frown = 0;
      smirk = 0.96;
      browBase = 0.14;
      browAsym = 0.68;
      browFurrow = 0.14;
      eyeSquint = 0.28;
      cheekLift = 0.34;
      headEmoteZ = -0.065;
      headEmoteY = 0.06;
    } else if (activeExpr === 'neutral') {
      smile = 0.14;
      frown = 0;
      smirk = 0;
      browBase = 0;
      browFurrow = 0;
      browInnerLift = 0;
      eyeWiden = 0;
      eyeSquint = 0;
      cheekLift = 0.06;
    }
  }

  // Subtle living facial rhythm (never frozen!)
  const browWave = Math.sin(elapsed * (isSong && speaking ? 3.8 : 2.15)) * (speaking ? 0.16 * g : 0.04);
  const emphasisLift = speaking ? pulse * (0.24 + cues.emphasis * 0.2) * g : 0;
  const asymBreath = Math.sin(elapsed * 0.92 + (isSecondary ? 2.1 : 0)) * 0.06;

  const browLeftLift = Math.max(
    -0.55,
    Math.min(1, browBase + emphasisLift + browWave + browAsym * 0.5 + asymBreath * 0.5)
  );
  const browRightLift = Math.max(
    -0.55,
    Math.min(1, browBase + emphasisLift + browWave - browAsym * 0.35 - asymBreath * 0.5)
  );

  // Natural Duchenne smile eye crinkle when joy/smile is strong
  const duchenne = Math.max(0, smile - 0.42) * 0.46;
  eyeSquint = Math.max(0, Math.min(0.88, eyeSquint + duchenne - eyeWiden * 0.65));

  // Nostril flare on vocal energy, inhale rhythm, surprise, shout, cry, fear, angry
  const breath = 0.5 + 0.5 * Math.sin(elapsed * (activeExpr === 'fear' ? 3.9 : activeExpr === 'angry' || activeExpr === 'shout' ? 3.1 : 1.85));
  const nostrilFlare = Math.min(
    1,
    breath * 0.14 + (speaking ? pulse * 0.34 : 0) + cues.surprise * 0.22 + nostrilExtra
  );

  // Expressive pupil dilation (wide for fear/surprise/warmth, tight pinpoint for angry/shout)
  const pupilScale = Math.max(
    0.82,
    Math.min(
      1.24,
      1.0 +
        (activeExpr === 'fear' || activeExpr === 'surprise'
          ? 0.18
          : activeExpr === 'angry' || activeExpr === 'shout'
            ? -0.1
            : (cues.surprise * 0.08 + cues.warmth * 0.06 + smile * 0.04) * (isSecondary ? 0.4 : 1))
    )
  );

  // Realistic human eye behavior: crisp fixation holds interrupted by rapid micro-saccades
  // (avoids robotic continuous sine drifting!)
  const saccadeSeed = isSecondary ? 13.7 : 3.1;
  const saccadePeriod = activeExpr === 'fear' ? 0.55 : speaking ? 1.45 : 2.15;
  const saccadeBucket = Math.floor(elapsed / saccadePeriod);
  const saccadeLocal = (elapsed % saccadePeriod) / saccadePeriod;
  const hashA = (n: number) => {
    const v = Math.sin(n * 127.1 + saccadeSeed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const hashB = (n: number) => {
    const v = Math.sin(n * 269.5 + saccadeSeed * 183.3) * 43758.5453;
    return v - Math.floor(v);
  };
  // Fast cubic transition over the first 10% of each fixation window (true ~50ms saccade jump)
  const saccadeT = Math.min(1, saccadeLocal / 0.11);
  const saccadeEase = saccadeT * saccadeT * (3 - 2 * saccadeT);
  const prevX = (hashA(saccadeBucket - 1) - 0.5) * 0.088;
  const nextX = (hashA(saccadeBucket) - 0.5) * 0.088;
  const prevY = (hashB(saccadeBucket - 1) - 0.5) * 0.046;
  const nextY = (hashB(saccadeBucket) - 0.5) * 0.046;
  // Subtle physiological micro-tremor during holds so eyes never appear dead/glassy
  const microX = Math.sin(elapsed * 4.3 + saccadeSeed) * 0.0045;
  const microY = Math.cos(elapsed * 3.7 + saccadeSeed) * 0.0032;

  let gazeX = prevX + (nextX - prevX) * saccadeEase + microX;
  let gazeY = prevY + (nextY - prevY) * saccadeEase + microY;
  if (activeExpr === 'fear') {
    gazeX += (hashA(saccadeBucket * 3) - 0.5) * 0.16;
    gazeY += (hashB(saccadeBucket * 3) - 0.5) * 0.06;
  } else if (activeExpr === 'sad' || activeExpr === 'cry') {
    gazeY -= 0.105;
  } else if (activeExpr === 'smirk') {
    gazeX -= 0.082;
  } else if (hasCoStar) {
    if (isSecondary) {
      gazeX = -0.14 + gazeX * 0.45;
      gazeY = 0.015 + gazeY * 0.45;
    } else if (speaking) {
      const lookPartner = Math.max(0, Math.sin(elapsed * 0.42));
      gazeX += lookPartner * 0.14;
    }
  } else if (mood === 'thoughtful' && speaking) {
    const thinkGlance = Math.max(0, Math.sin(elapsed * 0.65));
    gazeX += thinkGlance * 0.095;
    gazeY += thinkGlance * 0.065;
  }

  if (isSecondary) {
    // Organic attentive co-star listening beats: gentle nod wave + soft empathetic tilt
    const listenWave = Math.max(0, Math.sin(elapsed * 1.9 + 0.7));
    const nod = listenWave * listenWave * 0.068;
    headEmoteX += nod;
    headEmoteY += -0.055 + Math.sin(elapsed * 0.58) * 0.036;
    headEmoteZ += Math.sin(elapsed * 0.44 + 1.2) * 0.035;
    if (!hasExplicit && mood === 'warm') {
      smile = Math.min(1, smile + 0.12);
    }
  } else if (speaking && cues.emphasis > 0.2) {
    headEmoteX += Math.sin(elapsed * 5.2) * 0.028 * cues.emphasis;
  }

  if (isSong && speaking && !hasExplicit) {
    smile = Math.min(1, smile + 0.22);
    cheekLift = Math.min(1, cheekLift + 0.18);
    headEmoteZ += Math.sin(elapsed * 2.2) * 0.05;
  }

  const finalJaw = isSecondary ? 0 : Math.min(1, Math.max(viseme.jawOpen, speaking ? Math.max(viseme.jawOpen, jawBonus * 0.85) : jawBonus));
  const finalWide = isSecondary ? smile * 0.25 : Math.min(1, Math.max(viseme.wide, wideBonus));
  const finalRound = isSecondary ? 0 : Math.min(1, Math.max(viseme.round, roundBonus));
  const finalPress = isSecondary ? 0 : Math.min(1, Math.max(viseme.closedPress, speaking ? viseme.closedPress : pressBonus));

  // Fine FACS micro-expression channels derived directly from active emotion, speech & breathing
  const upperLipRaise = Math.max(
    0,
    Math.min(
      1,
      (activeExpr === 'angry' ? 0.58 : activeExpr === 'shout' ? 0.72 : activeExpr === 'laugh' ? 0.48 : activeExpr === 'smirk' ? 0.32 : activeExpr === 'cry' ? 0.38 : 0) +
        (speaking ? viseme.wide * 0.16 + pulse * 0.12 : 0)
    )
  );
  const chinRaise = Math.max(
    0,
    Math.min(
      1,
      (activeExpr === 'frown' ? 0.72 : activeExpr === 'sad' ? 0.58 : activeExpr === 'cry' ? 0.66 : activeExpr === 'angry' ? 0.54 : 0) +
        finalPress * 0.62
    )
  );
  const jawShiftX = isSecondary
    ? 0
    : Math.max(
        -1,
        Math.min(
          1,
          (activeExpr === 'smirk' ? 0.45 : activeExpr === 'angry' ? -0.18 : 0) +
            (speaking ? Math.sin(elapsed * 4.7) * 0.18 * (0.3 + finalJaw * 0.7) : Math.sin(elapsed * 0.9) * 0.04)
        )
      );
  const cheekSquint = Math.max(0, Math.min(1, eyeSquint * 0.72 + Math.max(0, smile - 0.35) * 0.65));
  const mouthCornerPull = Math.max(-1, Math.min(1, smile - frown + smirk * 0.45));
  const browDrawIn = Math.max(0, Math.min(1, browFurrow * 0.85 + (activeExpr === 'cry' ? 0.35 : 0)));
  const foreheadTension = Math.max(
    0,
    Math.min(1, Math.max(browFurrow * 0.88, Math.max(0, (browLeftLift + browRightLift) * 0.5 - 0.25) * 1.15))
  );
  const lipFunnel = isSecondary ? 0 : Math.max(0, Math.min(1, finalRound * (1 - finalJaw * 0.38)));
  const blinkRateMul =
    activeExpr === 'fear'
      ? 1.55
      : activeExpr === 'angry' || activeExpr === 'shout'
        ? 1.28
        : activeExpr === 'surprise'
          ? 0.72
          : activeExpr === 'sad' || activeExpr === 'cry'
            ? 0.78
            : mood === 'warm' || mood === 'thoughtful'
              ? 0.88
              : 1.0;

  return {
    jawOpen: finalJaw,
    lipWide: finalWide,
    lipRound: finalRound,
    closedPress: finalPress,
    smile,
    frown,
    smirk: isSecondary ? 0.08 : smirk,
    browLeftLift,
    browRightLift,
    browFurrow,
    browInnerLift,
    eyeWiden,
    eyeSquint,
    cheekLift: Math.min(1, cheekLift + (speaking ? viseme.wide * 0.18 : 0)),
    nostrilFlare,
    pupilScale,
    tearLevel: activeExpr === 'cry' ? tearLevel : isSecondary ? 0 : tearLevel,
    gazeX,
    gazeY,
    headEmoteX,
    headEmoteY,
    headEmoteZ,
    upperLipRaise,
    chinRaise,
    jawShiftX,
    cheekSquint,
    mouthCornerPull,
    browDrawIn,
    foreheadTension,
    lipFunnel,
    blinkRateMul,
    microBreath: breath,
    activeExpression: activeExpr,
  };
}
