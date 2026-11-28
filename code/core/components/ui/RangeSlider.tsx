import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
	LayoutChangeEvent,
	StyleProp,
	StyleSheet,
	Text,
	TextStyle,
	View,
	ViewStyle
} from 'react-native'
import { useTheme } from 'expo-router'
import {
	GestureDetector,
	PanGestureConfig,
	TapGestureConfig,
	useCompetingGestures,
	usePanGesture,
	useTapGesture
} from 'react-native-gesture-handler'
import Animated, {
	Easing,
	useAnimatedStyle,
	useSharedValue,
	withTiming
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

/** One thumb for a single value, two for a range. */
type Thumbs = [number] | [number, number]

type RangeSliderProps<T extends Thumbs> = {
	min: number
	max: number
	/** Greater than 0: the thumbs move in steps, and two of them stay a step apart. */
	step?: number
	value: T
	/** While a thumb is dragged, with every step it crosses; and for a tap on the track. */
	onChange?: (value: T) => void
	/** Once the thumb is let go, or the track tapped. */
	onChangeEnd?: (value: T) => void
	/** The thumbs' diameter. */
	thumbSize?: number
	/**
	 * How wide each thumb's grab area is, centred on it, when two thumbs compete for a touch: within
	 * both the lower one takes it, within neither the nearer one.
	 */
	thumbTouchWidth?: number
	/** How far past the slider's edges, on every side, a touch still takes hold. */
	touchOverflow?: number
	style?: StyleProp<ViewStyle>
	/** With it, each thumb's value is written under it, below the slider: room is the owner's to leave. */
	thumbLabelStyle?: StyleProp<TextStyle>
	/**
	 * While a thumb is dragged, its value floats above it, clear of the finger, which covers the
	 * labels under the slider. Drawn past the slider's top: the owner leaves it unclipped.
	 */
	showDragValue?: boolean
}

const TRACK_HEIGHT = 4
const LABEL_WIDTH = 48
/** The closest the centres of two thumbs' labels come; the thumbs closer, the labels stand apart of them. */
const LABEL_GAP = 38
/** A value set from outside, not by the finger, slides the thumb there rather than jumping. */
const TRANSITION = { duration: 150, easing: Easing.inOut(Easing.ease) }
/**
 * A drag takes hold after this much sideways travel: before the back swipe of the stack, which
 * starts at 5 pt, so a slider near the left edge of a pushed screen is dragged rather than closing
 * it.
 */
const ACTIVATE_X = 4
/**
 * Up or down this far first, and the touch is left to the scroll view around the slider, which on
 * Android takes it from 8 dp on.
 */
const FAIL_Y = 6
/**
 * A tap jumps the nearer thumb to it however long the finger rests, as long as it stays within
 * what would not yet hand the touch to a scroll view.
 */
const TAP_MAX_DISTANCE = FAIL_Y
const TAP_MAX_DURATION = 60_000

/** How far above the thumb's centre the dragged value's bottom floats: clear of the fingertip. */
const DRAG_VALUE_LIFT = 30
const DRAG_VALUE_WIDTH = 60
const DRAG_VALUE_HEIGHT = 30
/** How far past the slider's ends the dragged value may go, to stay centred on a thumb near one. */
const DRAG_VALUE_OVERHANG = 12
/** In quickly as the drag starts; gone at once as the finger is lifted. */
const DRAG_VALUE_IN = { duration: 120 }

const sameValues = (a: readonly number[], b: readonly number[]) =>
	a.length === b.length && a.every((v, i) => v === b[i])

/**
 * A slider drawn in React Native, with one thumb or two on one track: the platforms have no slider
 * with two thumbs, and the app's sliders look the same on both. The thumbs follow the finger on
 * the UI thread. A drag or a tap anywhere on the slider takes the nearer thumb, whose centre goes
 * under the finger; two thumbs stay a step apart and cannot pass each other.
 */
export const RangeSlider = <T extends Thumbs>({
	min,
	max,
	step = 1,
	value,
	onChange,
	onChangeEnd,
	thumbSize = 16,
	thumbTouchWidth = 40,
	touchOverflow = 0,
	style,
	thumbLabelStyle,
	showDragValue = false
}: RangeSliderProps<T>) => {
	const { colors } = useTheme()
	const [width, setWidth] = useState(0)
	const values: readonly number[] = value
	const range = values.length === 2
	const low = useSharedValue(values[0])
	const high = useSharedValue(values[1] ?? values[0])
	// Which thumb is held: 1 the low (or only) one, 2 the high one.
	const active = useSharedValue(1)
	// 1 while a thumb is dragged, 0 otherwise, animated: the dragged value shows by it.
	const dragging = useSharedValue(0)
	const usable = Math.max(0, width - thumbSize)
	const span = max - min

	// The value the owner has, as far as the slider knows: the last it reported or was given. One
	// that comes back from a report is an echo, maybe of an older step than the thumb is on now, and
	// would pull the thumb back if applied; anything else is a value set from outside.
	const synced = useRef(values)
	useLayoutEffect(() => {
		if (sameValues(synced.current, values)) return
		synced.current = values
		low.value = withTiming(values[0], TRANSITION)
		if (values.length === 2) high.value = withTiming(values[1], TRANSITION)
	}, [values, low, high])

	const callbacks = useRef({ onChange, onChangeEnd })
	callbacks.current = { onChange, onChangeEnd }
	const report = useCallback((next: number[]) => {
		synced.current = next
		callbacks.current.onChange?.(next as T)
	}, [])
	const commit = useCallback((next: number[]) => {
		synced.current = next
		callbacks.current.onChangeEnd?.(next as T)
	}, [])

	const offset = (v: number) => {
		'worklet'
		return span > 0 ? ((v - min) / span) * usable : 0
	}

	// The worklets below also use `offset`, which follows `span`, `usable` and `min`.
	const { panConfig, tapConfig } = useMemo(() => {
		const current = () => {
			'worklet'
			return range ? [low.value, high.value] : [low.value]
		}
		// `x` is from the left edge of the touch area, `touchOverflow` before the slider's.
		const pick = (x: number) => {
			'worklet'
			if (!range) return 1
			const at = x - touchOverflow
			const distance = (v: number) =>
				Math.max(
					0,
					Math.abs(at - (offset(v) + thumbSize / 2)) - thumbTouchWidth / 2
				)
			return distance(high.value) < distance(low.value) ? 2 : 1
		}
		const moveTo = (x: number) => {
			'worklet'
			const isHigh = active.value === 2
			const thumb = isHigh ? high : low
			const ratio =
				usable > 0 ? (x - touchOverflow - thumbSize / 2) / usable : 0
			const stepped = min + Math.round((ratio * span) / step) * step
			const lowest = range && isHigh ? low.value + step : min
			const highest = range && !isHigh ? high.value - step : max
			const next = Math.max(lowest, Math.min(highest, stepped))
			if (next === thumb.value) return
			thumb.value = next
			scheduleOnRN(report, current())
		}
		const pan: PanGestureConfig = {
			activeOffsetX: [-ACTIVATE_X, ACTIVATE_X],
			failOffsetY: [-FAIL_Y, FAIL_Y],
			onBegin: event => {
				'worklet'
				active.value = pick(event.x)
			},
			onActivate: event => {
				'worklet'
				dragging.value = withTiming(1, DRAG_VALUE_IN)
				moveTo(event.x)
			},
			onUpdate: event => {
				'worklet'
				moveTo(event.x)
			},
			// Let go or taken over by something else, the value it got to stands.
			onDeactivate: () => {
				'worklet'
				dragging.value = 0
				scheduleOnRN(commit, current())
			},
			// Also when the drag never started, or something else took the touch over.
			onFinalize: () => {
				'worklet'
				dragging.value = 0
			}
		}
		const tap: TapGestureConfig = {
			maxDistance: TAP_MAX_DISTANCE,
			maxDuration: TAP_MAX_DURATION,
			onDeactivate: event => {
				'worklet'
				if (event.canceled) return
				active.value = pick(event.x)
				moveTo(event.x)
				scheduleOnRN(commit, current())
			}
		}
		return { panConfig: pan, tapConfig: tap }
	}, [
		range,
		min,
		max,
		step,
		span,
		usable,
		thumbSize,
		thumbTouchWidth,
		touchOverflow,
		low,
		high,
		active,
		dragging,
		report,
		commit
	])
	const pan = usePanGesture(panConfig)
	const tap = useTapGesture(tapConfig)
	const gesture = useCompetingGestures(pan, tap)

	const lowStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: offset(low.value) }]
	}))
	const highStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: offset(high.value) }]
	}))
	// Under its thumb, or, with the two thumbs too close for both labels, side by side around them.
	const labelCenter = (isHigh: boolean) => {
		'worklet'
		const first = offset(low.value) + thumbSize / 2
		if (!range) return first
		const second = offset(high.value) + thumbSize / 2
		if (second - first >= LABEL_GAP) return isHigh ? second : first
		const edge = thumbSize / 2 + LABEL_GAP / 2
		const middle = Math.min(Math.max((first + second) / 2, edge), width - edge)
		return middle + (isHigh ? LABEL_GAP / 2 : -LABEL_GAP / 2)
	}
	const lowLabelStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: labelCenter(false) - LABEL_WIDTH / 2 }]
	}))
	const highLabelStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: labelCenter(true) - LABEL_WIDTH / 2 }]
	}))
	// Over the dragged thumb, kept within a little of the slider's ends; it rises as it comes in.
	const dragValueStyle = (thumb: number) => {
		'worklet'
		const shown = active.value === thumb ? dragging.value : 0
		const value = thumb === 2 ? high.value : low.value
		const center = Math.min(
			Math.max(offset(value) + thumbSize / 2, DRAG_VALUE_WIDTH / 2 - DRAG_VALUE_OVERHANG),
			width - DRAG_VALUE_WIDTH / 2 + DRAG_VALUE_OVERHANG
		)
		return {
			opacity: shown,
			transform: [
				{ translateX: center - DRAG_VALUE_WIDTH / 2 },
				{ translateY: (1 - shown) * 6 },
				{ scale: 0.9 + 0.1 * shown }
			]
		}
	}
	const lowDragStyle = useAnimatedStyle(() => dragValueStyle(1))
	const highDragStyle = useAnimatedStyle(() => dragValueStyle(2))
	// Between the thumbs' centres for a range; from the start to the thumb's centre for one value.
	const fillStyle = useAnimatedStyle(() =>
		range
			? {
					left: offset(low.value) + thumbSize / 2,
					width: offset(high.value) - offset(low.value)
				}
			: { left: 0, width: offset(low.value) + thumbSize / 2 }
	)

	const onLayout = (event: LayoutChangeEvent) =>
		setWidth(event.nativeEvent.layout.width)

	// Unplaced until the width is known, as the thumbs would otherwise flash at the start.
	const hidden = width === 0 && s.hidden
	const thumb = [
		s.thumb,
		{
			width: thumbSize,
			height: thumbSize,
			borderRadius: thumbSize / 2,
			backgroundColor: colors.basePrimary
		},
		hidden
	]

	return (
		<GestureDetector gesture={gesture}>
			<View
				collapsable={false}
				style={{ margin: -touchOverflow, padding: touchOverflow }}
			>
				<View style={[s.slot, style]} onLayout={onLayout}>
					<View style={[s.track, { backgroundColor: colors.baseThird }]} />
					<Animated.View
						style={[
							s.track,
							s.fill,
							{ backgroundColor: colors.basePrimary },
							hidden,
							fillStyle
						]}
					/>
					<Animated.View style={[thumb, lowStyle]} />
					{range && <Animated.View style={[thumb, highStyle]} />}
					{thumbLabelStyle !== undefined &&
						[lowLabelStyle, highLabelStyle].slice(0, values.length).map((labelStyle, i) => (
							<Animated.View
								key={i}
								style={[s.label, hidden, labelStyle]}
								pointerEvents="none"
							>
								<Text
									style={[s.labelText, thumbLabelStyle]}
									// The room under the slider is fixed, so large text sizes grow it only so far.
									numberOfLines={1}
									maxFontSizeMultiplier={1.3}
								>
									{values[i]}
								</Text>
							</Animated.View>
						))}
					{showDragValue &&
						[lowDragStyle, highDragStyle].slice(0, values.length).map((dragStyle, i) => (
							<Animated.View
								key={`drag${i}`}
								style={[s.dragValue, { backgroundColor: colors.basePrimary }, dragStyle]}
								pointerEvents="none"
							>
								<Text style={s.dragValueText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
									{values[i]}
								</Text>
							</Animated.View>
						))}
				</View>
			</View>
		</GestureDetector>
	)
}

const s = StyleSheet.create({
	// The track runs the whole width; the fill and the thumbs, positioned without a top, are centred
	// on it by justifyContent.
	slot: { height: 25, justifyContent: 'center' },
	track: { height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2 },
	fill: { position: 'absolute' },
	thumb: { position: 'absolute', left: 0 },
	hidden: { opacity: 0 },
	label: { position: 'absolute', left: 0, top: '100%', width: LABEL_WIDTH },
	// Digits of one width, so the year does not jitter as it counts.
	labelText: { textAlign: 'center', fontVariant: ['tabular-nums'] },
	// Its bottom DRAG_VALUE_LIFT above the track, whatever height the owner gives the slider.
	dragValue: {
		position: 'absolute',
		left: 0,
		bottom: '50%',
		marginBottom: DRAG_VALUE_LIFT,
		width: DRAG_VALUE_WIDTH,
		height: DRAG_VALUE_HEIGHT,
		borderRadius: DRAG_VALUE_HEIGHT / 2,
		alignItems: 'center',
		justifyContent: 'center',
		shadowColor: '#000000',
		shadowOpacity: 0.18,
		shadowRadius: 6,
		shadowOffset: { width: 0, height: 2 },
		elevation: 4
	},
	dragValueText: {
		color: '#FFFFFF',
		fontSize: 15,
		fontWeight: '700',
		fontVariant: ['tabular-nums']
	}
})
