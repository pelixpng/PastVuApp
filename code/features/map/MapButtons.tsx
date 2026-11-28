import { FC, memo, useState } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { useTheme } from 'expo-router'
import Animated, {
	Extrapolation,
	interpolate,
	SharedValue,
	useAnimatedReaction,
	useAnimatedStyle
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { FontAwesome5, MaterialIcons } from '../../core/components/ui/icons'
import { LocationButton } from '../../core/components/map/LocationButton'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import { MapProviderButton } from './MapProviderButton'
import { PANEL } from './panelState'

/** Bottom of the column with the sheet closed: clear of the years slider. */
const BOTTOM = 103
/** Between the two buttons, and between the column and the sheet under it. */
const GAP = 12
/** How far the sheet is pulled past collapsed before the buttons are gone. */
const FADE_DISTANCE = 48

type MapButtonsProps = {
	/** Room kept under the column for a credit drawn on the map's edge (OpenStreetMap's). */
	attributionRoom?: number
	/** How much of the nearby sheet shows above the bottom of the screen. */
	sheetHeight: SharedValue<number>
	collapsedHeight: number
	tabBarHeight: number
	nearbyOpen: boolean
	onToggleNearby: () => void
	onLocate: () => void
	/**
	 * The buttons stand in a row in the map's panel (MapButtonRow). The round ones then show only on
	 * the open sheet, which covers the row: from this height of it on.
	 */
	rowCoveredAt?: number
}

/**
 * A narrow window's round buttons, nearby photos over my location. They ride on top of the nearby
 * sheet, and fade out as it is pulled up past collapsed, where they would run into the search field.
 * A wide window has none: its sheet does not cover the row in the panel.
 */
export const MapButtons: FC<MapButtonsProps> = memo(({
	attributionRoom = 0,
	sheetHeight,
	collapsedHeight,
	tabBarHeight,
	nearbyOpen,
	onToggleNearby,
	onLocate,
	rowCoveredAt
}) => {
	useStore(LocaleStore)
	const { colors } = useTheme()
	const [hidden, setHidden] = useState(rowCoveredAt !== undefined)

	useAnimatedReaction(
		() =>
			sheetHeight.value > collapsedHeight + FADE_DISTANCE / 2 ||
			(rowCoveredAt !== undefined && sheetHeight.value < rowCoveredAt),
		(now, before) => {
			if (now !== before) scheduleOnRN(setHidden, now)
		}
	)

	const style = useAnimatedStyle(() => {
		const height = sheetHeight.value
		// The sheet is measured from the bottom of the screen, this column from the top of the tab
		// bar: it moves once the sheet's edge comes up to it.
		const lift = Math.max(0, height - tabBarHeight + GAP - BOTTOM)
		const overExpanded = interpolate(
			height,
			[collapsedHeight, collapsedHeight + FADE_DISTANCE],
			[1, 0],
			Extrapolation.CLAMP
		)
		const overRow =
			rowCoveredAt === undefined
				? 1
				: interpolate(
						height,
						[rowCoveredAt - FADE_DISTANCE, rowCoveredAt],
						[0, 1],
						Extrapolation.CLAMP
					)
		return {
			transform: [{ translateY: -lift }],
			opacity: Math.min(overExpanded, overRow)
		}
	})

	return (
		<Animated.View
			// Raised by the credit's room, so the credit fits under it at rest and on the sheet alike.
			style={[s.container, { bottom: BOTTOM + attributionRoom }, style]}
			pointerEvents={hidden ? 'none' : 'box-none'}
			accessibilityElementsHidden={hidden}
			importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
		>
			{/* Same look as LocationButton. */}
			<TouchableOpacity
				style={[s.button, { backgroundColor: colors.backgroundApp }]}
				onPress={onToggleNearby}
				accessibilityRole="button"
				accessibilityLabel={t('map.nearbyButton')}
				accessibilityState={{ expanded: nearbyOpen }}
			>
				<MaterialIcons
					name="photo-library"
					size={24}
					color={nearbyOpen ? colors.basePrimary : colors.textFirst}
				/>
			</TouchableOpacity>
			<Spacer height={GAP} />
			<LocationButton onPress={onLocate} />
		</Animated.View>
	)
})

type MapButtonRowProps = Pick<MapButtonsProps, 'nearbyOpen' | 'onToggleNearby' | 'onLocate'> & {
	onSearch: () => void
	onPickProvider: () => void
}

/** The same two, the search and the map's provider in a row, in the map's panel. */
export const MapButtonRow: FC<MapButtonRowProps> = memo(
	({ nearbyOpen, onToggleNearby, onLocate, onSearch, onPickProvider }) => {
		useStore(LocaleStore)
		const { colors } = useTheme()
		const button = [row.button, { backgroundColor: colors.baseFifth }]
		return (
			<View style={row.container}>
				<TouchableOpacity
					style={button}
					onPress={onSearch}
					accessibilityRole="button"
					accessibilityLabel={t('map.searchPlaceholder')}
				>
					<MaterialIcons name="search" size={24} color={colors.textFirst} />
				</TouchableOpacity>
				<TouchableOpacity
					style={button}
					onPress={onToggleNearby}
					accessibilityRole="button"
					accessibilityLabel={t('map.nearbyButton')}
					accessibilityState={{ expanded: nearbyOpen }}
				>
					<MaterialIcons
						name="photo-library"
						size={24}
						color={nearbyOpen ? colors.basePrimary : colors.textFirst}
					/>
				</TouchableOpacity>
				<TouchableOpacity
					style={button}
					onPress={onLocate}
					accessibilityRole="button"
				>
					<FontAwesome5 name="location-arrow" size={20} color={colors.textFirst} />
				</TouchableOpacity>
				<MapProviderButton style={button} onPress={onPickProvider} />
			</View>
		)
	}
)

const s = StyleSheet.create({
	container: { position: 'absolute', right: 8, bottom: BOTTOM },
	button: { padding: 16, borderRadius: 100 }
})

const row = StyleSheet.create({
	// The bar's full width, a quarter for each button as for each tab, so they stand over the tabs'
	// icons.
	container: { flexDirection: 'row', marginTop: PANEL.rowGap, marginHorizontal: -PANEL.side },
	button: {
		flex: 1,
		// Equal on both sides, so a button stays centred over its tab: 12 between two, 6 at the edges.
		marginHorizontal: 6,
		height: PANEL.row,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center'
	}
})
