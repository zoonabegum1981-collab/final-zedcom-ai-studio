import type { DeliveryMode, ContentLanguage } from '../types/studio';

/**
 * Standard 15 Oculus / ARKit-compatible phonetic viseme identifiers.
 */
export type VisemeId =
  | 'sil' // Silence / relaxed rest
  | 'PP'  // Bilabial plosive/nasal: p, b, m, प, फ, ब, भ, म, پ, ب, م
  | 'FF'  // Labiodental fricative: f, v, फ़, व, ف
  | 'TH'  // Dental fricative / retroflex soft: th, ध, थ, द, ذ, ث
  | 'DD'  // Alveolar stop: t, d, ट, ड, त, ت, ط, د
  | 'kk'  // Velar stop: k, g, q, क, ख, ग, घ, ک, ق, گ, خ, غ
  | 'CH'  // Postalveolar affricate: ch, j, sh, च, छ, ज, झ, श, ष, چ, ج, ش
  | 'SS'  // Sibilant fricative: s, z, c, स, ज़, س, ص, ز, ض, ظ
  | 'nn'  // Alveolar nasal/lateral: n, l, न, ल, ण, ن, ں, ل
  | 'RR'  // Rhotic: r, र, ड़, ر, ڑ
  | 'aa'  // Open vowel: a, आ, ा, ا, آ, ع
  | 'E'   // Mid front vowel: e, ए, ऐ, े, ै, ے
  | 'I'   // Close front vowel: i, y, इ, ई, ि, ी, ی
  | 'O'   // Mid back rounded vowel: o, ओ, औ, ो, ौ
  | 'U';  // Close back rounded vowel: u, w, उ, ऊ, ु, ू, و

export interface AudioFormantFeatures {
  /** Overall normalized RMS vocal loudness (0..1) */
  energy: number;
  /** Low voicing / nasal murmur band 80-320 Hz (0..1) */
  low: number;
  /** First formant F1 band 320-880 Hz (0..1) — correlates with jaw openness */
  f1: number;
  /** Lower F2 band 880-1600 Hz (0..1) — correlates with rounded back vowels O/U */
  f2Low: number;
  /** Upper F2 band 1600-2900 Hz (0..1) — correlates with spread front vowels E/I */
  f2High: number;
  /** High sibilant/fricative band 3100-7800 Hz (0..1) — S/SH/F/CH/T */
  sibilance: number;
  /** Rapid amplitude onset spike (0..1) — plosive bursts P/B/T/K */
  onset: number;
  /** True when live audio spectrum contains real speech energy */
  active: boolean;
}

export const EMPTY_FORMANTS: AudioFormantFeatures = {
  energy: 0,
  low: 0,
  f1: 0,
  f2Low: 0,
  f2High: 0,
  sibilance: 0,
  onset: 0,
  active: false,
};

export interface PhoneticCue {
  viseme: VisemeId;
  startSec: number;
  endSec: number;
  weight: number;
}

export interface VisemeRigWeights {
  activeViseme: VisemeId;
  jawOpen: number;
  lipWide: number;
  lipRound: number;
  lipPress: number;     // PP (M/B/P) inward lip closure
  lipTuckFF: number;    // FF (F/V) lower lip tucked gently up under upper teeth
  tongueLift: number;   // TH/DD/nn/RR tongue tip lift behind teeth
  teethShow: number;    // SS/CH/E/I/FF crisp teeth parting
  puckerZ: number;      // O/U/W forward funnel protrusion (0..1)
  weights: Record<VisemeId, number>;
}

const ALL_VISEMES: VisemeId[] = [
  'sil', 'PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U',
];

function zeroVisemeMap(): Record<VisemeId, number> {
  return {
    sil: 0, PP: 0, FF: 0, TH: 0, DD: 0, kk: 0, CH: 0,
    SS: 0, nn: 0, RR: 0, aa: 0, E: 0, I: 0, O: 0, U: 0,
  };
}

function normalizeVisemeWeights(weights: Record<VisemeId, number>): void {
  let sum = 0;
  for (const v of ALL_VISEMES) sum += weights[v];
  if (sum <= 0.0001) {
    weights.sil = 1;
    return;
  }
  const inv = 1 / sum;
  for (const v of ALL_VISEMES) {
    weights[v] *= inv;
  }
}

/**
 * Raised-cosine smoothing kernel for natural muscle acceleration & deceleration.
 */
function smoothEase(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

/**
 * Frame-rate-independent exponential damping with optional asymmetric attack/release rates
 * so bilabial plosives (PP) snap shut crisply and vowels relax smoothly.
 */
export function dampVisemeWeight(
  current: number,
  target: number,
  dt: number,
  attackLambda = 30,
  releaseLambda = 16
): number {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  const lambda = target >= current ? attackLambda : releaseLambda;
  const alpha = 1 - Math.exp(-lambda * safeDt);
  return current + (target - current) * alpha;
}

/**
 * Target geometric articulation curve for each of the 15 Oculus/ARKit visemes.
 */
const VISEME_TARGETS: Record<
  VisemeId,
  { jaw: number; wide: number; round: number; press: number; tuck: number; tongue: number; teeth: number; pucker: number }
> = {
  sil: { jaw: 0.01, wide: 0.04, round: 0.0, press: 0.0, tuck: 0.0, tongue: 0.0, teeth: 0.02, pucker: 0.0 },
  PP:  { jaw: 0.0,  wide: 0.0,  round: 0.08, press: 1.0, tuck: 0.0, tongue: 0.0, teeth: 0.0, pucker: 0.14 },
  FF:  { jaw: 0.09, wide: 0.28, round: 0.0, press: 0.14, tuck: 1.0, tongue: 0.0, teeth: 0.68, pucker: 0.0 },
  TH:  { jaw: 0.22, wide: 0.24, round: 0.0, press: 0.0, tuck: 0.0, tongue: 0.94, teeth: 0.48, pucker: 0.0 },
  DD:  { jaw: 0.24, wide: 0.28, round: 0.0, press: 0.0, tuck: 0.0, tongue: 0.86, teeth: 0.56, pucker: 0.0 },
  kk:  { jaw: 0.36, wide: 0.16, round: 0.1, press: 0.0, tuck: 0.0, tongue: 0.36, teeth: 0.3, pucker: 0.0 },
  CH:  { jaw: 0.2,  wide: 0.14, round: 0.6, press: 0.0, tuck: 0.0, tongue: 0.48, teeth: 0.74, pucker: 0.5 },
  SS:  { jaw: 0.12, wide: 0.7,  round: 0.0, press: 0.0, tuck: 0.0, tongue: 0.42, teeth: 0.94, pucker: 0.0 },
  nn:  { jaw: 0.2,  wide: 0.26, round: 0.0, press: 0.0, tuck: 0.0, tongue: 0.88, teeth: 0.42, pucker: 0.0 },
  RR:  { jaw: 0.24, wide: 0.08, round: 0.54, press: 0.0, tuck: 0.0, tongue: 0.74, teeth: 0.28, pucker: 0.44 },
  aa:  { jaw: 0.92, wide: 0.16, round: 0.06, press: 0.0, tuck: 0.0, tongue: 0.1, teeth: 0.62, pucker: 0.0 },
  E:   { jaw: 0.44, wide: 0.82, round: 0.0, press: 0.0, tuck: 0.0, tongue: 0.26, teeth: 0.76, pucker: 0.0 },
  I:   { jaw: 0.24, wide: 0.96, round: 0.0, press: 0.0, tuck: 0.0, tongue: 0.28, teeth: 0.84, pucker: 0.0 },
  O:   { jaw: 0.6,  wide: 0.0,  round: 0.94, press: 0.0, tuck: 0.0, tongue: 0.08, teeth: 0.18, pucker: 0.88 },
  U:   { jaw: 0.26, wide: 0.0,  round: 1.0,  press: 0.0, tuck: 0.0, tongue: 0.1, teeth: 0.05, pucker: 1.0 },
};

const JA_KANA_TO_VOWEL: Array<[RegExp, VisemeId, VisemeId | null]> = [
  [/[まみむめもマミムメモ]/, 'aa', 'PP'],
  [/[ばびぶべぼぱぴぷぺぽバビブベボパピプペポ]/, 'aa', 'PP'],
  [/[ふフ]/, 'U', 'FF'],
  [/[ちぢチヂ]/, 'I', 'CH'],
  [/[しじシジ]/, 'I', 'CH'],
  [/[さすせそサスセソざずぜぞザズゼゾ]/, 'aa', 'SS'],
  [/[たちつてとタチツテトだづでどダヅデド]/, 'aa', 'DD'],
  [/[かきくけこカキクケコがぎぐげごガギグゲゴ]/, 'aa', 'kk'],
  [/[なにぬねのナニヌネノらりるれろラリルレロ]/, 'aa', 'nn'],
];

function mapJapaneseKana(ch: string): Array<{ viseme: VisemeId; relDur: number }> | null {
  if (ch === 'ん' || ch === 'ン') return [{ viseme: 'nn', relDur: 0.75 }];
  if (ch === 'っ' || ch === 'ッ') return [{ viseme: 'sil', relDur: 0.45 }];
  if (ch === 'ー') return null; // Prolongation mark handled by caller

  const code = ch.charCodeAt(0);
  const isHira = code >= 0x3041 && code <= 0x3096;
  const isKata = code >= 0x30a1 && code <= 0x30f6;
  if (!isHira && !isKata) return null;

  // Determine vowel row
  let vowel: VisemeId = 'aa';
  if (/[いイきキぎギしシじジちチぢヂにニひヒびビぴピみミリリ]/.test(ch)) vowel = 'I';
  else if (/[うウくクぐグすスずズつツづヅぬヌふフぶブぷプむムゆユるル]/.test(ch)) vowel = 'U';
  else if (/[えエけケげゲせセぜゼてテでデねネへヘべベぺペめメれレ]/.test(ch)) vowel = 'E';
  else if (/[おオこコごゴそソぞゾとトどドのノほホぼボぽポもモよヨろロをヲ]/.test(ch)) vowel = 'O';

  let onset: VisemeId | null = null;
  for (const [re, , cons] of JA_KANA_TO_VOWEL) {
    if (re.test(ch)) {
      onset = cons;
      break;
    }
  }
  if (/^[らりるれろラリルレロ]$/.test(ch)) onset = 'RR';

  if (onset && onset !== vowel) {
    return [
      { viseme: onset, relDur: 0.48 },
      { viseme: vowel, relDur: 0.92 },
    ];
  }
  return [{ viseme: vowel, relDur: 1.05 }];
}

function isWordBoundary(ch: string | undefined): boolean {
  return !ch || /[\s.!?,;:।…—\-"'()[\]{}]/.test(ch);
}

/**
 * Converts English, Hinglish, Hindi Devanagari, Urdu/Kashmiri (Perso-Arabic),
 * Punjabi (Gurmukhi), Spanish, French, or Japanese text into a sequence of
 * weighted phonetic visemes with natural duration ratios (vowels open longer
 * than plosives/stops just like human speech).
 */
export function tokenizeTextToVisemes(
  text: string,
  language?: ContentLanguage
): Array<{ viseme: VisemeId; relDur: number }> {
  const cleaned = (text || '').trim();
  if (!cleaned) return [{ viseme: 'sil', relDur: 1 }];

  const out: Array<{ viseme: VisemeId; relDur: number }> = [];
  const lower = cleaned.toLowerCase();
  const isFrench = language === 'fr-FR';
  const isSpanish = language === 'es-ES';
  let i = 0;

  const pushToken = (viseme: VisemeId, relDur: number) => {
    // Collapse back-to-back identical consonants so doubled letters ("tt", "ss", "pp")
    // slightly reinforce instead of doubling unnatural lip freeze duration.
    const prev = out[out.length - 1];
    if (prev && prev.viseme === viseme && viseme !== 'sil' && viseme !== 'aa' && viseme !== 'E' && viseme !== 'I' && viseme !== 'O' && viseme !== 'U') {
      prev.relDur = Math.min(prev.relDur + relDur * 0.28, 1.35);
      return;
    }
    out.push({ viseme, relDur });
  };

  while (i < lower.length) {
    const ch = lower[i];
    const prevCh = i > 0 ? lower[i - 1] : undefined;
    const nextCh = lower[i + 1];
    const two = lower.slice(i, i + 2);
    const three = lower.slice(i, i + 3);
    const four = lower.slice(i, i + 4);

    // Pause / punctuation
    if (/[.!?,;:।۔؟。！？…—\-]/.test(ch)) {
      const pauseDur = /[.!?।۔؟。！？]/.test(ch) ? 1.75 : /[,;،؛]/.test(ch) ? 1.35 : 1.0;
      if (out.length === 0 || out[out.length - 1].viseme !== 'sil') {
        out.push({ viseme: 'sil', relDur: pauseDur });
      } else {
        out[out.length - 1].relDur = Math.max(out[out.length - 1].relDur, pauseDur);
      }
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      if (out.length > 0 && out[out.length - 1].viseme !== 'sil') {
        out.push({ viseme: 'sil', relDur: 0.36 });
      }
      i += 1;
      continue;
    }

    // Japanese Kana prolongation & mapping
    if (ch === 'ー' && out.length > 0 && out[out.length - 1].viseme !== 'sil') {
      out[out.length - 1].relDur += 0.65;
      i += 1;
      continue;
    }
    const jaTokens = mapJapaneseKana(ch);
    if (jaTokens) {
      for (const tok of jaTokens) pushToken(tok.viseme, tok.relDur);
      i += 1;
      continue;
    }

    // Hindi Devanagari phonetic mapping
    if (/[अआा]/.test(ch)) { pushToken('aa', ch === 'आ' || ch === 'ा' ? 1.35 : 1.05); i += 1; continue; }
    if (/[इईिी]/.test(ch)) { pushToken('I', ch === 'ई' || ch === 'ी' ? 1.3 : 1.0); i += 1; continue; }
    if (/[उऊुू]/.test(ch)) { pushToken('U', ch === 'ऊ' || ch === 'ू' ? 1.3 : 1.0); i += 1; continue; }
    if (/[एऐेै]/.test(ch)) { pushToken('E', 1.25); i += 1; continue; }
    if (/[ओऔोौ]/.test(ch)) { pushToken('O', 1.3); i += 1; continue; }
    if (/[पफबभम]/.test(ch)) { pushToken('PP', 0.68); i += 1; continue; }
    if (/[व]/.test(ch)) { pushToken('FF', 0.78); i += 1; continue; }
    if (/[थधद]/.test(ch)) { pushToken('TH', 0.72); i += 1; continue; }
    if (/[टठडढत]/.test(ch)) { pushToken('DD', 0.68); i += 1; continue; }
    if (/[कखगघ]/.test(ch)) { pushToken('kk', 0.72); i += 1; continue; }
    if (/[चछजझशष]/.test(ch)) { pushToken('CH', 0.85); i += 1; continue; }
    if (/[स]/.test(ch)) { pushToken('SS', 0.88); i += 1; continue; }
    if (/[नणल]/.test(ch)) { pushToken('nn', 0.72); i += 1; continue; }
    if (/[रड़ढ़]/.test(ch)) { pushToken('RR', 0.78); i += 1; continue; }
    if (/[ह]/.test(ch)) { pushToken('aa', 0.65); i += 1; continue; }
    if (/[य]/.test(ch)) { pushToken('I', 0.76); i += 1; continue; }
    if (ch === '्' || ch === 'ं' || ch === 'ँ' || ch === '़') {
      if (ch === 'ं' || ch === 'ँ') pushToken('nn', 0.48);
      i += 1;
      continue;
    }

    // Punjabi Gurmukhi phonetic mapping
    if (/[ਅਆਾ]/.test(ch)) { pushToken('aa', ch === 'ਆ' || ch === 'ਾ' ? 1.35 : 1.05); i += 1; continue; }
    if (/[ਇਈਿੀ]/.test(ch)) { pushToken('I', ch === 'ਈ' || ch === 'ੀ' ? 1.3 : 1.0); i += 1; continue; }
    if (/[ਉਊੁੂ]/.test(ch)) { pushToken('U', ch === 'ਊ' || ch === 'ੂ' ? 1.3 : 1.0); i += 1; continue; }
    if (/[ਏਐੇੈ]/.test(ch)) { pushToken('E', 1.25); i += 1; continue; }
    if (/[ਓਔੋੌ]/.test(ch)) { pushToken('O', 1.3); i += 1; continue; }
    if (/[ਪਫਬਭਮ]/.test(ch)) { pushToken('PP', 0.68); i += 1; continue; }
    if (/[ਵ]/.test(ch)) { pushToken('FF', 0.78); i += 1; continue; }
    if (/[ਤਥਦਧਟਠਡਢ]/.test(ch)) { pushToken(/[ਥਧ]/.test(ch) ? 'TH' : 'DD', 0.7); i += 1; continue; }
    if (/[ਕਖਗਘ]/.test(ch)) { pushToken('kk', 0.72); i += 1; continue; }
    if (/[ਚਛਜਝ]/.test(ch)) { pushToken('CH', 0.85); i += 1; continue; }
    if (/[ਸ]/.test(ch)) { pushToken('SS', 0.88); i += 1; continue; }
    if (/[ਨਣਲ]/.test(ch)) { pushToken('nn', 0.72); i += 1; continue; }
    if (/[ਰੜ]/.test(ch)) { pushToken('RR', 0.78); i += 1; continue; }
    if (/[ਹ]/.test(ch)) { pushToken('aa', 0.65); i += 1; continue; }
    if (/[ਯ]/.test(ch)) { pushToken('I', 0.76); i += 1; continue; }

    // Urdu & Kashmiri (Perso-Arabic) phonetic mapping
    if (/[پبم]/.test(ch)) { pushToken('PP', 0.7); i += 1; continue; }
    if (ch === 'ف') { pushToken('FF', 0.8); i += 1; continue; }
    if (/[ذث]/.test(ch)) { pushToken('TH', 0.76); i += 1; continue; }
    if (/[تطدٹڈ]/.test(ch)) { pushToken('DD', 0.7); i += 1; continue; }
    if (/[کكقگغخ]/.test(ch)) { pushToken('kk', 0.74); i += 1; continue; }
    if (/[چجشژ]/.test(ch)) { pushToken('CH', 0.86); i += 1; continue; }
    if (/[سصزضظ]/.test(ch)) { pushToken('SS', 0.88); i += 1; continue; }
    if (/[نںل]/.test(ch)) { pushToken('nn', 0.72); i += 1; continue; }
    if (/[رڑ]/.test(ch)) { pushToken('RR', 0.78); i += 1; continue; }
    if (/[اآأإعہهھح]/.test(ch)) { pushToken('aa', ch === 'آ' ? 1.35 : 1.0); i += 1; continue; }
    if (/[وؤ]/.test(ch)) { pushToken('O', 1.15); i += 1; continue; }
    if (/[ے]/.test(ch)) { pushToken('E', 1.2); i += 1; continue; }
    if (/[یيئ]/.test(ch)) { pushToken('I', 1.12); i += 1; continue; }
    if (ch === 'َ' || ch === 'ٰ') { pushToken('aa', 0.85); i += 1; continue; }
    if (ch === 'ِ') { pushToken('I', 0.8); i += 1; continue; }
    if (ch === 'ُ') { pushToken('U', 0.85); i += 1; continue; }

    // Accented Latin normalization (Spanish / French)
    if (ch === 'ñ') { pushToken('nn', 0.78); i += 1; continue; }
    if (ch === 'ç') { pushToken('SS', 0.85); i += 1; continue; }
    if (/[áàâäã]/.test(ch)) { pushToken('aa', 1.22); i += 1; continue; }
    if (/[éèêë]/.test(ch)) { pushToken('E', 1.18); i += 1; continue; }
    if (/[íìîï]/.test(ch)) { pushToken('I', 1.15); i += 1; continue; }
    if (/[óòôöõ]/.test(ch)) { pushToken('O', 1.24); i += 1; continue; }
    if (/[úùûü]/.test(ch)) { pushToken('U', 1.18); i += 1; continue; }

    // English / Hinglish / Romance multi-char phonotactic rules
    if (four === 'tion' || four === 'sion' || four === 'tial') {
      pushToken('CH', 0.78);
      pushToken('aa', 0.78);
      pushToken('nn', 0.65);
      i += 4;
      continue;
    }
    if (four === 'ough') {
      pushToken('O', 1.35);
      i += 4;
      continue;
    }
    if (three === 'tch' || three === 'sch' || three === 'dge') {
      pushToken('CH', 0.9);
      i += 3;
      continue;
    }
    if (three === 'igh') {
      pushToken('aa', 0.75);
      pushToken('I', 0.85);
      i += 3;
      continue;
    }
    if (isFrench && three === 'eau') {
      pushToken('O', 1.32);
      i += 3;
      continue;
    }
    if (two === 'th') { pushToken('TH', 0.8); i += 2; continue; }
    if (two === 'sh' || two === 'ch' || two === 'zh' || two === 'dj') { pushToken('CH', 0.88); i += 2; continue; }
    if (two === 'ph') { pushToken('FF', 0.82); i += 2; continue; }
    if (two === 'wh') { pushToken('U', 0.8); i += 2; continue; }
    if (two === 'qu') {
      pushToken('kk', 0.62);
      if (!isSpanish && !isFrench) pushToken('U', 0.62);
      i += 2;
      continue;
    }
    if (two === 'wr' && isWordBoundary(prevCh)) { pushToken('RR', 0.74); i += 2; continue; }
    if ((two === 'kn' || two === 'gn') && isWordBoundary(prevCh)) { pushToken('nn', 0.72); i += 2; continue; }
    if (two === 'mb' && isWordBoundary(lower[i + 2])) { pushToken('PP', 0.72); i += 2; continue; }
    if (two === 'ck') { pushToken('kk', 0.68); i += 2; continue; }
    if (two === 'ng' || two === 'nd' || two === 'nt') { pushToken('nn', 0.72); i += 2; continue; }
    if (two === 'oo') { pushToken('U', 1.32); i += 2; continue; }
    if (two === 'ou' || two === 'ow') { pushToken(isFrench ? 'U' : 'O', 1.3); i += 2; continue; }
    if (two === 'ee' || two === 'ea' || two === 'ie') { pushToken('I', 1.28); i += 2; continue; }
    if (two === 'ai' || two === 'ay' || two === 'ei' || two === 'ey') { pushToken('E', 1.28); i += 2; continue; }
    if (two === 'au' || two === 'aw' || two === 'oa' || two === 'oi' || two === 'oy') {
      pushToken('O', 1.28);
      i += 2;
      continue;
    }
    if (two === 'll' && isSpanish) { pushToken('I', 0.78); i += 2; continue; }
    if (two === 'sc' && (lower[i + 2] === 'e' || lower[i + 2] === 'i')) { pushToken('SS', 0.84); i += 2; continue; }

    // Silent trailing English 'e' (e.g., "make", "time", "hope") — keeps mouth from popping open at word end
    if (
      !isSpanish &&
      ch === 'e' &&
      isWordBoundary(nextCh) &&
      prevCh &&
      /[bcdfghjklmnpqrstvwxyz]/.test(prevCh) &&
      out.length >= 2 &&
      out.some((tok) => tok.viseme === 'aa' || tok.viseme === 'E' || tok.viseme === 'I' || tok.viseme === 'O' || tok.viseme === 'U')
    ) {
      i += 1;
      continue;
    }

    // Single Latin letters with contextual soft c / soft g
    if (ch === 'p' || ch === 'b' || ch === 'm') { pushToken('PP', 0.66); }
    else if (ch === 'f' || ch === 'v') { pushToken('FF', 0.78); }
    else if (ch === 't' || ch === 'd') { pushToken('DD', 0.65); }
    else if (ch === 'c') { pushToken(nextCh && /[eiy]/.test(nextCh) ? 'SS' : 'kk', 0.72); }
    else if (ch === 'g') { pushToken(nextCh && /[eiy]/.test(nextCh) && !isSpanish ? 'CH' : 'kk', 0.72); }
    else if (ch === 'k' || ch === 'q') { pushToken('kk', 0.7); }
    else if (ch === 'j') { pushToken(isSpanish ? 'kk' : 'CH', 0.82); }
    else if (ch === 's' || ch === 'z' || ch === 'x') { pushToken('SS', 0.85); }
    else if (ch === 'n' || ch === 'l') { pushToken('nn', 0.68); }
    else if (ch === 'r') { pushToken('RR', 0.72); }
    else if (ch === 'w') { pushToken('U', 0.82); }
    else if (ch === 'a') { pushToken('aa', 1.2); }
    else if (ch === 'e') { pushToken('E', 1.14); }
    else if (ch === 'i' || ch === 'y') { pushToken('I', 1.1); }
    else if (ch === 'o') { pushToken('O', 1.22); }
    else if (ch === 'u') { pushToken('U', 1.12); }

    i += 1;
  }

  return out.length > 0 ? out : [{ viseme: 'sil', relDur: 1 }];
}

/**
 * Aligns tokenized phonetic visemes across an exact caption window [startSec, endSec].
 */
export function buildCaptionPhoneticCues(
  text: string,
  startSec: number,
  endSec: number,
  language?: ContentLanguage
): PhoneticCue[] {
  const dur = Math.max(0.35, endSec - startSec);
  const tokens = tokenizeTextToVisemes(text, language);
  const totalRel = tokens.reduce((sum, t) => sum + t.relDur, 0) || 1;
  let cursor = startSec;
  return tokens.map((t) => {
    const segDur = Math.max(0.025, (t.relDur / totalRel) * dur);
    const cue: PhoneticCue = {
      viseme: t.viseme,
      startSec: cursor,
      endSec: cursor + segDur,
      weight: 1,
    };
    cursor += segDur;
    return cue;
  });
}

/**
 * Extracts real-time human voice formant features from a Web Audio AnalyserNode
 * (recommended fftSize = 1024 for crisp ~43 Hz/bin speech resolution).
 */
export function extractAudioFormantFeatures(
  analyser: AnalyserNode,
  freqData: Uint8Array<ArrayBuffer>,
  prevEnergy = 0
): AudioFormantFeatures {
  analyser.getByteFrequencyData(freqData);
  const sampleRate = analyser.context.sampleRate || 44100;
  const nyquist = sampleRate / 2;
  const binCount = freqData.length;
  const hzPerBin = nyquist / Math.max(1, binCount);

  const avgBand = (minHz: number, maxHz: number): number => {
    const start = Math.max(0, Math.floor(minHz / hzPerBin));
    const end = Math.min(binCount - 1, Math.ceil(maxHz / hzPerBin));
    if (end < start) return 0;
    let sum = 0;
    let count = 0;
    for (let i = start; i <= end; i++) {
      sum += freqData[i];
      count += 1;
    }
    return count > 0 ? sum / (count * 255) : 0;
  };

  const low = Math.min(1, avgBand(85, 320) * 1.9);
  const f1 = Math.min(1, avgBand(320, 880) * 2.25);
  const f2Low = Math.min(1, avgBand(880, 1600) * 2.55);
  const f2High = Math.min(1, avgBand(1600, 2900) * 2.95);
  const sibilance = Math.min(1, avgBand(3100, 7800) * 3.9);

  const rawEnergy = low * 0.18 + f1 * 0.36 + f2Low * 0.22 + f2High * 0.14 + sibilance * 0.1;
  const energy = Math.min(1, rawEnergy * 1.38);
  const onset = Math.max(0, Math.min(1, (energy - prevEnergy) * 4.8));

  return {
    energy,
    low,
    f1,
    f2Low,
    f2High,
    sibilance,
    onset,
    active: energy > 0.042,
  };
}

/**
 * Lightweight pre-computed formant timeline table extracted directly from a decoded
 * AudioBuffer so offline WebM exports get 100% sample-accurate phonetic lip-sync!
 */
export interface BakedFormantTrack {
  stepSec: number;
  startSec: number;
  durationSec: number;
  frames: AudioFormantFeatures[];
}

export function extractFormantTrackFromAudioBuffer(
  buffer: AudioBuffer,
  startSec: number,
  maxDurationSec: number,
  stepSec = 0.03,
  playbackSpeed = 1.0,
  startOffsetSec = 0
): BakedFormantTrack {
  const safeSpeed = Math.max(0.5, Math.min(2.0, Number.isFinite(playbackSpeed) ? playbackSpeed : 1.0));
  const safeOffset = Math.max(0, Math.min(buffer.duration, startOffsetSec));
  const ch = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const remainingBufDur = Math.max(0, buffer.duration - safeOffset);
  const outputDur = Math.min(remainingBufDur / safeSpeed, maxDurationSec);
  const frameCount = Math.max(1, Math.ceil(outputDur / stepSec));
  const winSize = Math.max(128, Math.floor(sr * stepSec * safeSpeed));
  const frames: AudioFormantFeatures[] = [];
  let prevEnergy = 0;

  for (let fi = 0; fi < frameCount; fi++) {
    const startIdx = Math.floor((safeOffset + fi * stepSec * safeSpeed) * sr);
    const endIdx = Math.min(ch.length, startIdx + winSize);
    if (endIdx <= startIdx) {
      frames.push(EMPTY_FORMANTS);
      continue;
    }

    let sumSq = 0;
    let zeroCross = 0;
    let prev = ch[startIdx];
    let diffSum = 0;
    for (let s = startIdx; s < endIdx; s++) {
      const sample = ch[s];
      sumSq += sample * sample;
      if ((sample >= 0 && prev < 0) || (sample < 0 && prev >= 0)) zeroCross += 1;
      diffSum += Math.abs(sample - prev);
      prev = sample;
    }
    const len = endIdx - startIdx;
    const rms = Math.sqrt(sumSq / len);
    const zcr = zeroCross / len; // Higher ZCR => sibilant / unvoiced fricative (S/SH/F/T)
    const energy = Math.min(1, rms * 4.4);
    const slope = Math.min(1, (diffSum / len) * 6.5);
    const sibilance = Math.min(1, Math.max(0, (zcr - 0.09) * 5.2) * (0.4 + energy));
    const f1 = Math.min(1, energy * (1 - Math.min(0.65, zcr * 2.2)));
    const f2High = Math.min(1, slope * 0.85 * energy + sibilance * 0.2);
    const f2Low = Math.min(1, energy * (1 - slope * 0.45));
    const low = Math.min(1, energy * 0.9);
    const onset = Math.max(0, Math.min(1, (energy - prevEnergy) * 4.2));
    prevEnergy = energy;

    frames.push({
      energy,
      low,
      f1,
      f2Low,
      f2High,
      sibilance,
      onset,
      active: energy > 0.04,
    });
  }

  return { stepSec, startSec, durationSec: outputDur, frames };
}

export function sampleBakedFormantTracks(
  tracks: BakedFormantTrack[],
  timeSec: number
): AudioFormantFeatures {
  for (const tr of tracks) {
    if (timeSec >= tr.startSec && timeSec <= tr.startSec + tr.durationSec) {
      const idx = Math.floor((timeSec - tr.startSec) / tr.stepSec);
      if (idx >= 0 && idx < tr.frames.length) {
        return tr.frames[idx];
      }
    }
  }
  return EMPTY_FORMANTS;
}

/**
 * Classifies live audio formant bands into a phonetic viseme bias so real voiceover
 * audio actively sharpens consonant closures, sibilants, and vowel openness in real time.
 */
export function inferAudioVisemeBias(f: AudioFormantFeatures): { viseme: VisemeId; strength: number } {
  if (!f.active || f.energy < 0.042) return { viseme: 'sil', strength: 0.94 };
  if (f.sibilance > 0.32 && f.sibilance > f.f1 * 0.68) {
    if (f.f2High > 0.38) return { viseme: 'SS', strength: 0.74 };
    if (f.f2Low > 0.26) return { viseme: 'CH', strength: 0.62 };
    return { viseme: 'FF', strength: 0.68 };
  }
  if (f.onset > 0.44 && f.low > 0.2 && f.f1 < 0.32) {
    return { viseme: 'PP', strength: 0.62 };
  }
  if (f.f1 > 0.56 && f.f1 > f.f2High * 1.12) {
    return { viseme: 'aa', strength: 0.66 };
  }
  if (f.f2Low > f.f2High * 1.24 && f.f2Low > 0.26) {
    return { viseme: f.f1 > 0.38 ? 'O' : 'U', strength: 0.64 };
  }
  if (f.f2High > f.f2Low * 1.2 && f.f2High > 0.24) {
    return { viseme: f.f1 > 0.34 ? 'E' : 'I', strength: 0.64 };
  }
  return { viseme: 'aa', strength: 0.26 };
}

function findCueIndexBinary(cues: PhoneticCue[], timeSec: number): number {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const cue = cues[mid];
    if (timeSec < cue.startSec) {
      hi = mid - 1;
    } else if (timeSec >= cue.endSec) {
      lo = mid + 1;
    } else {
      return mid;
    }
  }
  return -1;
}

/**
 * Evaluates a smooth, normalized, coarticulated 15-viseme rig state combining:
 *  - Exact timeline-aligned multi-language phonetic cues
 *  - Raised-cosine coarticulation blending & bilabial anticipation (sum(weights) === 1.0)
 *  - Real-time FFT vocal formants (when live or baked voiceover audio is playing)
 */
export function evaluatePhoneticVisemeFrame(params: {
  timeSec: number;
  captionStartSec: number;
  captionEndSec: number;
  captionText: string;
  isSpeaking: boolean;
  deliveryMode: DeliveryMode;
  language?: ContentLanguage;
  formants: AudioFormantFeatures;
  audioEnergyFallback: number;
  cuesCache?: { key: string; cues: PhoneticCue[] };
}): VisemeRigWeights {
  const {
    timeSec,
    captionStartSec,
    captionEndSec,
    captionText,
    isSpeaking,
    deliveryMode,
    language,
    formants,
    audioEnergyFallback,
    cuesCache,
  } = params;

  const weights = zeroVisemeMap();
  if (!isSpeaking) {
    weights.sil = 1;
    return {
      activeViseme: 'sil',
      jawOpen: 0.01,
      lipWide: 0.04,
      lipRound: 0,
      lipPress: 0,
      lipTuckFF: 0,
      tongueLift: 0,
      teethShow: 0.02,
      puckerZ: 0,
      weights,
    };
  }

  const isSong = deliveryMode === 'song';
  const hasRealAudio = formants.active || audioEnergyFallback > 0.04;
  const effEnergy = formants.active
    ? formants.energy
    : audioEnergyFallback > 0.04
      ? Math.min(1, audioEnergyFallback * (isSong ? 1.45 : 1.32))
      : Math.min(1, Math.abs(Math.sin(timeSec * (isSong ? 6.2 : 10.6))) * 0.56 + 0.34);

  // Build or reuse aligned phonetic cues for current caption window + language
  const langKey = language || '';
  const cacheKey = `${langKey}|${captionText}|${captionStartSec.toFixed(2)}|${captionEndSec.toFixed(2)}`;
  let cues: PhoneticCue[];
  if (cuesCache && cuesCache.key === cacheKey) {
    cues = cuesCache.cues;
  } else {
    const safeEnd =
      captionEndSec > captionStartSec + 0.3
        ? captionEndSec
        : captionStartSec + Math.max(1.8, captionText.length * 0.068);
    cues = buildCaptionPhoneticCues(captionText, captionStartSec, safeEnd, language);
    if (cuesCache) {
      cuesCache.key = cacheKey;
      cuesCache.cues = cues;
    }
  }

  // Binary search exact cue; strictly rest at 'sil' outside caption boundaries
  const idx = cues.length > 0 ? findCueIndexBinary(cues, timeSec) : -1;
  if (idx === -1) {
    // Allow brief real-audio speech bias if live voiceover extends slightly past text estimate
    if (formants.active && formants.energy > 0.06) {
      const hint = inferAudioVisemeBias(formants);
      weights[hint.viseme] = 1;
    } else {
      weights.sil = 1;
    }
  } else {
    const curCue = cues[idx];
    const prevCue = cues[Math.max(0, idx - 1)];
    const nextCue = cues[Math.min(cues.length - 1, idx + 1)];

    const cueDur = Math.max(0.025, curCue.endSec - curCue.startSec);
    const localT = Math.max(0, Math.min(1, (timeSec - curCue.startSec) / cueDur));

    const isPlosive = (v: VisemeId) => v === 'PP' || v === 'DD' || v === 'kk';
    const isRounded = (v: VisemeId) => v === 'O' || v === 'U';
    const prevWindow = isPlosive(curCue.viseme) ? 0.2 : 0.28;
    const nextWindow = isPlosive(nextCue.viseme) || isRounded(nextCue.viseme) ? 0.34 : 0.26;

    const prevBlend =
      idx > 0 && localT < prevWindow ? smoothEase(1 - localT / prevWindow) * 0.34 : 0;
    const nextBlend =
      idx < cues.length - 1 && localT > 1 - nextWindow
        ? smoothEase((localT - (1 - nextWindow)) / nextWindow) * 0.34
        : 0;
    const curBlend = Math.max(0, 1 - prevBlend - nextBlend);

    weights[prevCue.viseme] += prevBlend;
    weights[curCue.viseme] += curBlend;
    weights[nextCue.viseme] += nextBlend;

    // Anticipatory lip closure squeeze right before M/B/P (normalized below)
    if (nextCue.viseme === 'PP' && localT > 0.7) {
      const anticipate = smoothEase((localT - 0.7) / 0.3) * 0.28;
      weights.PP += anticipate;
    }

    // Fuse real-time FFT formant bias when voiceover audio is actively playing
    if (formants.active) {
      const audioHint = inferAudioVisemeBias(formants);
      const blend = audioHint.viseme === 'sil' ? 0.78 : audioHint.strength * 0.46;
      for (const v of ALL_VISEMES) weights[v] *= 1 - blend;
      weights[audioHint.viseme] += blend;
    } else if (hasRealAudio && audioEnergyFallback < 0.055) {
      for (const v of ALL_VISEMES) weights[v] *= 0.25;
      weights.sil += 0.75;
    }

    normalizeVisemeWeights(weights);
  }

  // Compute blended rig target channels + dominant active viseme id
  let jaw = 0;
  let wide = 0;
  let round = 0;
  let press = 0;
  let tuck = 0;
  let tongue = 0;
  let teeth = 0;
  let pucker = 0;
  let activeViseme: VisemeId = 'sil';
  let maxW = -1;

  for (const v of ALL_VISEMES) {
    const w = weights[v];
    if (w > maxW) {
      maxW = w;
      activeViseme = v;
    }
    if (w <= 0.001) continue;
    const t = VISEME_TARGETS[v];
    jaw += t.jaw * w;
    wide += t.wide * w;
    round += t.round * w;
    press += t.press * w;
    tuck += t.tuck * w;
    tongue += t.tongue * w;
    teeth += t.teeth * w;
    pucker += t.pucker * w;
  }

  // Scale jaw & articulation energy dynamically by real audio loudness
  const ampScale = formants.active
    ? Math.max(0.1, Math.min(1.22, effEnergy * (isSong ? 1.55 : 1.4) + 0.14))
    : Math.max(0.26, Math.min(1.05, effEnergy * (isSong ? 1.2 : 1.0) + 0.16));

  const finalPress = Math.max(
    0,
    Math.min(1, press * (formants.active && formants.f1 > 0.54 ? 0.35 : 1.0))
  );
  const finalJaw = Math.max(0, Math.min(1, jaw * ampScale * (1 - finalPress * 0.94)));
  const finalWide = Math.max(0, Math.min(1, wide * (0.45 + ampScale * 0.55)));
  const finalRound = Math.max(0, Math.min(1, round * (0.48 + ampScale * 0.52)));

  return {
    activeViseme,
    jawOpen: finalJaw,
    lipWide: finalWide,
    lipRound: finalRound,
    lipPress: finalPress,
    lipTuckFF: Math.max(0, Math.min(1, tuck * (0.55 + ampScale * 0.45))),
    tongueLift: Math.max(0, Math.min(1, tongue)),
    teethShow: Math.max(0, Math.min(1, teeth)),
    puckerZ: Math.max(0, Math.min(1, pucker * (0.5 + ampScale * 0.5))),
    weights,
  };
}
