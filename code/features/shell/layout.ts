import { createContext, useContext, useLayoutEffect, useMemo, useRef } from 'react'
import { Platform } from 'react-native'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { topOnUnfoldedCameraLine, UNFOLDED_STATUS_BAR_WIDTH } from '../../core/utils/sideCamera'

/**
 * How much width a wide window has for its two panes.
 * - `regular`, from 970 pt: the left column takes a third of the window and the right panel the
 *   rest, wide enough for then-and-now beside the column (about 620 pt and more).
 * - `medium`, below that: the column stays at its 320 pt minimum and the panel gets what is left.
 *   A window narrower than that column, its margins and a 364 pt panel (716 pt) is `medium` too:
 *   there the panel keeps its 364 pt and the column gets the rest, though never less than a third
 *   of the window. A 320 pt column would leave the panel too narrow for the post header's buttons,
 *   as on an 8-inch Android tablet in portrait (600 pt).
 */
export type LayoutTier = 'regular' | 'medium'

export type Layout = {
	/**
	 * Whether the window shows the wide layout: the width LayoutProvider shows, which changes in the
	 * same commit as the stack's reset, not one worked out from the size here.
	 */
	wide: boolean
	/**
	 * The width the column and the tier are derived from: the root view's, less the side insets.
	 * Those are iPhone Duo's vertical bar (the status bar and the Dynamic Island in a column at the
	 * side, 84 pt), which the map and the right panes run under.
	 */
	width: number
	/** The side insets: the list and the menu keep `leftInset` from the left edge. */
	leftInset: number
	/** A pane reaching the right edge keeps the buttons of its header this far from the edge. */
	rightInset: number
	/** The root view's height. */
	height: number
	tier: LayoutTier
	/** Where the map's left column starts, from the left edge, past the left inset. */
	columnLeft: number
	/**
	 * The map's left column (search, the panel's card, nearby photos), `columnLeft` from the left edge;
	 * the floating tab bar sits under it at the same width.
	 */
	columnWidth: number
	/**
	 * The right panel, from 16 pt past the column to the right edge: the photo panel on the map, and
	 * the pane beside the list on the collection, news and profile screens. It runs under iPhone
	 * Duo's vertical bar, as the map does; only its header's buttons keep `rightInset` from the edge.
	 */
	panelWidth: number
	/**
	 * The list on the collection, news and profile screens, from the left inset: its rows, 16 pt in
	 * from each side, line up with the floating tab bar under it.
	 */
	listWidth: number
	/** The settings menu, from the left inset; the details take the rest. */
	menuWidth: number
	/** The floating tab bar's place: `start` from the left edge, and its width. */
	tabBar: { start: number; width: number }
	/**
	 * `below-icon` where the bar is too narrow for its labels beside the icons, in either orientation:
	 * an iPad window that is not full screen can be narrow in landscape too. Otherwise left to
	 * bottom-tabs, which on a tablet puts them beside the icons, as on every full-screen iPad in
	 * landscape.
	 */
	labelPosition: 'below-icon' | undefined
}

/** From this width on, a third of the window is at least the column's minimum. */
const REGULAR_MIN_WIDTH = 970
/**
 * The narrowest column in a window that has room for it beside a MIN_PANEL panel: a quarter of the
 * tab bar under it still holds 'Коллекция' and 'Настройки' whole under their icons, and the search
 * field and the years slider stay usable.
 */
const MIN_COLUMN = 320
/** The column's share of a `regular` window, and the least it takes of a narrower one. */
const COLUMN_SHARE = 0.33
/** The column's margin from the left edge, and again between the column and the panel. */
const EDGE = 16
/**
 * The narrowest panel the column gives way to: its header, 6 pt in from each side, still holds the
 * back arrow and the most 44 pt buttons a post shows, seven (see core/utils/headerGap).
 */
const MIN_PANEL = 364
/**
 * Narrower than this, the tab labels go under the icons: beside them 'Коллекция' does not fit in a
 * quarter of the bar and is cut short. Wider bars keep bottom-tabs' own choice.
 */
const LABELS_BESIDE_MIN_BAR = 360

/**
 * The narrowest window the wide layout is laid out for on an iPad: the column at its minimum and a
 * MIN_PANEL panel beside it, with their margins. Narrower, the column's rows, cards and tab labels
 * break words apart. An iPad window is kept at least this wide natively (minimumTabletWindow in
 * ios/PastVu/SceneDelegate.swift, which has to change with it); nothing here reads it, it keeps
 * the sizes above and that minimum together.
 */
export const TABLET_MIN_WIDTH = 2 * EDGE + MIN_COLUMN + MIN_PANEL

/**
 * The narrowest window the wide layout takes on an iPhone that unfolds to a wide screen (iPhone
 * Duo: 669 pt in portrait, 951 in landscape), with the column narrowed below MIN_COLUMN, to about
 * 264 pt at this width. The folded cover (382 pt beside its vertical bar) and a half of Split View
 * stay narrow (see isWideWindow).
 */
export const UNFOLDED_MIN_WIDTH = 660

/**
 * The narrowest window the wide layout takes on Android, in dp: the smallest width Android calls a
 * tablet's, which MainActivity also locks phones upright below (lockPhonesToPortrait in
 * android/app/src/main/java/com/pelixpng/PastVuApp/MainActivity.kt, which has to change with it).
 * A foldable crosses it as it folds (see isWideWindow).
 */
export const ANDROID_TABLET_MIN_WIDTH = 600

/**
 * An iPad or a Mac: the wide layout at every window size (see ios/PastVu/SceneDelegate.swift). The
 * iOS app on a Mac reports the iPad idiom; a Mac Catalyst build can report the Mac one.
 */
export const TABLET_DEVICE =
	Platform.OS === 'ios' && (Platform.isPad || Platform.constants.interfaceIdiom === 'mac')

/**
 * Whether the window is wide enough for the wide layout. An iPhone that unfolds to a wide screen
 * (iPhone Duo, with an inner display of 951x669 pt) gets it in either orientation, as Apple expects
 * a richer layout there, and the narrow one again when folded or in half of Split View. The width
 * is what is left beside the side insets, which on iPhone Duo hold the vertical bar.
 *
 * Android has no such device type to go by once running: a foldable moves between its screens in
 * the same process (Pixel Fold: a cover of 443 dp, an inner screen of 852x883), and a device type
 * would be read once, at launch. So the window's width decides there, at the line the type was
 * drawn at, and MainActivity locks phones upright by it: a tablet is at least that wide in either
 * orientation, a phone is upright and narrower. The width alone, as the keyboard shortens the
 * window on Android; a split-screen window narrower than the line is narrow too.
 *
 * Relies on the orientation locks (Info.plist keeps iPhones upright, MainActivity phones under
 * 600 dp): an iPhone Pro Max on its side would otherwise count as wide.
 *
 * Only LayoutProvider calls it, with the frame and insets from above WindowControlsSafeArea, so the
 * window controls never change the answer; everything else reads the shown width (useIsWide).
 */
export const isWideWindow = (frameWidth: number, leftInset: number, rightInset: number): boolean => {
	if (Platform.OS === 'android') return frameWidth >= ANDROID_TABLET_MIN_WIDTH
	if (TABLET_DEVICE) return true
	return frameWidth - leftInset - rightInset >= UNFOLDED_MIN_WIDTH
}

/**
 * The wide layout's pane sizes for a window of this size. The tier follows the width alone, so the
 * Android keyboard, which shortens the window, never switches it. A `regular` window gets a column
 * of 0.33 of its width and a panel of 0.67 of it less 32 pt.
 */
export const computeLayout = (
	frameWidth: number,
	height: number,
	leftInset = 0,
	rightInset = 0
): Omit<Layout, 'wide'> => {
	const width = frameWidth - leftInset - rightInset
	const tier: LayoutTier = width >= REGULAR_MIN_WIDTH ? 'regular' : 'medium'
	const columnLeft = leftInset + EDGE
	// A third of the window, or MIN_COLUMN if that is wider. Where MIN_COLUMN would leave the panel
	// under MIN_PANEL, the column narrows instead, down to a third of the window, so the sizes
	// change smoothly with the width.
	const columnWidth = Math.max(
		width * COLUMN_SHARE,
		Math.min(MIN_COLUMN, width - 2 * EDGE - MIN_PANEL)
	)
	const panelLeft = columnLeft + columnWidth + EDGE
	return {
		width,
		leftInset,
		rightInset,
		height,
		tier,
		columnLeft,
		columnWidth,
		panelWidth: frameWidth - panelLeft,
		listWidth: columnWidth + 2 * EDGE,
		menuWidth: columnWidth + 2 * EDGE,
		tabBar: { start: columnLeft, width: columnWidth },
		labelPosition: columnWidth < LABELS_BESIDE_MIN_BAR ? 'below-icon' : undefined
	}
}

/**
 * The width the screens draw, and whether it is changing (see LayoutProvider). One value for the
 * whole tree, so the stack, the tabs' options and every screen change form in the commit that
 * resets the stack. Memoized by the provider.
 */
export const LayoutContext = createContext<{ wide: boolean; switching: boolean }>({
	wide: false,
	switching: false
})

/** Whether the screens draw the wide layout: the shown width, not one worked out from the size. */
export const useIsWide = () => useContext(LayoutContext).wide

/**
 * True while the width changes: the root stack then turns its transitions off, so the screens the
 * switch removes and adds neither slide nor fade.
 */
export const useLayoutSwitching = () => useContext(LayoutContext).switching

/**
 * The pane sizes for the current window, following every turn and resize, with the shown width.
 * The screens restyle from it and keep the same views, so a turn loses no scroll position, camera
 * or Street View. Only sizes: in a narrow window nothing reads the numbers, as screens look at
 * `wide` first.
 *
 * The root view's size, not Dimensions: see core/hooks/useRootSize. It needs a safe-area provider
 * above, as inside a navigator's screens, and takes its insets from inside WindowControlsSafeArea;
 * screen options built above every provider cannot use it (see core/hooks/useHeaderEdgeStyles).
 */
export const useLayout = (): Layout => {
	const { width, height } = useSafeAreaFrame()
	const { left, right } = useSafeAreaInsets()
	const wide = useIsWide()
	return useMemo(
		() => ({ ...computeLayout(width, height, left, right), wide }),
		[width, height, left, right, wide]
	)
}

/** React Navigation's header height on an iPad, which the wide layout is laid out for. */
const WIDE_HEADER_HEIGHT = 50

/**
 * The wide layout's header on an iPhone that unfolds to a wide screen (iPhone Duo).
 * - `style`: React Navigation picks the height by idiom and gives a phone on its side 32 pt, too
 *   low for the header's 44 pt buttons, so it gets the iPad's 50 instead.
 * - In portrait the top inset holds only the status bar, on the right: the header moves up into it
 *   (`statusBarHeight`), level with the camera, and its buttons keep clear of the status bar
 *   (`rightContainer`).
 *
 * Empty on an iPad and on Android, which already get their own. Needs the wide layout's safe-area
 * insets above (WindowControlsSafeArea), for the top inset it stands below.
 */
export const useWideHeader = () => {
	const { top } = useSafeAreaInsets()
	const phone = Platform.OS === 'ios' && !Platform.isPad
	return useMemo(() => {
		if (!phone) return {}
		const lineTop = topOnUnfoldedCameraLine(top, WIDE_HEADER_HEIGHT)
		return lineTop === null
			? { style: { height: WIDE_HEADER_HEIGHT + top } }
			: {
					style: { height: WIDE_HEADER_HEIGHT + lineTop },
					statusBarHeight: lineTop,
					rightContainer: { marginEnd: UNFOLDED_STATUS_BAR_WIDTH }
				}
	}, [phone, top])
}

let epoch = 0

/**
 * Counts the width changes. An asynchronous open (a link into news, answered by the network) reads
 * it before and after its await and drops the answer quietly when the width changed meanwhile:
 * the screen it was meant for has turned into another form, or gone.
 */
export const layoutEpoch = () => epoch

/** LayoutProvider's only: called as the width changes, before the stack is reset. */
export const bumpLayoutEpoch = () => {
	epoch++
}

/**
 * Runs `callback` as the width starts to change, in the first of LayoutProvider's passes: before
 * the stack is reset and before the screens see the new width. For the state that belongs to one
 * form of a screen that stays mounted through the change (an open dialog, a highlight), so it never
 * draws in the other form.
 *
 * Layout effects run from the children up, and LayoutProvider is above every screen, so in the
 * commit where `switching` turns true these callbacks all run before the provider's own effect
 * makes its next pass; the stores they update merge into the same synchronous render.
 */
export const useBeforeWidthChange = (callback: () => void) => {
	const switching = useLayoutSwitching()
	const latest = useRef(callback)
	latest.current = callback
	useLayoutEffect(() => {
		if (switching) latest.current()
	}, [switching])
}
