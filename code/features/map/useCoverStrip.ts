import { useLayoutEffect } from 'react'
import { Platform } from 'react-native'
import { useNavigation, useTheme } from 'expo-router'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'

type CoverStripOptions = {
	/** Whether the map is the one on iPhone Duo's cover display: see useMapPanelMode. */
	cover: boolean
	/** Shown: the map is the tab in front, nothing on it would be under the buttons. */
	shown: boolean
	nearbyOpen: boolean
	onSearch: () => void
	onToggleNearby: () => void
	onLocate: () => void
	onPickProvider: () => void
}

/**
 * iPhone Duo's cover display has a vertical bar on the right, the camera, the clock and the signal
 * above. Buttons of the navigation bar are laid out there by the system, as a photo's are, so the
 * map's own are put there as real ones: iOS 26's glass, above the map, and no round buttons over it.
 * The map has no navigation bar of its own: it is the root stack's, transparent and empty but for
 * these, and up only while the buttons are. Touches in its empty part reach the map.
 */
export const useCoverStrip = ({
	cover,
	shown,
	nearbyOpen,
	onSearch,
	onToggleNearby,
	onLocate,
	onPickProvider
}: CoverStripOptions) => {
	useStore(LocaleStore)
	const { colors } = useTheme()
	const navigation = useNavigation()
	const on = Platform.OS === 'ios' && cover && shown
	useLayoutEffect(() => {
		const root = navigation.getParent()
		if (!root) return
		root.setOptions(
			on
				? {
						headerShown: true,
						headerTransparent: true,
						headerStyle: { backgroundColor: 'transparent' },
						title: '',
						unstable_headerRightItems: () => [
							{
								type: 'button',
								label: t('map.searchPlaceholder'),
								icon: { type: 'sfSymbol', name: 'magnifyingglass' },
								tintColor: colors.textFirst,
								onPress: onSearch
							},
							{
								type: 'button',
								label: t('map.nearbyButton'),
								icon: { type: 'sfSymbol', name: 'photo.on.rectangle' },
								tintColor: nearbyOpen ? colors.basePrimary : colors.textFirst,
								onPress: onToggleNearby
							},
							{
								type: 'button',
								label: '',
								icon: { type: 'sfSymbol', name: 'location' },
								tintColor: colors.textFirst,
								onPress: onLocate
							},
							{
								type: 'button',
								label: t('appSettings.mapProviderSection'),
								icon: { type: 'sfSymbol', name: 'square.3.layers.3d' },
								tintColor: colors.textFirst,
								onPress: onPickProvider
							}
						]
					}
				: { headerShown: false, unstable_headerRightItems: undefined }
		)
	}, [
		on,
		nearbyOpen,
		navigation,
		colors.textFirst,
		colors.basePrimary,
		LocaleStore.locale,
		onSearch,
		onToggleNearby,
		onLocate,
		onPickProvider
	])
}
