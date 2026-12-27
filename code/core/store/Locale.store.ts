import { Platform } from 'react-native'
import { getLocales } from 'expo-localization'
import { MMKVStorage } from '../storage/mmkv'
import AppLocaleModule from '../../modules/app-locale'
import { Store } from './Store'

export const SUPPORTED_LOCALES = [
  'ru',
  'en',
  'uk',
  'be',
  'pl',
  'de',
  'cs',
  'hu',
  'fi',
  'et',
  'lv',
  'lt',
  'sr',
  'hr',
  'fr',
  'es',
  'pt',
] as const
export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

/** `system` follows the device, or the per-app language iOS offers in its Settings. */
export const LOCALE_PREFERENCES = ['system', ...SUPPORTED_LOCALES] as const
export type LocalePreference = (typeof LOCALE_PREFERENCES)[number]

const isPreference = (value?: string | null): value is LocalePreference =>
  LOCALE_PREFERENCES.includes(value as LocalePreference)

const toSupported = (code?: string | null): AppLocale =>
  SUPPORTED_LOCALES.includes(code as AppLocale) ? (code as AppLocale) : 'en'

/**
 * The language of the device itself, ignoring any per-app override.
 *
 * Asked of the OS directly: `expo-localization` reports the app's own configuration, which right
 * after switching back to "system" still carries the override this app applied, so the interface
 * would stay in the language the user just moved away from.
 */
const systemLocale = (): AppLocale =>
  toSupported(AppLocaleModule.getSystemLocale() ?? getLocales()[0]?.languageCode)

/**
 * The language the app is currently running in, override included. This is what the per-app
 * Language row in the OS settings changes, so it is the value to compare a stored choice against.
 */
const appliedLocale = (): AppLocale => toSupported(getLocales()[0]?.languageCode)

/**
 * Whether the OS has a per-app language of its own: iOS, and Android from 13. Below that only this
 * app sets it, through AppCompat, which keeps it across launches by itself (the
 * AppLocalesMetadataHolderService in the manifest).
 */
const osHasAppLanguage = Platform.OS === 'ios' || (Platform.OS === 'android' && Platform.Version >= 33)

const storedPreference = (): LocalePreference => {
  const stored = MMKVStorage.get('locale')
  if (!isPreference(stored)) return 'system'
  // No other place to change it from: a language that does not match, as when AppCompat has not
  // got it yet, is applied again rather than given up. (Versions up to 2.10.0 gave it up and
  // stored 'system' instead, so a choice made there has to be made again.)
  if (!osHasAppLanguage) {
    if (stored !== 'system' && stored !== appliedLocale()) AppLocaleModule.setAppLocale(stored)
    return stored
  }
  // An explicit choice writes the OS-level language too, so the two normally agree. When they
  // disagree the language was last changed from the system side -- iOS restarts the app for that,
  // so this runs right after -- and the newer choice wins. Without this the stored preference
  // would keep overriding the interface while the map and the permission dialogs, which read the
  // OS locale directly, had already switched.
  if (stored !== 'system' && stored !== appliedLocale()) return 'system'
  return stored
}

/**
 * The interface language. `t()` reads it on every call, so a component that translates while
 * rendering subscribes here (`useStore(LocaleStore)`) to follow a switch in the settings.
 */
class LocaleStore extends Store {
  preference: LocalePreference = storedPreference()
  /**
   * The language actually used for translations, worked out when the preference changes: with
   * `system` it asks the OS, and `t()` reads it for every string.
   *
   * Defaulting to `system` keeps iOS's per-app language setting meaningful: the app ships ru/en
   * localizations, so iOS lists PastVu under Settings with its own Language row, and picking a
   * language there restarts the app. Storing an explicit choice instead would silently win over
   * that row forever.
   */
  private current: AppLocale = this.resolve()

  constructor() {
    super()
    // Persist the reconciled value so the next launch starts from an agreed state.
    MMKVStorage.set('locale', this.preference)
  }

  get locale(): AppLocale {
    return this.current
  }

  private resolve(): AppLocale {
    return this.preference === 'system' ? systemLocale() : this.preference
  }

  setLocale = (value: string) => {
    if (!isPreference(value)) return
    // The OS side goes first: the language is worked out again right below, and with `system` that
    // reads the applied locale back from the platform. Setting it afterwards would have the
    // interface pick up the language that is on its way out.
    AppLocaleModule.setAppLocale(value === 'system' ? null : value)
    this.preference = value
    this.current = this.resolve()
    MMKVStorage.set('locale', value)
    this.emit()
  }
}

export default new LocaleStore()
