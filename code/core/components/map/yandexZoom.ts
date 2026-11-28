// Yandex's zoom levels against the other maps', apart from MapKit itself: the store imports them too.

const RADIANS_PER_DEGREE = Math.PI / 180
/** Up to this level Yandex's scale is the plain Mercator one: 256 points for the world at zoom 0. */
const MERCATOR_UP_TO = 12
/** From this level on a point is as many meters at every latitude: as many as at REFERENCE_LATITUDE. */
const METERS_FROM = 15
const REFERENCE_LATITUDE = 55
/** The Mercator map's edge; past it the cosine below runs off to zero. */
const MAX_LATITUDE = 85

/** The scale factor from METERS_FROM on: a Mercator degree there against one at REFERENCE_LATITUDE. */
const closeUpScale = (latitude: number) => {
	const bounded = Math.min(Math.abs(latitude), MAX_LATITUDE)
	return (
		Math.cos(REFERENCE_LATITUDE * RADIANS_PER_DEGREE) /
		Math.cos(bounded * RADIANS_PER_DEGREE)
	)
}

/**
 * How many times more degrees a point of the Yandex map spans than one of a Mercator map (Google's,
 * OpenStreetMap's) of the same zoom level. MapKit does not document it; measured on Android by
 * moving the map a known number of pixels. At 41.06° and level 16.59 it is 0.7607, at 55.63° and 16
 * 1.0159, at 68.78° and 16 1.58475, and between levels 12 and 15 it grows in a straight line from 1.
 */
export const yandexScale = (zoom: number, latitude: number) => {
	const share = (zoom - MERCATOR_UP_TO) / (METERS_FROM - MERCATOR_UP_TO)
	return 1 + (closeUpScale(latitude) - 1) * Math.min(Math.max(share, 0), 1)
}

/** The Mercator level, as on Google's map, that shows what Yandex shows at its level `zoom`. */
export const mercatorFromYandexZoom = (zoom: number, latitude: number) =>
	zoom - Math.log2(yandexScale(zoom, latitude))

/** The Yandex level that shows what a Mercator map shows at its level `zoom`. */
export const yandexFromMercatorZoom = (zoom: number, latitude: number) => {
	if (zoom <= MERCATOR_UP_TO) return zoom
	if (zoom >= mercatorFromYandexZoom(METERS_FROM, latitude)) {
		return zoom + Math.log2(closeUpScale(latitude))
	}
	// Between the two the factor depends on the level looked for, so it is searched for.
	let low = MERCATOR_UP_TO
	let high = METERS_FROM
	for (let i = 0; i < 30; i++) {
		const middle = (low + high) / 2
		if (mercatorFromYandexZoom(middle, latitude) < zoom) low = middle
		else high = middle
	}
	return (low + high) / 2
}
