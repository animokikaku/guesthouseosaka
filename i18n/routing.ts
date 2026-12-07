export const routing = {
  locales: ['en', 'ja', 'fr', 'zh-CN', 'zh-TW'],
  defaultLocale: 'en'
} as const

type Locale = (typeof routing.locales)[number]

/** Each locale's name in its own language, and its Open Graph code. */
export const localeConfig: Record<Locale, { label: string; openGraph: string }> = {
  en: { label: 'English', openGraph: 'en_US' },
  ja: { label: '日本語', openGraph: 'ja_JP' },
  fr: { label: 'Français', openGraph: 'fr_FR' },
  'zh-CN': { label: '简体中文', openGraph: 'zh_CN' },
  'zh-TW': { label: '繁體中文', openGraph: 'zh_TW' }
}

/**
 * Keep canonical BCP 47 codes internally (Sanity, hreflang, Intl) but lowercase
 * URLs: the `$locale` route parses a prefix into its locale and stringifies it
 * back, so code only ever handles `zh-CN` while links point at `/zh-cn`.
 */
export function localeToPrefix(locale: Locale): string {
  return locale.toLowerCase()
}

/** The locale a URL prefix stands for, or `undefined` for an unsupported one. */
export function prefixToLocale(prefix: string): Locale | undefined {
  return routing.locales.find((locale) => localeToPrefix(locale) === prefix)
}

/**
 * Remembers the visitor's last language, so `/` sends them back to it. Named by
 * next-intl, which the site used before; kept so saved choices still work.
 */
export const LOCALE_COOKIE = 'NEXT_LOCALE'
