/** `indian: true` languages are offered first (and by default) to people in India. */
export const LANGUAGES = [
  { code: 'en', native: 'English', english: 'English', indian: true },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi', indian: true },
  { code: 'or', native: 'ଓଡ଼ିଆ', english: 'Odia', indian: true },
  { code: 'bn', native: 'বাংলা', english: 'Bengali', indian: true },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil', indian: true },
  { code: 'te', native: 'తెలుగు', english: 'Telugu', indian: true },
  { code: 'mr', native: 'मराठी', english: 'Marathi', indian: true },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati', indian: true },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada', indian: true },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam', indian: true },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', english: 'Punjabi', indian: true },
  { code: 'es', native: 'Español', english: 'Spanish', indian: false },
  { code: 'fr', native: 'Français', english: 'French', indian: false },
  { code: 'ar', native: 'العربية', english: 'Arabic', indian: false },
  { code: 'zh', native: '中文', english: 'Chinese', indian: false },
] as const;

export type LangCode = (typeof LANGUAGES)[number]['code'];
export type LanguageInfo = (typeof LANGUAGES)[number];

export const LANG_CODES = LANGUAGES.map((l) => l.code) as LangCode[];

export function isLangCode(x: string): x is LangCode {
  return (LANG_CODES as string[]).includes(x);
}

export function langInfo(code: LangCode): LanguageInfo {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}
