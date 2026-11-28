import { navigateTo, pushTo } from '../../core/navigation/routes'
import NewsFeedStore from '../../core/store/NewsFeed.store'
import type { NewsItems } from '../../core/types/apiNews'
import { type PanePhoto, selection } from '../shell/selection'
import {
	type Opener,
	findNewsThen,
	openExternal,
	openNewsOnSite,
	openProfile,
	parseLink,
	useOpener
} from '../shell/useOpen'
import type { NewsModel } from './newsModel'

/** The news screen's own part: its model, which keeps the card lit up and the way back. */
export type NewsLocal = { model: NewsModel }

/**
 * The news screen opens posts from its feed, photos from its photos tab, and from the pane the
 * links and nearby photos of a post or a photo, and profiles.
 */
export type NewsOpener = Required<Pick<Opener, 'photo' | 'nearby' | 'post' | 'profile' | 'link'>>

const HOST = 'news'

const makeNews = (wide: boolean, local: () => NewsLocal): NewsOpener => {
	// Narrow: the photo screen over the tabs. Navigate rather than push, so a second tap before the
	// screen is up gives it the other photo instead of stacking a second screen. Wide: the pane,
	// over the post it shows, which stays for back to return to; a photo from the photos tab did not
	// come from that post, so folding leaves the post out from under it.
	const photo = (picked: PanePhoto) => {
		if (wide) selection.showPhoto(HOST, picked, { keepPost: true, fromPost: false })
		else navigateTo('Photo Detail', picked)
	}
	// A photo a link or the nearby photos name by its cid, which only the pane shows (in a narrow
	// window the post and the photo are screens with rules of their own). From the post it came from
	// that post, a photo of its own over it, as the narrow window pushes one over the post screen;
	// from a photo it takes over where that photo came from, in place over it, which Android's back
	// button returns to.
	const byCid = (cid: string, fromPost?: boolean) => {
		const named = { cid, title: `#${cid}` }
		if (wide) {
			selection.showPhoto(HOST, named, { keepPost: true, fromPost, inPlace: fromPost !== true })
		} else navigateTo('Photo Detail', named)
	}
	return {
		photo,
		nearby: cid => byCid(cid),
		post: picked => {
			// Narrow: the post screen, by navigate as from the photos tab.
			if (!wide) return navigateTo('News Post', picked)
			// Wide: into the pane, closing a photo over it, the card lit up and the way back cleared.
			// Shown again when tapped again, its comments reloaded.
			local().model.openFromList(picked)
			selection.showPost(HOST, picked)
		},
		profile: openProfile,
		link: (href, from) => {
			const link = parseLink(href)
			switch (link.kind) {
				case 'photo':
					return byCid(link.cid, from === 'post' ? true : undefined)
				case 'news': {
					if (!wide) {
						const onSite = () => openNewsOnSite(link.cid)
						return findNewsThen(link.cid, post => navigateTo('News Post', post), onSite, onSite)
					}
					// Only the feed in hand, with no fresher one downloaded: a post newer than it opens on
					// the site.
					const post = NewsFeedStore.find(link.cid)
					if (!post) return openNewsOnSite(link.cid)
					// The post the pane showed goes on the way back, if there was one: a photo from the
					// photos tab leaves none. The new post shows at once, closing a photo the link was in.
					local().model.pushTrail(selection.of(HOST).post)
					return selection.showPost(HOST, post)
				}
				case 'profile':
					return openProfile(link.login)
				case 'external':
					return openExternal(link.href)
			}
		}
	}
}

/**
 * Where the news screen's cards and rows, and the links and nearby photos in its pane, lead in this
 * width. Pass `from` to `link`: 'post' for a link in the post's pane, 'photo' for one in a photo's.
 */
export const useNewsOpen = (local: NewsLocal): NewsOpener => useOpener(makeNews, local)

/** The post screen's own part: the post it shows next, in place (see NewsPostScreen). */
export type NewsPostScreenLocal = { postInPlace: (post: NewsItems) => void }

/** The post screen opens the links in the post and its comments, and profiles. */
export type NewsPostScreenOpener = Required<Pick<Opener, 'profile' | 'link'>>

/**
 * The same in either width: the post screen is the narrow window's, and a link from outside the app
 * opens it over a wide window's tabs too. Rules that went by the width would send its links to a
 * pane nobody sees.
 */
const makePostScreen = (
	_wide: boolean,
	local: () => NewsPostScreenLocal
): NewsPostScreenOpener => ({
	profile: openProfile,
	link: href => {
		const link = parseLink(href)
		switch (link.kind) {
			case 'photo':
				// Pushed: a photo screen may already be lower in the stack, under this post.
				return pushTo('Photo Detail', { cid: link.cid, title: `#${link.cid}` })
			case 'news': {
				const onSite = () => openNewsOnSite(link.cid)
				// In place, with no way back to this post: back leaves for the screen under it. On the
				// site when the feed has no such post, or neither a connection nor a saved feed.
				return findNewsThen(link.cid, post => local().postInPlace(post), onSite, onSite)
			}
			case 'profile':
				return openProfile(link.login)
			case 'external':
				return openExternal(link.href)
		}
	}
})

/** Where the post screen's links lead. */
export const useNewsPostScreenOpen = (local: NewsPostScreenLocal): NewsPostScreenOpener =>
	useOpener(makePostScreen, local)
