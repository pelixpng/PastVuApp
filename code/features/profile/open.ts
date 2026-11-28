import { Alert } from 'react-native'
import { t } from '../../core/i18n'
import { pushTo } from '../../core/navigation/routes'
import type { ProfileRow } from '../../core/services/userProfile'
import { type PaneHost, type PanePhoto, selection } from '../shell/selection'
import {
	type Opener,
	findNewsThen,
	openExternal,
	openNewsOnSite,
	openProfile,
	parseLink,
	useOpener
} from '../shell/useOpen'
import type { ProfileModel } from './profileModel'

/** The profile screen's own part: its pane (by the route's key) and its model. */
export type ProfileLocal = { host: PaneHost; model: ProfileModel }

/**
 * The profile opens the photos and news posts of its rows and comments, the links in them and in
 * its pane, and other profiles; `row` picks which for a row.
 */
export type ProfileOpener = Required<
	Pick<Opener, 'photo' | 'nearby' | 'newsRow' | 'profile' | 'link'>
> & {
	row(row: ProfileRow): void
}

/**
 * A news post that could not be shown in a wide window's pane, because the feed or its comments
 * did not load. The narrow window opens the post on the site instead.
 */
export const alertNewsError = () => {
	Alert.alert(t('common.error'), t('news.postsError'))
}

const make = (wide: boolean, local: () => ProfileLocal): ProfileOpener => {
	// Narrow: pushed, as a photo screen may already be lower in the stack, under this profile.
	// Wide: the pane, select-like (the photo shown keeps its post), where a news post steps aside.
	// `inPlace`: from the pane's photo, over it, which Android's back button returns to.
	const show = (picked: PanePhoto, inPlace: boolean) => {
		if (!wide) return pushTo('Photo Detail', picked)
		const { host, model } = local()
		model.setPaneNews(null)
		selection.showPhoto(host, picked, { inPlace })
	}
	const photo = (picked: PanePhoto) => show(picked, false)
	// The post screen and the pane need the whole post, which only the news feed has.
	const newsRow = (cid: string) => {
		const onSite = () => openNewsOnSite(Number(cid))
		if (!wide) {
			// A post the feed does not have, or no feed at all, opens on the site.
			return findNewsThen(Number(cid), post => pushTo('News Post', post), onSite, onSite)
		}
		// The photo steps aside at once, so the next one opened starts from a clean pane; a post shown
		// stays until the next one is in, its row lit up meanwhile. No such post: the site, the row
		// still lit. No feed: an alert.
		const { host, model } = local()
		selection.closePhoto(host)
		model.setPaneNews(cid)
		findNewsThen(
			Number(cid),
			post => {
				// Not once a photo was opened meanwhile, which stays, or the profile has left the stack.
				// Nor once the row is no longer the one asked for: Android's back button closed the
				// pane, or another row asked for its post.
				if (!model.isAlive || selection.of(host).photo !== null || model.paneNewsCid !== cid) {
					return
				}
				selection.showPost(host, post)
			},
			onSite,
			alertNewsError
		)
	}
	return {
		photo,
		// The nearby photos in the pane's post: only a wide window has the pane.
		nearby: cid => show({ cid, title: `#${cid}` }, true),
		newsRow,
		row: row => {
			if (row.kind === 'photo') photo({ cid: row.cid, title: row.title })
			else if (row.kind === 'news') newsRow(row.cid)
			else if (row.target === 'photo') photo({ cid: row.targetCid, title: row.targetTitle })
			else newsRow(row.targetCid)
		},
		profile: openProfile,
		link: (href, from) => {
			const link = parseLink(href)
			switch (link.kind) {
				case 'photo':
					// In place from the pane's photo; from a row or a news post, a photo of its own.
					return show({ cid: link.cid, title: `#${link.cid}` }, from === 'photo')
				case 'news':
					return newsRow(String(link.cid))
				case 'profile':
					// Narrow, a link to this very profile opens nothing; wide, it is pushed like any other.
					if (wide || link.login !== local().model.login) openProfile(link.login)
					return
				case 'external':
					return openExternal(link.href)
			}
		}
	}
}

/**
 * Where the profile's rows and comments, and the links and nearby photos in its pane, lead in this
 * width: screens pushed over it in a narrow window, its own pane in a wide one.
 */
export const useProfileOpen = (host: PaneHost, model: ProfileModel): ProfileOpener =>
	useOpener(make, { host, model })
