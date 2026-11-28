import { FC, memo, useCallback } from 'react'
import {
	ActivityIndicator,
	View,
	Text,
	FlatList,
	StyleSheet
} from 'react-native'
import Animated, { Easing, FadeIn } from 'react-native-reanimated'
import { useTheme } from 'expo-router'
import { IComment } from '../../core/types/apiPhotoComment'
import { PhotoPostHeader } from './PhotoPostHeader'
import { Comment } from '../../core/components/comment/Comment'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CompareView } from '../../core/components/compare/CompareView'
import { streetViewTarget } from '../../core/services/streetView'
import type { PhotoPostModel } from './photoPostModel'
import { useLayout } from '../shell/layout'
import { useStore } from '../../core/store/Store'
import LocaleStore from '../../core/store/Locale.store'

/** The pane's side padding: the post's content column is the pane's width less twice this. */
export const PANE_PADDING = 16

// As on the narrow photo screen: the next photo's post fades in rather than snapping into place,
// and the spinner comes late, so a post that is already cached does not flash it.
const postEntering = FadeIn.duration(220).easing(Easing.out(Easing.cubic))
const loaderEntering = FadeIn.delay(150).duration(200)

type PhotoPaneProps = {
	model: PhotoPostModel
	onLinkPress?: (href: string) => void
	/** Opens another photo in this pane, here from the nearby photos. */
	onOpenPhoto?: (cid: string) => void
}

/**
 * The photo's pane beside a list `listWidth` wide (see features/shell/layout), on the collection,
 * news and profile screens, out to the window's right edge: as wide as the map's photo panel, so a
 * post is laid out the same on every screen. Its buttons are in the screen's navigator header
 * (PanePhotoActions), which the screen sets.
 * Subscribes to the model: the post and its colour state come from it, not from the props.
 */
export const PhotoPane: FC<PhotoPaneProps> = memo(({ model, onLinkPress, onOpenPhoto }) => {
	useStore(model)
	useStore(LocaleStore)
	const { postInfo, comments, users, colorize, compareMode, comparePhoto, streetView } = model
	const { colors } = useTheme()
	const { bottom } = useSafeAreaInsets()
	const layout = useLayout()
	const paneWidth = layout.panelWidth
	// The photo is fitted to the column inside the pane's padding, so it is never wider than the
	// pane and cut off at the sides.
	const contentWidth = paneWidth - 2 * PANE_PADDING
	// Always a width, never flex: switched from a width to flex on a turn, the pane kept the old
	// width and ran off the screen.
	const frameStyle = { width: paneWidth }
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
	// Then-and-now covers the pane, and the cross that takes the then-and-now button's place in the
	// screen header brings the post back (see PanePhotoActions). The post stays mounted underneath:
	// building it again on the way back reloaded its photos, which flickered.
	const comparing = !!(compareMode && comparePhoto)
	// Android's back button leaves then-and-now first: the screen's step (features/shell/paneBack),
	// with the pane's other steps after it.
	if (!postInfo) {
		return (
			<View style={[s.frame, frameStyle, s.modal]}>
				<Spacer height={18} />
				{/* A photo is picked: a spinner while its post is on its way, not "pick a photo". */}
				{model.cid !== null ? (
					<Animated.View style={s.emptyContainer} entering={loaderEntering}>
						<ActivityIndicator color={colors.textFirst} accessibilityLabel={t('common.loading')} />
					</Animated.View>
				) : (
					<View style={s.emptyContainer}>
						<Text style={[s.emptyText, { color: colors.textThird }]}>
							{t('collection.selectPhoto')}
						</Text>
					</View>
				)}
			</View>
		)
	}

	const target = comparing && model.hasStreetView ? streetViewTarget(postInfo) : null
	return (
		<View style={[s.frame, frameStyle]}>
			{/* Keyed by the photo, so the next one (from the list, a link or the nearby row) fades in.
			    Then-and-now and the colour leave it be. */}
			<Animated.View
				key={postInfo.cid}
				entering={postEntering}
				style={s.modal}
				pointerEvents={comparing ? 'none' : 'auto'}
				accessibilityElementsHidden={comparing}
				importantForAccessibility={comparing ? 'no-hide-descendants' : 'auto'}>
				<Spacer height={18} />
				{!model.isImageLoaded && (
					<View
						style={[s.loaderContainer, local.loaderSpan, { backgroundColor: colors.backgroundApp }]}>
						{/* Not late, unlike the one above: the pane has waited already, and the spinner fades
						    in with the post. */}
						<View style={s.emptyContainer}>
							<ActivityIndicator color={colors.textFirst} accessibilityLabel={t('common.loading')} />
						</View>
					</View>
				)}
				<FlatList
					// The list takes over the pane's side padding, so the nearby photos can scroll out to
					// the pane's edges instead of being cut off at the text column.
					style={{ marginHorizontal: -PANE_PADDING }}
					contentContainerStyle={{ paddingHorizontal: PANE_PADDING, paddingBottom: bottom + 16 }}
					showsVerticalScrollIndicator={false}
					data={comments}
					renderItem={renderItem}
					keyExtractor={item => item.cid}
					ListHeaderComponent={
						<PhotoPostHeader
							postInfo={postInfo!}
							imageLink={model.imageLink}
							onImageLoaded={model.onImageLoad}
							onImageResolution={model.onImageResolution}
							openFullScreen={model.openFullScreen}
							onLinkPress={onLinkPress}
							colorize={colorize}
							onOpenPhoto={onOpenPhoto}
							contentWidth={contentWidth}
						/>
					}
				/>
			</Animated.View>
			{comparing && (
				<View style={[s.modal, s.cover, { backgroundColor: colors.backgroundApp }]}>
					<Spacer height={18} />
					<CompareView
						colorizing={colorize.isColorizing}
						photo={comparePhoto!}
						initialMode={compareMode}
						onModeChange={model.noteCompareMode}
						target={target ? { ...target, panoId: streetView?.panoId } : null}
						panoramaYear={streetView?.year}
						fit="contain"
					/>
				</View>
			)}
		</View>
	)
})

const s = StyleSheet.create({
	// The pane right of the list. Holds the post and, over it, then-and-now; no padding, so the
	// cover lines up with the post. Its width comes from PhotoPane.
	frame: { height: '100%' },
	modal: {
		height: '100%',
		paddingHorizontal: PANE_PADDING
	},
	cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
	loaderContainer: {
		width: '110%',
		height: '100%',
		position: 'absolute',
		zIndex: 40
	},
	emptyContainer: {
		flex: 1,
		justifyContent: 'center',
		alignItems: 'center'
	},
	emptyText: {
		fontSize: 15,
		fontWeight: '500'
	}
})

const local = StyleSheet.create({
	// Across the whole pane rather than wider than it from inside its padding, so the spinner sits
	// in the middle.
	loaderSpan: { left: 0, right: 0, width: 'auto' },
	// Below the photo in the list header, so the photo covers the comments while it is zoomed.
	underPhoto: { zIndex: -1 }
})
