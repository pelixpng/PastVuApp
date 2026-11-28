import { memo, useCallback, useLayoutEffect, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions } from 'react-native'
import { useNavigation, useTheme } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { Easing, FadeIn } from 'react-native-reanimated'
import { Comment } from '../../core/components/comment/Comment'
import type { IComment } from '../../core/types/apiPhotoComment'
import { Container } from '../../core/components/ui/Container'
import { PostText } from '../../core/components/post/PostText'
import { Spacer } from '../../core/components/ui/Spacer'
import { ImageZoom } from '../../core/components/photo/ImageZoom'
import { ColourReveal } from '../../core/components/colorize/ColourReveal'
import { showsTranslateButton } from '../../core/components/translate/TranslateButton'
import { HEADER_BUTTONS, headerGap } from '../../core/utils/headerGap'
import { navigateTo } from '../../core/navigation/routes'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import TranslationStore from '../../core/store/Translation.store'
import { useStore } from '../../core/store/Store'
import { usePhotoPost } from './photoPostModel'
import { usePhotoTrail } from './usePhotoTrail'
import { usePhotoScreenOpen } from './open'
import { ScreenPhotoActions } from './ScreenPhotoActions'

/**
 * A photo's post as a screen over the tabs, the narrow window's (app/photo/[cid]); a wide window
 * shows it in a pane beside its list or map. The photo stays put above the text and comments.
 * Links and the nearby photos open the next photo in place, and back steps through them first.
 */
export const PhotoScreen = memo(() => {
	const trail = usePhotoTrail()
	// Each photo the route is given loads afresh, the same one included; the palette follows the
	// photo from the moment it opens, as the header stays as it was until its post is in.
	const model = usePhotoPost(trail.photo.cid, {
		reload: true,
		nonce: trail.nonce,
		eagerColorize: true
	})
	const { colorize } = model
	// Also hears the colour version (and ColorizeStore, which its getters read) and the photo quality
	// setting, which the photo's link carries: the model follows both.
	useStore(model)
	useStore(LocaleStore)
	// Only whether the header offers translation: the comments' translations change the store too.
	const showsTranslate = useStore(
		TranslationStore,
		() =>
			!!model.postInfo &&
			showsTranslateButton(model.postInfo.cid, model.postInfo.title, model.postInfo.desc)
	)
	const { link, nearby } = usePhotoScreenOpen({ photoInPlace: trail.openInPlace })
	const { colors } = useTheme()
	const insets = useSafeAreaInsets()
	// The colour photo above the original is being zoomed and has to cover it.
	const [colourRaised, setColourRaised] = useState(false)
	const renderItem = useCallback(
		({ item }: { item: IComment }) => (
			<Comment comment={item} users={model.users} onLinkPress={link} replyWidth="88%" />
		),
		[model, link]
	)
	// The image hands its tap's event over, which must not read as "the original".
	const openColour = useCallback(() => model.openFullScreen(), [model])
	const openOriginal = useCallback(() => model.openFullScreen(true), [model])
	const openCompare = useCallback(() => {
		const params = model.compareParams()
		if (params) navigateTo('Compare', params)
	}, [model])
	const navigation = useNavigation()
	const { width } = useWindowDimensions()
	const showsCompareOriginal = colorize.isColorized && !colorize.isColorizing
	const showsPalette = colorize.isColorizing || colorize.canColorize
	const gap = headerGap(
		width,
		HEADER_BUTTONS + Number(showsCompareOriginal) + Number(showsPalette) + Number(showsTranslate)
	)
	useLayoutEffect(() => {
		if (!model.postInfo) return
		// Every value the buttons show, taken now: the post is cleared while the next one loads, and
		// the header may draw meanwhile (see ScreenPhotoActions).
		const { cid, title, desc } = model.postInfo
		const actions = {
			cid,
			title,
			desc,
			gap,
			isColorized: colorize.isColorized,
			isColorizing: colorize.isColorizing,
			canColorize: colorize.canColorize,
			isComparingOriginal: colorize.isComparingOriginal,
			isFavorite: model.isFavorite
		}
		navigation.setOptions({
			headerRight: () => (
				<ScreenPhotoActions
					{...actions}
					onToggleCompareOriginal={colorize.toggleCompareOriginal}
					onToggleColorize={model.toggleColorize}
					onCompare={openCompare}
					onToggleFavorite={model.toggleFavorite}
					onSave={model.saveImage}
					onShare={model.share}
				/>
			)
		})
	}, [
		model.postInfo,
		model.isFavorite,
		colorize.isColorizing,
		colorize.isColorized,
		colorize.canColorize,
		colorize.isComparingOriginal,
		showsTranslate,
		gap,
		navigation
	])

	if (!model.postInfo) {
		return (
			<Container>
				{/* Late, so a post that is already cached does not flash it. */}
				<Animated.View style={s.loader} entering={LOADER_IN}>
					<ActivityIndicator color={colors.textFirst} accessibilityLabel={t('common.loading')} />
				</Animated.View>
			</Container>
		)
	}
	return (
		<Container>
			{/* Keyed by the photo: a post opened from nearby photos or a comment fades in, rather than
			    the next one snapping into place. */}
			<Animated.View key={model.postInfo.cid} style={s.flexOne} entering={POST_IN}>
				{colorize.isColorized && (
					<ColourReveal open={colorize.isComparingOriginal} raised={colourRaised}>
						<ImageZoom
							uri={colorize.displayLink}
							resolution={model.imageResolution}
							openFullScreenImage={openColour}
							onImageLoaded={noop}
							onZoomStart={() => setColourRaised(true)}
							onZoomEnd={() => setColourRaised(false)}
						/>
					</ColourReveal>
				)}
				{/* The original, with the colour version laid over it once coloured. While compared the
				    colour layer fades out here, as the colour photo now sits above. */}
				<ImageZoom
					uri={model.imageLink}
					overlayUri={colorize.isColorized ? colorize.displayLink : undefined}
					overlayHidden={colorize.isComparingOriginal}
					colorizing={colorize.isColorizing}
					resolution={model.imageResolution}
					openFullScreenImage={colorize.isComparingOriginal ? openOriginal : openColour}
					onImageLoaded={noop}
					onImageResolution={model.onImageResolution}
				/>
				<Spacer height={16} />
				{/* Not gated on the image: ImageZoom only mounts its <Image> once it has resolved the
				    remote dimensions, so tying the text to that hid the whole post until the image was
				    ready -- and hid it forever when the image failed to resolve. */}
				<FlatList
					// The screen runs edge to edge, so the last comments ended up under the system navigation
					// buttons with no way to scroll past them.
					contentContainerStyle={[s.listContent, { paddingBottom: insets.bottom + 16 }]}
					showsVerticalScrollIndicator={false}
					data={model.comments}
					renderItem={renderItem}
					extraData={model.users}
					ListHeaderComponent={
						<PostText postInfo={model.postInfo} onLinkPress={link} onOpenPhoto={nearby} />
					}
					keyExtractor={item => item.cid}
				/>
			</Animated.View>
		</Container>
	)
})

const noop = () => {}

const POST_IN = FadeIn.duration(220).easing(Easing.out(Easing.cubic))
const LOADER_IN = FadeIn.delay(150).duration(200)

const s = StyleSheet.create({
	// Padding, not a margin on the list: the list clips at its edges, and the nearby photos row has
	// to run to the screen's.
	listContent: { paddingHorizontal: 16 },
	flexOne: { flex: 1 },
	loader: { flex: 1, alignItems: 'center', justifyContent: 'center' }
})
