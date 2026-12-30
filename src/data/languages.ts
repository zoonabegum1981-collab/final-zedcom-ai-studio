import type { ContentLanguage } from '../types/studio';

export interface LanguageOption {
  id: ContentLanguage;
  label: string;
  shortLabel: string;
  name: string;
  ttsLang: string;
  speechRate: number;
  dir?: 'rtl' | 'ltr';
  voicePattern: RegExp;
  sampleLine: (charName: string) => string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    id: 'ur-IN',
    label: 'اردو (Urdu)',
    shortLabel: 'اردو',
    name: 'Urdu',
    ttsLang: 'ur-IN',
    speechRate: 0.98,
    dir: 'rtl',
    voicePattern: /ur[-_]?IN|ur[-_]?PK|^ur/i,
    sampleLine: (name) =>
      `السلام علیکم! میں ${name} ہوں، یہ میری آواز اور بولنے کی رفتار کا نمونہ ہے۔`,
  },
  {
    id: 'ks-IN',
    label: 'کٲشُر (Kashmiri)',
    shortLabel: 'کٲشُر',
    name: 'Kashmiri',
    ttsLang: 'ur-IN',
    speechRate: 0.96,
    dir: 'rtl',
    voicePattern: /ks[-_]?IN|ur[-_]?IN|ur[-_]?PK|hi[-_]?IN|^ks/i,
    sampleLine: (name) =>
      `سلام! بہٕ چھُس ${name}، یہ چُھ میون آواز تہٕ بولنُک سپیڈ پریویو۔`,
  },
  {
    id: 'pa-IN',
    label: 'ਪੰਜਾਬੀ (Punjabi)',
    shortLabel: 'ਪੰਜਾਬੀ',
    name: 'Punjabi',
    ttsLang: 'pa-IN',
    speechRate: 0.98,
    voicePattern: /pa[-_]?IN|^pa/i,
    sampleLine: (name) =>
      `ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ${name} ਹਾਂ, ਇਹ ਮੇਰੀ ਆਵਾਜ਼ ਅਤੇ ਬੋਲਣ ਦੀ ਸਪੀਡ ਦਾ ਪ੍ਰੀਵਿਊ ਹੈ।`,
  },
  {
    id: 'hi-IN',
    label: 'हिंदी (Hindi)',
    shortLabel: 'हिंदी',
    name: 'Hindi',
    ttsLang: 'hi-IN',
    speechRate: 0.98,
    voicePattern: /hi[-_]?IN|^hi/i,
    sampleLine: (name) =>
      `नमस्ते, मैं ${name} हूँ! यह मेरी आवाज़ और बोलने की रफ़्तार का प्रीव्यू है।`,
  },
  {
    id: 'hinglish',
    label: 'Hinglish',
    shortLabel: 'Hinglish',
    name: 'Hinglish',
    ttsLang: 'hi-IN',
    speechRate: 0.98,
    voicePattern: /hi[-_]?IN|^hi/i,
    sampleLine: (name) =>
      `Namaste, main ${name} hoon! Yeh meri awaaz aur speaking speed ka preview hai.`,
  },
  {
    id: 'en-US',
    label: 'English',
    shortLabel: 'EN',
    name: 'English',
    ttsLang: 'en-US',
    speechRate: 1.06,
    voicePattern: /en[-_]?US|^en/i,
    sampleLine: (name) =>
      `Hey, I am ${name}! This is how my voice sounds right now.`,
  },
  {
    id: 'es-ES',
    label: 'Español (Spanish)',
    shortLabel: 'ES',
    name: 'Spanish',
    ttsLang: 'es-ES',
    speechRate: 1.02,
    voicePattern: /es[-_]?ES|es[-_]?MX|es[-_]?US|^es/i,
    sampleLine: (name) =>
      `¡Hola! Soy ${name}. Así suena mi voz y mi ritmo al hablar.`,
  },
  {
    id: 'fr-FR',
    label: 'Français (French)',
    shortLabel: 'FR',
    name: 'French',
    ttsLang: 'fr-FR',
    speechRate: 1.0,
    voicePattern: /fr[-_]?FR|fr[-_]?CA|^fr/i,
    sampleLine: (name) =>
      `Bonjour, je suis ${name} ! Voici un aperçu de ma voix et de mon rythme.`,
  },
  {
    id: 'ja-JP',
    label: '日本語 (Japanese)',
    shortLabel: 'JA',
    name: 'Japanese',
    ttsLang: 'ja-JP',
    speechRate: 1.0,
    voicePattern: /ja[-_]?JP|^ja/i,
    sampleLine: (name) =>
      `こんにちは、${name}です！これが今の声と話すスピードのプレビューです。`,
  },
];

export function getLanguageMeta(lang?: ContentLanguage | string): LanguageOption {
  return LANGUAGE_OPTIONS.find((opt) => opt.id === lang) || LANGUAGE_OPTIONS[3];
}

export function findPreferredSpeechVoice(
  voices: SpeechSynthesisVoice[],
  lang?: ContentLanguage | string
): SpeechSynthesisVoice | undefined {
  const meta = getLanguageMeta(lang);
  return (
    voices.find((v) => v.lang.toLowerCase() === meta.ttsLang.toLowerCase()) ||
    voices.find((v) => meta.voicePattern.test(v.lang))
  );
}

const RTL_SCRIPT_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function isRtlLanguage(lang?: ContentLanguage | string): boolean {
  if (!lang) return false;
  return getLanguageMeta(lang).dir === 'rtl';
}

export function containsRtlText(text?: string | null): boolean {
  if (!text) return false;
  return RTL_SCRIPT_REGEX.test(text);
}

export function shouldUseRtlCaptions(
  text?: string | null,
  lang?: ContentLanguage | string
): boolean {
  return containsRtlText(text) || isRtlLanguage(lang);
}

export function wrapRtlBidiLine(text: string): string {
  // Unicode Right-to-Left Embedding (RLE) + Pop Directional Formatting (PDF)
  // keeps mixed numbers and Latin words ordered properly inside Urdu/Kashmiri captions.
  return `\u202B${text}\u202C`;
}
