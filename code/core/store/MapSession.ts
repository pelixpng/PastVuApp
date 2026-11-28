import { NearbySearch } from './NearbySearch'
import { PhotoMap } from './PhotoMap'

/**
 * The one photo map of the app and its nearby-photos sheet, the same in either width. Kept apart
 * from the map screen, which only draws them: the markers, the place search and the open sheet
 * belong to the app's run, not to one form of the screen.
 */
class MapSession {
	/**
	 * The map's area, years and markers, the place search and the camera. It tells the sheet when
	 * the centre or the years change.
	 */
	readonly map = new PhotoMap(() => this.nearby.areaChanged())
	/** The nearby-photos sheet; it follows the map's centre and years while open. */
	readonly nearby = new NearbySearch(
		() => this.map.coordinates,
		() => this.map.yearsRange
	)
}

let session: MapSession | null = null

/** Created by the map screen, not at import, so the markers wait for it to need them. */
export const mapSession = () => (session ??= new MapSession())
