import { useEffect, useMemo } from 'react'
import {
	Alert,
	AppState,
	Platform,
	StatusBar as NativeStatusBar,
	StyleSheet,
	useColorScheme,
	View
} from 'react-native'
import { Stack, ThemeProvider, useNavigationContainerRef, useTheme } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { NavigationBar } from 'expo-navigation-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import {
	SafeAreaProvider,
	initialWindowMetrics,
	useSafeAreaInsets
} from 'react-native-safe-area-context'
import { DarkTheme, LightTheme } from '../core/components/theme/Theme'
import ThemeStore from '../core/store/Theme.store'
import LocaleStore from '../core/store/Locale.store'
import { useStore } from '../core/store/Store'
import { MMKVStorage } from '../core/storage/mmkv'
import { t } from '../core/i18n'
import { ModelDownloadSheet } from '../core/components/colorize/ModelDownloadSheet'
import { StatusBarFlags } from '../modules/status-bar-flags'
import { WindowControlsSafeArea } from '../features/shell/WindowControlsSafeArea'
import { SaveToListSheet } from '../features/collection/SaveToListSheet'
import { LayoutProvider } from '../features/shell/LayoutProvider'
import { useIsWide, useLayoutSwitching } from '../features/shell/layout'
import { MaterialIcons } from '../core/components/ui/icons'
import { Spacer } from '../core/components/ui/Spacer'
import { HeaderIconButton } from '../core/components/ui/buttons/HeaderIconButton'
import { NavigationRef } from '../core/navigation/routes'

// The tabs are always at the bottom of the stack, whatever route the app starts on.
export const unstable_settings = { anchor: '(tabs)' }

export default function RootLayout() {
	useStore(ThemeStore)
	const colorScheme = useColorScheme()
	const theme = useMemo(() => {
		const isSystemTheme = ThemeStore.selectedTheme === 'system'
		const isLightTheme =
			ThemeStore.selectedTheme === 'light' || (isSystemTheme && colorScheme === 'light')
		return isLightTheme ? LightTheme : DarkTheme
	}, [ThemeStore.selectedTheme, colorScheme])
	const dark = theme === DarkTheme
	// The width switch reads and resets the stack through it (features/shell/LayoutProvider).
	NavigationRef.current = useNavigationContainerRef()
	useFirstLaunchNotice()
	useEffect(() => {
		if (Platform.OS !== 'android') return
		const apply = () => NativeStatusBar.setBarStyle(dark ? 'light-content' : 'dark-content', true)
		apply()
		// Re-applied on return to the foreground: that is when the system is most likely to have
		// rewritten the appearance from the device theme.
		const subscription = AppState.addEventListener('change', state => {
			if (state === 'active') apply()
		})
		return () => subscription.remove()
	}, [dark, colorScheme])
	return (
		<GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.backgroundApp }}>
			{/* The window's own metrics from the first frame, for both layouts: the one taking
			    over when the device folds starts from the window's size now. */}
			<SafeAreaProvider initialMetrics={initialWindowMetrics}>
				{/* The layout the window is wide enough for, and the switch between them. */}
				<LayoutProvider>
					{/* Below the window controls of an iPad window that is not full screen; nothing
					    moves elsewhere. iPhone Duo's vertical bar at the side is left to the screens. */}
					<WindowControlsSafeArea>
						<ThemeProvider value={theme}>
						{/* Follows the app's theme, not the system one: with a light app on a dark
						    system (or vice versa) `auto` painted the status bar the wrong colour and it
						    vanished. On Android the navigation bar goes through expo-navigation-bar,
						    while the status bar is written twice: StatusBarFlags sets the legacy window
						    flags and the effect above sets the WindowInsetsController appearance. Once
						    anything touches the new appearance API the system ignores the legacy flags,
						    and on a TECNO that left the status bar following the device theme instead of
						    the app's, invisible on light screens. */}
						{Platform.OS === 'android' ? (
							<>
								<StatusBarFlags style={dark ? 'light-content' : 'dark-content'} />
								<NavigationBar style={dark ? 'light' : 'dark'} />
							</>
						) : (
							<StatusBar animated style={dark ? 'light' : 'dark'} />
						)}
							<RootStack />
							{/* The colorization model's one-time download, opened by the palette. */}
							<ModelDownloadSheet />
							{/* Saving a photo to the favourites and lists, opened by a post's heart. */}
							<SaveToListSheet />
						</ThemeProvider>
					</WindowControlsSafeArea>
				</LayoutProvider>
			</SafeAreaProvider>
		</GestureHandlerRootView>
	)
}

function RootStack() {
	// The headers' titles are in the app's language.
	useStore(LocaleStore)
	const { colors } = useTheme()
	const wide = useIsWide()
	// Screens the width switch removes and adds neither slide nor fade (see LayoutProvider).
	const still = useLayoutSwitching() ? ({ animation: 'none' } as const) : null
	// iPhone Duo's cover display: a vertical bar on the right and no top inset. iOS moves its own back
	// button into that bar, under the clock; the header keeps an arrow of its own at the top left
	// instead, where a back button usually is.
	const insets = useSafeAreaInsets()
	const sideBar = Platform.OS === 'ios' && !Platform.isPad && insets.top === 0 && insets.right > 0
	return (
		<Stack
			screenOptions={({ navigation }) => ({
				...(sideBar
					? {
							headerBackVisible: false,
							headerLeft: ({ canGoBack }: { canGoBack?: boolean }) =>
								canGoBack ? (
									<HeaderIconButton
										name="arrow-back"
										color={colors.textFirst}
										onPress={() => navigation.goBack()}
									/>
								) : null
						}
					: null),
				headerStyle: { backgroundColor: colors.backgroundApp },
				headerTintColor: colors.textFirst,
				headerTitleStyle: { fontSize: 17, fontWeight: 'bold' },
				headerTitleAlign: 'center',
				headerShadowVisible: false,
				headerBackButtonDisplayMode: 'minimal',
				title: '',
				contentStyle: { backgroundColor: colors.backgroundApp },
				// Android keeps the screen underneath attached, so the native map under a pushed
				// screen is never torn out of the window and rebuilt on the way back.
				...(Platform.OS === 'android'
					? { presentation: 'transparentModal' as const, animation: 'fade' as const }
					: null),
				...still
			})}>
			<Stack.Screen name="(tabs)" options={{ headerShown: false, presentation: 'card' }} />
			<Stack.Screen
				name="photo/[cid]"
				options={{
					// Until the post is in: the screen puts its own buttons there once it is.
					headerRight: () => (
						<View style={s.placeholder}>
							<MaterialIcons name="save-alt" size={24} color={colors.textThird} />
							<Spacer width={24} />
							<MaterialIcons name="share" size={24} color={colors.textThird} />
						</View>
					),
					...still
				}}
			/>
			<Stack.Screen name="post/[cid]" />
			<Stack.Screen name="compare/[cid]" options={{ title: t('streetView.title') }} />
			<Stack.Screen
				name="profile/[login]"
				options={{
					title: t('profile.title'),
					// In a wide window the profile fades in and never moves, so the map cannot show
					// through it on Android (see features/profile/ProfileScreen), where every screen here
					// leaves the tabs attached underneath. A push on iOS, so it keeps its back button.
					...(wide ? { animation: 'fade' as const, gestureEnabled: false } : null),
					...still
				}}
			/>
			<Stack.Screen
				name="viewer"
				options={{
					headerShown: false,
					presentation: 'transparentModal',
					animation: 'fade',
					contentStyle: { backgroundColor: 'transparent' },
					...still
				}}
			/>
			<Stack.Screen name="app-settings" options={{ title: t('settingsMenu.general') }} />
			<Stack.Screen name="about" options={{ title: t('settingsMenu.about') }} />
			<Stack.Screen name="support" options={{ title: t('settingsMenu.feedback') }} />
		</Stack>
	)
}

/**
 * Once, on the first launch: triggered by the device locale, since the notice is about where the
 * user is rather than which language they read in, but worded in the interface language, which
 * can differ.
 */
const useFirstLaunchNotice = () => {
	useEffect(() => {
		const isFirstLaunch = MMKVStorage.get('isFirstLaunch')
		if (isFirstLaunch) return
		MMKVStorage.set('isFirstLaunch', 'done')
		const locale = Intl.DateTimeFormat().resolvedOptions().locale
		if (locale.toLowerCase().includes('ru')) {
			Alert.alert(t('firstLaunch.russiaTitle'), t('firstLaunch.russiaText'), [{ text: 'OK' }])
		}
	}, [])
}

const s = StyleSheet.create({
	placeholder: { flexDirection: 'row', marginRight: 16 }
})
