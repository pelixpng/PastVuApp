import { useMemo, useRef } from 'react'
import { Linking } from 'react-native'
import { pushTo } from '../../core/navigation/routes'
import { findNews } from '../../core/services/news'
import type { NewsItems } from '../../core/types/apiNews'
import type { SettingsSection } from '../settings/settingsSection'
import { layoutEpoch, useIsWide } from './layout'
import { absoluteLink } from './links'
import type { PanePhoto } from './selection'

/**
 * What a screen opens, and how: each feature's open.ts builds one with useOpener, with its own rules
 * for a narrow and a wide window (a route over the tabs, or its pane). Only what that screen offers.
 */
export type Opener = {
	/** A list row, a marker, a card of the nearby photos. */
	photo?(photo: PanePhoto): void
	/** The nearby photos inside a post: PostText gives only the cid. */
	nearby?(cid: string): void
	/** A card in the news feed. */
	post?(post: NewsItems): void
	/** A news row, or a comment on a news post, in a profile. */
	newsRow?(cid: string): void
	/** Always pushed over the stack, in either width. */
	profile(login: string): void
	settings?(section: SettingsSection): void
	/**
	 * A link in a post or a comment (see parseLink). `from` matters to the news screen and the
	 * profile: 'photo' is the pane's photo, whose photo links open in place over it.
	 */
	link(href: string, from?: 'post' | 'photo'): void
}

/**
 * The screen's Opener. Its functions stay the same until the width changes, so rows and memoized
 * children taking them do not re-render. `local` is the screen's own part (its photo chain, its
 * route params, a highlight): read through a ref at the moment of the call, so it is never stale.
 */
export const useOpener = <L, O extends Opener>(
	make: (wide: boolean, local: () => L) => O,
	local: L
): O => {
	const wide = useIsWide()
	const latest = useRef(local)
	latest.current = local
	// By the width alone: `make` is the feature's fixed rules, and `local` is read through the ref.
	return useMemo(() => make(wide, () => latest.current), [wide])
}

export const openProfile = (login: string) => pushTo('Profile', { login })

/**
 * In the browser (or the app for its scheme). A relative link is made absolute on the site first:
 * the map and the collection hand over the href as written (see absoluteLink). A link the system
 * cannot open does nothing, as a tap on it always has, rather than leave a rejection unhandled.
 */
export const openExternal = (href: string) => {
	const url = absoluteLink(href)
	if (url) Linking.openURL(url).catch(() => undefined)
}

/** A news post not in the feed in hand: on the site. */
export const openNewsOnSite = (cid: number) => {
	Linking.openURL(`https://pastvu.com/news/${cid}`).catch(() => undefined)
}

/**
 * Looks the post up for a link into news (see findNews): `found` with it, `missing` when the feed
 * has no such post, `failed` when there is neither a connection nor a saved feed. None of them is
 * called once the width has changed meanwhile: the screen that asked has changed form or gone, and
 * a post landing in it late would surprise more than a tap that did nothing.
 */
export const findNewsThen = (
	cid: number,
	found: (post: NewsItems) => void,
	missing: () => void,
	failed: () => void
) => {
	const epoch = layoutEpoch()
	findNews(cid).then(
		post => {
			if (layoutEpoch() !== epoch) return
			if (post) found(post)
			else missing()
		},
		() => {
			if (layoutEpoch() === epoch) failed()
		}
	)
}

export { parseLink } from './links'
export type { ParsedLink } from './links'
