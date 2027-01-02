import type { StagePresetId } from '../types/studio';

export interface StoryLocationMeta {
  id: StagePresetId;
  label: string;
  imageUrl: string;
  bgHex: string;
  floorHex: string;
  fogHex: string;
  keyColor: string;
  rimColor: string;
  fillColor: string;
  particleColor: string;
  isLight: boolean;
  keywords: RegExp;
  genreDefaults?: string[];
}

/**
 * Photorealistic cinema-volume story location sets bundled locally under /backgrounds/*.jpg
 * (served zero-CORS with matching 3D lighting, fog, rim separation & drifting atmospheric particles).
 */
export const STORY_LOCATIONS: StoryLocationMeta[] = [
  {
    id: 'haunted_jungle',
    label: 'Haunted Jungle',
    imageUrl: '/backgrounds/haunted_jungle.jpg',
    bgHex: '#07110D',
    floorHex: '#0D1712',
    fogHex: '#0D1D17',
    keyColor: '#BFD7D1',
    rimColor: '#5EEAD4',
    fillColor: '#4B6B60',
    particleColor: '#A7F3D0',
    isLight: false,
    keywords:
      /(jungle|forest|woods|banyan|swamp|tree|trees|wilderness|dark forest|rainforest|camping|जंगल|वन|पेड़|جنگل)/i,
  },
  {
    id: 'haunted_house',
    label: 'Haunted House',
    imageUrl: '/backgrounds/haunted_house.jpg',
    bgHex: '#0A0F18',
    floorHex: '#151820',
    fogHex: '#121A28',
    keyColor: '#CBD8F0',
    rimColor: '#93C5FD',
    fillColor: '#F59E0B',
    particleColor: '#E2E8F0',
    isLight: false,
    keywords:
      /(haunt|mansion|bhoot|bangla|haveli|ghost|spirit|zombie|curse|cemetery|graveyard|basement|attic|staircase|abandoned|horror|nightmare|scary|creep|spooky|paranormal|demon|witch|भूत|हवेली|डरावना|भूतिया|بھوت|حویلی|خوفناک)/i,
    genreDefaults: ['horror', 'thriller', 'mystery'],
  },
  {
    id: 'school_classroom',
    label: 'School Classroom',
    imageUrl: '/backgrounds/school_classroom.jpg',
    bgHex: '#D9D5C7',
    floorHex: '#C2BAA8',
    fogHex: '#DFDBD0',
    keyColor: '#FFF5E0',
    rimColor: '#FFE8BA',
    fillColor: '#E8F1FF',
    particleColor: '#FFF7DF',
    isLight: true,
    keywords:
      /(school|class|classroom|teacher|student|college|university|exam|homework|bench|desk|campus|principal|chalkboard|playground|स्कूल|कक्षा|कॉलेज|टीचर|परीक्षा|اسکول|استاد)/i,
    genreDefaults: ['comedy', 'education'],
  },
  {
    id: 'indian_street',
    label: 'City Market Street',
    imageUrl: '/backgrounds/indian_street.jpg',
    bgHex: '#1D1410',
    floorHex: '#281B14',
    fogHex: '#241812',
    keyColor: '#FFE0B5',
    rimColor: '#F59E0B',
    fillColor: '#38BDF8',
    particleColor: '#FDE68A',
    isLight: false,
    keywords:
      /(street|market|bazaar|chai|tea stall|mumbai|delhi|jaipur|lucknow|shop|road|lane|gali|vendor|rickshaw|auto|cafe|coffee|festival|diwali|baazaar|बाजार|चाय|सड़क|गली|शहर|بازار|چائے)/i,
  },
  {
    id: 'royal_palace',
    label: 'Royal Palace',
    imageUrl: '/backgrounds/royal_palace.jpg',
    bgHex: '#18110B',
    floorHex: '#291D13',
    fogHex: '#241810',
    keyColor: '#FFE5B4',
    rimColor: '#FBBF24',
    fillColor: '#818CF8',
    particleColor: '#FCD34D',
    isLight: false,
    keywords:
      /(palace|royal|king|queen|prince|princess|fort|castle|mahal|raja|rani|empire|kingdom|dynasty|crown|sword|throne|history|historical|warrior|महल|राजा|रानी|किला|राजमहल|محل|بادشاہ)/i,
    genreDefaults: ['drama', 'history'],
  },
  {
    id: 'space_station',
    label: 'Space Station',
    imageUrl: '/backgrounds/space_station.jpg',
    bgHex: '#070E19',
    floorHex: '#0D1726',
    fogHex: '#0A1424',
    keyColor: '#E0F2FE',
    rimColor: '#38BDF8',
    fillColor: '#6366F1',
    particleColor: '#BAE6FD',
    isLight: false,
    keywords:
      /(space|spaceship|starship|planet|mars|moon|galaxy|orbit|alien|rocket|astronaut|future|futuristic|sci-fi|scifi|cyber|robot|station|portal|अंतरिक्ष|ग्रह|रॉकेट|चाँद|خلا)/i,
    genreDefaults: ['sci-fi'],
  },
];

export const STORY_LOCATION_MAP: Partial<Record<StagePresetId, StoryLocationMeta>> =
  Object.fromEntries(STORY_LOCATIONS.map((loc) => [loc.id, loc]));

export function isStoryLocationStage(stageId: string): boolean {
  return stageId in STORY_LOCATION_MAP;
}

export function getStoryLocationMeta(stageId: string): StoryLocationMeta | undefined {
  return STORY_LOCATION_MAP[stageId as StagePresetId];
}

/**
 * Automatically selects the most fitting photorealistic story location background
 * from English, Hinglish, Hindi, or Urdu scene/story text and optional genre.
 * Example: a horror story mentioning "jungle" or "forest" picks `haunted_jungle`;
 * a horror story mentioning "haveli"/"mansion"/"bhoot" picks `haunted_house`.
 */
export function pickStageForStory(
  text: string,
  genre?: string,
  fallback: StagePresetId = 'obsidian_loft'
): StagePresetId {
  const s = (text || '').toLowerCase();
  const g = (genre || '').toLowerCase();

  // Specific horror-location pairing priority (jungle beats generic haunted house!)
  const hasJungle = STORY_LOCATIONS[0].keywords.test(s);
  const hasHaunted = STORY_LOCATIONS[1].keywords.test(s);
  if (hasJungle && (hasHaunted || g.includes('horror') || g.includes('thriller'))) {
    return 'haunted_jungle';
  }
  if (hasJungle) return 'haunted_jungle';
  if (hasHaunted) return 'haunted_house';

  for (const loc of STORY_LOCATIONS.slice(2)) {
    if (loc.keywords.test(s)) return loc.id;
  }

  if (g) {
    if (g.includes('horror') || g.includes('mystery') || g.includes('thriller')) {
      return 'haunted_house';
    }
    const genreMatch = STORY_LOCATIONS.find((loc) =>
      loc.genreDefaults?.some((d) => g.includes(d))
    );
    if (genreMatch) return genreMatch.id;
  }

  return fallback;
}
