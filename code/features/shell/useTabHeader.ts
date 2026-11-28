import { ReactNode, useLayoutEffect } from 'react'
import { useNavigation } from 'expo-router'

export type TabHeaderButtons = {
	headerLeft?: () => ReactNode
	headerRight?: () => ReactNode
}

/**
 * The buttons a tab's screen puts in the tab's header, set again whenever `deps` change: the
 * buttons given, none for null, and for 'keep' whatever the header has now (the collection keeps
 * the last photo's buttons while the next one loads).
 *
 * A layout effect, so a width change that drops the buttons does it in the commit that resets the
 * stack, before anything is painted: the screen stays mounted through the change, so nothing else
 * takes them away. They are also taken away when the screen unmounts, by an effect of its own: the
 * cleanup of the one above would clear them at every change.
 */
export const useTabHeader = (
	buttons: TabHeaderButtons | null | 'keep',
	deps: readonly unknown[]
) => {
	const navigation = useNavigation()
	useLayoutEffect(() => {
		if (buttons === 'keep') return
		navigation.setOptions({ headerLeft: buttons?.headerLeft, headerRight: buttons?.headerRight })
	}, deps)
	useLayoutEffect(
		() => () => navigation.setOptions({ headerLeft: undefined, headerRight: undefined }),
		[navigation]
	)
}
