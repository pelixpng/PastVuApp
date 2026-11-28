import { Keyboard, Platform, StyleSheet, View } from 'react-native'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from 'expo-router'
import { useNavigationState } from 'expo-router/react-navigation'
import { useBottomTabBarHeight } from 'expo-router/js-tabs'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { GoogleAppleMaps } from '../../core/components/map/GoogleAppleMaps'
import { OsmMap } from '../../core/components/map/OsmMap'
import { OSM_ATTRIBUTION_ROOM } from '../../core/components/map/osmConstants'
import {
	SEARCH_FIELD_HEIGHT,
	SearchPlace,
	searchFieldBesideCamera
} from '../../core/components/map/SearchPlace'
import { YandexMaps } from '../../core/components/map/YandexMaps'
import { YearsSlider } from '../../core/components/map/YearsSlider'
import { Portal } from '../../core/components/ui/portal/Portal'
import { TAB_ROUTES } from '../../core/navigation/routes'
import MapStore from '../../core/store/Map.store'
import { mapSession } from '../../core/store/MapSession'
import { useStore } from '../../core/store/Store'
import TranslationStore, {
	commentTranslationId,
	photoTranslationId
} from '../../core/store/Translation.store'
import { topOnUnfoldedCameraLine } from '../../core/utils/sideCamera'
import { ReservedRegionsView, ScreenRect, refreshWindowRegion } from '../../modules/window-region'
import { useCompareHandOver, usePhotoPost } from '../photo/photoPostModel'
import {
	useBeforeWidthChange,
	useIsWide,
	useLayout,
	useLayoutSwitching
} from '../shell/layout'
import { photoPaneStep, useBackStep } from '../shell/paneBack'
import { selection, usePane } from '../shell/selection'
import { MapButtonRow, MapButtons } from './MapButtons'
import { MapCover, MapCoverReason } from './MapCover'
import { StreetViewNotice, YandexTranslationNotice } from './MapHiddenNotice'
import { MapPanelCard } from './MapPanel'
import { MapPhotoPanel, PHOTO_PANEL_SLIDE_MS } from './MapPhotoPanel'
import { MapProviderSheet } from './MapProviderSheet'
import {
	compactMapBottomInset,
	compactSheetGeometry,
	SheetGeometry,
	wideMapBottomInset,
	wideSheetGeometry
} from './mapGeometry'
import { NearbyPhotosSheet, SheetSnap, useNearbySheet, useSheetRestHeight } from './NearbyPhotosSheet'
import { useCoverStrip } from './useCoverStrip'
import {
	mapPanel,
	panelGeometry,
	PanelStop,
	useMapPanelMode,
	useMapPanelStops
} from './panelState'
import { useMapOpen } from './open'

/**
 * The map tab, in either width. The map runs down to the bottom of the screen, behind the panel with
 * the years slider, the buttons and the tab bar (see panelState); the search field comes to the top
 * by its button. Narrow: the panel is across the bottom, the nearby sheet covers it through a portal,
 * round buttons riding it; a photo opens as a screen over the tabs. Wide: the field, the sheet and
 * the panel stand in the left column, a photo's post in a panel over the right of the map, with the
 * map covered beside then-and-now (any map but Google's) and beside a translation (Yandex's).
 *
 * iPhone Duo's cover display keeps the older form for now: the field always there (beside the
 * camera), the map down to the tab bar, the years slider across its bottom and the round buttons over
 * it.
 *
 * One screen for both, and the native map keeps its place in it, the third child whatever the
 * width: everything that depends on the width comes after it, and what comes before does not. So a
 * fold or an unfold restyles the living map instead of building a new one, and the camera and the
 * markers stay where they are.
 */
export const MapScreen = memo(() => {
	const wide = useIsWide()
	const switching = useLayoutSwitching()
	// The one photo map of the app and its nearby sheet (see MapSession), made by the first map
	// screen.
	const [{ map, nearby }] = useState(mapSession)
	// Only what the screen draws from the store: it also changes with every step of the settings'
	// photo-count slider, which would redraw the map and all its markers behind the settings.
	const provider = useStore(MapStore, store => store.mapProvider)
	const mapType = useStore(MapStore, store => store.mapType)
	const markerType = useStore(MapStore, store => store.markerType)
	useStore(map)
	// Only whether it is open: the list's loading and answers come often while the map moves, and
	// the sheet follows them by itself.
	const nearbyOpen = useStore(nearby, current => current.open)
	const open = useMapOpen()

	// Read whatever the width, as a photo moves in as the device unfolds; only a wide window opens
	// it. The screen owns the post, not the panel: a closed panel slides out with the post still in
	// it, and the model is cleared only after. With reload: a marker tapped again loads its post
	// again. Then-and-now moves with the photo as the width changes.
	const pane = usePane('map')
	const panelOpen = wide && pane.photo !== null
	const post = usePhotoPost(wide ? (pane.photo?.cid ?? null) : null, {
		reload: true,
		nonce: pane.photoNonce,
		compare: pane.compare
	})
	useCompareHandOver('map', post)
	// Only what the screen itself reads from the post. The model also changes as the photo loads,
	// with the favourite, the colour version and the photo quality, which the panel follows itself;
	// each of those would draw the map and its markers again. So does then-and-now's mode, hence
	// only whether it is open.
	const postInfo = useStore(post, current => current.postInfo)
	const comments = useStore(post, current => current.comments)
	const comparing = useStore(post, current => current.compareMode !== null)
	const { colors } = useTheme()
	// Google's badge is on screen once the post or any of its comments shows a translation. Only
	// this answer is taken from the translations, so the map is not drawn again on every other
	// translation's progress.
	const translationShown = useStore(
		TranslationStore,
		translations =>
			!!postInfo &&
			(translations.state(photoTranslationId(postInfo.cid)) === 'translated' ||
				comments.some(
					comment =>
						translations.state(commentTranslationId(comment.cid)) === 'translated'
				))
	)
	// What hides the map behind the open post, if anything. Google's Maps terms forbid Street View
	// on a screen with a non-Google map, and then-and-now opens on it: an Apple map (every map on
	// iOS), a Yandex one or OpenStreetMap goes while it is open.
	const nonGoogleMap = Platform.OS === 'ios' || provider !== 'google'
	const mapCover: MapCoverReason | null = !panelOpen
		? null
		: comparing && nonGoogleMap
			? 'streetView'
			: provider === 'yandex' && translationShown
				? 'translation'
				: null
	// What the cover has fully hidden the map for. Then-and-now waits for it over an Apple or Yandex
	// map, so the map fades out rather than vanishing and Street View never shows beside it.
	const [coveredFor, setCoveredFor] = useState<MapCoverReason | null>(null)
	const compareReady = mapCover !== 'streetView' || coveredFor === 'streetView'

	const tabBarHeight = useBottomTabBarHeight()
	// Narrow: the whole screen, the strip the app draws under the Android navigation bar included,
	// which the window's size can leave out.
	const { height: screenHeight, width: screenWidth } = useSafeAreaFrame()
	const insets = useSafeAreaInsets()
	const { top, bottom } = insets
	// Wide: from the root view's size, not Dimensions, which on iOS can keep the size from before a
	// turn (see core/hooks/useRootSize). The search field, the panel's card, the sheet and the notice
	// share the column with the tab bar.
	const layout = useLayout()
	const { columnLeft, columnWidth } = layout
	// What the hardware covers of the screen: on iPhone Duo's cover display the camera is in the
	// top-right corner, below the top inset, and the narrow window's search field stands level with
	// it. Unfolded, the field goes on the camera line in portrait, otherwise at the top inset.
	const [occlusions, setOcclusions] = useState<ScreenRect[]>([])
	const besideCamera = useMemo(
		() =>
			wide
				? { top: topOnUnfoldedCameraLine(top, SEARCH_FIELD_HEIGHT) ?? top }
				: searchFieldBesideCamera(occlusions, insets, screenWidth),
		[wide, top, occlusions, insets, screenWidth]
	)
	const fieldTop = besideCamera?.top ?? top
	// Where the wide window's search field and panel stand, the same column as the sheet's.
	const fieldColumn = useMemo(
		() => ({ left: columnLeft, width: columnWidth }),
		[columnLeft, columnWidth]
	)
	const column = wide ? fieldColumn : undefined
	// The years slider, the buttons and the tab bar as one panel (see useMapPanelMode); in a wide
	// window always.
	const panel = useMapPanelMode()
	const panelStop = useStore(mapPanel, current => current.stop)
	const panelSizes = useMemo(() => panelGeometry(tabBarHeight, bottom), [tabBarHeight, bottom])
	// How high the panel stands where it rests, from the bottom of the screen.
	const panelTop = panelSizes.heights[panelStop]
	useMapPanelStops(panel, panelSizes, mapCover !== null)
	const geometry: SheetGeometry = useMemo(
		() =>
			wide
				? wideSheetGeometry(layout, fieldTop, panelSizes)
				: compactSheetGeometry(screenWidth, screenHeight, bottom, fieldTop),
		[wide, layout, fieldTop, panelSizes, screenWidth, screenHeight, bottom]
	)
	const { miniHeight, collapsedHeight, expandedHeight } = geometry
	// In either width, so the stop it rests at outlives a fold: the sheet itself is built anew in the
	// other place, and slides from its old height to the new stop's. Opens collapsed (drawn through
	// a portal when narrow, it slides in a frame or two later, once laid out), slides away on
	// closing, and tells when the map's logo goes above it.
	const sheet = useNearbySheet(nearbyOpen, miniHeight, collapsedHeight, expandedHeight)
	const restHeight = useSheetRestHeight(
		sheet.height,
		sheet.snap,
		miniHeight,
		collapsedHeight,
		expandedHeight
	)
	// A button brings the search field, away until then and again once it loses focus.
	const [searchOpen, setSearchOpen] = useState(false)
	const openSearch = useCallback(() => setSearchOpen(true), [])
	const closeSearch = useCallback(() => setSearchOpen(false), [])
	const [pickingProvider, setPickingProvider] = useState(false)
	const pickProvider = useCallback(() => setPickingProvider(true), [])
	const closeProviders = useCallback(() => setPickingProvider(false), [])
	// Neither goes over to the other width: the field's blur would come too late there, and the sheet
	// belongs to a button of the old form.
	useBeforeWidthChange(() => {
		closeSearch()
		closeProviders()
	})
	const buttonRow = useMemo(
		() =>
			panel ? (
				<MapButtonRow
					nearbyOpen={nearbyOpen}
					onToggleNearby={nearby.toggle}
					onLocate={map.getCurrentLocation}
					onSearch={openSearch}
					onPickProvider={pickProvider}
				/>
			) : undefined,
		[panel, nearbyOpen, nearby, map, openSearch, pickProvider]
	)
	// The narrow sheet draws in the tabs' card, under any photo pushed over the tabs, so it only has
	// to go when another tab is chosen.
	const isTabSelected = useNavigationState(
		state => state.routes[state.index]?.name === TAB_ROUTES.Map
	)
	// An open field does not wait under another tab (with no keyboard on the screen the tab bar stays in
	// reach) or under the cover, keyboard and all.
	const searchHidden = !isTabSelected || mapCover !== null
	useEffect(() => {
		if (!searchOpen || !searchHidden) return
		Keyboard.dismiss()
		closeSearch()
	}, [searchOpen, searchHidden, closeSearch])
	// Not while the width changes: the portal's content comes and goes in an effect, so the narrow
	// sheet would still be in the portal as the wide one mounts, and the two would both set what the
	// list prefetches and the window's transparent region. The new one mounts once the switch is
	// over, at the stop the old one rested at.
	const showSheet = !switching && (nearbyOpen || sheet.onScreen)

	// iPhone Duo's cover display: the buttons are in its vertical bar, not while something else is there
	// or over the map: the search field, an open sheet pulled up to the top.
	useCoverStrip({
		cover: !wide && !panel,
		shown:
			isTabSelected &&
			!searchOpen &&
			!switching &&
			mapCover === null &&
			!(nearbyOpen && sheet.logoStop === SheetSnap.Expanded),
		nearbyOpen,
		onSearch: openSearch,
		onToggleNearby: nearby.toggle,
		onLocate: map.getCurrentLocation,
		onPickProvider: pickProvider
	})

	// Android's back button while the map is in front (a photo screen over it takes the button): the
	// search field first, when there is no keyboard to take the button (one of its own, a stylus); in
	// a wide window the photo's panel, step by step as the narrow window's photo screen would go (see
	// photoPaneStep), then the nearby sheet, which a photo opened from it leaves open, as narrow;
	// then the app goes.
	useBackStep(() => {
		if (searchOpen) {
			Keyboard.dismiss()
			closeSearch()
			return true
		}
		if (wide && photoPaneStep('map', post)) return true
		if (!nearby.open) return false
		nearby.close()
		return true
	})

	// Searching for a place leaves the nearby photos: the sheet would hide the results and the
	// keyboard, and the map is about to move somewhere else anyway.
	const closeNearbyForSearch = useCallback(() => {
		if (nearby.open) nearby.close()
	}, [nearby])

	// Apple's and Yandex's terms want their logos in sight (see mapGeometry).
	const mapBottomInset =
		geometry.column !== undefined
			? wideMapBottomInset(restHeight, geometry, panelTop)
			: panel
				? (compactMapBottomInset(sheet.logoStop, geometry, 0) ?? panelTop)
				: compactMapBottomInset(sheet.logoStop, geometry, tabBarHeight)

	// The wide map's logo or credit stands in the bottom-right corner, clear of the panel, unless a
	// photo's panel covers it; it then goes above the column's card, as Apple's always does (its
	// margins would move the camera).
	const { rightInset } = layout
	// Back there once the panel has slid out, not as it starts to, when it would still cover the logo.
	const [cornerClear, setCornerClear] = useState(!panelOpen)
	useEffect(() => {
		if (panelOpen) {
			setCornerClear(false)
			return
		}
		const timer = setTimeout(() => setCornerClear(true), PHOTO_PANEL_SLIDE_MS)
		return () => clearTimeout(timer)
	}, [panelOpen])
	const attributionCorner = useMemo(
		() =>
			wide && panel && !panelOpen && cornerClear
				? { right: rightInset + 16, bottom: Math.max(bottom, 8) + 8 }
				: undefined,
		[wide, panel, panelOpen, cornerClear, rightInset, bottom]
	)

	// The round buttons come and go with the width, and the photo's panel may go without its slide:
	// on Android the window's transparent region over Google Maps is gathered again for the new places
	// (see modules/window-region). The panel's card and the sheet ask for it as they are laid out; the
	// round buttons do not.
	const regionWide = useRef(wide)
	useEffect(() => {
		if (regionWide.current === wide) return
		regionWide.current = wide
		refreshWindowRegion()
	}, [wide])

	const showPhoto = useCallback(
		(cid: string, title: string) => open.photo({ cid, title }),
		[open]
	)
	const closePhoto = useCallback(() => selection.closePhoto('map'), [])

	return (
		<View style={s.flexOne}>
			{/* Before the map, so the map's place stays the same: iOS only, in either width. */}
			{ReservedRegionsView && (
				<ReservedRegionsView
					style={StyleSheet.absoluteFill}
					pointerEvents="none"
					onOcclusionChange={event => setOcclusions(event.nativeEvent.regions)}
				/>
			)}
			{searchOpen && (
				<SearchPlace
					search={map.placeSearch}
					goToLocation={map.goToLocation}
					onFocus={closeNearbyForSearch}
					column={column}
					besideCamera={besideCamera}
					onClose={closeSearch}
				/>
			)}
			{provider === 'yandex' ? (
				<YandexMaps
					key="map"
					mapRef={map.yamapRef}
					initialCamera={map.yandexCamera}
					onCameraChange={map.setYandexCamera}
					markers={map.photoCollection.markers}
					initialRegion={map.coordinates}
					onRegionChangeComplete={map.setCoordinate}
					onShowPhoto={showPhoto}
					onGoToLocation={map.zoomToCluster}
					wide={wide}
					bottomInset={mapBottomInset}
					attributionCorner={attributionCorner}
				/>
			) : provider === 'osm' ? (
				<OsmMap
					key="map"
					locationGranted={map.locationGranted}
					// The panel covers the top of a wide window's map.
					statusBarOverMap={!panelOpen}
					mapRef={map.osmMapRef}
					cameraRef={map.osmCameraRef}
					initialCamera={map.osmCamera}
					onCameraChange={map.setOsmCamera}
					markers={map.photoCollection.markers}
					initialRegion={map.coordinates}
					onRegionChangeComplete={map.setCoordinate}
					onShowPhoto={showPhoto}
					onGoToLocation={map.zoomToCluster}
					attributionColumn={column}
					bottomInset={mapBottomInset}
					attributionCorner={attributionCorner}
				/>
			) : (
				<GoogleAppleMaps
					key="map"
					mapRef={map.mapRef}
					initialCamera={map.mapsCamera}
					onCameraChange={map.setMapsCamera}
					markers={map.photoCollection.markers}
					mapType={mapType}
					mapMarkerType={markerType}
					initialRegion={map.coordinates}
					onRegionChangeComplete={map.setCoordinate}
					onShowPhoto={showPhoto}
					onGoToLocation={map.zoomToCluster}
					wide={wide}
					toScreenBottom={panel}
					bottomInset={mapBottomInset}
					attributionCorner={attributionCorner}
				/>
			)}
			{/* Wide: before the panel, whose card (zIndex 8) and tab bar stay in front of it. */}
			{geometry.column !== undefined && showSheet && (
				<NearbyPhotosSheet
					nearby={nearby}
					onOpenPhoto={showPhoto}
					height={sheet.height}
					snap={sheet.snap}
					miniHeight={miniHeight}
					collapsedHeight={collapsedHeight}
					expandedHeight={expandedHeight}
					column={geometry.column}
					cardOffset={panelSizes.heights[PanelStop.Open] - panelTop}
				/>
			)}
			{/* While a translation shows beside a Yandex map, the map is covered and the post stays in
			    its panel: Google's terms forbid its logo, which marks every translation, on a screen
			    that shows a competing search service's, and Yandex's terms forbid hiding or covering
			    its logo on a map in sight. Untranslated, the post stays beside the map. Then-and-now
			    does the same beside any map but Google's (see mapCover). */}
			{mapCover && (
				<MapCover reason={mapCover} color={colors.backgroundApp} onCovered={setCoveredFor}>
					{/* In the left column, between the top and the tab bar, which is up meanwhile (see
					    MapPanel.held): why the map is gone. As wide as the lists on the other tabs, so the
					    cards inside, 16 in, line up with the column. */}
					<View
						style={[
							s.notice,
							{
								top,
								bottom: tabBarHeight,
								left: columnLeft - 16,
								width: layout.listWidth
							}
						]}
					>
						{mapCover === 'streetView' ? <StreetViewNotice /> : <YandexTranslationNotice />}
					</View>
				</MapCover>
			)}
			{panelOpen && (
				<MapPhotoPanel
					model={post}
					closePhoto={closePhoto}
					onLinkPress={open.link}
					onOpenPhoto={open.nearby}
					compareReady={compareReady}
				/>
			)}
			{!wide && panel && (
				<MapButtons
					attributionRoom={provider === 'osm' ? OSM_ATTRIBUTION_ROOM : 0}
					sheetHeight={sheet.height}
					collapsedHeight={collapsedHeight}
					// What the screen ends above: nothing, as it runs down behind the panel.
					tabBarHeight={0}
					nearbyOpen={nearbyOpen}
					onToggleNearby={nearby.toggle}
					onLocate={map.getCurrentLocation}
					rowCoveredAt={panelSizes.heights[PanelStop.Open]}
				/>
			)}
			{panel ? (
				<MapPanelCard
					value={map.yearsRange}
					setValue={map.setYearsRange}
					geometry={panelSizes}
					column={column}
				>
					{buttonRow}
				</MapPanelCard>
			) : (
				<YearsSlider value={map.yearsRange} setValue={map.setYearsRange} />
			)}
			{/* Narrow: over the tab bar, which the tab navigator draws above every tab's screen. */}
			{!wide && isTabSelected && showSheet && (
				<Portal>
					<NearbyPhotosSheet
						nearby={nearby}
						onOpenPhoto={showPhoto}
						height={sheet.height}
						snap={sheet.snap}
						miniHeight={miniHeight}
						collapsedHeight={collapsedHeight}
						expandedHeight={expandedHeight}
						maxCardWidth={geometry.maxCardWidth}
					/>
				</Portal>
			)}
			<MapProviderSheet visible={pickingProvider} onClose={closeProviders} />
		</View>
	)
})

const s = StyleSheet.create({
	flexOne: { flex: 1 },
	notice: { position: 'absolute' }
})
