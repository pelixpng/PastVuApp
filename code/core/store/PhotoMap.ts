import * as Location from 'expo-location'
import { Alert, Keyboard, Platform } from 'react-native'
import MapView, { Camera, Region } from 'react-native-maps'
import { createRef } from 'react'
import type { YaMapRef } from '@exterio/react-native-yamap-lite'
import type { CameraRef, MapRef } from '@maplibre/maplibre-react-native'
import {
	getClustersPhotosProps,
	getPhotoListProps,
	MapMarker,
	PhotoMarker
} from '../types/apiPhotoList'
import { forgetWidgetLocation, shareLocationWithWidget } from '../storage/appleTarget'
import { MMKVStorage } from '../storage/mmkv'
import { YearsRangeType } from '../types/components'
import MapStore from './Map.store'
import ApiStore from './Api.store'
import { getPolygons, getZoom, zoomLevelToAltitude } from '../utils/getMapData'
import ApiService from '../api/apiService'
import { dedupeMarkers } from '../services/mapMarkers'
import { t } from '../i18n'
import { defaultRegion } from '../constants/map'
import { PlaceSearch } from './PlaceSearch'
import {
	MAPLIBRE_ZOOM_OFFSET,
	OSM_GO_TO_ZOOM_OFFSET,
	OSM_MAX_ZOOM
} from '../components/map/osmConstants'
import { mercatorFromYandexZoom } from '../components/map/yandexZoom'
import { Store } from './Store'

/**
 * How long the position is waited for. Without a fix (indoors, location just turned on) Android never
 * answers the request, and the button would seem to do nothing.
 */
const LOCATION_TIMEOUT_MS = 10_000

/** Matches `cameraZoomRange.minCenterCoordinateDistance` on the MapView. */
const MIN_ALTITUDE = 100

/** A map's camera as last reported, by the map that reported it: the two take different ones. */
export type MapCamera =
	| { provider: 'maps'; camera: Camera }
	| { provider: 'yandex'; lat: number; lon: number; zoom: number }
	| { provider: 'osm'; lng: number; lat: number; zoom: number }

/** How long a region at a place found through Google may be kept (Maps Service Specific Terms 16.2). */
const GOOGLE_PLACE_KEEP_MS = 30 * 24 * 60 * 60 * 1000
/** Farther than this from the place, in degrees (about 300 m), the region is the user's own. */
const GOOGLE_PLACE_NEAR = 0.003

type GooglePlaceMark = { at: number; latitude: number; longitude: number }

/** The region kept from the last launch, unless it is a Google place's kept too long. */
const keptRegion = (): Region => {
	const mark: GooglePlaceMark | undefined = MMKVStorage.get('googlePlaceMark')
	if (mark && Date.now() - mark.at > GOOGLE_PLACE_KEEP_MS) {
		MMKVStorage.delete('googlePlaceMark')
		MMKVStorage.delete('RegionString')
		return defaultRegion()
	}
	return MMKVStorage.get('RegionString') ?? defaultRegion()
}

/**
 * After the region was kept: once the map has moved away from the Google place it went to, the
 * region is the user's own and the mark goes. Still at the place 30 days on (the app left running
 * all along), the region is not kept at all.
 */
const settleGoogleMark = (region: Region) => {
	const mark: GooglePlaceMark | undefined = MMKVStorage.get('googlePlaceMark')
	if (!mark) return
	if (
		Math.abs(region.latitude - mark.latitude) > GOOGLE_PLACE_NEAR ||
		Math.abs(region.longitude - mark.longitude) > GOOGLE_PLACE_NEAR
	) {
		MMKVStorage.delete('googlePlaceMark')
	} else if (Date.now() - mark.at > GOOGLE_PLACE_KEEP_MS) {
		MMKVStorage.delete('googlePlaceMark')
		MMKVStorage.delete('RegionString')
	}
}

/**
 * The photo map, the same in either width: the area in view and the years on the slider, both kept
 * between launches, the markers for them, the place search over the map and the camera's moves.
 * What a tapped photo opens is the map screen's (features/map/open.ts).
 */
export class PhotoMap extends Store {
	readonly mapRef = createRef<MapView>()
	/** The Yandex map, when that provider is selected; only one of the two refs is mounted. */
	readonly yamapRef = createRef<YaMapRef>()
	/** The OpenStreetMap map (MapLibre) and its camera, when that provider is selected. */
	readonly osmMapRef = createRef<MapRef>()
	readonly osmCameraRef = createRef<CameraRef>()
	photoCollection: { markers: MapMarker[] } = { markers: [] }
	/**
	 * The location permission, once the map's location button has asked for it: the OpenStreetMap
	 * map shows the user's position only with it, and would not learn of it otherwise until the tab
	 * is left and opened again.
	 */
	locationGranted = false
	/** A position is being asked for. */
	private locating = false
	coordinates: Region = keptRegion()
	yearsRange: YearsRangeType = MMKVStorage.get('RangeYears') ?? [1840, 2000]
	/** The place search in the field over the map. */
	readonly placeSearch = new PlaceSearch()
	/**
	 * The map's last camera, kept in memory only, for the next map built in this run: another
	 * provider picked, or the map screen mounted anew. A map of the provider that reported it starts
	 * from its exact centre and zoom; on Android, Google's map also starts from the camera of the
	 * provider chosen before it (see mapsCamera). `coordinates` is a box the map would fit into its
	 * own view, which need not give back the zoom the last map was left at. Set without an emit: a
	 * map reads it once, when it is built.
	 */
	camera: MapCamera | null = null
	private collectionTimeoutId: ReturnType<typeof setTimeout> | null = null
	/** Counts the marker requests: only the latest one's answer may reach the map. */
	private markersRequest = 0

	constructor(
		/** Told after the centre or the years change: the nearby-photos sheet follows them. */
		private readonly onAreaChange: () => void = () => {}
	) {
		super()
		// The markers of the region kept from the last launch.
		this.followCoordinates()
	}

	/**
	 * Asks for the markers of a new area. It follows `coordinates` alone: it runs once from the
	 * constructor and then from setCoordinate, the only place they change.
	 */
	private followCoordinates() {
		if (!this.coordinates) return
		if (this.collectionTimeoutId) clearTimeout(this.collectionTimeoutId)
		// The first request, for the region kept from the last launch, goes out at once: only
		// the map's moves need to settle first.
		if (this.markersRequest === 0) {
			this.getPhotoCollection()
			return
		}
		this.collectionTimeoutId = setTimeout(() => this.getPhotoCollection(), 300)
	}

	setYearsRange = (years: [number, number]) => {
		// Only another array counts as other years: the same one set again changes nothing.
		const changed = years !== this.yearsRange
		this.yearsRange = years
		MMKVStorage.set('RangeYears', years)
		if (!changed) return
		// The markers of the old years go, and those of the new ones are asked for at once.
		this.photoCollection = { markers: [] }
		this.emit()
		this.getPhotoCollection()
		this.onAreaChange()
	}

	/**
	 * The camera for a react-native-maps map to start from: its own, if one of those reported last.
	 * On Android, after another provider's map, that map's camera: Yandex's zoom levels differ from
	 * Google's close up (see yandexScale), and MapLibre's are one less (MAPLIBRE_ZOOM_OFFSET).
	 * Started from `coordinates`, Google fits the whole box into the view, and the box those maps
	 * report is taller than the view (see regionFromView and regionFromCamera), so the map came up
	 * further out, the more so the further out and the nearer a pole. Apple's map on iOS takes an
	 * altitude rather than a zoom, and starts from `coordinates`.
	 */
	get mapsCamera(): Camera | undefined {
		const last = this.camera
		if (!last) return undefined
		if (last.provider === 'maps') return last.camera
		if (Platform.OS !== 'android') return undefined
		const center =
			last.provider === 'yandex'
				? { latitude: last.lat, longitude: last.lon }
				: { latitude: last.lat, longitude: last.lng }
		const zoom =
			last.provider === 'yandex'
				? mercatorFromYandexZoom(last.zoom, last.lat)
				: last.zoom + MAPLIBRE_ZOOM_OFFSET
		return { center, zoom, heading: 0, pitch: 0 }
	}

	/** The camera for a Yandex map to start from, if one reported last; it goes to the native map. */
	get yandexCamera() {
		if (this.camera?.provider !== 'yandex') return undefined
		const { lat, lon, zoom } = this.camera
		return { lat, lon, zoom }
	}

	/** The camera for an OpenStreetMap map to start from, if one reported last. */
	get osmCamera() {
		if (this.camera?.provider !== 'osm') return undefined
		const { lng, lat, zoom } = this.camera
		return { lng, lat, zoom }
	}

	/** Keeps the camera an OpenStreetMap map reports (see `camera`). */
	setOsmCamera = (camera: { lng: number; lat: number; zoom: number }) => {
		this.camera = { provider: 'osm', ...camera }
	}

	/** Keeps the camera a react-native-maps map reports (see `camera`). */
	setMapsCamera = (camera: Camera) => {
		this.camera = { provider: 'maps', camera }
	}

	/** Keeps the camera a Yandex map reports (see `camera`). */
	setYandexCamera = (camera: { lat: number; lon: number; zoom: number }) => {
		this.camera = { provider: 'yandex', ...camera }
	}

	setCoordinate = (cord: Region) => {
		const prev = this.coordinates
		// The map re-emits onRegionChangeComplete with an unchanged region when its view is
		// reattached (e.g. returning to the tab). Taking the equal-but-new object would refetch the
		// markers, which visibly redraws the whole map.
		if (
			prev &&
			prev.latitude === cord.latitude &&
			prev.longitude === cord.longitude &&
			prev.latitudeDelta === cord.latitudeDelta &&
			prev.longitudeDelta === cord.longitudeDelta
		) {
			return
		}
		this.coordinates = cord
		MMKVStorage.set('RegionString', this.coordinates)
		settleGoogleMark(cord)
		// The screen reads it as the map's starting region.
		this.emit()
		this.followCoordinates()
		this.onAreaChange()
	}

	/**
	 * Goes to a place found through Google's search. The region the map then keeps across launches
	 * is that place's coordinates, which Google's terms let an app keep for 30 days at most (Maps
	 * Service Specific Terms 16.2): marked here, dropped by keptRegion once it is older, and the mark
	 * cleared as soon as the map has moved away from the place.
	 */
	goToGooglePlace = (latitude: number, longitude: number) => {
		MMKVStorage.set('googlePlaceMark', { at: Date.now(), latitude, longitude })
		this.goToLocation(latitude, longitude)
	}

	goToLocation = (latitude: number, longitude: number) => {
		Keyboard.dismiss()
		this.placeSearch.clearResults()
		const zoomLevel = 16
		const altitude =
			Platform.OS === 'ios' ? zoomLevelToAltitude(zoomLevel) : undefined
		const camera = {
			center: {
				latitude,
				longitude
			},
			heading: 0,
			pitch: 0,
			...(Platform.OS === 'ios' ? { altitude } : { zoom: zoomLevel })
		}
		if (MapStore.mapProvider === 'yandex') {
			this.yamapRef.current?.setCenter(
				{ lat: latitude, lon: longitude },
				16,
				0,
				0,
				2000,
				'SMOOTH'
			)
			return
		}
		if (MapStore.mapProvider === 'osm') {
			this.osmCameraRef.current?.flyTo({
				center: [longitude, latitude],
				zoom: zoomLevel - OSM_GO_TO_ZOOM_OFFSET,
				duration: 2000
			})
			return
		}
		if (this.mapRef.current) {
			this.mapRef.current.animateCamera(camera, { duration: 2000 })
		}
	}

	zoomToCluster = async (latitude: number, longitude: number) => {
		if (MapStore.mapProvider === 'yandex') {
			const yamap = this.yamapRef.current
			if (!yamap) return
			const { zoom } = await yamap.getCameraPosition()
			yamap.setCenter(
				{ lat: latitude, lon: longitude },
				zoom + 1,
				0,
				0,
				500,
				'SMOOTH'
			)
			return
		}
		if (MapStore.mapProvider === 'osm') {
			const zoom = await this.osmMapRef.current?.getZoom()
			if (zoom === undefined) return
			this.osmCameraRef.current?.easeTo({
				center: [longitude, latitude],
				zoom: Math.min(zoom + 1, OSM_MAX_ZOOM),
				duration: 500
			})
			return
		}
		const map = this.mapRef.current
		if (!map) return
		// Step from the camera's own zoom rather than from `getZoom(latitudeDelta)`: that helper
		// buckets the delta for the API's `z` parameter and reads about one level lower than the
		// camera actually is, so near zoom 17 it kept asking the camera to move where it already was
		// and tapping a cluster did nothing. Halving the altitude is one zoom level on iOS.
		const current = await map.getCamera()
		const step =
			Platform.OS === 'ios'
				? {
						altitude: Math.max(
							(current.altitude ?? zoomLevelToAltitude(16)) / 2,
							MIN_ALTITUDE
						)
					}
				: {
						zoom: (current.zoom ?? getZoom(this.coordinates.latitudeDelta)) + 1
					}
		map.animateCamera(
			{ center: { latitude, longitude }, heading: 0, pitch: 0, ...step },
			{ duration: 500 }
		)
	}

	setLocationGranted = (granted: boolean) => {
		this.locationGranted = granted
		this.emit()
	}

	getCurrentLocation = async () => {
		// Only one at a time: pressed again while it waits, the button does not start another.
		if (this.locating) return
		this.locating = true
		try {
			const { status } = await Location.requestForegroundPermissionsAsync()
			this.setLocationGranted(status === 'granted')
			if (status !== 'granted') {
				forgetWidgetLocation()
				return
			}
			const position =
				(await Location.getLastKnownPositionAsync()) ?? (await this.waitForPosition())
			const { coords } = position
			this.goToLocation(coords.latitude, coords.longitude)
			shareLocationWithWidget(coords.latitude, coords.longitude, position.timestamp)
		} catch {
			// The device cannot tell where it is: no fix indoors, location services off.
			Alert.alert(t('common.error'), t('map.locationError'))
		} finally {
			this.locating = false
		}
	}

	/** The position, or a rejection once it has been waited for long enough. */
	private waitForPosition = async () => {
		let timer: ReturnType<typeof setTimeout> | undefined
		const timeout = new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(new Error('No position')), LOCATION_TIMEOUT_MS)
		})
		try {
			// The race settles for both: a position that comes after the timeout is dropped.
			return await Promise.race([
				Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }),
				timeout
			])
		} finally {
			clearTimeout(timer)
		}
	}

	getPhotoCollection = async () => {
		// While the map moves, an older request may answer after a newer one: its area is gone.
		const request = ++this.markersRequest
		try {
			const zoom = getZoom(this.coordinates.latitudeDelta)
			if (ApiStore.showCluster === 'yes') {
				const paramsClustersApi: getClustersPhotosProps = {
					polygons: getPolygons(this.coordinates),
					yearStart: this.yearsRange[0],
					yearEnd: this.yearsRange[1],
					zoom
				}
				const markers = await ApiService.getPhotosClusters(paramsClustersApi)
				if (request !== this.markersRequest) return
				this.photoCollection = { markers: dedupeMarkers(markers) }
				this.emit()
				return
			}
			if (this.photoCollection.markers.length > MapStore.maxPhotoOnMap) {
				this.photoCollection = { markers: [] }
				this.emit()
			}
			const params: getPhotoListProps = {
				latitude: this.coordinates.latitude,
				longitude: this.coordinates.longitude,
				limit: ApiStore.requestCountPhoto,
				distance: ApiStore.maxDistance,
				yearStart: this.yearsRange[0],
				yearEnd: this.yearsRange[1]
			}
			const photoArray = await ApiService.getPhotoList(params)
			if (request !== this.markersRequest) return
			const newPhotos: PhotoMarker[] = photoArray.map(photo => ({
				...photo,
				_type: 'photo'
			}))
			// The markers already on the map come first, so a photo they hold keeps its object and its
			// marker is not drawn again.
			this.photoCollection = {
				markers: dedupeMarkers([...this.photoCollection.markers, ...newPhotos])
			}
			this.emit()
		} catch (error) {
			// Panning offline fails every request on the way: only the last one tells.
			if (request === this.markersRequest) {
				Alert.alert(t('common.error'), t('map.markersError'))
			}
		}
	}
}
