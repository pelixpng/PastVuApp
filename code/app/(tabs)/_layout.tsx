import { Platform, StyleSheet, View } from 'react-native'
import { useTheme } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BottomTabBarProps, Tabs } from 'expo-router/js-tabs'
import { MaterialIcons } from '../../core/components/ui/icons'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import { PortalHost, PortalProvider } from '../../core/components/ui/portal/Portal'
import { useHeaderEdgeStyles } from '../../core/hooks/useHeaderEdgeStyles'
import { MapPanelTabBar } from '../../features/map/MapPanel'
import { useMapPanelMode } from '../../features/map/panelState'
import { useIsWide, useLayout, useWideHeader } from '../../features/shell/layout'

/**
 * The tabs, in either width: the stock bottom-tabs bar and headers, full width in a narrow window,
 * floating under the map's left column in a wide one. The bar is drawn over the screens and placed by
 * MapPanelTabBar, as the map's panel takes it with it; iPhone Duo's cover display keeps it under them.
 *
 * Over them and over the bar, a portal layer: the narrow map's nearby-photos sheet draws there to
 * cover the bar. The layer belongs to the tabs' screen in the root stack, so a photo opened from the
 * sheet comes in over it as over the rest of the map.
 */
export default function TabsLayout() {
	useStore(LocaleStore)
	const { colors } = useTheme()
	const wide = useIsWide()
	const headerEdgeStyles = useHeaderEdgeStyles('left')
	// The wide layout's: read in a narrow window as well, as hooks are, and left unused there.
	const layout = useLayout()
	const header = useWideHeader()
	// The headers' top is the safe area's, which the header bundled with expo-router would
	// otherwise work out on its own.
	const { top, bottom } = useSafeAreaInsets()
	// The map's panel takes the bar with it (see panelState): drawn over the screens then. In a narrow
	// window they end above it themselves, but for the map; a wide one's keep their lists clear of it.
	const panel = useMapPanelMode()
	const phoneOptions = {
		tabBarStyle: { backgroundColor: colors.backgroundApp, borderTopWidth: 0 },
		headerStyle: { backgroundColor: colors.backgroundApp },
		...headerEdgeStyles,
		headerStatusBarHeight: top,
		tabBarHideOnKeyboard: true,
		tabBarLabelStyle: s.tabBarLabelStyle
	}
	const tabletOptions = {
		tabBarStyle: {
			backgroundColor: colors.backgroundApp,
			borderTopWidth: 0,
			elevation: 0,
			shadowOpacity: 0,
			// Bottom-tabs pads its bar by the side insets, as wide as iPhone Duo's vertical bar: this
			// one only floats under the column, which already keeps clear of it.
			paddingHorizontal: 0
		},
		headerStyle: { backgroundColor: colors.backgroundApp, ...header.style },
		...headerEdgeStyles,
		headerStatusBarHeight: header.statusBarHeight ?? top,
		headerRightContainerStyle: [headerEdgeStyles.headerRightContainerStyle, header.rightContainer],
		// The title keeps 16 from the back arrow News puts on the left, as it does from the edge:
		// next to a left button the header cuts the gap to 4.
		headerTitleContainerStyle: [s.headerTitleContainer, headerEdgeStyles.headerTitleContainerStyle],
		// Only where the keyboard lifts the window with the bar on it. On iOS it covers the bar
		// anyway, and a keyboard shown as the interface changed (iPhone Duo folding) left
		// bottom-tabs thinking it was still up, and the bar gone.
		tabBarHideOnKeyboard: Platform.OS === 'android',
		tabBarLabelStyle: [s.tabBarLabelStyle, layout.tabBar.width < TIGHT_BAR_WIDTH && s.tightTabBarLabel],
		// Under the icons on a narrow bar in a portrait window, where 'Коллекция' beside its icon
		// does not fit in a quarter of it. Otherwise undefined: bottom-tabs then makes its own
		// choice, beside the icons on a tablet, so landscape keeps the same bar at every width.
		tabBarLabelPosition: layout.labelPosition
	}
	const options = wide ? tabletOptions : phoneOptions
	return (
		<PortalProvider>
			<View style={s.container}>
				<Tabs
					// Keep inactive tabs attached: detaching tears the native MapView out of the
					// hierarchy, and rebuilding it on return redraws the map and loses part of the
					// markers.
					detachInactiveScreens={false}
					// Full width in a narrow window, as on any iPhone, also beside iPhone Duo's vertical
					// bar (a side inset of 84 pt on its cover display), which bottom-tabs would otherwise
					// keep clear on both sides.
					safeAreaInsets={wide ? undefined : { left: 0, right: 0 }}
					tabBar={panel ? renderPanelTabBar : undefined}
					screenOptions={{
						tabBarActiveTintColor: colors.basePrimary,
						tabBarInactiveTintColor: colors.textThird,
						headerShadowVisible: false,
						headerTitle: '',
						headerTitleAlign: 'left',
						headerTitleStyle: s.headerTitleStyle,
						headerTintColor: colors.textFirst,
						...options,
						...(panel && !wide && { sceneStyle: { paddingBottom: TAB_BAR_HEIGHT + bottom } })
					}}>
					<Tabs.Screen
						name="index"
						options={{
							headerShown: false,
							...(panel && {
								sceneStyle: { paddingBottom: 0 },
								// One with the panel's card: the card does not hide from the keyboard, and the bar's
								// shadow would draw a line between the two (Android).
								tabBarHideOnKeyboard: false,
								tabBarStyle: { ...options.tabBarStyle, elevation: 0 }
							}),
							title: t('tabs.map'),
							tabBarIcon: ({ color }) => <MaterialIcons name="map" size={24} color={color as string} />
						}}
					/>
					<Tabs.Screen
						name="collection"
						options={{
							title: t('tabs.collection'),
							headerTitle: t('tabs.collection'),
							tabBarIcon: ({ color }) => (
								<MaterialIcons name="favorite" size={24} color={color as string} />
							)
						}}
					/>
					<Tabs.Screen
						name="news"
						options={{
							title: t('tabs.news'),
							headerTitle: t('headers.news'),
							tabBarIcon: ({ color }) => <MaterialIcons name="article" size={24} color={color as string} />
						}}
					/>
					<Tabs.Screen
						name="settings"
						options={{
							title: t('tabs.settings'),
							headerTitle: t('tabs.settings'),
							tabBarIcon: ({ color }) => (
								<MaterialIcons name="settings" size={24} color={color as string} />
							)
						}}
					/>
				</Tabs>
				<PortalHost />
			</View>
		</PortalProvider>
	)
}

/**
 * Narrower than this, a quarter of the bar less bottom-tabs' 5 pt item padding on each side does
 * not hold 'Настройки' (61 pt) or 'Коллекция' (60 pt) at 11 pt: on an unfolded iPhone in portrait,
 * whose column is about 270 pt. The labels then take the 10 pt iOS uses in its own tab bars.
 */
const TIGHT_BAR_WIDTH = 284
/** Bottom-tabs' bar in a narrow window, less the strip at the bottom of the screen. */
const TAB_BAR_HEIGHT = 49

const renderPanelTabBar = (props: BottomTabBarProps) => <MapPanelTabBar {...props} />

const s = StyleSheet.create({
	container: { flex: 1 },
	headerTitleContainer: { marginStart: 16 },
	tabBarLabelStyle: {
		fontSize: 11,
		lineHeight: 16,
		fontWeight: '500'
	},
	tightTabBarLabel: { fontSize: 10 },
	headerTitleStyle: {
		fontSize: 24,
		lineHeight: 28,
		fontWeight: 'bold'
	}
})
