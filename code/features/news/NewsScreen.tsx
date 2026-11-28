import { memo, useCallback, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTheme } from 'expo-router'
import { useBottomTabBarHeight } from 'expo-router/js-tabs'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import NewsFeedStore from '../../core/store/NewsFeed.store'
import { useStore } from '../../core/store/Store'
import { PanePhotoActions } from '../photo/PanePhotoActions'
import { PhotoPane } from '../photo/PhotoPane'
import { useCompareHandOver, usePhotoPost } from '../photo/photoPostModel'
import { useBeforeWidthChange, useIsWide } from '../shell/layout'
import { photoPaneStep, useBackStep } from '../shell/paneBack'
import { selection, usePane } from '../shell/selection'
import { SplitView } from '../shell/SplitView'
import { type TabHeaderButtons, useTabHeader } from '../shell/useTabHeader'
import { useNewsModel } from './newsModel'
import { NewsList } from './NewsList'
import { NewsPane } from './NewsPane'
import { useNewsPost } from './newsPostModel'
import { useNewsOpen } from './open'

/**
 * The news tab: the feed of PastVu's news posts and the photos recently added. Narrow: the
 * lists, a post or a photo opening over the tabs as a screen of the root stack. Wide: the lists in
 * the left column and beside them the post or the photo picked, with a back arrow and its buttons
 * in the tab's header. One screen for both, so the tab picked and the lists' scroll positions
 * outlive a fold.
 */
export const NewsScreen = memo(() => {
	const wide = useIsWide()
	const model = useNewsModel()
	const tab = useStore(model, current => current.tab)
	const canGoBack = useStore(model, current => current.canGoBack)
	const { colors } = useTheme()
	// Read whatever the width, as a post or a photo moves in as the device unfolds; only a wide
	// window opens them. Without reload: a row tapped again keeps the post it shows. A card tapped
	// again shows its post again, comments reloaded (postNonce). Then-and-now moves with the photo
	// as the width changes.
	const pane = usePane('news')
	const selectedPhotoCid = wide ? (pane.photo?.cid ?? null) : null
	const photo = usePhotoPost(selectedPhotoCid, { nonce: pane.photoNonce, compare: pane.compare })
	useCompareHandOver('news', photo)
	const photoPicked = useStore(photo, current => current.cid !== null)
	const photoInfo = useStore(photo, current => current.postInfo)
	const post = useNewsPost(wide ? pane.post : null, { nonce: pane.postNonce })
	const shownPost = useStore(post, current => current.post)
	const open = useNewsOpen({ model })
	// The column ends where the floating tab bar begins, so the rows scroll out of sight above it
	// rather than showing around it.
	const tabBarHeight = useBottomTabBarHeight()
	// The feed and the photos, once for the app's run: this screen stays mounted as the width
	// changes.
	useEffect(() => {
		NewsFeedStore.start()
	}, [])
	// The screen stays mounted through a width change: the highlight and the way back must not
	// outlive the form they were made in.
	useBeforeWidthChange(model.resetPane)

	// The photo covers the post from the moment its model takes its cid, and leaves it at once when
	// closed.
	const showsPhoto = pane.photo !== null && photoPicked
	const linkInPost = useCallback((href: string) => open.link(href, 'post'), [open])
	const linkInPhoto = useCallback((href: string) => open.link(href, 'photo'), [open])
	const closePhoto = useCallback(() => selection.closePhoto('news'), [])
	const backToPost = useCallback(() => {
		const previous = model.backToPost()
		// The arrow shows only with no photo or one still loading: that one keeps loading over the
		// post gone back to.
		if (previous) selection.showPost('news', previous, { keepPhoto: true })
	}, [model])
	// Android's back button in a wide window, as the narrow window's stack pops: the photo's steps,
	// then back along the posts links opened (the header's arrow), then the post itself, its card no
	// longer lit; then the tabs' own back, to the map. A photo picked on the photos tab closes to an
	// empty pane, as the narrow window's photo screen closes to the photos list: the post kept under
	// it, for the posts tab's arrow, is not where it came from.
	useBackStep(() => {
		const before = selection.of('news')
		if (photoPaneStep('news', photo)) {
			if (model.tab === 'photos' && !before.photoFromPost && selection.of('news').photo === null) {
				selection.closePost('news')
				model.resetPane()
			}
			return true
		}
		if (model.canGoBack) {
			backToPost()
			return true
		}
		if (selection.of('news').post === null) return false
		selection.closePost('news')
		model.resetPane()
		return true
	}, wide)

	// Three forms of the header, wide only: a photo's (once its post is in), with an arrow back to
	// the post on the posts tab; a post's on the posts tab, with an arrow back along the posts links
	// opened; none otherwise.
	let header: TabHeaderButtons | null = null
	if (wide) {
		if (showsPhoto && photoInfo) {
			// Taken now: the post is cleared when another photo is picked, and the header may draw
			// meanwhile.
			const { cid, title, desc } = photoInfo
			const shown = { cid, title, desc }
			header = {
				headerLeft:
					tab === 'posts'
						? () => (
								<View style={s.headerLeft}>
									<HeaderIconButton
										name="arrow-back"
										color={colors.textFirst}
										onPress={closePhoto}
									/>
								</View>
							)
						: undefined,
				// The header stays while then-and-now covers the photo, so in compare mode the buttons
				// that belong to the post drop out. The row subscribes to the model itself; only
				// another post has to set it again.
				headerRight: () => (
					<PanePhotoActions model={photo} post={shown} sharedWithCompare style={s.header} />
				)
			}
		} else if (tab === 'posts' && shownPost) {
			header = {
				headerLeft: canGoBack
					? () => (
							<View style={s.headerLeft}>
								<HeaderIconButton name="arrow-back" color={colors.textFirst} onPress={backToPost} />
							</View>
						)
					: undefined,
				headerRight: () => (
					<View style={s.header}>
						<HeaderIconButton name="share" color={colors.textFirst} onPress={post.share} />
					</View>
				)
			}
		}
	}
	useTabHeader(header, [
		wide,
		showsPhoto,
		photoInfo,
		tab,
		shownPost,
		canGoBack,
		colors.textFirst,
		photo,
		post,
		closePhoto,
		backToPost
	])

	return (
		<SplitView
			listBottom={tabBarHeight}
			list={
				<NewsList
					model={model}
					wide={wide}
					selectedPhotoCid={selectedPhotoCid}
					onOpenPost={open.post}
					onOpenPhoto={open.photo}
				/>
			}
			pane={
				showsPhoto ? (
					<PhotoPane model={photo} onLinkPress={linkInPhoto} onOpenPhoto={open.nearby} />
				) : (
					<NewsPane model={post} onLinkPress={linkInPost} onOpenProfile={open.profile} />
				)
			}
		/>
	)
})

const s = StyleSheet.create({
	// 44 pt buttons around 24 pt glyphs: 6 keeps the glyphs 16 from the edge.
	header: { flexDirection: 'row', marginRight: 6 },
	headerLeft: { marginLeft: 6 }
})
