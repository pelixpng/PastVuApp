import { FC, ReactNode, useEffect, useLayoutEffect } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
	cancelAnimation,
	FadeOut,
	useAnimatedStyle,
	useSharedValue,
	withTiming
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { refreshWindowRegion } from '../../modules/window-region'
import { useLayoutSwitching } from '../shell/layout'

/** In step with the post panel sliding in and out. */
const COVER_FADE = { duration: 600 }
/** Short: then-and-now waits for it, after the tap. */
const STREET_VIEW_FADE = { duration: 250 }
const COVER_OUT = FadeOut.duration(600)

export type MapCoverReason = 'streetView' | 'translation'

type MapCoverProps = {
	reason: MapCoverReason
	color: string
	/** The cover has turned opaque for this reason; null once it is gone. */
	onCovered: (reason: MapCoverReason | null) => void
	children: ReactNode
}

/**
 * The opaque cover over the map in a wide window. For a translation it fades in with the post
 * panel sliding in; for Street View quickly, after the tap, and then-and-now opens only once it is
 * opaque (see `onCovered`): Google's terms forbid Street View on a screen that shows an Apple or
 * Yandex map. A cover already opaque for a translation counts at once. It fades out either way, but
 * not as the device folds: the map screen stays mounted then, and the cover would fade out under
 * the photo screen the fold opens; it goes at once, with the wide layout.
 */
export const MapCover: FC<MapCoverProps> = ({ reason, color, onCovered, children }) => {
	const switching = useLayoutSwitching()
	const opacity = useSharedValue(0)
	useLayoutEffect(() => {
		if (opacity.value >= 1) {
			onCovered(reason)
			return
		}
		cancelAnimation(opacity)
		opacity.value = withTiming(
			1,
			reason === 'streetView' ? STREET_VIEW_FADE : COVER_FADE,
			finished => {
				if (finished) scheduleOnRN(onCovered, reason)
			}
		)
	}, [reason, opacity, onCovered])
	useEffect(() => () => onCovered(null), [onCovered])
	const fade = useAnimatedStyle(() => ({ opacity: opacity.value }))
	return (
		<Animated.View
			style={[s.cover, { backgroundColor: color }, fade]}
			exiting={switching ? undefined : COVER_OUT}
			// A new view over the map: on Android the window's transparent region is gathered again
			// with it (see modules/window-region).
			onLayout={refreshWindowRegion}
		>
			{children}
		</Animated.View>
	)
}

const s = StyleSheet.create({
	// Under the post panel (zIndex 50), over the map, the search field, the sheet and the panel's card.
	cover: {
		position: 'absolute',
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		zIndex: 49
	}
})
