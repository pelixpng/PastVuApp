import { FC, PropsWithChildren, useLayoutEffect, useMemo, useState } from 'react'
import { Keyboard } from 'react-native'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { NavigationRef } from '../../core/navigation/routes'
import { settingsSection } from '../settings/settingsSection'
import { LayoutContext, bumpLayoutEpoch, isWideWindow } from './layout'
import { NavStack, NewRoute, TABS, rootStack, toNarrow, toWide } from './reconcile'
import { selection } from './selection'

/**
 * Shows the narrow or the wide layout, whichever the window is wide enough for, and moves the
 * user's place across when that changes, which on iPhone Duo and Pixel Fold happens whenever the
 * device folds or unfolds.
 *
 * One navigation tree serves both, but they keep a photo apart: the wide layout in a pane beside
 * its list or map, the narrow one as a screen over the tabs. So as the width changes the root stack
 * is reset to what the incoming layout starts from (see reconcile), and the panes in `selection`
 * are filled or emptied to match. The screens stay mounted and change form with the width. A
 * layout effect, so the outgoing layout is never painted at the new size. The tab stays, and with
 * it the tab bar.
 *
 * Needs a SafeAreaProvider above, and goes above WindowControlsSafeArea: the width is judged
 * without the window controls, which depend on it.
 */
export const LayoutProvider: FC<PropsWithChildren> = ({ children }) => {
	const frame = useSafeAreaFrame()
	const insets = useSafeAreaInsets()
	const wanted = isWideWindow(frame.width, insets.left, insets.right)
	const [wide, setWide] = useState(wanted)
	const [switching, setSwitching] = useState(false)
	// Whether the pass after the first has run, in which what the screens changed for the switch is
	// in place (see below).
	const [settled, setSettled] = useState(false)
	useLayoutEffect(() => {
		if (wanted === wide) {
			if (switching) setSwitching(false)
			if (settled) setSettled(false)
			return
		}
		// First a pass with the stack's transitions off, in which the screens drop what they kept
		// only for their old form (useBeforeWidthChange) and the photo screen stops holding back its
		// removal (usePhotoTrail).
		if (!switching) {
			// A field focused in the old form has no place in the new one, and the screens stay
			// mounted, so nothing else would close the keyboard.
			Keyboard.dismiss()
			setSwitching(true)
			return
		}
		// Then one more: what screens hold back from removal is React state of the navigation
		// container, so a screen letting go in the first pass reaches it only with the next render.
		// The reset waits for it, or the photo screen would stop it.
		if (!settled) {
			setSettled(true)
			return
		}
		bumpLayoutEpoch()
		// Read now rather than through useRootNavigationState, which would re-render the root on
		// every navigation.
		const container = NavigationRef.current
		const stack = rootStack(container?.getRootState() as NavStack | undefined)
		if (container && stack?.key && stack.routes.some(route => route.name === TABS)) {
			let routes: NewRoute[]
			if (wanted) {
				const plan = toWide(stack)
				routes = plan.routes
				// Anything the narrow window's screens wrote late, after their last look at it.
				selection.clearAll()
				if (plan.pane) {
					const { host, photo, post, photoFromPost, compare } = plan.pane
					if (post) selection.showPost(host, post)
					if (photo) {
						selection.showPhoto(host, photo, { keepPost: !!post, fromPost: photoFromPost, compare })
					}
				}
				// The menu alone: General beside it, as if nothing was picked, so folding again shows
				// the menu.
				if (plan.section === 'menu') settingsSection.reset()
				else if (plan.section) settingsSection.select(plan.section)
			} else {
				// With the then-and-now the screens handed over as the switch began (useCompareHandOver),
				// and the settings' section only if one was picked: General shown for want of one stays
				// beside the menu.
				const section = settingsSection.open ? settingsSection.selected : null
				routes = toNarrow(stack, selection.leaving, section).routes
				// The narrow window takes its photo and post from the routes. The panes of the tabs not
				// in front go too: folded, only the tab in front keeps what its pane showed.
				selection.clearAll()
			}
			// A complete state, as the router takes no other: the stack's own (its key, route names and
			// key sequence) with the new routes, which it gives keys of its own where they have none.
			// Dispatched at once, not queued for after this commit, so the new stack comes with the new
			// width.
			container.dispatchSync({
				type: 'RESET',
				payload: { ...stack, index: routes.length - 1, routes, stale: false },
				target: stack.key
			})
		}
		setWide(wanted)
	}, [wanted, wide, switching, settled])
	const value = useMemo(() => ({ wide, switching }), [wide, switching])
	return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>
}
