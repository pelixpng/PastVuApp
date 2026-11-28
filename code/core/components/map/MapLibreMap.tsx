import {
	Camera,
	GeoJSONSource,
	Images,
	Layer,
	Map as MapLibreView,
	NativeUserLocation,
	type CameraRef,
	type MapRef,
	type ViewState
} from '@maplibre/maplibre-react-native'
import { AppState, LayoutChangeEvent, StyleSheet, View } from 'react-native'
import { RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { useIsFocused } from 'expo-router'
import * as Location from 'expo-location'
import { Region } from 'react-native-maps'
import { MapMarker } from '../../types/apiPhotoList'
import { markerKey } from '../../services/mapMarkers'
import { wrapLongitude } from '../../utils/getMapData'
import { useRootSize } from '../../hooks/useRootSize'
import { useDarkStatusBar } from '../../hooks/useDarkStatusBar'
import { AttributionCorner } from './attribution'
import { YEARS_SLIDER_HEIGHT } from './YearsSlider'
import { OSM_STYLE, OsmAttribution } from './OpenStreetMap'
import { OSM_MAX_ZOOM, OSM_MIN_ZOOM } from './osmConstants'

/** MapLibre's world at zoom 0, in points (Google's is 256). */
const WORLD_SIZE = 512
/** The furthest the map's centre goes towards a pole: MapLibre's map ends at 85.05°. */
const MAX_LATITUDE = 85

/** The camera as PhotoMap keeps it, for the next map to start from. */
export type OsmCamera = { lng: number; lat: number; zoom: number }
type Size = { width: number; height: number }
type MarkerFeature = GeoJSON.Feature<GeoJSON.Point>

type Props = {
	mapRef: RefObject<MapRef | null>
	cameraRef: RefObject<CameraRef | null>
	markers: MapMarker[]
	initialRegion: Region
	/** Where a map built again in this session starts instead of `initialRegion` (see PhotoMap.camera). */
	initialCamera?: OsmCamera
	onRegionChangeComplete: (region: Region) => void
	/** The camera after each move, for the next map to start from. */
	onCameraChange?: (camera: OsmCamera) => void
	onShowPhoto: (cid: string, title: string) => void
	onGoToLocation: (lat: number, lng: number) => void
	/**
	 * How far up from the map's bottom edge something covers it, in points: its panel, or the
	 * nearby-photos sheet. Without it, the years slider does (iPhone Duo's cover display). The credit
	 * goes just above it.
	 */
	bottomInset?: number
	/** In a wide window, the column with the panel: the credit keeps to its right edge. */
	attributionColumn?: { left: number; width: number }
	/** The map's free bottom-right corner: the credit goes there instead. */
	attributionCorner?: AttributionCorner
	/** The location permission, as the map's own location button last got it (see PhotoMap). */
	locationGranted?: boolean
	/**
	 * Whether the status bar lies over this map: in a narrow window always, in a wide one unless the
	 * post's panel covers the top.
	 */
	statusBarOverMap?: boolean
}

/**
 * The view as the react-native-maps region the rest of the app thinks in. The latitude span is
 * twice the larger half of the view: getPolygons centres the box on the camera, and on the Mercator
 * map the half towards the pole spans fewer degrees than the half towards the equator, so the
 * plain span would leave a band along one edge without markers. The centre and the longitude span
 * are exact, and a new map starts from those (see startFromRegion).
 */
const regionFromView = ({
	center,
	bounds
}: Pick<ViewState, 'center' | 'bounds'>): Region => {
	const [west, south, east, north] = bounds
	const [longitude, latitude] = center
	let longitudeDelta = east - west
	if (longitudeDelta < 0) longitudeDelta += 360
	return {
		latitude,
		longitude: wrapLongitude(longitude),
		latitudeDelta: 2 * Math.max(north - latitude, latitude - south),
		longitudeDelta: Math.min(longitudeDelta, 360)
	}
}

/**
 * Where a map with no camera of its own starts (the first launch, or after another map): the
 * region's centre, at the zoom that fits its longitude span into the map's width. Not the region's
 * box: fitted, its doubled latitude span moved the map towards the pole and further out on every
 * launch, and a box at the edge of the world could come out upside down.
 */
const startFromRegion = (region: Region, width: number) => {
	const span =
		region.longitudeDelta > 0 ? Math.min(region.longitudeDelta, 360) : 360
	const zoom = Math.log2((360 * width) / (WORLD_SIZE * span))
	const latitude = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, region.latitude))
	return {
		center: [wrapLongitude(region.longitude), latitude] as [number, number],
		zoom: Math.max(OSM_MIN_ZOOM, Math.min(OSM_MAX_ZOOM, zoom))
	}
}

/**
 * The marker nearest the touch. MapLibre hands over every feature within its 44-point hit box,
 * topmost first, so in a dense spot the first one could be a neighbour of the marker tapped.
 */
const nearestFeature = (features: GeoJSON.Feature[], [lng, lat]: [number, number]) => {
	const xScale = Math.cos((lat * Math.PI) / 180)
	let nearest: MarkerFeature | undefined
	let best = Infinity
	for (const feature of features) {
		if (feature.geometry?.type !== 'Point') continue
		const [x, y] = (feature as MarkerFeature).geometry.coordinates
		const distance = ((x - lng) * xScale) ** 2 + (y - lat) ** 2
		if (distance < best) {
			best = distance
			nearest = feature as MarkerFeature
		}
	}
	return nearest
}

/**
 * OpenStreetMap, drawn by MapLibre on both platforms: its own engine, since on Android
 * react-native-maps can only draw with Google's SDK, whose terms forbid a non-Google map in it.
 * Loaded only once OpenStreetMap is chosen (see OsmMap).
 *
 * The photos are one GeoJSON source drawn by two symbol layers, from the same marker images as the
 * other maps (the app's own image assets, by name): arrows turned to the photo's direction, and the
 * server's clusters, whose images carry their count. Thousands of native marker views would be far
 * slower. The map stays light whatever the app's theme: OpenStreetMap's tiles have no dark style.
 */
export const MapLibreMap = ({
	mapRef,
	cameraRef,
	markers,
	initialRegion,
	initialCamera,
	onRegionChangeComplete,
	onCameraChange,
	onShowPhoto,
	onGoToLocation,
	bottomInset,
	attributionColumn,
	attributionCorner,
	locationGranted,
	statusBarOverMap
}: Props) => {
	const root = useRootSize()
	// The map is light in the dark theme too: the white icons the theme gives the status bar would
	// vanish on it.
	useDarkStatusBar(!!statusBarOverMap)

	// The location puck only while the map is in front and the user has allowed it, as on the other
	// maps: MapLibre does not ask for the permission itself. Asked again when the app comes back to
	// the front, as it may come from the system's settings.
	const isFocused = useIsFocused()
	const [locationAllowed, setLocationAllowed] = useState(false)
	useEffect(() => {
		if (!isFocused) return
		let cancelled = false
		const check = () =>
			Location.getForegroundPermissionsAsync()
				.then(({ granted }) => !cancelled && setLocationAllowed(granted))
				.catch(() => undefined)
		check()
		const subscription = AppState.addEventListener('change', state => {
			if (state === 'active') check()
		})
		return () => {
			cancelled = true
			subscription.remove()
		}
	}, [isFocused])
	const showsLocation = isFocused && (locationAllowed || !!locationGranted)

	// Where the map starts, taken once: a later render must not move it under the user's finger.
	const initialViewState = useRef(
		initialCamera
			? {
					center: [initialCamera.lng, initialCamera.lat] as [number, number],
					zoom: initialCamera.zoom
				}
			: startFromRegion(initialRegion, root.width)
	).current

	const reportView = (view: Pick<ViewState, 'center' | 'bounds' | 'zoom'>) => {
		onRegionChangeComplete(regionFromView(view))
		onCameraChange?.({
			lng: view.center[0],
			lat: view.center[1],
			zoom: view.zoom
		})
	}

	// After a turn, a resized window or iPhone Duo folding, the view changes size without the camera
	// moving, so no move is reported: the new view is asked for and sent. The store ignores an
	// unchanged region. Only once the map has loaded: before that the native map is not there to ask.
	const loaded = useRef(false)
	const size = useRef<Size | undefined>(undefined)
	const onLayout = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout
		const previous = size.current
		size.current = { width, height }
		if (
			!loaded.current ||
			!previous ||
			(previous.width === width && previous.height === height)
		) {
			return
		}
		try {
			mapRef.current
				?.getViewState()
				.then(reportView)
				.catch(() => undefined)
		} catch {
			// The native map went away between the layout and the call.
		}
	}

	const shape = useMemo<GeoJSON.FeatureCollection>(
		() => ({
			type: 'FeatureCollection',
			features: markers.map(marker => ({
				type: 'Feature',
				id: markerKey(marker),
				geometry: {
					type: 'Point',
					coordinates: [marker.location.longitude, marker.location.latitude]
				},
				properties:
					marker._type === 'photo'
						? {
								kind: 'photo',
								icon: marker.marker[0],
								dir: marker.dir ?? 0,
								cid: marker.cid,
								title: marker.title
							}
						: {
								kind: 'cluster',
								icon: marker.marker[0],
								lat: marker.location.latitude,
								lng: marker.location.longitude
							}
			}))
		}),
		[markers]
	)
	// The images the markers on the map use, from the app's assets by name.
	const images = useMemo(() => {
		const names: Record<string, string> = {}
		for (const marker of markers) names[marker.marker[0]] = marker.marker[0]
		return names
	}, [markers])

	return (
		<View style={s.flexOne} onLayout={onLayout}>
			<MapLibreView
				ref={mapRef}
				style={s.flexOne}
				mapStyle={OSM_STYLE}
				// The credit is the app's own, always in sight; MapLibre's info button and logo are not
				// needed for OpenStreetMap's licence.
				attribution={false}
				logo={false}
				compass={false}
				// Markers point in the photo's direction, so the map keeps north up, as the other maps do.
				touchRotate={false}
				touchPitch={false}
				// A TextureView: panels over a SurfaceView let the map show through on Android (see
				// modules/window-region).
				androidView="texture"
				onDidFinishLoadingMap={() => {
					loaded.current = true
				}}
				onRegionDidChange={e => reportView(e.nativeEvent)}
			>
				<Camera
					ref={cameraRef}
					initialViewState={initialViewState}
					minZoom={OSM_MIN_ZOOM}
					maxZoom={OSM_MAX_ZOOM}
				/>
				<Images images={images} />
				<GeoJSONSource
					id="pastvu-markers"
					data={shape}
					onPress={e => {
						const p = nearestFeature(e.nativeEvent.features, e.nativeEvent.lngLat)?.properties
						if (!p) return
						if (p.kind === 'photo') onShowPhoto(String(p.cid), String(p.title))
						else onGoToLocation(Number(p.lat), Number(p.lng))
					}}
				>
					<Layer
						id="pastvu-clusters"
						type="symbol"
						filter={['==', ['get', 'kind'], 'cluster']}
						layout={{
							'icon-image': ['get', 'icon'],
							'icon-allow-overlap': true,
							'icon-ignore-placement': true
						}}
					/>
					<Layer
						id="pastvu-photos"
						type="symbol"
						filter={['==', ['get', 'kind'], 'photo']}
						layout={{
							'icon-image': ['get', 'icon'],
							'icon-rotate': ['get', 'dir'],
							'icon-rotation-alignment': 'map',
							'icon-allow-overlap': true,
							'icon-ignore-placement': true
						}}
					/>
				</GeoJSONSource>
				{showsLocation && <NativeUserLocation />}
			</MapLibreView>
			<OsmAttribution
				bottom={(bottomInset ?? YEARS_SLIDER_HEIGHT) + 8}
				column={attributionColumn}
				corner={attributionCorner}
			/>
		</View>
	)
}

const s = StyleSheet.create({
	flexOne: { flex: 1 }
})
