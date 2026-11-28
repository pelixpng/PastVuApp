import { memo, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation, useRoute, useTheme } from 'expo-router'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import { useStore } from '../../core/store/Store'
import { refreshWindowRegion } from '../../modules/window-region'
import { NewsPane } from '../news/NewsPane'
import { useNewsPost } from '../news/newsPostModel'
import { PanePhotoActions } from '../photo/PanePhotoActions'
import { PhotoPane } from '../photo/PhotoPane'
import { useCompareHandOver, usePhotoPost } from '../photo/photoPostModel'
import { useBeforeWidthChange, useIsWide, useLayout } from '../shell/layout'
import { photoPaneStep, useBackStep } from '../shell/paneBack'
import { type PaneHost, selection, usePane } from '../shell/selection'
import { SplitView } from '../shell/SplitView'
import { alertNewsError, useProfileOpen } from './open'
import { ProfileList } from './ProfileList'
import { useProfile } from './profileModel'

type ProfileScreenProps = {
	/** From the screen's own route (app/profile/[login]), which mounts it anew for another login. */
	login: string
}

/**
 * A user's profile, a screen of the root stack over the tabs (app/profile/[login]), so it covers
 * the map whole in either width. Narrow: the profile and its lists, sharing in the header; a photo
 * or a news post opens as a screen over it. Wide: laid out like the collection, the profile and its
 * lists in the left column and beside them the photo picked, or the news post a comment was left
 * on, its buttons in the header. One screen for both, which keeps its route through a fold, so the
 * tab, the filter, the pages loaded and the scroll position outlive it.
 *
 * Wide, it fades in over the tabs without moving (app/_layout.tsx), so on Android the window learns
 * what it covers as soon as it is laid out (see modules/window-region) and the map underneath
 * cannot show through.
 */
export const ProfileScreen = memo(({ login }: ProfileScreenProps) => {
	const wide = useIsWide()
	const { tier } = useLayout()
	// A centred title leaves the photo's buttons on the right as little room as the back arrow has
	// on the left: below a `regular` window seven or eight of them run over the title. There the
	// title goes on the left, after the back arrow, and the buttons get the rest of the row.
	const centredTitle = tier === 'regular'
	const navigation = useNavigation()
	const route = useRoute()
	const { colors } = useTheme()
	const model = useProfile(login)
	const paneNewsCid = useStore(model, current => current.paneNewsCid)
	// By the route's key, as profiles stack up. Read whatever the width, as a photo or a post moves
	// in as the device unfolds; only a wide window opens them. Without reload: a row tapped again
	// keeps the post it shows. A news row tapped again shows its post again, comments reloaded
	// (postNonce). Then-and-now moves with the photo as the width changes.
	const host: PaneHost = `profile:${route.key}`
	const pane = usePane(host)
	const selectedPhotoCid = wide ? (pane.photo?.cid ?? null) : null
	const photo = usePhotoPost(selectedPhotoCid, { nonce: pane.photoNonce, compare: pane.compare })
	useCompareHandOver(host, photo)
	const photoInfo = useStore(photo, current => current.postInfo)
	const news = useNewsPost(wide ? pane.post : null, {
		nonce: pane.postNonce,
		onCommentsError: alertNewsError
	})
	const open = useProfileOpen(host, model)
	// A photo link in the pane's photo opens in place over it (see useProfileOpen).
	const linkInPhoto = useCallback((href: string) => open.link(href, 'photo'), [open])
	// Android's back button in a wide window: the pane first, as the narrow window pops the photo or
	// the news post pushed over the profile; then the profile leaves the stack.
	useBackStep(() => {
		if (photoPaneStep(host, photo)) return true
		if (selection.of(host).post === null) return false
		selection.closePost(host)
		model.setPaneNews(null)
		return true
	}, wide)
	// The news row's highlight belongs to the wide form, and the screen stays mounted through a
	// width change.
	useBeforeWidthChange(() => model.setPaneNews(null))

	// Android learns what the wide form covers from its layout. The screen stays mounted as the
	// device unfolds, and its root view took the new size while still narrow, so no layout says it.
	const regionWide = useRef(wide)
	useEffect(() => {
		if (regionWide.current === wide) return
		regionWide.current = wide
		if (wide) refreshWindowRegion()
	}, [wide])

	// The pane shows a news post only while no photo is open there.
	const showsNews = wide && pane.post !== null && pane.photo === null
	// The post asked for lights its row up from the tap on; after a width change, the post shown.
	const selectedNewsCid = showsNews
		? (paneNewsCid ?? (pane.post ? String(pane.post.cid) : null))
		: null

	// Set in both widths, as the route keeps its options through a width change: those of one form
	// would otherwise stay with the other (a title on the left after folding a Pixel Fold).
	useLayoutEffect(() => {
		if (!wide) {
			navigation.setOptions({
				headerTitleAlign: 'center',
				headerRight: () => (
					<View style={s.shareIcon}>
						<HeaderIconButton name="share" color={colors.textFirst} onPress={model.share} />
					</View>
				)
			})
			return
		}
		// Captured so the header closure keeps the post TypeScript has narrowed to non-null.
		const post = photoInfo
		navigation.setOptions({
			// Android's header only: iOS's native one centres the title itself.
			headerTitleAlign: centredTitle ? 'center' : 'left',
			// The header stays while then-and-now covers the post, so in compare mode the buttons that
			// belong to the post drop out. The row subscribes to the model itself; only another post, a
			// news post or an empty pane has to set the header again.
			headerRight: post
				? () => <PanePhotoActions model={photo} post={post} sharedWithCompare style={s.header} />
				: showsNews
					? () => (
							<View style={s.header}>
								<HeaderIconButton name="share" color={colors.textFirst} onPress={news.share} />
							</View>
						)
					: undefined
		})
	}, [wide, photoInfo, showsNews, colors.textFirst, navigation, model, photo, news, centredTitle])

	return (
		<SplitView
			listBottom={0}
			onLayout={wide ? refreshWindowRegion : undefined}
			list={
				<ProfileList
					model={model}
					wide={wide}
					selectedPhotoCid={selectedPhotoCid}
					selectedNewsCid={selectedNewsCid}
					onRow={open.row}
					onLinkPress={open.link}
				/>
			}
			pane={
				showsNews ? (
					<NewsPane model={news} onLinkPress={open.link} onOpenProfile={open.profile} />
				) : (
					<PhotoPane model={photo} onLinkPress={linkInPhoto} onOpenPhoto={open.nearby} />
				)
			}
		/>
	)
})

const s = StyleSheet.create({
	// 44 pt box around a 24 pt glyph: pull in by 10 so the glyph stays 16 from the edge.
	shareIcon: { marginRight: 6 },
	// 44 pt buttons around 24 pt glyphs: 6 keeps the glyphs 16 from the edge.
	header: { flexDirection: 'row', marginRight: 6 }
})
