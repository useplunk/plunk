/** `flag` is a country code. The dashboard has the drawing for each one, in `LanguageFlag.tsx`. */
export const SUPPORTED_LANGUAGES = [
  {code: 'en', name: 'English', nativeName: 'English', flag: 'US'},
  {code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: 'NL'},
  {code: 'fr', name: 'French', nativeName: 'Français', flag: 'FR'},
  {code: 'hi', name: 'Hindi', nativeName: 'हिंदी', flag: 'IN'},
  {code: 'de', name: 'German', nativeName: 'Deutsch', flag: 'DE'},
  {code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: 'BR'},
  {code: 'bg', name: 'Bulgarian', nativeName: 'Български', flag: 'BG'},
  {code: 'cs', name: 'Czech', nativeName: 'Čeština', flag: 'CZ'},
  {code: 'pl', name: 'Polish', nativeName: 'Polski', flag: 'PL'},
  {code: 'es', name: 'Spanish (Spain)', nativeName: 'Español (España)', flag: 'ES'},
  {code: 'it', name: 'Italian', nativeName: 'Italiano', flag: 'IT'},
  {code: 'zh-TW', name: 'Chinese (Traditional, Taiwan)', nativeName: '繁體中文', flag: 'TW'},
  {code: 'zh-HK', name: 'Chinese (Traditional, Hong Kong)', nativeName: '繁體中文（香港）', flag: 'HK'},
  {code: 'zh-CN', name: 'Chinese (Simplified, China)', nativeName: '简体中文', flag: 'CN'},
  {code: 'ja', name: 'Japanese', nativeName: '日本語', flag: 'JP'},
  {code: 'sv', name: 'Swedish', nativeName: 'Svenska', flag: 'SE'},
  {code: 'cy', name: 'Welsh', nativeName: 'Cymraeg', flag: 'GB_WLS'},
  {code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių', flag: 'LT'},
  {code: 'lv', name: 'Latvian', nativeName: 'Latviešu', flag: 'LV'},
  {code: 'et', name: 'Estonian', nativeName: 'Eesti', flag: 'EE'},
  {code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: 'SA'},
  {code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: 'TR'},
  {code: 'da', name: 'Danish', nativeName: 'Dansk', flag: 'DK'},
  {code: 'nb', name: 'Norwegian', nativeName: 'Norsk bokmål', flag: 'NO'},
  {code: 'fi', name: 'Finnish', nativeName: 'Suomi', flag: 'FI'},
  {code: 'ro', name: 'Romanian', nativeName: 'Română', flag: 'RO'},
  {code: 'hu', name: 'Hungarian', nativeName: 'Magyar', flag: 'HU'},
  {code: 'el', name: 'Greek', nativeName: 'Ελληνικά', flag: 'GR'},
  {code: 'uk', name: 'Ukrainian', nativeName: 'Українська', flag: 'UA'},
  {code: 'ko', name: 'Korean', nativeName: '한국어', flag: 'KR'},
  {code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', flag: 'ID'},
  {code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', flag: 'VN'},
] as const satisfies readonly {code: string; name: string; nativeName: string; flag: string}[];

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Tags that don't shorten to the code we use: Norwegian's other codes, and Chinese by script or without a region. */
const LANGUAGES_BY_TAG = new Map<string, Language['code']>([
  ...SUPPORTED_LANGUAGES.map(({code}) => [code.toLowerCase(), code] as const),
  ['no', 'nb'],
  ['nn', 'nb'],
  ['zh', 'zh-CN'],
  ['zh-hant', 'zh-TW'],
  ['zh-hant-hk', 'zh-HK'],
  ['zh-hant-mo', 'zh-HK'],
  ['zh-mo', 'zh-HK'],
]);

/**
 * The supported language for a locale, if there is one. Shortens the tag until it matches, as in RFC 4647
 * lookup: `fr-FR` is `fr`. Any casing works, and `fr_FR` too.
 */
export function matchLanguage(locale: string): Language['code'] | undefined {
  const subtags = locale.trim().toLowerCase().replaceAll('_', '-').split('-');

  for (let length = subtags.length; length > 0; length--) {
    const language = LANGUAGES_BY_TAG.get(subtags.slice(0, length).join('-'));
    if (language) return language;
  }

  return undefined;
}

/**
 * The locale for a contact's footer and pages: `locale` in their data when we support its language, else the
 * project's language. Keeps the region (`en-GB`), which decides how dates are written.
 */
export function contactLocale(data: unknown, projectLanguage: string): string {
  const locale = data && typeof data === 'object' && 'locale' in data ? data.locale : undefined;

  // Date formatting throws on `fr_FR`
  return typeof locale === 'string' && matchLanguage(locale) ? locale.trim().replaceAll('_', '-') : projectLanguage;
}
