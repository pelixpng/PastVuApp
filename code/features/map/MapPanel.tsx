import { FC, memo, ReactNode, useState } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useTheme } from 'expo-router'
import { BottomTabBar, BottomTabBarProps } from 'expo-router/js-tabs'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
	Extrapolation,
	interpolate,
	useAnimatedStyle,
	useDerivedValue
} from 'react-native-reanimated'
import { RangeSlider } from '../../core/components/ui/RangeSlider'
import { TAB_ROUTES } from '../../core/navigation/routes'
import { useStore } from '../../core/store/Store'
import { YearsRangeType } from '../../core/types/components'
import { refreshWindowRegion } from '../../modules/window-region'
import { useLayout } from '../shell/layout'
import {
	mapPanel,
	movePanel,
	PANEL,
	PANEL_RADIUS,
	panelBarRate,
	PanelGeometry,
	panelOffset,
	PanelStop,
	panelStops,
	usePanelPan
} from './panelState'

/** How high the fade at the screen's edge reaches: to just past the buttons' tops at the middle stop. */
const EDGE_HEIGHT = PANEL.row / 2 + 4
/** Above the narrow card, for its shadow. */
const SHADOW_ROOM = 32
/** Android: the narrow card's shadow, the nearby sheet's. */
const CARD_ELEVATION = 12
/** How far above the card a touch is still the grabber's, on an iPhone. */
const TOUCH_ABOVE = { top: 8 }
/** Half of the grabber, and where its inner, rounded end turns. */
const HALF_WIDTH = 20
const CAP = PANEL.grabber / 2
/** How far the halves turn, folded: a chevron pointing up. */
const CHEVRON_ANGLE = 20
/** Half of what the chevron's ends drop, so it stays centred where the bar was. */
const CHEVRON_LIFT = ((HALF_WIDTH - CAP) * Math.sin((CHEVRON_ANGLE * Math.PI) / 180)) / 2
/** Around the grabber, for the chevron's ends. */
const GRABBER_ROOM = 8

/**
 * A bar while the panel is whole, a chevron pointing up while it is folded, turning from one into
 * the other as the panel moves.
 */
const Grabber: FC<{ color: string }> = ({ color }) => {
	const folded = useDerivedValue(() =>
		interpolate(
			panelOffset.value,
			[0, Math.max(panelStops.value[PanelStop.Half], 1)],
			[0, 1],
			Extrapolation.CLAMP
		)
	)
	const lift = useAnimatedStyle(() => ({
		transform: [{ translateY: -CHEVRON_LIFT * folded.value }]
	}))
	const left = useAnimatedStyle(() => ({
		transform: [{ rotate: `${-CHEVRON_ANGLE * folded.value}deg` }]
	}))
	const right = useAnimatedStyle(() => ({
		transform: [{ rotate: `${CHEVRON_ANGLE * folded.value}deg` }]
	}))
	const half = [s.grabberHalf, { backgroundColor: color }]
	return (
		// One layer on Android too, where a view's opacity otherwise goes to each of its children alone:
		// the cap the halves share would show twice as dark. The layer ends at this view's edges, hence
		// the room around the grabber.
		<View style={s.grabberLayer} needsOffscreenAlphaCompositing>
			<Animated.View style={[s.grabber, lift]}>
				<Animated.View style={[half, s.grabberLeft, left]} />
				<Animated.View style={[half, s.grabberRight, right]} />
			</Animated.View>
		</View>
	)
}

type MapPanelCardProps = {
	value: YearsRangeType
	setValue: (value: YearsRangeType) => void
	geometry: PanelGeometry
	/**
	 * The wide map's left column, which the card stands in, `left` from the screen's left edge and
	 * `width` wide. Without it, the narrow window's whole width.
	 */
	column?: { left: number; width: number }
	/** The buttons' row, under the years; none on iPhone Duo's cover display (see useDuoCover). */
	children?: ReactNode
}

/**
 * The panel's card: the grabber, the years slider and the buttons if any, with room under them for
 * the tab bar, which is drawn over it.
 *
 * It moves inside a view that stands still over all the room it and the bar move in. On Android that
 * one tells the window what covers a Google map (see modules/window-region): asked for once laid
 * out, it holds for every stop and all the way between them, and nothing is asked for in the middle
 * of a drag. The card moves with the gesture detector in it, not inside one: Android hands a touch
 * out by the detector's own place, and with that left behind the map would take it as well.
 */
export const MapPanelCard: FC<MapPanelCardProps> = memo(
	({ value, setValue, geometry, column, children }) => {
		const { heights, tabBarHeight, floor } = geometry
		const { colors } = useTheme()
		const stop = useStore(mapPanel, panel => panel.stop)
		const closed = stop === PanelStop.Closed
		const [range, setRange] = useState<YearsRangeType>(value)
		const pan = usePanelPan(true)
		const moved = useAnimatedStyle(() => ({
			transform: [{ translateY: panelOffset.value }]
		}))
		// On its way from the middle stop to the lowest, gone before it gets there: its top ends up
		// beside the home indicator.
		const fade = useAnimatedStyle(() => {
			const [, half, lowest] = panelStops.value
			return {
				opacity: interpolate(
					panelOffset.value,
					[half, half + Math.max((lowest - half) * 0.6, 1)],
					[1, 0],
					Extrapolation.CLAMP
				)
			}
		})
		// The buttons dissolve into the panel at the screen's edge, where it cuts them in half, or at
		// the top of the system's buttons, which show the panel's colour under them.
		const edge = useAnimatedStyle(() => {
			const [, half, lowest] = panelStops.value
			return {
				opacity:
					half > 0
						? interpolate(panelOffset.value, [0, half, lowest], [0, 1, 0], Extrapolation.CLAMP)
						: 0
			}
		})
		// The slider's touch area reaches up over the grabber. On an iPhone a touch just above the card
		// is the grabber's too; elsewhere that one is the map's, and the grabber's own strip goes over
		// the slider's area instead.
		const touchAbove = Platform.OS === 'ios' && !column
		return (
			<View
				style={[
					s.room,
					column ?? s.across,
					{ height: heights[PanelStop.Open] + (column ? 0 : SHADOW_ROOM) }
				]}
				pointerEvents="box-none"
				onLayout={refreshWindowRegion}
			>
				<Animated.View
					style={[
						s.card,
						// Flat in a wide window, like the column's other cards: the shadow would show on both
						// its sides and on the nearby photos behind it.
						!column && s.shadow,
						{ backgroundColor: colors.backgroundApp },
						moved
					]}
				>
					<GestureDetector gesture={pan}>
						<View style={[s.body, { paddingBottom: PANEL.bottom + tabBarHeight }]}>
							<Pressable
								style={[
									s.header,
									!touchAbove && [s.headerOver, { backgroundColor: colors.backgroundApp }]
								]}
								hitSlop={touchAbove ? TOUCH_ABOVE : undefined}
								onPress={() => movePanel(stop === PanelStop.Half ? PanelStop.Open : PanelStop.Half)}
								accessibilityRole="button"
								accessibilityLabel={`${range[0]}-${range[1]}`}
								accessibilityState={{ expanded: stop === PanelStop.Open }}
							>
								<Grabber color={colors.textThird} />
							</Pressable>
							<Animated.View
								style={[s.content, fade]}
								pointerEvents={closed ? 'none' : 'auto'}
								accessibilityElementsHidden={closed}
								importantForAccessibility={closed ? 'no-hide-descendants' : 'auto'}
								// One layer on Android too, like the grabber, and as wide as the card for what
								// reaches to its edges.
								needsOffscreenAlphaCompositing
							>
								<RangeSlider
									min={1826}
									max={2000}
									step={1}
									thumbSize={16}
									thumbTouchWidth={20}
									touchOverflow={10}
									style={s.slider}
									value={range}
									onChange={setRange}
									onChangeEnd={setValue}
									thumbLabelStyle={[s.years, { color: colors.textFirst }]}
									// The finger covers the years under the thumbs: the one dragged floats above it.
									showDragValue
								/>
								<View style={s.yearsRoom} />
								{children}
							</Animated.View>
						</View>
					</GestureDetector>
				</Animated.View>
				{/* Without the buttons nothing is cut at the edge: the middle stop shows the years whole. */}
				{children != null && (
					<Animated.View
						style={[s.edge, { height: EDGE_HEIGHT + floor }, edge]}
						pointerEvents="none"
					>
						<LinearGradient
							// The same colour with no opacity, not 'transparent', which is black there.
							colors={[`${colors.backgroundApp}00`, colors.backgroundApp]}
							style={s.edgeFill}
						/>
						{floor > 0 && <View style={{ height: floor, backgroundColor: colors.backgroundApp }} />}
					</Animated.View>
				)}
			</View>
		)
	}
)

/**
 * The stock tab bar, over the screens rather than under them, so the map runs down to the bottom of
 * the screen behind the panel and is not laid out anew as it goes: across the bottom of a narrow
 * window, under the map's left column in a wide one. Down with the panel on the map only: on the
 * other tabs it stays. The place is this view's and the bar stands inside it in the flow, so this
 * view has the bar's size: touches reach no further than it.
 */
export const MapPanelTabBar: FC<BottomTabBarProps> = props => {
	const onMap = props.state.routes[props.state.index]?.name === TAB_ROUTES.Map
	const held = useStore(mapPanel, panel => panel.held)
	const { wide, tabBar } = useLayout()
	const pan = usePanelPan(onMap && !held)
	const moved = useAnimatedStyle(() => ({
		transform: [{ translateY: onMap ? panelOffset.value * panelBarRate.value : 0 }]
	}))
	return (
		<Animated.View
			style={[s.bar, wide ? { left: tabBar.start, width: tabBar.width } : s.across, moved]}
		>
			<GestureDetector gesture={pan}>
				<View>
					<BottomTabBar {...props} />
				</View>
			</GestureDetector>
		</Animated.View>
	)
}

const s = StyleSheet.create({
	// Android counts a view as covering the map only if it has a background; 1/255 black is invisible.
	room: {
		position: 'absolute',
		bottom: 0,
		zIndex: 8,
		...Platform.select({ android: { backgroundColor: '#00000001' } })
	},
	across: { left: 0, right: 0 },
	card: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		borderTopLeftRadius: PANEL_RADIUS,
		borderTopRightRadius: PANEL_RADIUS
	},
	// Upwards, over the map; the nearby sheet's.
	shadow: {
		...Platform.select({
			android: { elevation: CARD_ELEVATION },
			ios: {
				shadowColor: '#000000',
				shadowOpacity: 0.12,
				shadowRadius: 12,
				shadowOffset: { width: 0, height: -4 }
			}
		})
	},
	body: { paddingHorizontal: PANEL.side },
	content: { marginHorizontal: -PANEL.side, paddingHorizontal: PANEL.side },
	// Still at the bottom of the screen, over the moving card; the tab bar is drawn over it. Android
	// draws siblings by elevation before tree order.
	edge: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		...Platform.select({ android: { elevation: CARD_ELEVATION + 1 } })
	},
	edgeFill: { flex: 1 },
	header: { paddingTop: PANEL.top, alignItems: 'center' },
	// With a background: on Android a gesture behind a view without one still takes its touches. The
	// corners keep it within the card's rounded ones.
	headerOver: { zIndex: 1, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
	// Its halves share the inner cap, so the opacity is the whole's.
	grabberLayer: {
		opacity: 0.5,
		padding: GRABBER_ROOM,
		margin: -GRABBER_ROOM,
		marginBottom: PANEL.grabberGap - GRABBER_ROOM
	},
	grabber: { width: 2 * (HALF_WIDTH - CAP), height: PANEL.grabber },
	grabberHalf: {
		position: 'absolute',
		width: HALF_WIDTH,
		height: PANEL.grabber,
		borderRadius: CAP
	},
	grabberLeft: { left: 0, transformOrigin: [HALF_WIDTH - CAP, CAP, 0] },
	grabberRight: { right: 0, transformOrigin: [CAP, CAP, 0] },
	years: { fontSize: 13, fontWeight: '500', lineHeight: PANEL.line },
	slider: { height: PANEL.slider },
	yearsRoom: { height: PANEL.line },
	bar: { position: 'absolute', bottom: 0 }
})
