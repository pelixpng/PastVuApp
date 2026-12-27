import { ComponentType } from 'react'
import { NativeSyntheticEvent, ViewProps } from 'react-native'
import { requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core'

/** Where a place Google's card loaded is; the viewport when Google knows the place's size. */
export type GooglePlaceLocation = {
  latitude: number
  longitude: number
  north?: number
  south?: number
  east?: number
  west?: number
}

/** A place chosen in Google's list: its ID, and where it is when the list gave that. */
export type GooglePlaceChoice = { placeId: string; latitude?: number; longitude?: number }

type PlacesUIModule = {
  isAvailable(): boolean
  licenses(): Promise<string>
}

// A build from before the module, or one without the key, has no search.
const PlacesUI = requireOptionalNativeModule<PlacesUIModule>('PlacesUI')

/** Whether Google's place search can be offered: the module built in, and a key. */
export const isGooglePlaceSearchAvailable = (): boolean => PlacesUI?.isAvailable() ?? false

/**
 * Whether the app shows the Places SDK's open-source licences, which its terms want available: iOS's
 * SDK hands them over, Android's come from its package at build time.
 */
export const hasGooglePlacesLicenses = (): boolean => isGooglePlaceSearchAvailable()

/** The Places SDK's open-source licences (see hasGooglePlacesLicenses); empty without them. */
export const googlePlacesLicenses = (): Promise<string> =>
  PlacesUI ? PlacesUI.licenses() : Promise.resolve('')

export type GooglePlaceCardProps = ViewProps & {
  placeId: string
  /** The app's theme, which may differ from the system's. */
  dark: boolean
  onPlaceLoad?: (event: NativeSyntheticEvent<GooglePlaceLocation>) => void
  onPlaceError?: (event: NativeSyntheticEvent<{ message: string }>) => void
  /** The height the card wants at its width: size the view by it. */
  onContentSize?: (event: NativeSyntheticEvent<{ height: number }>) => void
}

/** Google's compact card for a place, attribution included; null where there is no module. */
export const GooglePlaceCard: ComponentType<GooglePlaceCardProps> | null = PlacesUI
  ? requireNativeViewManager<GooglePlaceCardProps>('PlacesUI', 'PlaceCardView')
  : null

export type GooglePlaceSearchResultsProps = ViewProps & {
  /**
   * The text to search for, already debounced: each new one is a request Google bills. Empty
   * clears the list.
   */
  query: string
  /** Places near this point come first; with none there is no search. */
  biasLatitude?: number
  biasLongitude?: number
  /** The app's theme, which may differ from the system's. */
  dark: boolean
  onChoice?: (event: NativeSyntheticEvent<GooglePlaceChoice>) => void
  /**
   * A search failed: `quotaUsedUp` when Google refused it for the project's daily quota, which
   * keeps its searches within the free monthly usage; else a lost connection or the like.
   */
  onSearchError?: (event: NativeSyntheticEvent<{ message: string; quotaUsedUp: boolean }>) => void
  /** The height the list wants at its width: size the view by it. */
  onContentSize?: (event: NativeSyntheticEvent<{ height: number }>) => void
}

/**
 * Google's list of places for a text (Places UI Kit Place Search), attribution at its top; null
 * where there is no module.
 */
export const GooglePlaceSearchResults: ComponentType<GooglePlaceSearchResultsProps> | null =
  PlacesUI
    ? requireNativeViewManager<GooglePlaceSearchResultsProps>('PlacesUI', 'PlaceSearchResultsView')
    : null
