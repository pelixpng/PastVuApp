import { FC, PropsWithChildren, useMemo, useState } from 'react'
import { StyleSheet } from 'react-native'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'
import { WindowControlsView } from '../../modules/window-region'
import { useIsWide } from './layout'

/**
 * Moves the top of the safe area below the window controls iPadOS 26 and later draws over the
 * top-left corner of a window that is not full screen (see modules/window-region). Everything
 * inside takes its top from here: the navigators' headers, the map's column and the photo panel.
 * The whole top edge moves, not only the corner, so the column and the panel keep one top line.
 * Full screen the controls sit in the status bar and nothing changes.
 *
 * The wide layout's only: the narrow one keeps the insets as they are. Mounted in both, so the
 * switch between them (LayoutProvider, needed above) does not rebuild what is inside.
 *
 * Needs a SafeAreaProvider above; the navigators inside then use these insets instead of making
 * their own.
 */
export const WindowControlsSafeArea: FC<PropsWithChildren> = ({ children }) => {
	const insets = useSafeAreaInsets()
	const wide = useIsWide()
	const [controls, setControls] = useState(0)
	const value = useMemo(
		() => (wide && controls > 0 ? { ...insets, top: insets.top + controls } : insets),
		[insets, controls, wide]
	)
	return (
		<>
			{WindowControlsView && (
				<WindowControlsView
					style={StyleSheet.absoluteFill}
					pointerEvents="none"
					onControlsChange={event => setControls(event.nativeEvent.top)}
				/>
			)}
			<SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>
		</>
	)
}
