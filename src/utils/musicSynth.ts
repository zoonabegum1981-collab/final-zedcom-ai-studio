// 100% Free Client-Side Procedural Cinematic Soundtrack, Movie SFX & Foley Engine
// Uses Web Audio OfflineAudioContext & real-time Web Audio nodes with zero external files or API cost.

import type { MovieScene, ReelSfxCue, SceneMood, TransitionStyle } from '../types/studio';

export type SoundtrackMoodId =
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
  | 'comedy_playful';

export type SoundtrackCategory =
  | 'cinematic'
  | 'upbeat'
  | 'calm'
  | 'cultural_kids'
  | 'dark_suspense';

export const SOUNDTRACK_CATEGORIES: Array<{ id: 'all' | SoundtrackCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'upbeat', label: 'Upbeat' },
  { id: 'calm', label: 'Calm' },
  { id: 'cultural_kids', label: 'Cultural & Kids' },
  { id: 'dark_suspense', label: 'Dark & Suspense' },
];

export interface SoundtrackMoodPreset {
  id: SoundtrackMoodId;
  label: string;
  description: string;
  category: SoundtrackCategory;
  accentColor: string;
  defaultBpm: number;
  chords: number[][];
  bassScale: number[];
  padType: OscillatorType;
  arpType: OscillatorType;
  filterCutoff: number;
  hasKick: boolean;
  hasHat: boolean;
  arpDensity: number;
}

export const SOUNDTRACK_MOODS: SoundtrackMoodPreset[] = [
  {
    id: 'cinematic_thriller',
    label: 'Cinematic Thriller',
    description: 'Deep pulsing bass, tense minor pads, and crisp subtle hits',
    category: 'dark_suspense',
    accentColor: '#E5484D',
    defaultBpm: 92,
    chords: [
      [50, 53, 57, 62],
      [46, 50, 53, 58],
      [43, 46, 50, 55],
      [45, 49, 52, 57],
    ],
    bassScale: [38, 34, 31, 33],
    padType: 'sawtooth',
    arpType: 'triangle',
    filterCutoff: 680,
    hasKick: true,
    hasHat: false,
    arpDensity: 2,
  },
  {
    id: 'tech_pulse',
    label: 'Tech Pulse',
    description: 'Modern electronic underscore ideal for AI news & Shorts hooks',
    category: 'upbeat',
    accentColor: '#3B82F6',
    defaultBpm: 118,
    chords: [
      [48, 55, 60, 63],
      [44, 51, 56, 60],
      [46, 53, 58, 62],
      [43, 50, 55, 58],
    ],
    bassScale: [36, 32, 34, 31],
    padType: 'triangle',
    arpType: 'sine',
    filterCutoff: 1400,
    hasKick: true,
    hasHat: true,
    arpDensity: 2,
  },
  {
    id: 'bollywood_warm',
    label: 'Bollywood Warm',
    description: 'Lifting emotional strings & gentle rhythmic shimmer',
    category: 'cultural_kids',
    accentColor: '#F59E0B',
    defaultBpm: 98,
    chords: [
      [52, 56, 59, 64],
      [49, 52, 56, 61],
      [45, 49, 52, 57],
      [47, 51, 54, 59],
    ],
    bassScale: [40, 37, 33, 35],
    padType: 'sawtooth',
    arpType: 'sine',
    filterCutoff: 1200,
    hasKick: true,
    hasHat: true,
    arpDensity: 2,
  },
  {
    id: 'inspiring_doc',
    label: 'Inspiring Documentary',
    description: 'Spacious hopeful chords for storytelling and explainers',
    category: 'cinematic',
    accentColor: '#10B981',
    defaultBpm: 84,
    chords: [
      [48, 52, 55, 60],
      [45, 48, 52, 57],
      [41, 45, 48, 53],
      [43, 47, 50, 55],
    ],
    bassScale: [36, 33, 29, 31],
    padType: 'triangle',
    arpType: 'sine',
    filterCutoff: 950,
    hasKick: false,
    hasHat: false,
    arpDensity: 2,
  },
  {
    id: 'lofi_chill',
    label: 'Lo-Fi Chill Bed',
    description: 'Soft dusty Rhodes-style chords that sit quietly behind voiceover',
    category: 'calm',
    accentColor: '#8B5CF6',
    defaultBpm: 76,
    chords: [
      [53, 57, 60, 64],
      [50, 53, 57, 60],
      [48, 52, 55, 59],
      [45, 48, 52, 55],
    ],
    bassScale: [41, 38, 36, 33],
    padType: 'sine',
    arpType: 'triangle',
    filterCutoff: 760,
    hasKick: true,
    hasHat: true,
    arpDensity: 1,
  },
  {
    id: 'epic_action',
    label: 'Epic Action Trailer',
    description: 'Driving low brass-style swell and energetic rhythmic pulse',
    category: 'cinematic',
    accentColor: '#F97316',
    defaultBpm: 128,
    chords: [
      [45, 52, 57, 60],
      [41, 48, 53, 57],
      [48, 55, 60, 64],
      [43, 50, 55, 59],
    ],
    bassScale: [33, 29, 36, 31],
    padType: 'sawtooth',
    arpType: 'sawtooth',
    filterCutoff: 1100,
    hasKick: true,
    hasHat: true,
    arpDensity: 4,
  },
  {
    id: 'kashmiri_valley',
    label: 'Kashmiri Valley Strings',
    description: 'Serene modal drone and delicate plucked notes inspired by valley folk',
    category: 'cultural_kids',
    accentColor: '#2DD4BF',
    defaultBpm: 78,
    chords: [
      [50, 57, 62, 65],
      [48, 55, 60, 62],
      [46, 53, 58, 62],
      [50, 55, 57, 62],
    ],
    bassScale: [38, 36, 34, 38],
    padType: 'triangle',
    arpType: 'sine',
    filterCutoff: 1080,
    hasKick: false,
    hasHat: false,
    arpDensity: 2,
  },
  {
    id: 'horror_dread',
    label: 'Dark Horror & Dread',
    description: 'Eerie low drones and dissonant suspense textures for spooky tales',
    category: 'dark_suspense',
    accentColor: '#DC2626',
    defaultBpm: 72,
    chords: [
      [45, 48, 51, 56],
      [44, 47, 50, 55],
      [42, 45, 48, 53],
      [43, 46, 50, 54],
    ],
    bassScale: [33, 32, 30, 31],
    padType: 'sawtooth',
    arpType: 'sine',
    filterCutoff: 520,
    hasKick: false,
    hasHat: false,
    arpDensity: 1,
  },
  {
    id: 'kids_wonder',
    label: 'Kids Story Playful',
    description: 'Bright whimsical bell chords and bouncy rhythm for animated stories',
    category: 'cultural_kids',
    accentColor: '#FACC15',
    defaultBpm: 112,
    chords: [
      [60, 64, 67, 72],
      [57, 60, 64, 69],
      [53, 57, 60, 65],
      [55, 59, 62, 67],
    ],
    bassScale: [48, 45, 41, 43],
    padType: 'triangle',
    arpType: 'sine',
    filterCutoff: 1850,
    hasKick: true,
    hasHat: true,
    arpDensity: 2,
  },
  {
    id: 'suspense_noir',
    label: 'Suspense Mystery Noir',
    description: 'Shadowy detective bassline and moody muted arpeggios',
    category: 'dark_suspense',
    accentColor: '#94A3B8',
    defaultBpm: 88,
    chords: [
      [48, 51, 55, 59],
      [46, 49, 53, 56],
      [44, 48, 51, 55],
      [43, 47, 50, 54],
    ],
    bassScale: [36, 34, 32, 31],
    padType: 'triangle',
    arpType: 'triangle',
    filterCutoff: 640,
    hasKick: true,
    hasHat: false,
    arpDensity: 2,
  },
  {
    id: 'emotional_drama',
    label: 'Emotional Drama Score',
    description: 'Tender slow-swelling chords designed for heartfelt storytelling',
    category: 'cinematic',
    accentColor: '#EC4899',
    defaultBpm: 74,
    chords: [
      [52, 55, 59, 64],
      [48, 52, 55, 60],
      [43, 47, 50, 55],
      [45, 48, 52, 57],
    ],
    bassScale: [40, 36, 31, 33],
    padType: 'sine',
    arpType: 'sine',
    filterCutoff: 880,
    hasKick: false,
    hasHat: false,
    arpDensity: 1,
  },
  {
    id: 'high_octane_fight',
    label: 'Action Fight & Impact',
    description: 'Fast pounding sub kick and gritty driving pulse for combat scenes',
    category: 'upbeat',
    accentColor: '#EF4444',
    defaultBpm: 136,
    chords: [
      [40, 47, 52, 55],
      [43, 50, 55, 58],
      [38, 45, 50, 53],
      [41, 48, 53, 57],
    ],
    bassScale: [28, 31, 26, 29],
    padType: 'sawtooth',
    arpType: 'sawtooth',
    filterCutoff: 1300,
    hasKick: true,
    hasHat: true,
    arpDensity: 4,
  },
  {
    id: 'finance_corporate',
    label: 'Finance & Business Pulse',
    description: 'Clean confident modern bed for money tips, news, and explainers',
    category: 'upbeat',
    accentColor: '#0EA5E9',
    defaultBpm: 110,
    chords: [
      [50, 54, 57, 62],
      [47, 50, 54, 59],
      [43, 47, 50, 55],
      [45, 49, 52, 57],
    ],
    bassScale: [38, 35, 31, 33],
    padType: 'triangle',
    arpType: 'sine',
    filterCutoff: 1350,
    hasKick: true,
    hasHat: true,
    arpDensity: 2,
  },
  {
    id: 'lifestyle_sunny',
    label: 'Lifestyle & Travel Indie',
    description: 'Warm breezy upbeat groove perfect for vlogs and daily reels',
    category: 'upbeat',
    accentColor: '#FB923C',
    defaultBpm: 106,
    chords: [
      [55, 59, 62, 67],
      [52, 55, 59, 64],
      [48, 52, 55, 60],
      [50, 54, 57, 62],
    ],
    bassScale: [43, 40, 36, 38],
    padType: 'triangle',
    arpType: 'triangle',
    filterCutoff: 1600,
    hasKick: true,
    hasHat: true,
    arpDensity: 2,
  },
  {
    id: 'synthwave_scifi',
    label: 'Sci-Fi Retro Synthwave',
    description: 'Lush neon analog pads and glowing retro-futuristic arpeggios',
    category: 'cinematic',
    accentColor: '#C084FC',
    defaultBpm: 104,
    chords: [
      [45, 52, 57, 64],
      [41, 48, 53, 60],
      [43, 50, 55, 62],
      [40, 47, 52, 59],
    ],
    bassScale: [33, 29, 31, 28],
    padType: 'sawtooth',
    arpType: 'triangle',
    filterCutoff: 1280,
    hasKick: true,
    hasHat: true,
    arpDensity: 3,
  },
  {
    id: 'romantic_sunset',
    label: 'Soft Romantic Sunset',
    description: 'Silky dreamy seventh chords for warm emotional moments',
    category: 'calm',
    accentColor: '#F472B6',
    defaultBpm: 82,
    chords: [
      [53, 57, 60, 64],
      [50, 53, 57, 62],
      [46, 50, 53, 58],
      [48, 52, 55, 60],
    ],
    bassScale: [41, 38, 34, 36],
    padType: 'sine',
    arpType: 'sine',
    filterCutoff: 960,
    hasKick: false,
    hasHat: false,
    arpDensity: 2,
  },
  {
    id: 'calm_meditation',
    label: 'Peaceful Meditation Pad',
    description: 'Weightless soothing harmonic bed that never competes with speech',
    category: 'calm',
    accentColor: '#34D399',
    defaultBpm: 66,
    chords: [
      [48, 55, 60, 64],
      [45, 52, 57, 60],
      [43, 50, 55, 59],
      [41, 48, 53, 57],
    ],
    bassScale: [36, 33, 31, 29],
    padType: 'sine',
    arpType: 'sine',
    filterCutoff: 620,
    hasKick: false,
    hasHat: false,
    arpDensity: 1,
  },
  {
    id: 'viral_phonk_energy',
    label: 'Viral Shorts Energy Beat',
    description: 'High-retention punchy beat crafted for fast hooks and edits',
    category: 'upbeat',
    accentColor: '#A855F7',
    defaultBpm: 132,
    chords: [
      [43, 46, 50, 55],
      [41, 44, 48, 53],
      [43, 46, 50, 55],
      [39, 43, 46, 51],
    ],
    bassScale: [31, 29, 31, 27],
    padType: 'sawtooth',
    arpType: 'triangle',
    filterCutoff: 1180,
    hasKick: true,
    hasHat: true,
    arpDensity: 3,
  },
  {
    id: 'comedy_playful',
    label: 'Comedy Bounce & Quirky',
    description: 'Light bouncy major chords and cheeky plucked rhythm for funny reels and skits',
    category: 'upbeat',
    accentColor: '#F59E0B',
    defaultBpm: 122,
    chords: [
      [60, 64, 67, 71],
      [55, 59, 62, 67],
      [57, 60, 64, 67],
      [53, 57, 60, 64],
    ],
    bassScale: [48, 43, 45, 41],
    padType: 'triangle',
    arpType: 'triangle',
    filterCutoff: 2100,
    hasKick: true,
    hasHat: true,
    arpDensity: 3,
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Automatically selects the best-fitting cinematic soundtrack mood based on
 * the movie's scene moods, dialogue keywords, and channel niche.
 */
export function pickSoundtrackMoodForMovie(
  scenes: Array<Pick<MovieScene, 'mood' | 'dialogue' | 'title'>>,
  niche = ''
): SoundtrackMoodId {
  const counts: Record<SceneMood, number> = {
    confident: 0,
    warm: 0,
    thoughtful: 0,
    dramatic: 0,
    excited: 0,
  };
  let corpus = niche.toLowerCase();
  for (const sc of scenes) {
    counts[sc.mood] = (counts[sc.mood] || 0) + 1;
    corpus += ` ${(sc.title || '').toLowerCase()} ${(sc.dialogue || '').toLowerCase()}`;
  }

  if (/(kashmir|koshur|srinagar|dal lake|valley|कश्मीर|کشمیر|کشمیری|سری نگر)/.test(corpus)) {
    return 'kashmiri_valley';
  }
  if (/(horror|ghost|haunted|scary|creep|demon|nightmare|monster|cursed|भूत|डर|خوف|بھوت)/.test(corpus)) {
    return 'horror_dread';
  }
  if (/(comedy|funny|joke|laugh|prank|meme|hilarious|silly|skit|roast|कॉमेडी|मज़ाक|हंसी|مزاح)/.test(corpus)) {
    return 'comedy_playful';
  }
  if (/(school|classroom|student|teacher|campus|college|friend|crowd|स्कूल|दोस्त|اسکول)/.test(corpus)) {
    return counts.dramatic >= 2 ? 'suspense_noir' : 'lifestyle_sunny';
  }
  if (/(kids|cartoon|fairy|toy|magic|animal|children|बच्चों|कहानी|بچوں)/.test(corpus)) {
    return 'kids_wonder';
  }
  if (/(fight|combat|brawl|punch|battle|warrior|लड़ाई|जंग|لڑائی)/.test(corpus)) {
    return 'high_octane_fight';
  }
  if (/(mystery|detective|clue|secret|spy|noir|suspense|cliffhanger|what happens next|रहस्य|सस्पेंस|راز)/.test(corpus)) {
    return 'suspense_noir';
  }
  if (/(thriller|twist|dark|chase|danger|खतरा|अंधेरा|चोरी)/.test(corpus)) {
    return 'cinematic_thriller';
  }
  if (/(finance|money|stock|invest|crypto|budget|business|paisa|पैसा|निवेश)/.test(corpus)) {
    return 'finance_corporate';
  }
  if (/(travel|vlog|lifestyle|cafe|morning|fashion|food|beach|lifestyle)/.test(corpus)) {
    return 'lifestyle_sunny';
  }
  if (/(sci-fi|scifi|cyber|neon|space|galaxy|future|synth|रोबोट|भविष्य)/.test(corpus)) {
    return 'synthwave_scifi';
  }
  if (/(love|romance|heart|sunset|wedding|प्यार|इश्क़|محبت)/.test(corpus)) {
    return 'romantic_sunset';
  }
  if (/(peace|calm|meditation|relax|yoga|zen|sleep|शांति|سکو)/.test(corpus)) {
    return 'calm_meditation';
  }
  if (/(cry|sad|loss|emotional|tears|family|drama|भावुक|दर्द)/.test(corpus)) {
    return 'emotional_drama';
  }
  if (/(action|hero|mission|escape|race|epic|मिशन|हीरो)/.test(corpus)) {
    return 'epic_action';
  }
  if (/(viral|trending|challenge|hook|fast|energy|beats)/.test(corpus)) {
    return 'viral_phonk_energy';
  }
  if (/(ai|tech|gadget|app|phone|code|laptop|कोड|टेक)/.test(corpus)) {
    return counts.dramatic >= counts.excited ? 'cinematic_thriller' : 'tech_pulse';
  }
  if (counts.dramatic >= 2 && counts.dramatic >= counts.warm) {
    return 'cinematic_thriller';
  }
  if (counts.warm >= counts.excited && counts.warm >= counts.confident) {
    return 'bollywood_warm';
  }
  if (counts.thoughtful >= 2) {
    return 'lofi_chill';
  }
  if (counts.excited >= 2) {
    return 'epic_action';
  }
  return 'inspiring_doc';
}

/**
 * Generates timed SFX cues matched to the reel's genre/mood so every generated video
 * automatically includes appropriate background sound effects (horror dread/thunder/heartbeat,
 * comedy pops/rewinds/sparkles, suspense risers/booms, school/crowd applause, action hits).
 */
export function buildAutoSfxPlanForScenes(
  scenes: Array<Pick<MovieScene, 'mood' | 'dialogue' | 'title' | 'durationSec'>>,
  genreOrNiche = ''
): ReelSfxCue[] {
  if (!scenes || scenes.length === 0) return [];
  const mood = pickSoundtrackMoodForMovie(scenes, genreOrNiche);
  const cues: ReelSfxCue[] = [];
  let cursor = 0;

  const isCrowdOrSchool = /(school|crowd|classroom|campus|audience|friends|स्कूल|भीड़|اسکول)/i.test(
    `${genreOrNiche} ${scenes.map((s) => `${s.title || ''} ${s.dialogue || ''}`).join(' ')}`
  );

  for (let i = 0; i < scenes.length; i += 1) {
    const sc = scenes[i];
    const dur = Math.max(1.2, sc.durationSec || 3.5);
    const isLast = i === scenes.length - 1;
    const isFirst = i === 0;

    if (mood === 'horror_dread') {
      if (isFirst) {
        cues.push({
          id: `auto-sfx-h-${i}-open`,
          sfxId: 'sfx_thunder_roll',
          label: 'Horror Thunder',
          timeSec: Number(cursor.toFixed(2)),
          volume: 0.34,
          color: '#DC2626',
        });
      } else if (isLast) {
        cues.push({
          id: `auto-sfx-h-${i}-end`,
          sfxId: 'sfx_sub_boom',
          label: 'Horror Cliffhanger Boom',
          timeSec: Number(Math.max(cursor, cursor + dur - 1.1).toFixed(2)),
          volume: 0.42,
          color: '#DC2626',
        });
      } else if (i % 2 === 1) {
        cues.push({
          id: `auto-sfx-h-${i}-pulse`,
          sfxId: 'sfx_heartbeat',
          label: 'Tense Heartbeat',
          timeSec: Number((cursor + 0.2).toFixed(2)),
          volume: 0.32,
          color: '#B91C1C',
        });
      } else {
        cues.push({
          id: `auto-sfx-h-${i}-rise`,
          sfxId: 'sfx_reverse_riser',
          label: 'Creepy Riser',
          timeSec: Number(cursor.toFixed(2)),
          volume: 0.26,
          color: '#991B1B',
        });
      }
    } else if (mood === 'comedy_playful') {
      if (isFirst) {
        cues.push({
          id: `auto-sfx-c-${i}-pop`,
          sfxId: 'sfx_ui_pop',
          label: 'Comedy Pop',
          timeSec: Number(cursor.toFixed(2)),
          volume: 0.36,
          color: '#F59E0B',
        });
      } else if (isLast) {
        cues.push({
          id: `auto-sfx-c-${i}-end`,
          sfxId: 'sfx_applause_swell',
          label: 'Laugh & Applause',
          timeSec: Number(Math.max(cursor, cursor + dur - 1.3).toFixed(2)),
          volume: 0.28,
          color: '#F59E0B',
        });
      } else {
        cues.push({
          id: `auto-sfx-c-${i}-mid`,
          sfxId: i % 2 === 1 ? 'sfx_vinyl_rewind' : 'sfx_sparkle_reveal',
          label: i % 2 === 1 ? 'Comic Rewind' : 'Punchline Sparkle',
          timeSec: Number((cursor + 0.15).toFixed(2)),
          volume: 0.3,
          color: '#FBBF24',
        });
      }
    } else if (mood === 'suspense_noir' || mood === 'cinematic_thriller') {
      if (isFirst) {
        cues.push({
          id: `auto-sfx-s-${i}-open`,
          sfxId: 'sfx_bass_riser',
          label: 'Suspense Riser',
          timeSec: Number(cursor.toFixed(2)),
          volume: 0.32,
          color: '#E5484D',
        });
      } else if (isLast) {
        cues.push({
          id: `auto-sfx-s-${i}-cliff`,
          sfxId: 'sfx_braam_impact',
          label: 'Cliffhanger Hit',
          timeSec: Number(Math.max(cursor, cursor + dur - 1.0).toFixed(2)),
          volume: 0.38,
          color: '#E5484D',
        });
      } else {
        cues.push({
          id: `auto-sfx-s-${i}-beat`,
          sfxId: sc.mood === 'dramatic' ? 'sfx_heartbeat' : 'sfx_cinematic_whoosh',
          label: sc.mood === 'dramatic' ? 'Suspense Heartbeat' : 'Scene Whoosh',
          timeSec: Number(cursor.toFixed(2)),
          volume: 0.28,
          color: '#94A3B8',
        });
      }
    } else if (mood === 'epic_action' || mood === 'high_octane_fight' || mood === 'viral_phonk_energy') {
      cues.push({
        id: `auto-sfx-a-${i}`,
        sfxId: isFirst ? 'sfx_braam_impact' : isLast ? 'sfx_bass_drop_hit' : 'sfx_whip_whoosh',
        label: isFirst ? 'Action Open Hit' : isLast ? 'Finale Drop' : 'Whip Whoosh',
        timeSec: Number(cursor.toFixed(2)),
        volume: 0.34,
        color: '#F97316',
      });
    } else if (mood === 'synthwave_scifi' || mood === 'tech_pulse') {
      cues.push({
        id: `auto-sfx-t-${i}`,
        sfxId: isFirst ? 'sfx_glitch_burst' : isLast ? 'sfx_sparkle_reveal' : 'sfx_airy_glide',
        label: isFirst ? 'Tech Glitch' : isLast ? 'Reveal Chime' : 'Smooth Glide',
        timeSec: Number(cursor.toFixed(2)),
        volume: 0.26,
        color: '#3B82F6',
      });
    } else if (isCrowdOrSchool && isFirst) {
      cues.push({
        id: `auto-sfx-sc-${i}-open`,
        sfxId: 'sfx_applause_swell',
        label: 'Crowd Reaction',
        timeSec: Number(cursor.toFixed(2)),
        volume: 0.26,
        color: '#10B981',
      });
    } else if (isFirst || i === scenes.length - 1 || i % 2 === 1) {
      cues.push({
        id: `auto-sfx-g-${i}`,
        sfxId: isFirst ? 'sfx_cinematic_whoosh' : isLast ? 'sfx_sparkle_reveal' : 'sfx_airy_glide',
        label: isFirst ? 'Scene Intro' : isLast ? 'Outro Shine' : 'Transition Glide',
        timeSec: Number(cursor.toFixed(2)),
        volume: 0.24,
        color: '#38BDF8',
      });
    }

    if (isCrowdOrSchool && isLast && mood !== 'comedy_playful') {
      cues.push({
        id: `auto-sfx-sc-${i}-end`,
        sfxId: 'sfx_applause_swell',
        label: 'Crowd Cheer',
        timeSec: Number(Math.max(cursor, cursor + dur - 1.2).toFixed(2)),
        volume: 0.28,
        color: '#10B981',
      });
    }

    cursor += dur;
  }

  return cues;
}

export function encodeWavStereo(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export interface GeneratedSoundtrack {
  blob: Blob;
  url: string;
  durationSec: number;
  bpm: number;
  mood: SoundtrackMoodId;
}

export async function renderProceduralSoundtrack(opts: {
  mood: SoundtrackMoodId;
  durationSec: number;
  bpm?: number;
  intensity?: number;
}): Promise<GeneratedSoundtrack> {
  const preset = SOUNDTRACK_MOODS.find((m) => m.id === opts.mood) || SOUNDTRACK_MOODS[0];
  const durationSec = Math.max(8, Math.min(60, Math.round(opts.durationSec)));
  const bpm = Math.max(60, Math.min(150, Math.round(opts.bpm || preset.defaultBpm)));
  const intensity = Math.max(0.25, Math.min(1, opts.intensity ?? 0.72));

  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, sampleRate * durationSec, sampleRate);

  const master = offline.createGain();
  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(0.58 * intensity, Math.min(1.4, durationSec * 0.1));
  master.gain.setValueAtTime(0.58 * intensity, Math.max(1.5, durationSec - 2.0));
  master.gain.linearRampToValueAtTime(0.001, durationSec);

  const masterFilter = offline.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.setValueAtTime(preset.filterCutoff + intensity * 700, 0);
  masterFilter.Q.setValueAtTime(0.85, 0);

  // Subtle warm stereo echo bus for lush cinematic room width
  const delayNode = offline.createDelay(0.6);
  delayNode.delayTime.value = Math.min(0.45, (60 / bpm) * 0.75);
  const delayFeedback = offline.createGain();
  delayFeedback.gain.value = 0.28;
  const delayFilter = offline.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 1800;
  const delayWet = offline.createGain();
  delayWet.gain.value = 0.22;

  masterFilter.connect(delayNode);
  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(delayWet);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-16, 0);
  compressor.knee.setValueAtTime(18, 0);
  compressor.ratio.setValueAtTime(3.2, 0);
  compressor.attack.setValueAtTime(0.02, 0);
  compressor.release.setValueAtTime(0.22, 0);

  masterFilter.connect(compressor);
  delayWet.connect(compressor);
  compressor.connect(master);
  master.connect(offline.destination);

  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const totalBars = Math.ceil(durationSec / barSec);

  const noiseBuffer = offline.createBuffer(1, Math.floor(sampleRate * 0.11), sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i += 1) {
    noiseData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.022));
  }

  for (let bar = 0; bar < totalBars; bar += 1) {
    const barStart = bar * barSec;
    if (barStart >= durationSec) break;
    const barEnd = Math.min(durationSec, barStart + barSec);
    const chord = preset.chords[bar % preset.chords.length];
    const bassMidi = preset.bassScale[bar % preset.bassScale.length];

    // Warm detuned stereo string/synth pad with expressive swell
    chord.forEach((midi, idx) => {
      const freq = midiToFreq(midi);
      for (const detune of [-8, 8]) {
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        const panner = offline.createStereoPanner();
        osc.type = preset.padType;
        osc.frequency.setValueAtTime(freq, barStart);
        osc.detune.setValueAtTime(detune, barStart);
        panner.pan.setValueAtTime((idx % 2 === 0 ? -0.42 : 0.42) + (detune > 0 ? 0.1 : -0.1), barStart);

        const peak = (0.068 / chord.length) * (0.85 + intensity * 0.3);
        gain.gain.setValueAtTime(0.0001, barStart);
        gain.gain.linearRampToValueAtTime(peak, barStart + Math.min(0.65, barSec * 0.28));
        gain.gain.setValueAtTime(peak * 0.88, Math.max(barStart + 0.5, barEnd - 0.42));
        gain.gain.linearRampToValueAtTime(0.0001, barEnd + 0.12);

        osc.connect(gain);
        gain.connect(panner);
        panner.connect(masterFilter);
        osc.start(barStart);
        osc.stop(Math.min(durationSec, barEnd + 0.16));
      }
    });

    // Subtle soft plucked melodic top line for memorable movie feel
    if (bar % 2 === 1 || preset.id === 'bollywood_warm' || preset.id === 'inspiring_doc') {
      const leadNotes = [chord[3] + 12, chord[2] + 12, chord[1] + 12];
      leadNotes.forEach((midi, li) => {
        const nt = barStart + li * beatSec * 1.25;
        if (nt >= barEnd - 0.1) return;
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        const pan = offline.createStereoPanner();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToFreq(midi), nt);
        pan.pan.setValueAtTime(li % 2 === 0 ? -0.22 : 0.22, nt);
        gain.gain.setValueAtTime(0.0001, nt);
        gain.gain.linearRampToValueAtTime(0.048 * intensity, nt + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, nt + beatSec * 1.4));
        osc.connect(gain);
        gain.connect(pan);
        pan.connect(masterFilter);
        osc.start(nt);
        osc.stop(Math.min(durationSec, nt + beatSec * 1.5));
      });
    }

    // Deep sub-bass anchor
    const bassOsc = offline.createOscillator();
    const bassGain = offline.createGain();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(midiToFreq(bassMidi), barStart);
    bassGain.gain.setValueAtTime(0.001, barStart);
    bassGain.gain.linearRampToValueAtTime(0.24 * intensity, barStart + 0.08);
    bassGain.gain.exponentialRampToValueAtTime(0.11 * intensity, barEnd);
    bassOsc.connect(bassGain);
    bassGain.connect(master);
    bassOsc.start(barStart);
    bassOsc.stop(barEnd + 0.02);

    // Rhythmic arpeggiated texture
    const stepSec = beatSec / preset.arpDensity;
    const totalSteps = Math.floor((barEnd - barStart) / stepSec);
    for (let s = 0; s < totalSteps; s += 1) {
      const t = barStart + s * stepSec;
      const note = chord[(s + bar) % chord.length] + (s % 4 === 3 ? 12 : 0);
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      const panner = offline.createStereoPanner();
      osc.type = preset.arpType;
      osc.frequency.setValueAtTime(midiToFreq(note), t);
      panner.pan.setValueAtTime(Math.sin(s * 0.9) * 0.45, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.068 * intensity, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + stepSec * 0.92);
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(masterFilter);
      osc.start(t);
      osc.stop(Math.min(durationSec, t + stepSec));
    }

    if (preset.hasKick) {
      for (let b = 0; b < 4; b += 1) {
        const beatTime = barStart + b * beatSec;
        if (beatTime >= durationSec) break;
        if (preset.id === 'cinematic_thriller' && b % 2 !== 0) continue;
        const kickOsc = offline.createOscillator();
        const kickGain = offline.createGain();
        kickOsc.type = 'sine';
        kickOsc.frequency.setValueAtTime(118, beatTime);
        kickOsc.frequency.exponentialRampToValueAtTime(38, beatTime + 0.14);
        kickGain.gain.setValueAtTime(0.28 * intensity, beatTime);
        kickGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.22);
        kickOsc.connect(kickGain);
        kickGain.connect(master);
        kickOsc.start(beatTime);
        kickOsc.stop(Math.min(durationSec, beatTime + 0.24));
      }
    }

    if (preset.hasHat) {
      for (let h = 0; h < 8; h += 1) {
        if (preset.id === 'lofi_chill' && h % 2 === 0) continue;
        const hatTime = barStart + h * (beatSec / 2);
        if (hatTime >= durationSec) break;
        const src = offline.createBufferSource();
        src.buffer = noiseBuffer;
        const hp = offline.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(preset.id === 'lofi_chill' ? 4200 : 5400, hatTime);
        const hatGain = offline.createGain();
        hatGain.gain.setValueAtTime((h % 2 === 1 ? 0.042 : 0.025) * intensity, hatTime);
        hatGain.gain.exponentialRampToValueAtTime(0.001, hatTime + 0.065);
        src.connect(hp);
        hp.connect(hatGain);
        hatGain.connect(master);
        src.start(hatTime);
      }
    }
  }

  const rendered = await offline.startRendering();
  const blob = encodeWavStereo(rendered);
  const url = URL.createObjectURL(blob);
  return { blob, url, durationSec, bpm, mood: preset.id };
}

// =========================================================================
// PROCEDURAL CINEMATIC SFX & FOLEY (Live Preview + Export Baking)
// =========================================================================

function createNoiseBurstBuffer(ctx: BaseAudioContext, durSec = 0.45): AudioBuffer {
  const len = Math.max(256, Math.floor(ctx.sampleRate * durSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

/**
 * Schedules a soft cinematic scene-transition sound effect (whoosh, shimmer,
 * warm swell, or subtle boom) synced exactly to the visual transition frame.
 */
export function scheduleTransitionSfx(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  style: TransitionStyle | string = 'seamless_glide',
  volume = 0.14
): void {
  const t = Math.max(ctx.currentTime, startTime);
  const v = Math.max(0.01, Math.min(0.6, volume));

  if (style === 'flash' || style === 'zoom_through') {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBurstBuffer(ctx, 0.42);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(style === 'zoom_through' ? 320 : 900, t);
    bp.frequency.exponentialRampToValueAtTime(style === 'zoom_through' ? 2400 : 3200, t + 0.24);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(v * 0.9, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(destination);
    src.start(t);
    src.stop(t + 0.42);
    return;
  }

  if (style === 'whip_pan' || style === 'light_wipe') {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBurstBuffer(ctx, 0.36);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(style === 'whip_pan' ? 420 : 1200, t);
    bp.frequency.exponentialRampToValueAtTime(style === 'whip_pan' ? 1900 : 2800, t + 0.14);
    bp.frequency.exponentialRampToValueAtTime(380, t + 0.34);
    bp.Q.value = 2.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(v * 0.85, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(destination);
    src.start(t);
    src.stop(t + 0.36);
    return;
  }

  // Soft cinematic breath-whoosh for seamless_glide / crossfade / dip_black
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBurstBuffer(ctx, 0.5);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(420, t);
  lp.frequency.exponentialRampToValueAtTime(1150, t + 0.16);
  lp.frequency.exponentialRampToValueAtTime(280, t + 0.48);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(v * 0.48, t + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
  src.connect(lp);
  lp.connect(gain);
  gain.connect(destination);
  src.start(t);
  src.stop(t + 0.5);
}

/**
 * Schedules a subtle musical mood cue chime or cinematic low pulse when a scene starts.
 */
export function scheduleMoodCueSfx(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  mood: SceneMood = 'confident',
  volume = 0.085
): void {
  const t = Math.max(ctx.currentTime, startTime);
  const v = Math.max(0.005, Math.min(0.4, volume));

  if (mood === 'dramatic') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.58);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 1.45, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
    osc.connect(g);
    g.connect(destination);
    osc.start(t);
    osc.stop(t + 0.75);
    return;
  }

  const freqs =
    mood === 'excited'
      ? [523.25, 659.25]
      : mood === 'warm'
        ? [392.0, 493.88]
        : mood === 'thoughtful'
          ? [329.63, 392.0]
          : [440.0, 554.37];

  freqs.forEach((f, idx) => {
    const nt = t + idx * 0.065;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, nt);
    g.gain.setValueAtTime(0.0001, nt);
    g.gain.linearRampToValueAtTime(v * 0.45, nt + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.52);
    osc.connect(g);
    g.connect(destination);
    osc.start(nt);
    osc.stop(nt + 0.55);
  });
}

/**
 * Schedules a subtle muffled studio footstep tap synced to the character's gait cycle.
 */
export function scheduleFootstepSfx(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  isJog = false,
  volume = 0.055
): void {
  const t = Math.max(ctx.currentTime, startTime);
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBurstBuffer(ctx, 0.06);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(isJog ? 520 : 360, t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(volume * (isJog ? 1.25 : 0.85), t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.052);
  src.connect(lp);
  lp.connect(g);
  g.connect(destination);
  src.start(t);
  src.stop(t + 0.06);
}

/**
 * Schedules a mood-adaptive harmonic ambient chord bed directly into a Web Audio
 * export destination so movies without a custom track still feel rich and emotional.
 */
export function scheduleMovieAmbientScore(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  durationSec: number,
  scenes: Array<{ startSec: number; durationSec: number; mood: SceneMood }>,
  baseVolume: number,
  voiceWindows: Array<{ start: number; end: number }>,
  autoDuck = true
): OscillatorNode[] {
  const nodes: OscillatorNode[] = [];
  const total = Math.max(2, durationSec);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, startTime);
  const fullLevel = Math.max(0.02, Math.min(0.24, baseVolume));
  const duckedLevel = autoDuck ? fullLevel * 0.42 : fullLevel;

  master.gain.linearRampToValueAtTime(fullLevel, startTime + Math.min(1.2, total * 0.12));
  if (autoDuck && voiceWindows.length > 0) {
    const sorted = [...voiceWindows].sort((a, b) => a.start - b.start);
    for (const w of sorted) {
      const s = Math.max(0, Math.min(total - 0.1, w.start));
      const e = Math.max(s + 0.1, Math.min(total, w.end));
      master.gain.setValueAtTime(fullLevel, Math.max(startTime, startTime + s - 0.18));
      master.gain.linearRampToValueAtTime(duckedLevel, startTime + s + 0.1);
      master.gain.setValueAtTime(duckedLevel, Math.max(startTime + s + 0.12, startTime + e - 0.05));
      master.gain.linearRampToValueAtTime(fullLevel, Math.min(startTime + total, startTime + e + 0.28));
    }
  }
  master.gain.setValueAtTime(fullLevel, Math.max(startTime + 0.2, startTime + total - 1.5));
  master.gain.linearRampToValueAtTime(0.0001, startTime + total);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(620, startTime);
  lp.connect(master);
  master.connect(destination);

  const moodChords: Record<SceneMood, number[]> = {
    dramatic: [110.0, 130.81, 164.81, 196.0], // Am7 deep
    thoughtful: [146.83, 174.61, 220.0, 261.63], // Dm7 reflective
    warm: [130.81, 164.81, 196.0, 246.94], // Cmaj7 warm
    excited: [174.61, 220.0, 261.63, 329.63], // Fmaj7 bright
    confident: [130.81, 196.0, 246.94, 293.66], // Cmaj9 poised
  };

  const segments =
    scenes.length > 0
      ? scenes
      : [{ startSec: 0, durationSec: total, mood: 'confident' as SceneMood }];

  for (const seg of segments) {
    const segStart = startTime + Math.max(0, seg.startSec);
    const segDur = Math.max(0.8, Math.min(total - Math.max(0, seg.startSec), seg.durationSec));
    const segEnd = segStart + segDur;
    const freqs = moodChords[seg.mood] || moodChords.confident;

    const segGain = ctx.createGain();
    segGain.gain.setValueAtTime(0.0001, segStart);
    segGain.gain.linearRampToValueAtTime(0.26, segStart + Math.min(0.65, segDur * 0.25));
    segGain.gain.setValueAtTime(0.24, Math.max(segStart + 0.3, segEnd - 0.55));
    segGain.gain.linearRampToValueAtTime(0.0001, segEnd + 0.12);
    segGain.connect(lp);

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = seg.mood === 'dramatic' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, segStart);
      osc.connect(segGain);
      osc.start(segStart);
      osc.stop(segEnd + 0.14);
      nodes.push(osc);
    }
  }

  return nodes;
}

// Shared lazy live AudioContext for instant SFX preview cues without recreating contexts
let liveSfxCtx: AudioContext | null = null;

function getLiveSfxContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!liveSfxCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      liveSfxCtx = new AudioCtx();
    }
    if (liveSfxCtx.state === 'suspended') {
      liveSfxCtx.resume().catch(() => {});
    }
    return liveSfxCtx;
  } catch {
    return null;
  }
}

export function unlockLiveSfxAudio(): AudioContext | null {
  const ctx = getLiveSfxContext();
  if (!ctx) return null;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Emit a zero-gain 1-sample buffer to satisfy strict iframe / Safari audio unlock gates
    const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 0.00001;
    src.connect(g);
    g.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore autoplay restrictions
  }
  return ctx;
}

// Lightweight live procedural ambient pad so Play always produces rich movie sound immediately
// even before the full 44.1kHz WAV soundtrack finishes rendering or if <audio> autoplay is blocked.
let activeLiveBed: {
  gain: GainNode;
  oscs: OscillatorNode[];
} | null = null;

export function startLiveAmbientBed(mood: SceneMood = 'confident', volume = 0.08): void {
  const ctx = getLiveSfxContext();
  if (!ctx) return;
  stopLiveAmbientBed();
  try {
    const chords: Record<SceneMood, number[]> = {
      dramatic: [110.0, 130.81, 164.81, 196.0],
      thoughtful: [146.83, 174.61, 220.0, 261.63],
      warm: [130.81, 164.81, 196.0, 246.94],
      excited: [174.61, 220.0, 261.63, 329.63],
      confident: [130.81, 196.0, 246.94, 293.66],
    };
    const freqs = chords[mood] || chords.confident;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(580, ctx.currentTime);
    const master = ctx.createGain();
    const target = Math.max(0.015, Math.min(0.22, volume));
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.35);
    lp.connect(master);
    master.connect(ctx.destination);
    const oscs: OscillatorNode[] = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      osc.detune.setValueAtTime((idx % 2 === 0 ? -5 : 5), ctx.currentTime);
      osc.connect(lp);
      osc.start();
      return osc;
    });
    activeLiveBed = { gain: master, oscs };
  } catch {
    activeLiveBed = null;
  }
}

export function stopLiveAmbientBed(): void {
  if (!activeLiveBed) return;
  const bed = activeLiveBed;
  activeLiveBed = null;
  try {
    const ctx = getLiveSfxContext();
    const now = ctx ? ctx.currentTime : 0;
    bed.gain.gain.cancelScheduledValues(now);
    bed.gain.gain.setValueAtTime(Math.max(0.0001, bed.gain.gain.value), now);
    bed.gain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
    window.setTimeout(() => {
      bed.oscs.forEach((o) => {
        try {
          o.stop();
          o.disconnect();
        } catch {
          // Already stopped
        }
      });
      try {
        bed.gain.disconnect();
      } catch {
        // Already disconnected
      }
    }, 160);
  } catch {
    // Ignore cleanup errors
  }
}

export function playLiveTransitionSfx(style: TransitionStyle | string = 'seamless_glide', volume = 0.12): void {
  const ctx = getLiveSfxContext();
  if (!ctx) return;
  try {
    scheduleTransitionSfx(ctx, ctx.destination, ctx.currentTime, style, volume);
  } catch {
    // Ignore autoplay restriction silently
  }
}

export function playLiveMoodCueSfx(mood: SceneMood = 'confident', volume = 0.08): void {
  const ctx = getLiveSfxContext();
  if (!ctx) return;
  try {
    scheduleMoodCueSfx(ctx, ctx.destination, ctx.currentTime, mood, volume);
  } catch {
    // Ignore autoplay restriction silently
  }
}

export function playLiveFootstepSfx(isJog = false, volume = 0.045): void {
  const ctx = getLiveSfxContext();
  if (!ctx) return;
  try {
    scheduleFootstepSfx(ctx, ctx.destination, ctx.currentTime, isJog, volume);
  } catch {
    // Ignore autoplay restriction silently
  }
}
