import { SEARCH_FIELD_HEIGHT } from '../../core/components/map/SearchPlace'
import type { Layout } from '../shell/layout'
import {
	cardWidthWithin,
	miniSheetHeight,
	SheetColumn,
	SheetSnap,
	shownHeight
} from './NearbyPhotosSheet'
import { PANEL_RADIUS, PanelGeometry, PanelStop } from './panelState'

/**
 * The nearby sheet's stops and the map's logo for either width: the narrow sheet counts from the
 * bottom of the screen and covers the tab bar, the wide one stands in the left column, tucked
 * behind the map panel's card.
 */

/** Room left between the expanded sheet and the search field above it, in either width. */
const SEARCH_GAP = 12
/** Narrow: share of the screen the sheet opens to, counted from its very bottom. */
const COMPACT_COLLAPSED_SHARE = 0.45
/**
 * Narrow: the row of cards stays at least this far below the list's opening height, room for the
 * list and the cards to fade out on their own sides of half-way (see the sheet's SWAP_BAND), as in
 * the wide window's short ones.
 */
const MIN_STOP_GAP = 48
/** Narrower than a list row's thumbnail, a card would show less than the list does. */
const MIN_CARD_WIDTH = 80
/**
 * Wide: above the expanded sheet, under the search field, for the map's logo: the map stays in
 * sight right of the sheet, so Apple's and Yandex's terms want their logo shown, and the expanded
 * sheet covers its usual place. The Apple Maps line with its legal link is about 22 pt, and MapKit
 * keeps it about 10 pt inside the margin.
 */
const LOGO_ROOM = 32
/**
 * Wide: share of the room between the panel's card and the search field that the sheet opens to:
 * a little over half, as the map's main part lies right of the column anyway.
 */
const WIDE_COLLAPSED_SHARE = 0.55
/**
 * Wide: how far the sheet reaches down behind the panel's card, which stays in front of it: past the
 * card's rounded top corners, so no map shows in them and the two read as one column.
 */
const TUCK = PANEL_RADIUS
/**
 * Wide: where the panel standing whole leaves little room above it (an iPad mini in landscape, an
 * unfolded iPhone on its side, a 1280x800 Android tablet and anything shorter), the cards are made
 * narrower, so the row of cards stays this far below the list's opening height.
 */
const WIDE_STOP_GAP = 48
/**
 * Wide: a card this wide holds a range of years on its badge in one line. In the shortest windows (an
 * iPad's at its least height, 600 pt, a 1024x600 Android tablet) the list's opening height goes past
 * its share of the room to keep the cards this wide, as far as the expanded stop above it lets it.
 */
const READABLE_CARD_WIDTH = 128

type SheetStops = {
	miniHeight: number
	collapsedHeight: number
	expandedHeight: number
	/** Cards no wider than this (see SheetColumn.maxCardWidth). */
	maxCardWidth: number
}

/** The narrow window's stops: the sheet spans the screen's width. */
export type CompactSheetGeometry = SheetStops & { column?: undefined }
/** The wide window's stops, with the left column the sheet stands in. */
export type WideSheetGeometry = SheetStops & { column: SheetColumn }
export type SheetGeometry = CompactSheetGeometry | WideSheetGeometry

/**
 * The narrow window's stops, from the bottom of the whole screen (`screenHeight` by `screenWidth`,
 * the strip under Android's navigation bar included, `bottom` its home indicator's inset) up to the
 * search field's top, `fieldTop`.
 */
export const compactSheetGeometry = (
	screenWidth: number,
	screenHeight: number,
	bottom: number,
	fieldTop: number
): CompactSheetGeometry => {
	// The sheet opens to COMPACT_COLLAPSED_SHARE of the screen and pulls up to just under the search
	// field.
	const collapsedHeight = Math.round(screenHeight * COMPACT_COLLAPSED_SHARE)
	// Dragged down, it drops to a row of large photos instead of closing. On a short screen, such as
	// iPhone Duo's cover display (466x678), cards sized from the width would reach the opening
	// height, leaving no stop between the two, and at the top the sheet showed neither the list nor
	// the cards: there they are made narrower.
	const maxCardWidth = Math.max(
		MIN_CARD_WIDTH,
		cardWidthWithin(collapsedHeight - MIN_STOP_GAP, bottom)
	)
	const miniHeight = Math.min(
		miniSheetHeight(screenWidth, bottom, maxCardWidth),
		collapsedHeight
	)
	const expandedHeight = Math.max(
		collapsedHeight,
		screenHeight - fieldTop - SEARCH_FIELD_HEIGHT - SEARCH_GAP
	)
	return { miniHeight, collapsedHeight, expandedHeight, maxCardWidth }
}

/**
 * The wide window's stops and the column the sheet stands in, below the search field at `fieldTop`
 * and above the map panel's card, which moves between the heights in `panel`. The stops are those
 * with the card at its lowest (see shownHeight).
 */
export const wideSheetGeometry = (
	layout: Pick<Layout, 'columnLeft' | 'columnWidth' | 'height'>,
	fieldTop: number,
	{ heights }: PanelGeometry
): WideSheetGeometry => {
	const { columnLeft, columnWidth, height: screenHeight } = layout
	const highest = heights[PanelStop.Open]
	const lowest = heights[PanelStop.Closed]
	const readableRow = miniSheetHeight(columnWidth, 0, READABLE_CARD_WIDTH)
	// The upper two stops above a card this high from the bottom of the screen. They count from the
	// sheet's bottom edge, which is tucked behind the card.
	const stopsAbove = (cardTop: number) => {
		const room = Math.max(0, screenHeight - fieldTop - SEARCH_FIELD_HEIGHT - cardTop)
		const top = room - SEARCH_GAP - LOGO_ROOM
		const opening = Math.max(
			Math.round(room * WIDE_COLLAPSED_SHARE),
			Math.min(readableRow + WIDE_STOP_GAP, top - WIDE_STOP_GAP)
		)
		const collapsed = opening + TUCK
		return { collapsed, expanded: Math.max(collapsed, top + TUCK) }
	}
	const raised = stopsAbove(highest)
	const { collapsed: collapsedHeight, expanded: expandedHeight } = stopsAbove(lowest)
	// Dragged down, it drops to a row of large photos, sized from the column, instead of closing. The
	// row is as tall wherever the card stands, so it has to fit under the list at its lowest.
	const maxCardWidth = Math.max(
		MIN_CARD_WIDTH,
		cardWidthWithin(raised.collapsed - WIDE_STOP_GAP, TUCK)
	)
	const miniHeight = Math.min(
		miniSheetHeight(columnWidth, TUCK, maxCardWidth),
		raised.collapsed
	)
	const column: SheetColumn = {
		left: columnLeft,
		width: columnWidth,
		bottom: lowest - TUCK,
		tucked: TUCK,
		reach: highest - lowest,
		raised,
		maxCardWidth
	}
	return { miniHeight, collapsedHeight, expandedHeight, maxCardWidth, column }
}

/**
 * Narrow: how far up from the map's bottom edge the logos of Apple and Yandex go, which their terms
 * want in sight: above the sheet where it rests, collapsed (also when pulled higher) or dropped to
 * its row of photos. The sheet's heights count from the bottom of the screen; the map runs down to it
 * behind the panel (`tabBarHeight` is 0), and on iPhone Duo's cover display ends at the top of the tab
 * bar. Undefined while the sheet is away: just above the panel, or the years slider.
 */
export const compactMapBottomInset = (
	logoStop: SheetSnap,
	geometry: SheetGeometry,
	tabBarHeight: number
): number | undefined =>
	logoStop === SheetSnap.Mini
		? geometry.miniHeight - tabBarHeight
		: logoStop === SheetSnap.Collapsed || logoStop === SheetSnap.Expanded
			? geometry.collapsedHeight - tabBarHeight
			: undefined

/**
 * Wide: the logos sit just above the panel's card, `cardTop` from the bottom of the screen where it
 * rests, and where the sheet comes up: once it has come to rest they stand above it, at whichever
 * stop. The height it rested at (`restHeight`, see useSheetRestHeight), not the stop's current one:
 * when a turn changes the stops, the logo, and the map's layout with it, moves once the sheet has
 * slid there rather than at the start of the slide. No higher than the expanded stop, though, which
 * a height from before a turn to a shorter window can be: above it the logo would be off the screen.
 * Counted from the bottom of the screen, which the wide map runs down to.
 */
export const wideMapBottomInset = (
	restHeight: number,
	geometry: WideSheetGeometry,
	cardTop: number
): number => {
	if (restHeight <= 0) return cardTop
	const { column, expandedHeight } = geometry
	const cardOffset = column.bottom + column.tucked + column.reach - cardTop
	const shown = shownHeight(Math.min(restHeight, expandedHeight), geometry, cardOffset)
	return cardTop - column.tucked + shown
}
