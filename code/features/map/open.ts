import { navigateTo } from '../../core/navigation/routes'
import { type PanePhoto, selection } from '../shell/selection'
import { type Opener, openExternal, openProfile, parseLink, useOpener } from '../shell/useOpen'

/** The map opens photos (markers, nearby photos, the post in its panel) and profiles. */
export type MapOpener = Required<Pick<Opener, 'photo' | 'nearby' | 'profile' | 'link'>>

const make = (wide: boolean): MapOpener => {
	// Narrow: the photo screen over the tabs. Navigate rather than push, so a second tap before the
	// screen is up gives it the other photo instead of stacking a second screen. Wide: the panel over
	// the map, which loads the post again even for the photo already open (MapScreen opens it with
	// reload): a marker tapped again shows its post afresh.
	const show = (picked: PanePhoto, inPlace: boolean) => {
		if (wide) selection.showPhoto('map', picked, { inPlace })
		else navigateTo('Photo Detail', picked)
	}
	// A link in the post, or one of its nearby photos, which give the cid alone. Only the panel shows
	// a post, so these come from a wide window: the photo takes the place of the one in the panel,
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
				// A news post too, unlike the photo screen: the map's panel sends it to the browser.
				case 'news':
				case 'external':
					return openExternal(href)
			}
		}
	}
}

/** Where the map's markers and nearby photos, and the links in its panel, lead in this width. */
export const useMapOpen = (): MapOpener => useOpener(make, undefined)
