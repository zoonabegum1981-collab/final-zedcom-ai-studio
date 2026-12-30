// 100% Free Client-Side Royalty-Free SFX & Ambient Audio Library Engine
// Every track & sound effect is procedurally synthesized at 44.1 kHz stereo WAV
// inside the browser via OfflineAudioContext — zero copyright claims, zero external URLs.

import { encodeWavStereo } from './musicSynth';

export type AudioLibraryKind = 'ambient' | 'sfx';

export type AudioLibraryCategory =
  | 'nature'
  | 'urban_scifi'
  | 'room_cozy'
  | 'transitions'
  | 'risers'
  | 'impacts'
  | 'ui_foley';

export interface AudioLibraryItem {
  id: string;
  title: string;
  description: string;
  kind: AudioLibraryKind;
  category: AudioLibraryCategory;
  defaultDurationSec: number;
  loopable: boolean;
  tags: string[];
  accentColor: string;
}

export const AUDIO_LIBRARY_CATEGORIES: Array<{
  id: 'all' | AudioLibraryCategory;
  label: string;
}> = [
  { id: 'all', label: 'All Categories' },
  { id: 'nature', label: 'Nature' },
  { id: 'urban_scifi', label: 'City & Sci-Fi' },
  { id: 'room_cozy', label: 'Cozy & Room' },
  { id: 'transitions', label: 'Whooshes & Cuts' },
  { id: 'risers', label: 'Risers & Builds' },
  { id: 'impacts', label: 'Impacts & Hits' },
  { id: 'ui_foley', label: 'UI & Foley' },
];

export const AUDIO_LIBRARY_ITEMS: AudioLibraryItem[] = [
  // Ambient Tracks (loop-ready background beds)
  {
    id: 'amb_monsoon_rain',
    title: 'Monsoon Rain on Roof',
    description: 'Soft stereo rain patter with a gentle distant low rumble for drama and storytelling.',
    kind: 'ambient',
    category: 'nature',
    defaultDurationSec: 20,
    loopable: true,
    tags: ['rain', 'monsoon', 'storm', 'story', 'calm', 'sad', 'emotional'],
    accentColor: '#38BDF8',
  },
  {
    id: 'amb_forest_breeze',
    title: 'Forest Wind & Breeze',
    description: 'Organic sweeping airflow through leaves with slow stereo panning.',
    kind: 'ambient',
    category: 'nature',
    defaultDurationSec: 20,
    loopable: true,
    tags: ['wind', 'forest', 'nature', 'peaceful', 'documentary', 'outdoor'],
    accentColor: '#34D399',
  },
  {
    id: 'amb_ocean_waves',
    title: 'Ocean Waves Shore',
    description: 'Slow rolling surf swells fading cleanly across the stereo field.',
    kind: 'ambient',
    category: 'nature',
    defaultDurationSec: 24,
    loopable: true,
    tags: ['ocean', 'sea', 'beach', 'waves', 'relax', 'travel'],
    accentColor: '#0EA5E9',
  },
  {
    id: 'amb_night_city',
    title: 'Night City Hum',
    description: 'Warm distant traffic bed and subtle urban glow suited for vlog and street reels.',
    kind: 'ambient',
    category: 'urban_scifi',
    defaultDurationSec: 20,
    loopable: true,
    tags: ['city', 'night', 'traffic', 'mumbai', 'urban', 'vlog', 'street'],
    accentColor: '#A78BFA',
  },
  {
    id: 'amb_cosmic_space',
    title: 'Cosmic Deep Space Drone',
    description: 'Evolving ethereal fifth harmonics and deep sub-drift for sci-fi and mystery shorts.',
    kind: 'ambient',
    category: 'urban_scifi',
    defaultDurationSec: 24,
    loopable: true,
    tags: ['space', 'cosmic', 'sci-fi', 'mystery', 'drone', 'dark', 'ai'],
    accentColor: '#818CF8',
  },
  {
    id: 'amb_cyberpunk_hum',
    title: 'Neon Cyberpunk Hum',
    description: 'Pulsing futuristic power-grid drone with crisp high air-vent shimmer.',
    kind: 'ambient',
    category: 'urban_scifi',
    defaultDurationSec: 20,
    loopable: true,
    tags: ['cyberpunk', 'neon', 'tech', 'futuristic', 'sci-fi', 'ai'],
    accentColor: '#F472B6',
  },
  {
    id: 'amb_fireplace',
    title: 'Fireplace Hearth Crackle',
    description: 'Warm low ember rumble dotted with cozy randomized wood snaps.',
    kind: 'ambient',
    category: 'room_cozy',
    defaultDurationSec: 20,
    loopable: true,
    tags: ['fire', 'cozy', 'hearth', 'warm', 'night', 'story'],
    accentColor: '#FB923C',
  },
  {
    id: 'amb_vinyl_crackle',
    title: 'Warm Vinyl Crackle',
    description: 'Soft nostalgic record dust hiss and subtle micro-pops under voiceovers.',
    kind: 'ambient',
    category: 'room_cozy',
    defaultDurationSec: 20,
    loopable: true,
    tags: ['vinyl', 'lofi', 'retro', 'nostalgia', 'podcast', 'chill'],
    accentColor: '#FBBF24',
  },
  {
    id: 'amb_studio_room',
    title: 'Broadcast Studio Room Tone',
    description: 'Ultra-clean subtle warmth that fills silent gaps behind narration smoothly.',
    kind: 'ambient',
    category: 'room_cozy',
    defaultDurationSec: 20,
    loopable: true,
    tags: ['studio', 'room', 'tone', 'news', 'podcast', 'voiceover'],
    accentColor: '#94A3B8',
  },
  {
    id: 'amb_cafe_murmur',
    title: 'Evening Cafe Ambience',
    description: 'Gentle muffled room murmur paired with delicate occasional ceramic cup clinks.',
    kind: 'ambient',
    category: 'room_cozy',
    defaultDurationSec: 24,
    loopable: true,
    tags: ['cafe', 'coffee', 'chai', 'cozy', 'lifestyle', 'talk'],
    accentColor: '#D97706',
  },

  // Sound Effects (short punchy cues)
  {
    id: 'sfx_whip_whoosh',
    title: 'Fast Whip Whoosh',
    description: 'Sharp stereo bandpass air rush crafted for whip pans and fast jump cuts.',
    kind: 'sfx',
    category: 'transitions',
    defaultDurationSec: 0.48,
    loopable: false,
    tags: ['whoosh', 'whip', 'transition', 'cut', 'fast', 'swish'],
    accentColor: '#F87171',
  },
  {
    id: 'sfx_airy_glide',
    title: 'Airy Glide Whoosh',
    description: 'Smooth velvety wind-sweep transition that sits softly beneath spoken hooks.',
    kind: 'sfx',
    category: 'transitions',
    defaultDurationSec: 0.85,
    loopable: false,
    tags: ['whoosh', 'glide', 'smooth', 'transition', 'scene', 'breeze'],
    accentColor: '#60A5FA',
  },
  {
    id: 'sfx_cinematic_whoosh',
    title: 'Deep Cinematic Whoosh',
    description: 'Wide low-end air pass with velvety stereo sweep built for hero title reveals.',
    kind: 'sfx',
    category: 'transitions',
    defaultDurationSec: 1.15,
    loopable: false,
    tags: ['whoosh', 'cinematic', 'deep', 'sweep', 'reveal', 'trailer'],
    accentColor: '#3B82F6',
  },
  {
    id: 'sfx_jet_swoosh',
    title: 'Hyper Jet Swoosh',
    description: 'High-velocity Doppler flyby pass for dramatic whip zooms and fast transitions.',
    kind: 'sfx',
    category: 'transitions',
    defaultDurationSec: 0.72,
    loopable: false,
    tags: ['whoosh', 'swoosh', 'jet', 'doppler', 'fast', 'zoom'],
    accentColor: '#06B6D4',
  },
  {
    id: 'sfx_reverse_riser',
    title: 'Reverse Riser Swell',
    description: 'Rising tension sweep peaking right at the moment a plot twist or reveal hits.',
    kind: 'sfx',
    category: 'risers',
    defaultDurationSec: 2.2,
    loopable: false,
    tags: ['riser', 'tension', 'swell', 'build', 'hook', 'reveal'],
    accentColor: '#C084FC',
  },
  {
    id: 'sfx_bass_riser',
    title: 'Sub Tension Riser',
    description: 'Escalating dark sub-bass pulse and rising filter sweep for dramatic cliffhangers.',
    kind: 'sfx',
    category: 'risers',
    defaultDurationSec: 2.8,
    loopable: false,
    tags: ['riser', 'sub', 'dark', 'cliffhanger', 'suspense', 'build'],
    accentColor: '#A855F7',
  },
  {
    id: 'sfx_choral_riser',
    title: 'Shimmer Horizon Riser',
    description: 'Warm ascending harmonic fifth swell engineered for awe-inspiring 3D reveals.',
    kind: 'sfx',
    category: 'risers',
    defaultDurationSec: 2.5,
    loopable: false,
    tags: ['riser', 'shimmer', 'epic', 'warm', 'reveal', 'magic'],
    accentColor: '#EC4899',
  },
  {
    id: 'sfx_vinyl_rewind',
    title: 'Vinyl Stop Rewind',
    description: 'Playful turntable pitch-drop cue for comedic pauses or flashback cuts.',
    kind: 'sfx',
    category: 'transitions',
    defaultDurationSec: 0.65,
    loopable: false,
    tags: ['vinyl', 'stop', 'scratch', 'comedy', 'meme', 'flashback'],
    accentColor: '#FBBF24',
  },
  {
    id: 'sfx_braam_impact',
    title: 'Cinematic Braam Impact',
    description: 'Deep layered brass-style trailer hit with sub-bass weight for epic openings.',
    kind: 'sfx',
    category: 'impacts',
    defaultDurationSec: 2.6,
    loopable: false,
    tags: ['braam', 'trailer', 'epic', 'boom', 'impact', 'dramatic'],
    accentColor: '#E5484D',
  },
  {
    id: 'sfx_sub_boom',
    title: 'Sub Bass Boom',
    description: 'Tight cinematic low-frequency drop ideal for bold caption punches.',
    kind: 'sfx',
    category: 'impacts',
    defaultDurationSec: 1.5,
    loopable: false,
    tags: ['bass', 'boom', 'drop', 'hit', 'punch', 'reveal'],
    accentColor: '#FB7185',
  },
  {
    id: 'sfx_heartbeat',
    title: 'Heartbeat Double Pulse',
    description: 'Suspenseful muffled thump-thump pulse for thriller and countdown beats.',
    kind: 'sfx',
    category: 'impacts',
    defaultDurationSec: 1.6,
    loopable: false,
    tags: ['heartbeat', 'pulse', 'thriller', 'horror', 'tension', 'suspense'],
    accentColor: '#EF4444',
  },
  {
    id: 'sfx_anvil_hit',
    title: 'Heavy Metallic Impact',
    description: 'Sharp clangy metallic slam with resonant stereo decay for action punctuation.',
    kind: 'sfx',
    category: 'impacts',
    defaultDurationSec: 1.9,
    loopable: false,
    tags: ['impact', 'metal', 'anvil', 'hit', 'action', 'slam'],
    accentColor: '#F97316',
  },
  {
    id: 'sfx_bass_drop_hit',
    title: 'Epic Trailer Drop Hit',
    description: 'Crisp high transient crack slamming straight into a deep 36 Hz sub-drop tail.',
    kind: 'sfx',
    category: 'impacts',
    defaultDurationSec: 2.2,
    loopable: false,
    tags: ['impact', 'drop', 'trailer', 'hit', 'boom', 'epic'],
    accentColor: '#F43F5E',
  },
  {
    id: 'sfx_thunder_roll',
    title: 'Distant Thunder Roll',
    description: 'Organic distant lightning crack melting into a rolling stereo storm tail.',
    kind: 'sfx',
    category: 'impacts',
    defaultDurationSec: 3.4,
    loopable: false,
    tags: ['thunder', 'storm', 'dramatic', 'rain', 'weather', 'boom'],
    accentColor: '#6366F1',
  },
  {
    id: 'sfx_camera_shutter',
    title: 'Camera Shutter Snap',
    description: 'Crisp DSLR click and flash-frame tail for freeze frames and screenshots.',
    kind: 'sfx',
    category: 'ui_foley',
    defaultDurationSec: 0.35,
    loopable: false,
    tags: ['camera', 'shutter', 'photo', 'click', 'freeze', 'snap'],
    accentColor: '#E2E8F0',
  },
  {
    id: 'sfx_ui_pop',
    title: 'Modern UI Pop Chime',
    description: 'Clean warm bubble pop cue for text badges, subscribe buttons, and callouts.',
    kind: 'sfx',
    category: 'ui_foley',
    defaultDurationSec: 0.28,
    loopable: false,
    tags: ['pop', 'ui', 'notification', 'badge', 'subscribe', 'click'],
    accentColor: '#2DD4BF',
  },
  {
    id: 'sfx_sparkle_reveal',
    title: 'Sparkle Reveal Shimmer',
    description: 'Ascending bell-tone harmonic arpeggio for pro tips, magic, and positive reveals.',
    kind: 'sfx',
    category: 'ui_foley',
    defaultDurationSec: 1.4,
    loopable: false,
    tags: ['sparkle', 'magic', 'chime', 'bell', 'reveal', 'tip'],
    accentColor: '#FDE047',
  },
  {
    id: 'sfx_glitch_burst',
    title: 'Glitch Data Burst',
    description: 'Rapid quantized digital micro-stutter for AI news, cyber cuts, and errors.',
    kind: 'sfx',
    category: 'ui_foley',
    defaultDurationSec: 0.45,
    loopable: false,
    tags: ['glitch', 'digital', 'cyber', 'tech', 'data', 'error'],
    accentColor: '#22D3EE',
  },
  {
    id: 'sfx_wood_steps',
    title: 'Wood Floor Footsteps',
    description: 'Natural two-step muffled studio footstep foley for avatar walk-ins.',
    kind: 'sfx',
    category: 'ui_foley',
    defaultDurationSec: 0.9,
    loopable: false,
    tags: ['footsteps', 'walk', 'foley', 'wood', 'step', 'avatar'],
    accentColor: '#A16207',
  },
  {
    id: 'sfx_applause_swell',
    title: 'Soft Applause Swell',
    description: 'Warm filtered crowd cheer wash suited for finale wins and milestones.',
    kind: 'sfx',
    category: 'ui_foley',
    defaultDurationSec: 2.8,
    loopable: false,
    tags: ['applause', 'crowd', 'clap', 'win', 'celebration', 'outro'],
    accentColor: '#4ADE80',
  },
];

// Deterministic PRNG so each rendered track sounds consistent and musical
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function makeNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  color: 'white' | 'pink' | 'brown',
  seed: number,
  stereo = true
): AudioBuffer {
  const channels = stereo ? 2 : 1;
  const len = Math.max(256, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(channels, len, ctx.sampleRate);
  const rand = createSeededRandom(seed);

  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    if (color === 'white') {
      for (let i = 0; i < len; i += 1) {
        data[i] = rand() * 2 - 1;
      }
    } else if (color === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = rand() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = rand() * 2 - 1;
        last = (last + 0.022 * white) / 1.022;
        data[i] = last * 3.1;
      }
    }
  }
  return buffer;
}

function buildLibraryGraph(
  ctx: BaseAudioContext,
  destination: AudioNode,
  id: string,
  durationSec: number
): void {
  const rand = createSeededRandom(
    id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
  );
  const master = ctx.createGain();
  master.connect(destination);

  // Smooth fade-in/out for loopable ambient beds so clips never pop
  const isAmbient = id.startsWith('amb_');
  if (isAmbient) {
    const fadeIn = Math.min(0.9, durationSec * 0.12);
    const fadeOut = Math.min(1.1, durationSec * 0.14);
    master.gain.setValueAtTime(0.0001, 0);
    master.gain.linearRampToValueAtTime(0.85, fadeIn);
    master.gain.setValueAtTime(0.85, Math.max(fadeIn + 0.05, durationSec - fadeOut));
    master.gain.linearRampToValueAtTime(0.0001, durationSec);
  } else {
    master.gain.setValueAtTime(0.92, 0);
  }

  switch (id) {
    case 'amb_monsoon_rain': {
      // Layer 1: crisp roof rain hiss (pink noise, bandpass)
      const rain = ctx.createBufferSource();
      rain.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 101, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, 0);
      bp.Q.setValueAtTime(0.55, 0);
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.58;
      rain.connect(bp);
      bp.connect(rainGain);
      rainGain.connect(master);
      rain.start(0);

      // Layer 2: warm heavy roof rumble (brown noise, lowpass)
      const rumble = ctx.createBufferSource();
      rumble.buffer = makeNoiseBuffer(ctx, durationSec, 'brown', 202, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(260, 0);
      const rGain = ctx.createGain();
      rGain.gain.value = 0.36;
      rumble.connect(lp);
      lp.connect(rGain);
      rGain.connect(master);
      rumble.start(0);

      // Subtle random water droplet ticks
      const drops = Math.floor(durationSec * 3.5);
      for (let i = 0; i < drops; i += 1) {
        const dt = 0.2 + rand() * (durationSec - 0.4);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const pan = ctx.createStereoPanner();
        osc.type = 'sine';
        const f = 1400 + rand() * 1800;
        osc.frequency.setValueAtTime(f, dt);
        osc.frequency.exponentialRampToValueAtTime(f * 0.62, dt + 0.035);
        pan.pan.value = rand() * 1.4 - 0.7;
        g.gain.setValueAtTime(0.0001, dt);
        g.gain.linearRampToValueAtTime(0.035 * (0.5 + rand() * 0.6), dt + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, dt + 0.042);
        osc.connect(g);
        g.connect(pan);
        pan.connect(master);
        osc.start(dt);
        osc.stop(dt + 0.05);
      }
      break;
    }

    case 'amb_forest_breeze': {
      const wind = ctx.createBufferSource();
      wind.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 303, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, 0);
      bp.Q.setValueAtTime(2.2, 0);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.17;
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const wGain = ctx.createGain();
      wGain.gain.value = 0.62;
      wind.connect(bp);
      bp.connect(wGain);
      wGain.connect(master);
      wind.start(0);
      lfo.start(0);

      // High airy leaf shimmer
      const shimmer = ctx.createBufferSource();
      shimmer.buffer = makeNoiseBuffer(ctx, durationSec, 'white', 304, true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3400;
      const sGain = ctx.createGain();
      sGain.gain.value = 0.035;
      shimmer.connect(hp);
      hp.connect(sGain);
      sGain.connect(master);
      shimmer.start(0);
      break;
    }

    case 'amb_ocean_waves': {
      const surf = ctx.createBufferSource();
      surf.buffer = makeNoiseBuffer(ctx, durationSec, 'brown', 404, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(340, 0);

      const waveGain = ctx.createGain();
      waveGain.gain.setValueAtTime(0.18, 0);
      const wavePeriod = 5.4;
      for (let t = 0; t < durationSec; t += wavePeriod) {
        waveGain.gain.linearRampToValueAtTime(0.72, Math.min(durationSec, t + wavePeriod * 0.42));
        waveGain.gain.exponentialRampToValueAtTime(0.16, Math.min(durationSec, t + wavePeriod * 0.96));
        lp.frequency.linearRampToValueAtTime(860, Math.min(durationSec, t + wavePeriod * 0.44));
        lp.frequency.exponentialRampToValueAtTime(240, Math.min(durationSec, t + wavePeriod * 0.96));
      }

      surf.connect(lp);
      lp.connect(waveGain);
      waveGain.connect(master);
      surf.start(0);

      // Gentle foam hiss layered subtly
      const foam = ctx.createBufferSource();
      foam.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 405, true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2100;
      hp.Q.value = 0.8;
      const fGain = ctx.createGain();
      fGain.gain.value = 0.14;
      foam.connect(hp);
      hp.connect(fGain);
      fGain.connect(master);
      foam.start(0);
      break;
    }

    case 'amb_night_city': {
      const traffic = ctx.createBufferSource();
      traffic.buffer = makeNoiseBuffer(ctx, durationSec, 'brown', 505, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const tGain = ctx.createGain();
      tGain.gain.value = 0.44;
      traffic.connect(lp);
      lp.connect(tGain);
      tGain.connect(master);
      traffic.start(0);

      // Subtle passing distant car sweeps
      const passes = Math.max(1, Math.floor(durationSec / 6));
      for (let i = 0; i < passes; i += 1) {
        const start = 0.8 + i * (durationSec / passes);
        const dur = Math.min(4.0, durationSec - start);
        if (dur < 1.2) continue;
        const car = ctx.createBufferSource();
        car.buffer = makeNoiseBuffer(ctx, dur, 'pink', 520 + i, false);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(240, start);
        bp.frequency.exponentialRampToValueAtTime(520, start + dur * 0.5);
        bp.frequency.exponentialRampToValueAtTime(190, start + dur);
        const pan = ctx.createStereoPanner();
        const dir = i % 2 === 0 ? 1 : -1;
        pan.pan.setValueAtTime(-0.85 * dir, start);
        pan.pan.linearRampToValueAtTime(0.85 * dir, start + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.16, start + dur * 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        car.connect(bp);
        bp.connect(g);
        g.connect(pan);
        pan.connect(master);
        car.start(start);
        car.stop(start + dur);
      }

      // Soft electrical hum
      const hum = ctx.createOscillator();
      const humGain = ctx.createGain();
      hum.type = 'sine';
      hum.frequency.value = 60;
      humGain.gain.value = 0.04;
      hum.connect(humGain);
      humGain.connect(master);
      hum.start(0);
      break;
    }

    case 'amb_cosmic_space': {
      const freqs = [55, 82.41, 110, 164.81, 220];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, 0);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.09;
      lfoGain.gain.value = 240;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lp.connect(master);
      lfo.start(0);

      freqs.forEach((f, idx) => {
        for (const det of [-6, 6]) {
          const osc = ctx.createOscillator();
          osc.type = idx < 2 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(f, 0);
          osc.detune.setValueAtTime(det + idx * 1.5, 0);
          const g = ctx.createGain();
          g.gain.value = (idx === 0 ? 0.14 : 0.045) / (det > 0 ? 1 : 1.05);
          const pan = ctx.createStereoPanner();
          pan.pan.value = det > 0 ? 0.45 : -0.45;
          osc.connect(g);
          g.connect(pan);
          pan.connect(lp);
          osc.start(0);
        }
      });

      const dust = ctx.createBufferSource();
      dust.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 606, true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2600;
      hp.Q.value = 3;
      const dGain = ctx.createGain();
      dGain.gain.value = 0.028;
      dust.connect(hp);
      hp.connect(dGain);
      dGain.connect(master);
      dust.start(0);
      break;
    }

    case 'amb_cyberpunk_hum': {
      const sub = ctx.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.value = 51.91;
      const subLp = ctx.createBiquadFilter();
      subLp.type = 'lowpass';
      subLp.frequency.setValueAtTime(190, 0);
      const pulseLfo = ctx.createOscillator();
      const pulseGain = ctx.createGain();
      pulseLfo.type = 'triangle';
      pulseLfo.frequency.value = 0.9;
      pulseGain.gain.value = 75;
      pulseLfo.connect(pulseGain);
      pulseGain.connect(subLp.frequency);
      const sGain = ctx.createGain();
      sGain.gain.value = 0.22;
      sub.connect(subLp);
      subLp.connect(sGain);
      sGain.connect(master);
      sub.start(0);
      pulseLfo.start(0);

      // High neon transformer hum + gentle air vent
      [155.56, 311.13].forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = i === 0 ? 0.032 : 0.015;
        osc.connect(g);
        g.connect(master);
        osc.start(0);
      });

      const vent = ctx.createBufferSource();
      vent.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 707, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 980;
      bp.Q.value = 1.4;
      const vGain = ctx.createGain();
      vGain.gain.value = 0.11;
      vent.connect(bp);
      bp.connect(vGain);
      vGain.connect(master);
      vent.start(0);
      break;
    }

    case 'amb_fireplace': {
      const rumble = ctx.createBufferSource();
      rumble.buffer = makeNoiseBuffer(ctx, durationSec, 'brown', 808, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 185;
      const rGain = ctx.createGain();
      rGain.gain.value = 0.42;
      rumble.connect(lp);
      lp.connect(rGain);
      rGain.connect(master);
      rumble.start(0);

      // Cozy wood crackle snaps
      const snapBuf = makeNoiseBuffer(ctx, 0.04, 'white', 809, false);
      const snaps = Math.floor(durationSec * 4.2);
      for (let i = 0; i < snaps; i += 1) {
        const t = 0.15 + rand() * (durationSec - 0.3);
        const src = ctx.createBufferSource();
        src.buffer = snapBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + rand() * 3400;
        bp.Q.value = 3.2;
        const g = ctx.createGain();
        const amp = 0.08 + rand() * 0.18;
        g.gain.setValueAtTime(amp, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.015 + rand() * 0.02);
        const pan = ctx.createStereoPanner();
        pan.pan.value = rand() * 1.2 - 0.6;
        src.connect(bp);
        bp.connect(g);
        g.connect(pan);
        pan.connect(master);
        src.start(t);
        src.stop(t + 0.04);
      }
      break;
    }

    case 'amb_vinyl_crackle': {
      const hiss = ctx.createBufferSource();
      hiss.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 909, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 0.7;
      const hGain = ctx.createGain();
      hGain.gain.value = 0.12;
      hiss.connect(bp);
      bp.connect(hGain);
      hGain.connect(master);
      hiss.start(0);

      const popBuf = makeNoiseBuffer(ctx, 0.016, 'white', 910, false);
      const pops = Math.floor(durationSec * 5);
      for (let i = 0; i < pops; i += 1) {
        const t = 0.05 + rand() * (durationSec - 0.12);
        const src = ctx.createBufferSource();
        src.buffer = popBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2600 + rand() * 2500;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.06 + rand() * 0.12, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
        const pan = ctx.createStereoPanner();
        pan.pan.value = rand() * 1.1 - 0.55;
        src.connect(hp);
        hp.connect(g);
        g.connect(pan);
        pan.connect(master);
        src.start(t);
        src.stop(t + 0.016);
      }
      break;
    }

    case 'amb_studio_room': {
      const floor = ctx.createBufferSource();
      floor.buffer = makeNoiseBuffer(ctx, durationSec, 'brown', 1010, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      const g = ctx.createGain();
      g.gain.value = 0.24;
      floor.connect(lp);
      lp.connect(g);
      g.connect(master);
      floor.start(0);

      const air = ctx.createBufferSource();
      air.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 1011, true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1100;
      const ag = ctx.createGain();
      ag.gain.value = 0.032;
      air.connect(hp);
      hp.connect(ag);
      ag.connect(master);
      air.start(0);
      break;
    }

    case 'amb_cafe_murmur': {
      const murmur = ctx.createBufferSource();
      murmur.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 1111, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 540;
      bp.Q.value = 0.9;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.45;
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      const mGain = ctx.createGain();
      mGain.gain.value = 0.34;
      murmur.connect(bp);
      bp.connect(mGain);
      mGain.connect(master);
      murmur.start(0);
      lfo.start(0);

      // Gentle occasional ceramic cup clinks
      const clinks = Math.max(2, Math.floor(durationSec / 4.2));
      for (let i = 0; i < clinks; i += 1) {
        const t = 1.1 + i * (durationSec / clinks) + (rand() - 0.5) * 1.1;
        if (t <= 0.2 || t >= durationSec - 0.3) continue;
        const pan = ctx.createStereoPanner();
        pan.pan.value = rand() * 1.3 - 0.65;
        pan.connect(master);
        [2400 + rand() * 700, 3900 + rand() * 800].forEach((freq, fi) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(fi === 0 ? 0.04 : 0.025, t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
          osc.connect(g);
          g.connect(pan);
          osc.start(t);
          osc.stop(t + 0.14);
        });
      }
      break;
    }

    // --- SOUND EFFECTS ---
    case 'sfx_whip_whoosh': {
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer(ctx, durationSec, 'white', 2001, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, 0);
      bp.frequency.exponentialRampToValueAtTime(2600, durationSec * 0.42);
      bp.frequency.exponentialRampToValueAtTime(280, durationSec);
      bp.Q.value = 1.9;
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(-0.85, 0);
      pan.pan.linearRampToValueAtTime(0.85, durationSec);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.75, durationSec * 0.34);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      src.connect(bp);
      bp.connect(g);
      g.connect(pan);
      pan.connect(master);
      src.start(0);
      break;
    }

    case 'sfx_airy_glide': {
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 2002, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(360, 0);
      lp.frequency.exponentialRampToValueAtTime(1450, durationSec * 0.4);
      lp.frequency.exponentialRampToValueAtTime(240, durationSec);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.65, durationSec * 0.32);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      src.connect(lp);
      lp.connect(g);
      g.connect(master);
      src.start(0);
      break;
    }

    case 'sfx_cinematic_whoosh': {
      // Deep wide stereo air sweep + subtle low-mid sub body
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 2041, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(160, 0);
      bp.frequency.exponentialRampToValueAtTime(1400, durationSec * 0.44);
      bp.frequency.exponentialRampToValueAtTime(140, durationSec);
      bp.Q.value = 1.35;
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(-0.78, 0);
      pan.pan.linearRampToValueAtTime(0.78, durationSec);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.exponentialRampToValueAtTime(0.85, durationSec * 0.36);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      src.connect(bp);
      bp.connect(g);
      g.connect(pan);
      pan.connect(master);
      src.start(0);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(72, 0);
      sub.frequency.exponentialRampToValueAtTime(145, durationSec * 0.42);
      sub.frequency.exponentialRampToValueAtTime(48, durationSec);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, 0);
      sg.gain.linearRampToValueAtTime(0.32, durationSec * 0.38);
      sg.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      sub.connect(sg);
      sg.connect(master);
      sub.start(0);
      break;
    }

    case 'sfx_jet_swoosh': {
      // High-velocity Doppler swoosh (fast pitch fall right past center)
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer(ctx, durationSec, 'white', 2042, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(4200, 0);
      bp.frequency.exponentialRampToValueAtTime(1850, durationSec * 0.42);
      bp.frequency.exponentialRampToValueAtTime(240, durationSec);
      bp.Q.value = 2.6;
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(0.92, 0);
      pan.pan.linearRampToValueAtTime(-0.92, durationSec);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.exponentialRampToValueAtTime(0.72, durationSec * 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      src.connect(bp);
      bp.connect(g);
      g.connect(pan);
      pan.connect(master);
      src.start(0);
      break;
    }

    case 'sfx_reverse_riser': {
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 2003, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(220, 0);
      bp.frequency.exponentialRampToValueAtTime(4200, durationSec * 0.96);
      bp.Q.value = 2.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.exponentialRampToValueAtTime(0.75, durationSec * 0.93);
      g.gain.linearRampToValueAtTime(0.0001, durationSec);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(0);

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92, 0);
      osc.frequency.exponentialRampToValueAtTime(520, durationSec * 0.95);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, 0);
      og.gain.exponentialRampToValueAtTime(0.18, durationSec * 0.92);
      og.gain.linearRampToValueAtTime(0.0001, durationSec);
      const olp = ctx.createBiquadFilter();
      olp.type = 'lowpass';
      olp.frequency.setValueAtTime(400, 0);
      olp.frequency.exponentialRampToValueAtTime(2800, durationSec * 0.95);
      osc.connect(olp);
      olp.connect(og);
      og.connect(master);
      osc.start(0);
      break;
    }

    case 'sfx_bass_riser': {
      // Escalating dark sub-bass tension swell with gentle rhythmic tremolo
      const sub = ctx.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(46, 0);
      sub.frequency.exponentialRampToValueAtTime(165, durationSec * 0.95);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(130, 0);
      lp.frequency.exponentialRampToValueAtTime(1180, durationSec * 0.94);
      lp.Q.value = 3.2;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(2.5, 0);
      lfo.frequency.exponentialRampToValueAtTime(12.0, durationSec * 0.94);
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.18;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.exponentialRampToValueAtTime(0.55, durationSec * 0.92);
      g.gain.linearRampToValueAtTime(0.0001, durationSec);

      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      sub.connect(lp);
      lp.connect(g);
      g.connect(master);
      sub.start(0);
      lfo.start(0);

      const air = ctx.createBufferSource();
      air.buffer = makeNoiseBuffer(ctx, durationSec, 'brown', 2043, true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(140, 0);
      hp.frequency.exponentialRampToValueAtTime(1900, durationSec * 0.94);
      const ag = ctx.createGain();
      ag.gain.setValueAtTime(0.0001, 0);
      ag.gain.exponentialRampToValueAtTime(0.38, durationSec * 0.93);
      ag.gain.linearRampToValueAtTime(0.0001, durationSec);
      air.connect(hp);
      hp.connect(ag);
      ag.connect(master);
      air.start(0);
      break;
    }

    case 'sfx_choral_riser': {
      // Ascending ethereal fifth chord swell
      const chord = [196, 293.66, 392, 587.33];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, 0);
      lp.frequency.exponentialRampToValueAtTime(3600, durationSec * 0.92);
      lp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.exponentialRampToValueAtTime(0.62, durationSec * 0.9);
      g.gain.linearRampToValueAtTime(0.0001, durationSec);
      lp.connect(g);
      g.connect(master);

      chord.forEach((f, idx) => {
        for (const det of [-8, 8]) {
          const osc = ctx.createOscillator();
          osc.type = idx === 0 ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(f * 0.78, 0);
          osc.frequency.exponentialRampToValueAtTime(f * 1.12, durationSec * 0.95);
          osc.detune.value = det;
          const og = ctx.createGain();
          og.gain.value = idx === 0 ? 0.14 : 0.06;
          const pan = ctx.createStereoPanner();
          pan.pan.value = det > 0 ? 0.55 : -0.55;
          osc.connect(og);
          og.connect(pan);
          pan.connect(lp);
          osc.start(0);
        }
      });
      break;
    }

    case 'sfx_vinyl_rewind': {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, 0);
      osc.frequency.exponentialRampToValueAtTime(48, durationSec * 0.92);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, 0);
      lp.frequency.exponentialRampToValueAtTime(220, durationSec * 0.92);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28, 0);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      osc.connect(lp);
      lp.connect(g);
      g.connect(master);
      osc.start(0);

      const scratch = ctx.createBufferSource();
      scratch.buffer = makeNoiseBuffer(ctx, durationSec, 'white', 2004, false);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, 0);
      bp.frequency.exponentialRampToValueAtTime(360, durationSec);
      bp.Q.value = 3.5;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.18, 0);
      sg.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      scratch.connect(bp);
      bp.connect(sg);
      sg.connect(master);
      scratch.start(0);
      break;
    }

    case 'sfx_braam_impact': {
      const freqs = [55, 55.4, 110, 164.81];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, 0);
      lp.frequency.exponentialRampToValueAtTime(240, durationSec);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.75, 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      lp.connect(g);
      g.connect(master);

      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'sine' : 'sawtooth';
        osc.frequency.setValueAtTime(f, 0);
        osc.frequency.exponentialRampToValueAtTime(f * 0.94, durationSec);
        const og = ctx.createGain();
        og.gain.value = i === 0 ? 0.52 : 0.16;
        osc.connect(og);
        og.connect(lp);
        osc.start(0);
      });

      const hit = ctx.createBufferSource();
      hit.buffer = makeNoiseBuffer(ctx, 0.25, 'brown', 2005, true);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.45, 0);
      hg.gain.exponentialRampToValueAtTime(0.0001, 0.25);
      hit.connect(hg);
      hg.connect(master);
      hit.start(0);
      break;
    }

    case 'sfx_sub_boom': {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, 0);
      osc.frequency.exponentialRampToValueAtTime(34, durationSec * 0.85);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.92, 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      osc.connect(g);
      g.connect(master);
      osc.start(0);

      const thump = ctx.createBufferSource();
      thump.buffer = makeNoiseBuffer(ctx, 0.12, 'pink', 2006, false);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.32, 0);
      tg.gain.exponentialRampToValueAtTime(0.0001, 0.12);
      thump.connect(lp);
      lp.connect(tg);
      tg.connect(master);
      thump.start(0);
      break;
    }

    case 'sfx_heartbeat': {
      [0.02, 0.29].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 78 : 66, offset);
        osc.frequency.exponentialRampToValueAtTime(32, offset + 0.19);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, offset);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.85 : 0.62, offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, offset + 0.24);
        osc.connect(g);
        g.connect(master);
        osc.start(offset);
        osc.stop(offset + 0.26);
      });
      break;
    }

    case 'sfx_anvil_hit': {
      // Heavy metallic trailer impact (inharmonic FM-ish partials + sub punch)
      const ratios = [220, 341, 587, 934, 1420];
      ratios.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(f * 1.03, 0);
        osc.frequency.exponentialRampToValueAtTime(f, 0.08);
        const og = ctx.createGain();
        og.gain.setValueAtTime(i === 0 ? 0.24 : 0.14 / (i * 0.7), 0);
        og.gain.exponentialRampToValueAtTime(0.0001, durationSec * (0.55 + (4 - i) * 0.08));
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f * 1.2;
        bp.Q.value = 1.6;
        osc.connect(bp);
        bp.connect(og);
        og.connect(master);
        osc.start(0);
      });
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, 0);
      sub.frequency.exponentialRampToValueAtTime(40, 0.45);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.85, 0);
      sg.gain.exponentialRampToValueAtTime(0.0001, 0.72);
      sub.connect(sg);
      sg.connect(master);
      sub.start(0);
      const clang = ctx.createBufferSource();
      clang.buffer = makeNoiseBuffer(ctx, 0.16, 'white', 2044, true);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.42, 0);
      cg.gain.exponentialRampToValueAtTime(0.0001, 0.15);
      clang.connect(cg);
      cg.connect(master);
      clang.start(0);
      break;
    }

    case 'sfx_bass_drop_hit': {
      // Crisp transient crack -> monumental 36 Hz sub-drop
      const crack = ctx.createBufferSource();
      crack.buffer = makeNoiseBuffer(ctx, 0.09, 'white', 2045, true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 950;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.56, 0);
      cg.gain.exponentialRampToValueAtTime(0.0001, 0.085);
      crack.connect(hp);
      hp.connect(cg);
      cg.connect(master);
      crack.start(0);

      const drop = ctx.createOscillator();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(170, 0);
      drop.frequency.exponentialRampToValueAtTime(36, durationSec * 0.72);
      const dg = ctx.createGain();
      dg.gain.setValueAtTime(0.0001, 0);
      dg.gain.linearRampToValueAtTime(0.95, 0.012);
      dg.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      drop.connect(dg);
      dg.connect(master);
      drop.start(0);

      const grit = ctx.createOscillator();
      grit.type = 'sawtooth';
      grit.frequency.setValueAtTime(85, 0);
      grit.frequency.exponentialRampToValueAtTime(36, durationSec * 0.65);
      const glp = ctx.createBiquadFilter();
      glp.type = 'lowpass';
      glp.frequency.setValueAtTime(640, 0);
      glp.frequency.exponentialRampToValueAtTime(120, durationSec * 0.65);
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.24, 0);
      gg.gain.exponentialRampToValueAtTime(0.0001, durationSec * 0.68);
      grit.connect(glp);
      glp.connect(gg);
      gg.connect(master);
      grit.start(0);
      break;
    }

    case 'sfx_thunder_roll': {
      const rumble = ctx.createBufferSource();
      rumble.buffer = makeNoiseBuffer(ctx, durationSec, 'brown', 2008, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, 0);
      lp.frequency.exponentialRampToValueAtTime(110, durationSec);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.85, 0.09);
      g.gain.setValueAtTime(0.55, 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      rumble.connect(lp);
      lp.connect(g);
      g.connect(master);
      rumble.start(0);

      const crack = ctx.createBufferSource();
      crack.buffer = makeNoiseBuffer(ctx, 0.35, 'white', 2009, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1200, 0);
      bp.frequency.exponentialRampToValueAtTime(240, 0.32);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.32, 0);
      cg.gain.exponentialRampToValueAtTime(0.0001, 0.32);
      crack.connect(bp);
      bp.connect(cg);
      cg.connect(master);
      crack.start(0);
      break;
    }

    case 'sfx_camera_shutter': {
      [0, 0.055].forEach((offset, idx) => {
        const click = ctx.createBufferSource();
        click.buffer = makeNoiseBuffer(ctx, 0.05, 'white', 2010 + idx, false);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = idx === 0 ? 3200 : 1850;
        bp.Q.value = 1.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(idx === 0 ? 0.55 : 0.38, offset);
        g.gain.exponentialRampToValueAtTime(0.0001, offset + 0.045);
        click.connect(bp);
        bp.connect(g);
        g.connect(master);
        click.start(offset);
        click.stop(offset + 0.05);
      });
      break;
    }

    case 'sfx_ui_pop': {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, 0);
      osc.frequency.exponentialRampToValueAtTime(860, 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.55, 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, 0.22));
      osc.connect(g);
      g.connect(master);
      osc.start(0);
      break;
    }

    case 'sfx_sparkle_reveal': {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((f, idx) => {
        const t = idx * 0.075;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        const pan = ctx.createStereoPanner();
        pan.pan.value = -0.45 + idx * 0.22;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.24, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, t + 0.85));
        osc.connect(g);
        g.connect(pan);
        pan.connect(master);
        osc.start(t);
        osc.stop(Math.min(durationSec, t + 0.9));
      });
      break;
    }

    case 'sfx_glitch_burst': {
      const steps = 6;
      const stepDur = durationSec / steps;
      for (let i = 0; i < steps; i += 1) {
        const t = i * stepDur;
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'square' : 'sawtooth';
        osc.frequency.setValueAtTime(180 + rand() * 2100, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22 * (1 - i / (steps + 1)), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 0.82);
        const pan = ctx.createStereoPanner();
        pan.pan.value = rand() * 1.4 - 0.7;
        osc.connect(g);
        g.connect(pan);
        pan.connect(master);
        osc.start(t);
        osc.stop(t + stepDur * 0.85);
      }
      break;
    }

    case 'sfx_wood_steps': {
      [0.05, 0.44].forEach((offset, idx) => {
        const noise = ctx.createBufferSource();
        noise.buffer = makeNoiseBuffer(ctx, 0.08, 'brown', 2020 + idx, false);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = idx === 0 ? 290 : 340;
        bp.Q.value = 2.0;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, offset);
        g.gain.linearRampToValueAtTime(0.75, offset + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, offset + 0.075);
        noise.connect(bp);
        bp.connect(g);
        g.connect(master);
        noise.start(offset);
        noise.stop(offset + 0.08);
      });
      break;
    }

    case 'sfx_applause_swell': {
      const crowd = ctx.createBufferSource();
      crowd.buffer = makeNoiseBuffer(ctx, durationSec, 'pink', 2030, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450;
      bp.Q.value = 0.75;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.45, durationSec * 0.25);
      g.gain.setValueAtTime(0.42, durationSec * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      crowd.connect(bp);
      bp.connect(g);
      g.connect(master);
      crowd.start(0);

      // Subtle random clap accents across stereo field
      const clapBuf = makeNoiseBuffer(ctx, 0.04, 'white', 2031, false);
      for (let i = 0; i < 42; i += 1) {
        const t = 0.12 + rand() * (durationSec - 0.35);
        const src = ctx.createBufferSource();
        src.buffer = clapBuf;
        const cbp = ctx.createBiquadFilter();
        cbp.type = 'bandpass';
        cbp.frequency.value = 1100 + rand() * 1400;
        cbp.Q.value = 1.6;
        const cg = ctx.createGain();
        const env = Math.sin((t / durationSec) * Math.PI);
        cg.gain.setValueAtTime(0.16 * env, t);
        cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
        const pan = ctx.createStereoPanner();
        pan.pan.value = rand() * 1.6 - 0.8;
        src.connect(cbp);
        cbp.connect(cg);
        cg.connect(pan);
        pan.connect(master);
        src.start(t);
        src.stop(t + 0.04);
      }
      break;
    }

    default: {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 440;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.25, 0);
      g.gain.exponentialRampToValueAtTime(0.0001, durationSec);
      osc.connect(g);
      g.connect(master);
      osc.start(0);
    }
  }
}

export async function renderLibraryAudioWav(
  itemId: string,
  durationOverrideSec?: number
): Promise<{ blob: Blob; url: string; durationSec: number; item: AudioLibraryItem }> {
  const item = AUDIO_LIBRARY_ITEMS.find((entry) => entry.id === itemId);
  if (!item) {
    throw new Error(`Audio library item "${itemId}" not found.`);
  }
  const durationSec = item.kind === 'ambient'
    ? Math.max(8, Math.min(60, Math.round(durationOverrideSec || item.defaultDurationSec)))
    : item.defaultDurationSec;
  const sampleRate = 44100;
  const frames = Math.max(256, Math.ceil(sampleRate * durationSec));
  const offline = new OfflineAudioContext(2, frames, sampleRate);

  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-14, 0);
  comp.knee.setValueAtTime(16, 0);
  comp.ratio.setValueAtTime(3, 0);
  comp.attack.setValueAtTime(0.01, 0);
  comp.release.setValueAtTime(0.18, 0);
  comp.connect(offline.destination);

  buildLibraryGraph(offline, comp, item.id, durationSec);
  const rendered = await offline.startRendering();
  const blob = encodeWavStereo(rendered);
  const url = URL.createObjectURL(blob);
  return { blob, url, durationSec, item };
}

// Live preview player using a single Audio element backed by synthesized stereo WAV
let activePreviewAudio: HTMLAudioElement | null = null;
let activePreviewUrl: string | null = null;
let activePreviewToken = 0;

export function stopLibraryPreview(): void {
  activePreviewToken += 1;
  if (activePreviewAudio) {
    try {
      activePreviewAudio.pause();
      activePreviewAudio.src = '';
    } catch {
      // Ignore cleanup errors
    }
    activePreviewAudio = null;
  }
  if (activePreviewUrl) {
    URL.revokeObjectURL(activePreviewUrl);
    activePreviewUrl = null;
  }
}

export async function previewLibraryItem(
  itemId: string,
  options: {
    volume?: number;
    durationSec?: number;
    onEnded?: () => void;
  } = {}
): Promise<void> {
  stopLibraryPreview();
  const token = activePreviewToken;
  const item = AUDIO_LIBRARY_ITEMS.find((entry) => entry.id === itemId);
  if (!item) return;

  // Render a snappy preview length for ambient beds so clicking Play feels instant
  const previewDur = item.kind === 'ambient' ? Math.min(10, options.durationSec || 10) : item.defaultDurationSec;
  const result = await renderLibraryAudioWav(itemId, previewDur);
  if (token !== activePreviewToken) {
    URL.revokeObjectURL(result.url);
    return;
  }
  const audio = new Audio(result.url);
  audio.volume = Math.max(0, Math.min(1, options.volume ?? 0.8));
  audio.loop = item.kind === 'ambient';
  audio.onended = () => {
    if (activePreviewAudio === audio) {
      stopLibraryPreview();
      options.onEnded?.();
    }
  };
  activePreviewAudio = audio;
  activePreviewUrl = result.url;
  await audio.play();
}

export function setLibraryPreviewVolume(volume: number): void {
  if (activePreviewAudio) {
    activePreviewAudio.volume = Math.max(0, Math.min(1, volume));
  }
}

// =========================================================================
// Cinematic Soundboard: Zero-latency polyphonic triggering, exact scheduling
// into 3D reel exports, one-click cinematic combos & mixed WAV stem export
// =========================================================================

export interface CinematicSfxCombo {
  id: string;
  label: string;
  description: string;
  cues: Array<{ sfxId: string; offsetSec: number; volume: number }>;
}

export const CINEMATIC_SFX_COMBOS: CinematicSfxCombo[] = [
  {
    id: 'combo_trailer_open',
    label: 'Trailer Opener',
    description: 'Tension riser straight into a massive Braam impact.',
    cues: [
      { sfxId: 'sfx_reverse_riser', offsetSec: 0, volume: 0.72 },
      { sfxId: 'sfx_braam_impact', offsetSec: 2.05, volume: 0.85 },
      { sfxId: 'sfx_sub_boom', offsetSec: 2.05, volume: 0.65 },
    ],
  },
  {
    id: 'combo_plot_twist',
    label: 'Plot Twist Reveal',
    description: 'Heartbeat suspense pulse, dark sub riser & drop slam.',
    cues: [
      { sfxId: 'sfx_heartbeat', offsetSec: 0, volume: 0.78 },
      { sfxId: 'sfx_bass_riser', offsetSec: 1.0, volume: 0.74 },
      { sfxId: 'sfx_bass_drop_hit', offsetSec: 3.65, volume: 0.88 },
    ],
  },
  {
    id: 'combo_scene_whoosh',
    label: 'Whip Scene Cut',
    description: 'Fast whip whoosh paired with a subtle sparkle chime.',
    cues: [
      { sfxId: 'sfx_whip_whoosh', offsetSec: 0, volume: 0.8 },
      { sfxId: 'sfx_sparkle_reveal', offsetSec: 0.25, volume: 0.55 },
    ],
  },
  {
    id: 'combo_hero_entry',
    label: 'Hero Entrance',
    description: 'Horizon shimmer riser culminating in heavy metallic impact.',
    cues: [
      { sfxId: 'sfx_choral_riser', offsetSec: 0, volume: 0.7 },
      { sfxId: 'sfx_cinematic_whoosh', offsetSec: 1.85, volume: 0.75 },
      { sfxId: 'sfx_anvil_hit', offsetSec: 2.35, volume: 0.82 },
    ],
  },
];

// Cache rendered AudioBuffers for instant zero-latency polyphonic playback & export mixing
const sfxBufferCache = new Map<string, AudioBuffer>();
let soundboardCtx: AudioContext | null = null;
const activeSoundboardSources = new Set<AudioBufferSourceNode>();

function getSoundboardAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!soundboardCtx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      soundboardCtx = new AudioCtor();
    }
    if (soundboardCtx.state === 'suspended') {
      soundboardCtx.resume().catch(() => {});
    }
    return soundboardCtx;
  } catch {
    return null;
  }
}

export async function renderLibraryAudioBuffer(
  itemId: string,
  durationOverrideSec?: number
): Promise<AudioBuffer> {
  const item = AUDIO_LIBRARY_ITEMS.find((entry) => entry.id === itemId);
  if (!item) {
    throw new Error(`Audio library item "${itemId}" not found.`);
  }
  const durationSec =
    item.kind === 'ambient'
      ? Math.max(8, Math.min(60, Math.round(durationOverrideSec || item.defaultDurationSec)))
      : item.defaultDurationSec;
  const cacheKey = `${itemId}:${durationSec.toFixed(2)}`;
  const cached = sfxBufferCache.get(cacheKey);
  if (cached) return cached;

  const sampleRate = 44100;
  const frames = Math.max(256, Math.ceil(sampleRate * durationSec));
  const offline = new OfflineAudioContext(2, frames, sampleRate);
  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-14, 0);
  comp.knee.setValueAtTime(16, 0);
  comp.ratio.setValueAtTime(3, 0);
  comp.attack.setValueAtTime(0.01, 0);
  comp.release.setValueAtTime(0.18, 0);
  comp.connect(offline.destination);
  buildLibraryGraph(offline, comp, item.id, durationSec);
  const rendered = await offline.startRendering();
  if (item.kind === 'sfx') {
    sfxBufferCache.set(cacheKey, rendered);
  }
  return rendered;
}

export interface SfxEnvelope {
  fadeInSec?: number;
  fadeOutSec?: number;
}

function applyGainEnvelope(
  gain: GainNode,
  startAtSec: number,
  durationSec: number,
  targetVolume: number,
  envelope?: SfxEnvelope
): void {
  const vol = Math.max(0.0001, Math.min(1.2, targetVolume));
  const safeDur = Math.max(0.05, durationSec);
  const rawIn = Math.max(0, envelope?.fadeInSec ?? 0);
  const rawOut = Math.max(0, envelope?.fadeOutSec ?? 0);
  // Clamp combined fades so they never overlap past buffer length
  const scale = rawIn + rawOut > safeDur * 0.96 ? (safeDur * 0.96) / Math.max(0.001, rawIn + rawOut) : 1;
  const fadeIn = rawIn * scale;
  const fadeOut = rawOut * scale;

  const t0 = Math.max(0, startAtSec);
  const tEnd = t0 + safeDur;

  if (fadeIn > 0.005) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + fadeIn);
  } else {
    gain.gain.setValueAtTime(vol, t0);
  }

  if (fadeOut > 0.005) {
    const fadeStart = Math.max(t0 + fadeIn, tEnd - fadeOut);
    gain.gain.setValueAtTime(vol, fadeStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);
  }
}

export async function triggerLiveSoundboardSfx(
  itemId: string,
  volume = 0.85,
  onEnded?: () => void,
  envelope?: SfxEnvelope
): Promise<void> {
  const ctx = getSoundboardAudioContext();
  if (!ctx) return;
  try {
    const buffer = await renderLibraryAudioBuffer(itemId);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    applyGainEnvelope(gain, ctx.currentTime, buffer.duration, volume, envelope);
    src.connect(gain);
    gain.connect(ctx.destination);
    activeSoundboardSources.add(src);
    src.onended = () => {
      activeSoundboardSources.delete(src);
      onEnded?.();
    };
    src.start(ctx.currentTime);
  } catch {
    onEnded?.();
  }
}

export function stopAllSoundboardSfx(): void {
  activeSoundboardSources.forEach((src) => {
    try {
      src.stop();
      src.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
  });
  activeSoundboardSources.clear();
}

export async function scheduleLibrarySfxOnContext(
  ctx: BaseAudioContext,
  destination: AudioNode,
  itemId: string,
  startAtSec: number,
  volume = 0.8,
  envelope?: SfxEnvelope
): Promise<AudioBufferSourceNode | null> {
  try {
    const buffer = await renderLibraryAudioBuffer(itemId);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    applyGainEnvelope(gain, startAtSec, buffer.duration, volume, envelope);
    src.connect(gain);
    gain.connect(destination);
    src.start(Math.max(0, startAtSec));
    return src;
  } catch {
    return null;
  }
}

export async function renderSfxCueMixWav(
  cues: Array<{ sfxId: string; timeSec: number; volume: number }>,
  totalDurationSec: number
): Promise<{ blob: Blob; url: string; durationSec: number }> {
  const sampleRate = 44100;
  const maxCueEnd = cues.reduce((max, c) => {
    const item = AUDIO_LIBRARY_ITEMS.find((entry) => entry.id === c.sfxId);
    const dur = item ? item.defaultDurationSec : 1;
    return Math.max(max, Math.max(0, c.timeSec) + dur);
  }, 1);
  const durationSec = Math.max(2, Math.min(180, Math.max(totalDurationSec, maxCueEnd + 0.15)));
  const frames = Math.max(256, Math.ceil(sampleRate * durationSec));
  const offline = new OfflineAudioContext(2, frames, sampleRate);

  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-12, 0);
  comp.knee.setValueAtTime(14, 0);
  comp.ratio.setValueAtTime(3.2, 0);
  comp.attack.setValueAtTime(0.008, 0);
  comp.release.setValueAtTime(0.16, 0);
  comp.connect(offline.destination);

  for (const cue of cues) {
    await scheduleLibrarySfxOnContext(offline, comp, cue.sfxId, cue.timeSec, cue.volume);
  }
  const rendered = await offline.startRendering();
  const blob = encodeWavStereo(rendered);
  const url = URL.createObjectURL(blob);
  return { blob, url, durationSec };
}

