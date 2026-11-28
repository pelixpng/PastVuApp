import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo-modules-core'

export type StatusBarFlagsStyle = 'light-content' | 'dark-content'

type StatusBarFlagsModule = {
	/**
	 * Sets the status bar icons through a WindowInsetsControllerCompat made for the window: the
	 * legacy window flag up to Android 14, the appearance API from 15. React Native's StatusBar
	 * writes the appearance API from Android 12, so on 12 to 14 only the two calls together write
	 * both (see app/_layout.tsx).
	 */
	setStyle(style: StatusBarFlagsStyle): void
}

const NativeStatusBarFlags =
	Platform.OS === 'android'
		? requireOptionalNativeModule<StatusBarFlagsModule>('StatusBarFlags')
		: null

type Entry = { style: StatusBarFlagsStyle }

/**
 * The styles asked for, the last on top: the theme's at the bottom (the root's StatusBarFlags), and
 * above it a screen's own while it is focused, as the full-screen photo's light icons. Removing a
 * screen's entry hands the bar back to whatever is under it.
 */
const stack: Entry[] = []
let applied: StatusBarFlagsStyle | undefined
let pending: ReturnType<typeof setImmediate> | null = null

// Written once at the end of the frame, so a screen swapping its entry for another's never
// reaches the window halfway.
const update = () => {
	if (!NativeStatusBarFlags) return
	if (pending != null) clearImmediate(pending)
	pending = setImmediate(() => {
		pending = null
		const style = stack[stack.length - 1]?.style
		if (style == null || style === applied) return
		applied = style
		NativeStatusBarFlags.setStyle(style)
	})
}

/** Puts a style on top of the stack; pass what it returns to popStatusBarFlags when done. */
export const pushStatusBarFlags = (style: StatusBarFlagsStyle): Entry => {
	const entry = { style }
	stack.push(entry)
	update()
	return entry
}

export const popStatusBarFlags = (entry: Entry) => {
	const index = stack.indexOf(entry)
	if (index !== -1) stack.splice(index, 1)
	update()
}

/**
 * The root's entry. Pushed once when mounted, so it stays under the entries of the screens, which
 * mount after it, and changed in place when the theme changes.
 */
export const StatusBarFlags = ({ style }: Entry) => {
	const entry = useRef<Entry>({ style }).current
	useEffect(() => {
		stack.push(entry)
		update()
		return () => popStatusBarFlags(entry)
	}, [entry])
	useEffect(() => {
		entry.style = style
		update()
	}, [entry, style])
	return null
}
