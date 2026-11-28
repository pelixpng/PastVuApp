import { navigateTo } from '../../core/navigation/routes'
import { type PanePhoto, selection } from '../shell/selection'
import { type Opener, openExternal, openProfile, parseLink, useOpener } from '../shell/useOpen'

/** The collection opens photos, from its list and from the post in its pane, and profiles. */
export type CollectionOpener = Required<Pick<Opener, 'photo' | 'nearby' | 'profile' | 'link'>>

const make = (wide: boolean): CollectionOpener => {
	// Narrow: the photo screen over the tabs. Navigate rather than push, so a second tap before the
	// screen is up gives it the other photo instead of stacking a second screen. Wide: the pane
	// beside the list, where the photo already shown keeps its post as it is (CollectionScreen
	// opens it without reload).
	const show = (picked: PanePhoto, inPlace: boolean) => {
		if (wide) selection.showPhoto('collection', picked, { inPlace })
		else navigateTo('Photo Detail', picked)
	}
	// A link in the post, or one of its nearby photos, which give the cid alone. Only the pane shows
	// a post, so these come from a wide window: the photo takes the place of the one in the pane,
	// which Android's back button returns to (see features/shell/paneBack), as the narrow window's
	// photo screen does.
	const byCid = (cid: string) => show({ cid, title: `#${cid}` }, true)
	return {
		photo: picked => show(picked, false),
		nearby: byCid,
		profile: openProfile,
		link: href => {
			const link = parseLink(href)
			switch (link.kind) {
				case 'photo':
					return byCid(link.cid)
				case 'profile':
					return openProfile(link.login)
				// A news post too, unlike the photo screen: the collection's pane sends it to the
				// browser.
				case 'news':
				case 'external':
					return openExternal(href)
			}
		}
	}
}

/** Where the collection's rows, and the links and nearby photos in its pane, lead in this width. */
export const useCollectionOpen = (): CollectionOpener => useOpener(make, undefined)
