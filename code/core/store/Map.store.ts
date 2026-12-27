import { MMKVStorage } from '../storage/mmkv'
import { Platform } from 'react-native'
import { Store } from './Store'

/**
 * Which map is drawn: the platform's own, OpenStreetMap (drawn by MapLibre), or Yandex MapKit when
 * a key is configured.
 */
export type MapProvider = 'apple' | 'google' | 'yandex' | 'osm'

/**
 * Whose search finds places: LocationIQ's (over OpenStreetMap data), the app's own field and list,
 * or Google's (Places UI Kit), its list under the field as the text is typed.
 */
export type PlaceSearchProvider = 'locationiq' | 'google'

/** The platform's own map: what the app draws until another is picked. */
const platformMapProvider: MapProvider = Platform.OS === 'ios' ? 'apple' : 'google'

class MapStore extends Store {
	markerType = MMKVStorage.get('markerType') ?? 'new'
	mapType = MMKVStorage.get('mapType') ?? 'standard'
	maxPhotoOnMap = MMKVStorage.get('MaxPhoto') ?? 150
	mapProvider: MapProvider =
		MMKVStorage.get('mapProvider') ?? platformMapProvider
	placeSearch: PlaceSearchProvider = MMKVStorage.get('placeSearch') === 'google' ? 'google' : 'locationiq'
	/**
	 * The user agreed to what Yandex collects (its terms, 8.1: IP address, device ID, location),
	 * asked once, when Yandex Maps is first chosen in the settings.
	 */
	yandexConsent: boolean =
		MMKVStorage.get('yandexConsent') === 'yes'

	constructor() {
		super()
		// Yandex picked before 2.7.0 was never asked about: back to the platform's map, the default
		// then, so the consent sheet shows the next time Yandex is chosen.
		if (this.mapProvider === 'yandex' && !this.yandexConsent) {
			this.setMapProvider(platformMapProvider)
		}
		// Apple Maps has no terrain type, so the option is hidden on iOS and would leave the list
		// with nothing selected.
		if (Platform.OS === 'ios' && this.mapType === 'terrain') {
			this.setMapType('standard')
		}
	}

	setMapType = (value: string) => {
		this.mapType = value
		MMKVStorage.set('mapType', value)
		this.emit()
	}

	setMapProvider = (value: string) => {
		this.mapProvider = value as MapProvider
		MMKVStorage.set('mapProvider', value)
		this.emit()
	}

	/** Emits through setMapProvider, once both have changed. */
	acceptYandex = () => {
		this.yandexConsent = true
		MMKVStorage.set('yandexConsent', 'yes')
		this.setMapProvider('yandex')
	}

	setPlaceSearch = (value: string) => {
		this.placeSearch = value === 'google' ? 'google' : 'locationiq'
		MMKVStorage.set('placeSearch', this.placeSearch)
		this.emit()
	}

	setMarkerType = (value: string) => {
		this.markerType = value
		MMKVStorage.set('markerType', value)
		this.emit()
	}

	setMaxPhotoMap = (value: number[]) => {
		this.maxPhotoOnMap = value[0]
		MMKVStorage.set('MaxPhoto', value[0])
		this.emit()
	}
}

export default new MapStore()
