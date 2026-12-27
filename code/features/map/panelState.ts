import { useLayoutEffect, useMemo } from 'react'
import { Platform } from 'react-native'
import { PanGestureConfig, usePanGesture } from 'react-native-gesture-handler'
import { cancelAnimation, Easing, makeMutable, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { Store } from '../../core/store/Store'
import { useIsWide } from '../shell/layout'

/**
 * On the map tab the years slider, the buttons and the tab bar are one panel, across the bottom of a
 * narrow window and in the left column of a wide one. It rests with the buttons half in sight, and a
 * swipe takes it up whole or down to its grabber. The card (MapPanelCard) belongs to the map's screen
 * and the bar (MapPanelTabBar) to the navigator; one value moves both, so they go as one. On iPhone
 * Duo's cover display the buttons stand in its vertical bar (useCoverStrip): there the panel is the
 * years and the tab bar, and rests with the years in sight.
 */

/** The card's parts, top to bottom, in points; MapPanelCard lays them out from these. */
export const PANEL = {
	side: 24,
	top: 12,
	grabber: 5,
	grabberGap: 6,
	line: 20,
	slider: 25,
	rowGap: 8,
	row: 44,
	bottom: 8
}
/** The card's top corners. */
export const PANEL_RADIUS = 28
/** The grabber: what the panel swiped all the way down keeps in sight. */
export const PANEL_HEADER = PANEL.top + PANEL.grabber + PANEL.grabberGap
/** Down to the middle of the buttons: how the panel rests by default. */
const HALF_HEIGHT =
	PANEL_HEADER + PANEL.slider + PANEL.line + PANEL.rowGap + PANEL.row / 2
/** The whole card, down to the tab bar. */
const CARD_HEIGHT = HALF_HEIGHT + PANEL.row / 2 + PANEL.bottom
/** The whole card without the buttons (iPhone Duo's cover display), down to the tab bar. */
const YEARS_CARD_HEIGHT = PANEL_HEADER + PANEL.slider + PANEL.line + PANEL.bottom
/**
 * From this bottom inset on, the strip at the bottom holds the system's buttons (Android's three are
 * 48 dp tall, a tablet's taskbar 60), which the app draws under and which take every touch there.
 * Below it, it is an indicator, as iOS's (34) and the gestures' on Android (24, on a foldable's inner
 * screen 32), which the panel runs under.
 */
const BUTTONS_INSET = 36
/**
 * How far above the screen's edge the panel swiped down keeps its grabber, over an indicator: the
 * bottom inset, within these. Android keeps the last 32 dp for its own swipe up (the window's
 * mandatorySystemGestures) however little its indicator takes, 24 on a phone: a swipe begun there is
 * the system's and never comes to the panel, so the grabber stands above it.
 */
const CLOSED_ROOM = Platform.select({
	android: { min: 32, max: BUTTONS_INSET },
	default: { min: 10, max: 22 }
})

/** Its stops, from the highest. */
export const PanelStop = { Open: 0, Half: 1, Closed: 2 } as const
export type PanelStop = (typeof PanelStop)[keyof typeof PanelStop]

/** The panel's sizes in one window, all that depends on the window in them. */
export type PanelGeometry = {
	/** How high it stands at each stop, from the bottom of the screen. */
	heights: number[]
	tabBarHeight: number
	/** The strip at the bottom of the screen it stands above: that of the system's buttons, or none. */
	floor: number
}

/**
 * Closed, the grabber clears the system's swipe up; the system's buttons, every stop clears. Without
 * the buttons the middle stop shows the years whole, above the home indicator: nothing is cut by the
 * screen's edge there.
 */
export const panelGeometry = (
	tabBarHeight: number,
	bottomInset: number,
	buttons = true
): PanelGeometry => {
	const floor = bottomInset >= BUTTONS_INSET ? bottomInset : 0
	const closedRoom =
		floor || Math.min(Math.max(bottomInset, CLOSED_ROOM.min), CLOSED_ROOM.max)
	const heights = buttons
		? [CARD_HEIGHT + tabBarHeight, HALF_HEIGHT + floor, PANEL_HEADER + closedRoom]
		: [YEARS_CARD_HEIGHT + tabBarHeight, YEARS_CARD_HEIGHT + bottomInset, PANEL_HEADER + closedRoom]
	return { heights, tabBarHeight, floor }
}

class MapPanel extends Store {
	/** Set at the start of a move up and at the end of one down: the map's logos follow it. */
	stop: PanelStop = PanelStop.Half
	/**
	 * The map is covered, its card with it (see MapCover): the panel stands whole meanwhile, for its
	 * tab bar, and then goes back to its stop.
	 */
	held = false

	setStop = (stop: PanelStop) => {
		if (this.stop === stop) return
		this.stop = stop
		this.emit()
	}

	setHeld = (held: boolean) => {
		if (this.held === held) return
		this.held = held
		this.emit()
	}
}
export const mapPanel = new MapPanel()
/** For the worklets below: they can take a function from the JS thread, not the store it belongs to. */
const setStop = (stop: PanelStop) => mapPanel.setStop(stop)

/** How far down the panel is, in points. */
export const panelOffset = makeMutable(0)
/** How far down it is at each stop, ascending. */
export const panelStops = makeMutable([0, 0, 0])
/**
 * How many times faster than the card the tab bar goes down, to be out of sight at the middle stop:
 * 1, but where that stop stands higher for the bar: over the system's buttons, and on iPhone Duo's
 * cover display, where it shows the years whole above the home indicator.
 */
export const panelBarRate = makeMutable(1)
/** MapPanel.held for the worklets. */
const panelHeld = makeMutable(false)

const TIMING = { duration: 250, easing: Easing.out(Easing.cubic) }
const FLING_VELOCITY = 500

export const movePanel = (to: PanelStop) => {
	'worklet'
	// A swipe that a cover cut short (see MapPanel.held): the panel stays up.
	const target = panelHeld.value ? 0 : panelStops.value[to]
	if (target < panelOffset.value) scheduleOnRN(setStop, to)
	panelOffset.value = withTiming(target, TIMING, finished => {
		'worklet'
		if (finished) scheduleOnRN(setStop, to)
	})
}

/**
 * Whether the map is on iPhone Duo's cover display, whose map buttons stand in its vertical bar (see
 * useCoverStrip), so its panel has none. The cover is told by that bar: a side inset and no top one
 * (see core/utils/sideCamera). Unfolded in landscape has the same insets, but is wide; a narrow
 * window on iOS is always an iPhone's.
 */
export const useDuoCover = () => {
	const wide = useIsWide()
	const { top, left, right } = useSafeAreaInsets()
	return Platform.OS === 'ios' && !wide && top === 0 && left + right > 0
}

/**
 * The map screen's: keeps the panel's stops, and the panel at the one it rests at, in step with the
 * window's sizes, and holds it up while the map is covered (see MapPanel.held).
 */
export const useMapPanelStops = (geometry: PanelGeometry, held: boolean) => {
	// Before paint, or the panel would show for a moment where it does not rest.
	useLayoutEffect(() => {
		const { heights, tabBarHeight } = geometry
		const stops = heights.map(height => heights[PanelStop.Open] - height)
		panelStops.value = stops
		panelBarRate.value = Math.max(1, tabBarHeight / Math.max(stops[PanelStop.Half], 1))
		panelOffset.value = mapPanel.held ? 0 : stops[mapPanel.stop]
	}, [geometry])
	// Apart from the effect above, or every new size would first send the panel up.
	useLayoutEffect(
		() => () => {
			panelOffset.value = 0
		},
		[]
	)
	useLayoutEffect(() => {
		if (mapPanel.held === held) return
		mapPanel.setHeld(held)
		panelHeld.value = held
		const { heights } = geometry
		panelOffset.value = withTiming(
			held ? 0 : heights[PanelStop.Open] - heights[mapPanel.stop],
			TIMING
		)
	}, [geometry, held])
}

/** How far up or down the finger goes before the swipe takes hold. */
const PAN_SLOP = 10

/** The vertical swipe, for the card and for the bar; the slider in the card keeps sideways ones. */
export const usePanelPan = (enabled: boolean) => {
	// Where the finger came down, from the window's top.
	const touch = useSharedValue(0)
	const start = useSharedValue(0)
	const config = useMemo<PanGestureConfig>(
		() => ({
			enabled,
			activeOffsetY: [-PAN_SLOP, PAN_SLOP],
			failOffsetX: [-16, 16],
			onBegin: event => {
				'worklet'
				touch.value = event.absoluteY
			},
			onActivate: event => {
				'worklet'
				cancelAnimation(panelOffset)
				// The translation counts from here, not from the touch. Usually that is just past the slop,
				// which the panel stays behind the finger by; but on a busy device the first move to come can
				// be most of a short swipe, and the panel would go back for want of it. A second finger
				// moves the point reported, so then it counts from here.
				const gone = event.numberOfPointers > 1 ? 0 : event.absoluteY - touch.value
				const missed = gone - Math.min(Math.max(gone, -PAN_SLOP), PAN_SLOP)
				start.value = panelOffset.value + missed - event.translationY
			},
			onUpdate: event => {
				'worklet'
				panelOffset.value = Math.min(
					Math.max(start.value + event.translationY, 0),
					panelStops.value[PanelStop.Closed]
				)
			},
			onDeactivate: event => {
				'worklet'
				const stops = panelStops.value
				const at = panelOffset.value
				let to: PanelStop
				if (!event.canceled && event.velocityY > FLING_VELOCITY) {
					// A flick goes to the next stop in its direction.
					to = at < stops[1] - 1 ? PanelStop.Half : PanelStop.Closed
				} else if (!event.canceled && event.velocityY < -FLING_VELOCITY) {
					to = at > stops[1] + 1 ? PanelStop.Half : PanelStop.Open
				} else if (at < stops[1] / 2) {
					to = PanelStop.Open
				} else {
					to = at < (stops[1] + stops[2]) / 2 ? PanelStop.Half : PanelStop.Closed
				}
				movePanel(to)
			}
		}),
		[enabled, touch, start]
	)
	return usePanGesture(config)
}
