import LocaleStore, { type AppLocale } from '../store/Locale.store'
import { en } from './en'
import { ru } from './ru'
import { uk } from './uk'
import { be } from './be'
import { pl } from './pl'
import { de } from './de'
import { cs } from './cs'
import { hu } from './hu'
import { fi } from './fi'
import { et } from './et'
import { lv } from './lv'
import { lt } from './lt'
import { sr } from './sr'
import { hr } from './hr'
import { fr } from './fr'
import { es } from './es'
import { pt } from './pt'

type Dictionary = Record<string, unknown>

// Keyed by the store's own list, so a language added there without a dictionary does not compile.
const dictionaries: Record<AppLocale, Dictionary> = {
  en,
  ru,
  uk,
  be,
  pl,
  de,
  cs,
  hu,
  fi,
  et,
  lv,
  lt,
  sr,
  hr,
  fr,
  es,
  pt,
}

type PluralForm = 'zero' | 'one' | 'few' | 'other'

// CLDR plural categories; each dictionary carries exactly the keys its rule can return.

// East and South Slavic: 1, 21, 31 → one; 2-4, 22-24 → few; the rest → other.
const slavicPlural = (count: number): PluralForm => {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'one'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few'
  return 'other'
}

const PLURAL_RULES: Partial<Record<AppLocale, (count: number) => PluralForm>> = {
  ru: slavicPlural,
  uk: slavicPlural,
  be: slavicPlural,
  sr: slavicPlural,
  hr: slavicPlural,
  // Polish: only exactly 1 is "one"; 22-24 are still "few".
  pl: count => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (count === 1) return 'one'
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few'
    return 'other'
  },
  // Czech: 1 → one; 2-4 → few; the rest → other.
  cs: count => {
    if (count === 1) return 'one'
    if (count >= 2 && count <= 4) return 'few'
    return 'other'
  },
  // Lithuanian: 1, 21, 31 → one; 2-9, 22-29 → few; 11-19 and round tens → other.
  lt: count => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod100 >= 11 && mod100 <= 19) return 'other'
    if (mod10 === 1) return 'one'
    if (mod10 >= 2 && mod10 <= 9) return 'few'
    return 'other'
  },
  // Latvian: 0, 10-20 and round tens → zero; 1, 21, 31 → one; the rest → other.
  lv: count => {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 0 || (mod100 >= 11 && mod100 <= 19)) return 'zero'
    if (mod10 === 1) return 'one'
    return 'other'
  },
  // French: 0 and 1 are singular.
  fr: count => (count <= 1 ? 'one' : 'other'),
}

// English, German, Hungarian, Finnish, Estonian, Spanish and Brazilian Portuguese: only exactly 1
// is singular. (CLDR has Portuguese 0 singular too, but Brazilian interfaces write "0 fotos".)
const defaultPlural = (count: number): PluralForm => (count === 1 ? 'one' : 'other')

// A plural entry ({ one, other }) is a leaf too: callers pass its parent key plus a count.
type Leaves<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends { other: string }
      ? K
      : `${K}.${Leaves<T[K]>}`
}[keyof T & string]

export type TranslationKey = Leaves<Omit<typeof en, 'date'>>

const lookup = (dictionary: Dictionary, key: string): unknown => {
  let node: unknown = dictionary
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined
    node = (node as Dictionary)[part]
  }
  return node
}

/** The entry for a key and the language it came from: the requested one, or English as a fallback. */
const entryFor = (locale: AppLocale, key: string): [entry: unknown, from: AppLocale] => {
  const entry = lookup(dictionaries[locale], key)
  return entry == null ? [lookup(dictionaries.en, key), 'en'] : [entry, locale]
}

// The dictionaries write `%{name}`; `{{name}}` is accepted as well, as it always has been.
const PLACEHOLDER = /(?:%\{|\{\{)(.*?)\}\}?/g

// A value left out prints a visible marker instead of the bare placeholder, so it gets noticed.
const interpolate = (text: string, values: Record<string, unknown>): string =>
  text.replace(PLACEHOLDER, (placeholder, name: string) => {
    const value = values[name]
    return value == null ? `[missing "${placeholder}" value]` : String(value)
  })

/**
 * The text for a key in the current language, falling back to English. `%{name}` placeholders are
 * filled from `options`; a plural entry picks its form by `options.count`.
 *
 * It reads `LocaleStore.locale` on every call: no provider, no context, and it works the same in
 * models and services, where roughly half of this app's strings live. A component that
 * renders a translated string, or a getter that builds one, subscribes to `LocaleStore` to follow a
 * language switch.
 */
export const t = (key: TranslationKey, options?: Record<string, unknown>): string => {
  const locale = LocaleStore.locale
  const [entry, from] = entryFor(locale, key)
  const values: Record<string, unknown> = { ...options }
  let text = entry
  if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
    // A plural entry without a count reads as zero rather than handing an object to the caller.
    values.count ??= 0
    const forms = entry as Partial<Record<PluralForm, string>>
    // The rule of the language the forms came from: English forms have no "few" to pick.
    const form = (PLURAL_RULES[from] ?? defaultPlural)(Number(values.count))
    text = forms[form] ?? forms.other
  }
  if (typeof text !== 'string') return `[missing "${locale}.${key}" translation]`
  return interpolate(text, values)
}

/** Month names in the current language, for the hand-rolled date formatter. */
export const months = (): string[] => entryFor(LocaleStore.locale, 'date.months')[0] as string[]

const LOCALE_TAGS: Record<string, string> = {
  ru: 'ru-RU',
  en: 'en-US',
  uk: 'uk-UA',
  be: 'be-BY',
  pl: 'pl-PL',
  de: 'de-DE',
  cs: 'cs-CZ',
  hu: 'hu-HU',
  fi: 'fi-FI',
  et: 'et-EE',
  lv: 'lv-LV',
  lt: 'lt-LT',
  sr: 'sr-Cyrl-RS',
  hr: 'hr-HR',
  fr: 'fr-FR',
  es: 'es-ES',
  pt: 'pt-BR',
}

/** BCP 47 tag for `Intl` and `toLocaleString`. */
export const localeTag = (): string => LOCALE_TAGS[LocaleStore.locale] ?? 'en-US'

/** Release date of the current build, spelled out in the active language. */
export const formatLongDate = (date: Date): string =>
  new Intl.DateTimeFormat(localeTag(), { day: 'numeric', month: 'long', year: 'numeric' }).format(
    date,
  )
