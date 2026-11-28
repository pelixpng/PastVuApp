import { FC, memo, useCallback } from 'react'
import {
	ActivityIndicator,
	View,
	FlatList,
	Platform,
	StyleSheet
} from 'react-native'
import Animated, {
	Easing,
	FadeIn,
	SlideInRight,
	SlideOutRight
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import { useTheme } from 'expo-router'
import { IComment } from '../../core/types/apiPhotoComment'
import { PhotoPostHeader } from '../photo/PhotoPostHeader'
import { Comment } from '../../core/components/comment/Comment'
import { t } from '../../core/i18n'
import { CompareView } from '../../core/components/compare/CompareView'
import { streetViewTarget } from '../../core/services/streetView'
import { refreshWindowRegion } from '../../modules/window-region'
import type { PhotoPostModel } from '../photo/photoPostModel'
import { ColorizeButtons } from '../../core/components/colorize/ColorizeButtons'
import { HEADER_BUTTON_SIZE } from '../../core/utils/headerGap'
import { PanePhotoActions } from '../photo/PanePhotoActions'
import { useLayout, useLayoutSwitching } from '../shell/layout'
import { useStore } from '../../core/store/Store'
import LocaleStore from '../../core/store/Locale.store'

/** The header row's padding on each side. */
const HEADER_SIDE = 6
/** The post list's side padding: the post's column is the panel's width less twice this. */
const POST_PADDING = 16

// Google Maps renders into a SurfaceView, so Android keeps a hint of which parts of the window are
// transparent over it. The hint is recomputed only in a window layout pass, which React Native never
// requests, and a stale hint lets the map show through the panel's edges (status bar strip, right
// edge). The outer view therefore stays still at the panel's final place and asks for that pass as
// soon as it is laid out, before the slide starts; the post slides in inside it. After the slide out
// the pass runs again so the map area becomes transparent again. A panel that goes as the device
// folds does not slide (see below); the map screen asks for the pass itself then.
const afterSlideOut = (finished: boolean) => {
	'worklet'
	if (finished) scheduleOnRN(refreshWindowRegion)
}
/** How long the panel slides in and out. */
export const PHOTO_PANEL_SLIDE_MS = 600
const panelEntering = SlideInRight.duration(PHOTO_PANEL_SLIDE_MS)
const panelExiting = SlideOutRight.duration(PHOTO_PANEL_SLIDE_MS).withCallback(afterSlideOut)
// As on the narrow photo screen: the next photo's post fades in rather than snapping into place,
// and the spinner comes late, so a post that is already cached does not flash it.
const postEntering = FadeIn.duration(220).easing(Easing.out(Easing.cubic))
const compareEntering = FadeIn.duration(200).easing(Easing.out(Easing.cubic))
const loaderEntering = FadeIn.delay(150).duration(200)

type MapPhotoPanelProps = {
	model: PhotoPostModel
	closePhoto: () => void
	onLinkPress?: (href: string) => void
	/** Opens another photo in this panel, here from the nearby photos. */
	onOpenPhoto?: (cid: string) => void
	/**
	 * Then-and-now may show. False while the cover over an Apple or Yandex map is still fading in:
	 * Street View must not appear beside that map (see the map screen).
	 */
	compareReady?: boolean
}

/**
 * The photo's post over the map in a wide window, sliding in from the right edge, with a header of
 * its own (back arrow and PanePhotoActions) and then-and-now as a layer with its own header.
 * Subscribes to the model: the post and its colour state come from it, not from the props. The map
 * screen owns the model and unmounts the panel before closing it, so the panel slides out with its
 * post still in it.
 */
export const MapPhotoPanel: FC<MapPhotoPanelProps> = memo(({
	model,
	closePhoto,
	onLinkPress,
	onOpenPhoto,
	compareReady = true
}) => {
	useStore(model)
	useStore(LocaleStore)
	// The map screen stays mounted as the device folds, and the panel goes with the wide layout, at
	// once: it does not slide out then, under the photo screen the fold opens, with Street View
	// beside a cover fading out. Sliding in as the device unfolds stays.
	const switching = useLayoutSwitching()
	const { postInfo, comments, users, colorize, compareMode, comparePhoto, streetView } = model
	// From the root view's size, not Dimensions, which on iOS can keep the width from before a turn
	// and leave the panel too narrow (see core/hooks/useRootSize).
	const layout = useLayout()
	const { top, bottom } = useSafeAreaInsets()
	const { colors } = useTheme()
	const topLoader = top + 40
	const renderItem = useCallback(
		({ item }: { item: IComment }) => (
			<Comment
				comment={item}
				users={users}
				onLinkPress={onLinkPress}
				replyWidth="94%"
				style={local.underPhoto}
			/>
		),
		[users, onLinkPress]
	)
	const cid = postInfo?.cid
	// Then-and-now covers the panel. The post stays mounted underneath: building it again on the way
	// back reloaded its photos, which flickered.
	const comparing = !!(compareMode && comparePhoto)
	const target = comparing && model.hasStreetView ? streetViewTarget(postInfo) : null
	// The panel runs under iPhone Duo's vertical bar at the right, with the status bar at its top:
	// the header's buttons keep clear of it.
	const headerEdge = { paddingRight: HEADER_SIDE + layout.rightInset }
	const compare = comparing && compareReady ? (
		<Animated.View
			entering={compareEntering}
			style={[s.panel, { backgroundColor: colors.backgroundApp }]}>
			<View style={[s.header, headerEdge, { marginTop: top + 5, marginBottom: 5 }]}>
				<HeaderIconButton name="close" color={colors.textFirst} onPress={model.closeCompare} />
				<View style={s.iconContainer}>
					<ColorizeButtons colorize={colorize} showCompareOriginal={false} />
				</View>
			</View>
			<CompareView
				colorizing={colorize.isColorizing}
				photo={comparePhoto}
				initialMode={compareMode}
				onModeChange={model.noteCompareMode}
				target={target ? { ...target, panoId: streetView?.panoId } : null}
				panoramaYear={streetView?.year}
				fit="contain"
			/>
		</Animated.View>
	) : null
	const post = (
		<View
			style={s.layer}
			pointerEvents={comparing ? 'none' : 'auto'}
			accessibilityElementsHidden={comparing}
			importantForAccessibility={comparing ? 'no-hide-descendants' : 'auto'}>
			<View style={[s.header, headerEdge, { marginTop: top + 5, marginBottom: 5 }]}>
				<HeaderIconButton name="arrow-back" color={colors.textFirst} onPress={closePhoto} />
				{/* The header's width less its side padding and the back arrow: in a narrow panel the
				    buttons draw closer together rather than run past the edge. */}
				<PanePhotoActions
					model={model}
					post={postInfo}
					width={layout.panelWidth - 2 * HEADER_SIDE - HEADER_BUTTON_SIZE - layout.rightInset}
				/>
			</View>
			{!model.isImageLoaded && (
				<View
					style={[
						s.loaderContainer,
						local.loaderSpan,
						{ backgroundColor: colors.backgroundApp, top: topLoader }
					]}>
					<Animated.View style={local.loader} entering={loaderEntering}>
						<ActivityIndicator color={colors.textFirst} accessibilityLabel={t('common.loading')} />
					</Animated.View>
				</View>
			)}
			{/* Keyed by the photo, so the next one (from the map, a link or the nearby row) fades in;
			    the header stays put. The list is built anew with it, which also opens the next photo at
			    the top: a list kept from one photo to the next kept its offset on iOS. */}
			<Animated.View key={cid} style={s.layer} entering={postEntering}>
				<FlatList
					contentContainerStyle={{ paddingBottom: bottom + 16 }}
					style={s.postInfoContainer}
					showsVerticalScrollIndicator={false}
					data={comments}
					renderItem={renderItem}
					keyExtractor={item => item.cid}
					ListHeaderComponent={
						// Switching photos clears the post until the next one arrives; meanwhile the loader
						// covers the panel. Rendered without data, the photo's link ended in "undefined" and
						// the "no photo" icon flashed up (and took the loader away, as it counts as loaded).
						postInfo ? (
							<PhotoPostHeader
								postInfo={postInfo}
								imageLink={model.imageLink}
								onImageLoaded={model.onImageLoad}
								onImageResolution={model.onImageResolution}
								openFullScreen={model.openFullScreen}
								onLinkPress={onLinkPress}
								colorize={colorize}
								onOpenPhoto={onOpenPhoto}
								contentWidth={layout.panelWidth - 2 * POST_PADDING}
							/>
						) : undefined
					}
				/>
			</Animated.View>
		</View>
	)
	return (
		<Animated.View
			exiting={switching ? undefined : panelExiting}
			onLayout={refreshWindowRegion}
			pointerEvents="box-none"
			style={[
				s.modal,
				s.slideFrame,
				Platform.OS === 'android' && s.regionAnchor,
				{ width: layout.panelWidth }
			]}>
			<Animated.View
				entering={panelEntering}
				style={[s.panel, { backgroundColor: colors.backgroundApp }]}>
				{post}
				{compare}
			</Animated.View>
		</Animated.View>
	)
})

const s = StyleSheet.create({
	// Pinned to the right edge; the width comes from the wide layout.
	modal: {
		height: '100%',
		position: 'absolute',
		zIndex: 50,
		right: 0
	},
	// Clips the slide to the panel's final area, so the post appears to come in from the screen edge.
	slideFrame: { overflow: 'hidden' },
	// A background makes Android count this view as covering the map when it gathers the window's
	// transparent region. 1/255 black is invisible over the map and under the panel.
	regionAnchor: { backgroundColor: '#00000001' },
	panel: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
	layer: { flex: 1 },
	header: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		// 44 pt buttons around 24 pt glyphs: 6 keeps the glyphs 16 from the edges.
		paddingHorizontal: HEADER_SIDE,
		width: '100%',
		height: 44,
		alignItems: 'center'
	},
	iconContainer: { flexDirection: 'row' },
	postInfoContainer: { paddingHorizontal: POST_PADDING },
	loaderContainer: {
		width: '100%',
		height: '100%',
		paddingHorizontal: 16,
		position: 'absolute',
		zIndex: 40
	}
})

const local = StyleSheet.create({
	// To the panel's bottom rather than a full panel's height down from below the header, so the
	// spinner sits in the middle of what the cover hides.
	loaderSpan: { bottom: 0, height: 'auto' },
	loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
	// Below the photo in the list header, so the photo covers the comments while it is zoomed.
	underPhoto: { zIndex: -1 }
})
