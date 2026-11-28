import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import type { StyleSpecification } from '@maplibre/maplibre-react-native'
import { Links } from '../../constants/links'
import { t } from '../../i18n'
import { AttributionCorner } from './attribution'

/**
 * The OpenStreetMap Foundation's own tiles. Its tile usage policy lets apps use them without asking,
 * on its terms: this exact URL (HTTPS, no a/b/c subdomains); a User-Agent naming the app, which
 * MapLibre sends by itself ("com.pelixpng.PastVuApp/<version> … MapLibre Android/…" on Android,
 * "PastVu/<version> …" from the bundle's name on iOS); caching by the server's headers, which
 * MapLibre's own cache keeps;
 * no prefetching (turned off in MapLibre by the patch in patches/) or offline packs; and the credit
 * always in sight. https://operations.osmfoundation.org/policies/tiles/
 */
const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
/** The deepest level the server renders; MapLibre scales its tiles up past it. */
const OSM_TILE_MAX_ZOOM = 19

/** OpenStreetMap's standard map: its raster tiles over the land colour they are drawn on. */
export const OSM_STYLE: StyleSpecification = {
	version: 8,
	sources: {
		osm: {
			type: 'raster',
			tiles: [OSM_TILE_URL],
			tileSize: 256,
			maxzoom: OSM_TILE_MAX_ZOOM,
			attribution: '© OpenStreetMap contributors'
		}
	},
	layers: [
		// Until the tiles come, and where one fails, the map shows OpenStreetMap's land colour, not black.
		{
			id: 'land',
			type: 'background',
			paint: { 'background-color': '#f2efe9' }
		},
		{ id: 'osm', type: 'raster', source: 'osm' }
	]
}

type OsmAttributionProps = {
	/** From the map's bottom edge: just above what covers it. */
	bottom: number
	/**
	 * In a wide window the column with the panel, whose right edge it keeps to; in a narrow one the
	 * screen's.
	 */
	column?: { left: number; width: number }
	/** The map's free bottom-right corner instead of `bottom` and `column`. */
	corner?: AttributionCorner
}

/**
 * The credit OpenStreetMap's licence asks for, on the map and always in sight, linking to its
 * copyright page. The tiles are always light, so are its colours, whatever the app's theme. Its
 * room over the map's edge is fixed (OSM_ATTRIBUTION_ROOM), so large text sizes grow it only so far.
 */
export const OsmAttribution = ({ bottom, column, corner }: OsmAttributionProps) => (
	<View
		pointerEvents="box-none"
		style={[
			s.row,
			corner
				? corner
				: [{ bottom }, column ? { left: column.left, width: column.width } : s.phoneRow]
		]}
	>
		<TouchableOpacity
			accessibilityRole="link"
			accessibilityLabel={t('about.osmCopyright')}
			hitSlop={8}
			onPress={() => Linking.openURL(Links.osmCopyright)}
		>
			<Text style={s.text} maxFontSizeMultiplier={1.3}>
				© OpenStreetMap
			</Text>
		</TouchableOpacity>
	</View>
)

const s = StyleSheet.create({
	row: { position: 'absolute', alignItems: 'flex-end' },
	phoneRow: { right: 16 },
	text: {
		fontSize: 11,
		color: '#333333',
		backgroundColor: 'rgba(255, 255, 255, 0.75)',
		borderRadius: 4,
		overflow: 'hidden',
		paddingHorizontal: 5,
		paddingVertical: 2
	}
})
