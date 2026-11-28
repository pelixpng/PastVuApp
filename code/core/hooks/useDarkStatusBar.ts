import { useCallback } from 'react'
import { AppState, Platform, StatusBar } from 'react-native'
import { useFocusEffect, useTheme } from 'expo-router'
import { popStatusBarFlags, pushStatusBarFlags } from '../../modules/status-bar-flags'

/**
 * Dark status bar icons while the screen is focused and `active`, in the dark theme too: for a
 * light screen under the bar, as OpenStreetMap's map, where the dark theme's white icons vanish.
 * The light theme's icons are dark already. The mirror of useLightStatusBar, which explains the two
 * writes on Android.
 */
export const useDarkStatusBar = (active: boolean) => {
	const { names } = useTheme()
	const themeBarStyle = names.themeName === 'dark' ? 'light-content' : 'dark-content'

	useFocusEffect(
		useCallback(() => {
			if (!active || themeBarStyle === 'dark-content') return
			if (Platform.OS !== 'android') {
				const entry = StatusBar.pushStackEntry({ barStyle: 'dark-content', animated: true })
				return () => StatusBar.popStackEntry(entry)
			}
			const entry = pushStatusBarFlags('dark-content')
			const apply = () => StatusBar.setBarStyle('dark-content', true)
			apply()
			const subscription = AppState.addEventListener('change', state => {
				if (state === 'active') apply()
			})
			return () => {
				subscription.remove()
				popStatusBarFlags(entry)
				StatusBar.setBarStyle(themeBarStyle, true)
			}
		}, [active, themeBarStyle])
	)
}
