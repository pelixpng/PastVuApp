import { Platform } from 'react-native'

// OpenStreetMap's numbers, apart from MapLibre itself: the store and the screens import them at
// start, and nothing of the map engine should load until OpenStreetMap is actually chosen.

/**
 * MapLibre's zoom levels are one less than Google's and Apple's for the same scale: its world is 512
 * points wide at zoom 0, theirs 256. The app's zoom numbers are in their scale. Yandex's are the same
 * up to level 12, and drift from them further in (see yandexScale).
 */
export const MAPLIBRE_ZOOM_OFFSET = 1
/**
 * How much lower a MapLibre level the map flies to than the app's level for a place (search, my
 * location). On Android that is MAPLIBRE_ZOOM_OFFSET, which matches the Google map there. On iOS the
 * app sends Apple's map by camera altitude (zoomLevelToAltitude) instead, which comes out about half
 * a level closer: measured on iPhone, Apple shows 0.00728° of longitude at 59.94° across a map 466 pt
 * wide for level 16, which is MapLibre's 15.46.
 */
export const OSM_GO_TO_ZOOM_OFFSET =
	Platform.OS === 'ios' ? 0.55 : MAPLIBRE_ZOOM_OFFSET
/** The furthest out the map zooms: about where Apple's map stops (10,000 km above the ground). */
export const OSM_MIN_ZOOM = 3 - MAPLIBRE_ZOOM_OFFSET
/**
 * The closest the map zooms, in MapLibre's scale: Google's 20. The server's tiles end at 19, so the
 * last level shows them scaled up.
 */
export const OSM_MAX_ZOOM = 20 - MAPLIBRE_ZOOM_OFFSET
/** The credit's height and the room kept above it, for what stands over the map's bottom edge. */
export const OSM_ATTRIBUTION_ROOM = 22
