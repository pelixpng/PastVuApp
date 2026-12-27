import { FC, useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useTheme } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MaterialIcons } from '../../core/components/ui/icons'
import { SearchFieldBesideCamera } from '../../core/components/map/SearchPlace'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import { GooglePlaceCard } from '../../modules/places-ui'

type GooglePlaceOverlayProps = {
	placeId: string
	goToLocation: (latitude: number, longitude: number) => void
	onClose: () => void
	/** As the search field's (see SearchPlace): the wide map's left column, or the whole width. */
	column?: { left: number; width: number }
	besideCamera?: SearchFieldBesideCamera | null
}

/** Before the card has said how tall it wants to be. */
const MIN_HEIGHT = 72

/**
 * Google's card for the place picked in its search, where the search field stands, with a cross to
 * close it. The map goes to the place once the card has it: Google's terms let a place found
 * through its search reach a map not Google's only through its own components, attribution and
 * all, so the card is the way it comes, not a request of ours (see modules/places-ui).
 */
export const GooglePlaceOverlay: FC<GooglePlaceOverlayProps> = ({
	placeId,
	goToLocation,
	onClose,
	column,
	besideCamera
}) => {
	useStore(LocaleStore)
	const { colors, dark } = useTheme()
	const { top } = useSafeAreaInsets()
	const [height, setHeight] = useState(MIN_HEIGHT)
	// Google's card could not load the place (network, quota): a line in its place, not an empty frame.
	const [failed, setFailed] = useState(false)
	if (!GooglePlaceCard) return null
	return (
		<View
			style={[
				s.container,
				{ top: besideCamera?.top ?? top },
				column
					? { width: column.width, left: column.left }
					: {
							width: '100%',
							paddingLeft: besideCamera?.paddingLeft ?? 16,
							paddingRight: besideCamera?.paddingRight ?? 16
						}
			]}
		>
			<View style={[s.card, { backgroundColor: colors.backgroundApp }]}>
				{failed ? (
					<Text style={[s.flexOne, s.error, { color: colors.textSecond }]}>
						{t('map.searchError')}
					</Text>
				) : (
					<GooglePlaceCard
						placeId={placeId}
						dark={dark}
						style={[s.flexOne, { height: Math.max(height, MIN_HEIGHT) }]}
						onContentSize={event => setHeight(event.nativeEvent.height)}
						onPlaceLoad={event =>
							goToLocation(event.nativeEvent.latitude, event.nativeEvent.longitude)
						}
						onPlaceError={() => setFailed(true)}
					/>
				)}
				<TouchableOpacity
					style={s.close}
					onPress={onClose}
					accessibilityRole="button"
					accessibilityLabel={t('common.close')}
				>
					<MaterialIcons name="close" size={22} color={colors.textThird} />
				</TouchableOpacity>
			</View>
		</View>
	)
}

const s = StyleSheet.create({
	container: { position: 'absolute', zIndex: 9 },
	card: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		borderRadius: 12,
		shadowColor: '#000',
		shadowOpacity: 0.12,
		shadowRadius: 8,
		shadowOffset: { width: 0, height: 2 }
	},
	flexOne: { flex: 1 },
	error: { paddingHorizontal: 16, paddingVertical: 14, fontSize: 14, fontWeight: '500' },
	close: { padding: 10 }
})
