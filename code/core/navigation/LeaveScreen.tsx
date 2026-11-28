import { useEffect } from 'react'
import { router, useNavigation } from 'expo-router'

/**
 * Takes a screen that cannot show anything off the stack, as a link from outside the app can open
 * one with nothing to show: back to what it was opened over, the tabs at least, which a link opens
 * under every screen. Not a Redirect to "/", which would put a second set of tabs over the first.
 * With `photo`, the photo of that cid instead: back to it when it is right below, else in place of
 * this screen.
 */
export const LeaveScreen = ({ photo }: { photo?: string }) => {
	const navigation = useNavigation()
	useEffect(() => {
		const state = navigation.getState()
		const below = state ? state.routes[state.index - 1] : undefined
		const belowCid = (below?.params as { cid?: unknown } | undefined)?.cid
		if (photo === undefined || (below?.name === 'photo/[cid]' && String(belowCid) === photo)) {
			if (navigation.canGoBack()) navigation.goBack()
			else router.replace('/')
		} else {
			router.replace({ pathname: '/photo/[cid]', params: { cid: photo } })
		}
	}, [navigation, photo])
	return null
}
