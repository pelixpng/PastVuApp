import type { ComponentProps } from 'react'
import type { MapLibreMap as MapLibreMapType } from './MapLibreMap'

let MapLibreMap: typeof MapLibreMapType | undefined

/**
 * The OpenStreetMap map, with MapLibre loaded only when it is first shown: imported up front, its
 * modules would start the map engine (on Android a 10 MB native library and its cache) at every
 * launch, for users who never choose OpenStreetMap.
 */
export const OsmMap = (props: ComponentProps<typeof MapLibreMapType>) => {
	MapLibreMap ??= (require('./MapLibreMap') as typeof import('./MapLibreMap')).MapLibreMap
	return <MapLibreMap {...props} />
}
