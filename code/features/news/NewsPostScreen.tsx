import { memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useNavigation, useRoute, useTheme } from 'expo-router'
import type { NavigationProp, ParamListBase } from 'expo-router/react-navigation'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import { Container } from '../../core/components/ui/Container'
import {
	forgetRouteParams,
	resolveRouteParams,
	routeParams
} from '../../core/navigation/routes'
import { useStore } from '../../core/store/Store'
import type { NewsItems } from '../../core/types/apiNews'
import { NewsPostView } from './NewsPostView'
import { useNewsPost } from './newsPostModel'
import { useNewsPostScreenOpen } from './open'

/**
 * A news post as a screen over the tabs, the narrow window's (app/post/[cid]); a wide window shows
 * it in the news tab's pane. The post comes whole in the route's params, so it shows from the first
 * frame; a link into news opens the next post in place, with no way back to this one. A link from
 * outside the app (pastvu://post/N) brings only the cid: the post's comments then show under an
 * empty heading, as they always have.
 */
export const NewsPostScreen = memo(() => {
	const navigation = useNavigation<NavigationProp<ParamListBase>>()
	const route = useRoute()
	const params = useLocalSearchParams<{ cid: string; p?: string }>()
	// The params are a new object on every render; the post kept for their key is not. By the key,
	// and the cid for a post the route carries none for.
	const routePost = useMemo(
		() => resolveRouteParams<NewsItems>(params),
		[params.p, params.cid]
	)
	// A post given again (a link to the post shown) loads its comments again.
	const model = useNewsPost(routePost, { nonce: params.p })
	useStore(model)
	const { colors } = useTheme()

	// Into the route's params, so the route always says which post shows: that is what LayoutProvider
	// hands to the news pane when the device unfolds (see reconcile.shownPost).
	const postInPlace = useCallback(
		(post: NewsItems) => {
			// The post may come after the feed is loaded afresh, and back may have taken this screen off
			// the stack meanwhile: its params can no longer be set (a navigation error in development,
			// and a post kept for no route). Not a flag set on unmount: the screen stays mounted through
			// its exit animation.
			if (!navigation.getState()?.routes.some(r => r.key === route.key)) return
			navigation.setParams(routeParams('News Post', post))
		},
		[navigation, route.key]
	)
	const open = useNewsPostScreenOpen({ postInPlace })
	// The route has moved on from its old params, and no other route carries their key: let go of
	// the post kept for it, as the photo screen does (usePhotoTrail).
	const previousKey = useRef(params.p)
	useLayoutEffect(() => {
		if (previousKey.current !== undefined && previousKey.current !== params.p) {
			forgetRouteParams(previousKey.current)
		}
		previousKey.current = params.p
	}, [params.p])

	// From the first frame: the model has the post by then, and shares nothing without one.
	useLayoutEffect(() => {
		navigation.setOptions({
			headerRight: () => (
				<View style={s.shareIcon}>
					<HeaderIconButton name="share" color={colors.textFirst} onPress={model.share} />
				</View>
			)
		})
	}, [colors.textFirst, navigation, model])

	if (!model.post) return <Container />
	return (
		<NewsPostView
			wide={false}
			post={model.post}
			comments={model.comments}
			users={model.users}
			onLinkPress={open.link}
			onOpenProfile={open.profile}
		/>
	)
})

const s = StyleSheet.create({
	// 44 pt box around a 24 pt glyph: pull in by 10 so the glyph stays 16 from the edge.
	shareIcon: {
		marginRight: 6
	}
})
