import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router'
import { useLayoutSwitching } from '../shell/layout'
import type { NavigationProp, ParamListBase } from 'expo-router/react-navigation'
import { forgetRouteParams, resolveRouteParams, routeParams } from '../../core/navigation/routes'
import type { PanePhoto } from '../shell/selection'

export type PhotoTrail = {
	/** The photo the screen shows: its own route's, as the params say now. */
	photo: PanePhoto
	/**
	 * Changes with every photo the route is given, the same one again included (a link to the photo
	 * already open, a second tap on a marker before the screen came up), so its post loads again.
	 */
	nonce: string | undefined
	/** Another photo in place of this one, from a link or the nearby photos; back returns here. */
	openInPlace: (cid: string) => void
	/** One photo back along the chain; false when there is none left, and the screen goes. */
	back: () => boolean
	canGoBack: boolean
}

/**
 * The narrow window's photo screen and the photos opened in place on it. Each one goes into the
 * route's params, so the route always says which photo shows: that is what LayoutProvider hands to
 * the wide window's pane when the device unfolds (see reconcile.shownPhoto). The chain back is the
 * screen's own and does not outlive it. Each step back loads its post again, and a photo opened
 * twice is stepped through twice: both on purpose.
 */
export const usePhotoTrail = (): PhotoTrail => {
	const navigation = useNavigation<NavigationProp<ParamListBase>>()
	const params = useLocalSearchParams<{ cid: string; p?: string }>()
	const photo = resolveRouteParams<PanePhoto>(params)
	const nonce = typeof params.p === 'string' ? params.p : undefined
	// Read and written at the moment of a tap rather than through state, so two taps before the next
	// render chain up (and two backs step twice).
	const trail = useRef<PanePhoto[]>([])
	const shown = useRef(photo)
	const [depth, setDepth] = useState(0)
	const previousNonce = useRef(nonce)
	// The params win whenever they change, also from outside: navigateTo gives this screen another
	// photo when it is on top already. The chain stays as it is then.
	useLayoutEffect(() => {
		shown.current = photo
		// The route has moved on from its old params and no other route carries their key (each
		// navigation keeps its own), while the chain holds the photos themselves: each step would
		// otherwise take a place among the kept params for good.
		if (previousNonce.current !== undefined && previousNonce.current !== nonce) {
			forgetRouteParams(previousNonce.current)
		}
		previousNonce.current = nonce
	}, [nonce, photo.cid])

	const show = useCallback(
		(next: PanePhoto) => {
			shown.current = next
			setDepth(trail.current.length)
			navigation.setParams(routeParams('Photo Detail', next))
		},
		[navigation]
	)

	const openInPlace = useCallback(
		(cid: string) => {
			trail.current = [...trail.current, shown.current]
			// Named as a news post's links name a photo: the screen's header shows no title.
			show({ cid, title: `#${cid}` })
		},
		[show]
	)

	const back = useCallback(() => {
		const previous = trail.current[trail.current.length - 1]
		if (!previous) return false
		trail.current = trail.current.slice(0, -1)
		show(previous)
		return true
	}, [show])

	const canGoBack = depth > 0
	// Back steps through the photos opened in place before leaving the screen: the header's arrow,
	// the cover display's own arrow, Android's back and iOS's swipe all come here while there is one
	// to go to. Not while the device folds or unfolds (see features/shell/LayoutProvider): the stack
	// is reset then, and the photo shown is handed over, not stepped back from.
	const switching = useLayoutSwitching()
	usePreventRemove(canGoBack && !switching, () => {
		back()
	})

	return { photo, nonce, openInPlace, back, canGoBack }
}
