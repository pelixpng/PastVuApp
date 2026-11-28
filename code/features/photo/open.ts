import { pushTo } from '../../core/navigation/routes'
import {
	type Opener,
	findNewsThen,
	openExternal,
	openNewsOnSite,
	openProfile,
	parseLink,
	useOpener
} from '../shell/useOpen'

/** The photo screen's own part: the photo it shows next, in place (see usePhotoTrail). */
export type PhotoScreenLocal = { photoInPlace: (cid: string) => void }

/** The photo screen opens the nearby photos, links and profiles; nothing from a list. */
export type PhotoScreenOpener = Required<Pick<Opener, 'nearby' | 'profile' | 'link'>>

/**
 * The same in either width: the photo screen is the narrow window's, and a link from outside the
 * app opens it over a wide window's tabs too. Rules that went by the width would send its links to
 * a pane nobody sees.
 */
const make = (_wide: boolean, local: () => PhotoScreenLocal): PhotoScreenOpener => {
	// On the same screen, into the chain back.
	const nearby = (cid: string) => local().photoInPlace(cid)
	return {
		nearby,
		profile: openProfile,
		link: href => {
			const link = parseLink(href)
			switch (link.kind) {
				case 'photo':
					return nearby(link.cid)
				case 'news': {
					const onSite = () => openNewsOnSite(link.cid)
					// Pushed: a news post may already be lower in the stack, under this photo. On the site
					// when the feed has no such post, or neither a connection nor a saved feed.
					return findNewsThen(link.cid, post => pushTo('News Post', post), onSite, onSite)
				}
				case 'profile':
					return openProfile(link.login)
				case 'external':
					return openExternal(link.href)
			}
		}
	}
}

/** Where the photo screen's links and nearby photos lead. */
export const usePhotoScreenOpen = (local: PhotoScreenLocal): PhotoScreenOpener =>
	useOpener(make, local)
