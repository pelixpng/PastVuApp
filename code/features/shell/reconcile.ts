import type { CompareMode } from '../../core/components/compare/CompareView'
import {
	type CompareRouteParams,
	ROUTES,
	type TabName,
	resolveRouteParams,
	routeParams,
	tabName
} from '../../core/navigation/routes'
import type { NewsItems } from '../../core/types/apiNews'
import { ROUTE_SECTION, SECTION_ROUTE, SettingsSection } from '../settings/settingsSection'
import type { PaneHost, PanePhoto } from './selection'

/**
 * What LayoutProvider does to the root stack as the width changes, as plain functions over the
 * navigation state: which routes stay, and what moves between the routes and the panes.
 */

export type NavRoute = { key: string; name: string; params?: object; state?: NavStack }
export type NavStack = { key?: string; index?: number; routes: NavRoute[] }
/** A route for the reset: one that stays keeps its key, a new one gets its key from the router. */
export type NewRoute = { key?: string; name: string; params?: object; state?: NavStack }
export type PaneMove = {
	host: PaneHost
	photo: PanePhoto | null
	post: NewsItems | null
	photoFromPost: boolean
	/** Then-and-now over the photo, in this mode. */
	compare: CompareMode | null
}
export type WidePlan = {
	routes: NewRoute[]
	pane: PaneMove | null
	/**
	 * With the settings tab in front: the section open over its menu, or 'menu' for the menu alone.
	 * Null with another tab in front, whose section stays as the wide window left it.
	 */
	section: SettingsSection | 'menu' | null
}
export type NarrowPlan = { routes: NewRoute[] }
type ReadPane = (host: PaneHost) => {
	photo: PanePhoto | null
	post: NewsItems | null
	photoFromPost: boolean
	/** Then-and-now open over the photo, as the narrow window's compare screen takes it. */
	compareScreen: CompareRouteParams | null
}

export const TABS = '(tabs)'
const PHOTO = ROUTES['Photo Detail']
const POST = ROUTES['News Post']
const PROFILE = ROUTES.Profile
const COMPARE = ROUTES.Compare
const VIEWER = ROUTES['Full Screen Image']

/**
 * The root stack: the routes over the tabs, the tabs first. expo-router keeps its root layout's
 * navigator one level down, under a route of its own.
 */
export const rootStack = (state: NavStack | undefined): NavStack | undefined => {
	const top = state?.routes[0]
	return top?.name === '__root' ? top.state : state
}

/** The routes up to the one in front; any above it are on their way out. */
const shownRoutes = (stack: NavStack) =>
	stack.routes.slice(0, (stack.index ?? stack.routes.length - 1) + 1)

/**
 * The viewer, when it is in front and shows `under`, the photo the switch puts right under it. It
 * stays in front through a width change, by its key, so it stays mounted and only changes form (see
 * ViewerScreen). It opens only over a photo; when the switch drops that one (a photo screen a link
 * opened, a tab with no pane), or its params are gone, the viewer goes with it, rather than stay
 * over another photo or none.
 */
const frontViewer = (routes: NavRoute[], under: PanePhoto | null | undefined): NavRoute | null => {
	const front = routes[routes.length - 1]
	if (front?.name !== VIEWER || !under) return null
	const shown = resolveRouteParams<{ cid?: unknown } | undefined>(front.params)
	return shown?.cid !== undefined && String(shown.cid) === under.cid ? front : null
}

const lastIndex = (routes: NavRoute[], name: string) =>
	routes.map(route => route.name).lastIndexOf(name)

/** The route of the tab in front, by its file name under app/(tabs). */
const frontTabRoute = (stack: NavStack) => {
	const tabs = stack.routes.find(route => route.name === TABS)?.state
	return tabs?.routes[tabs.index ?? 0]?.name
}

type TabPane = 'map' | 'collection' | 'news'

/** Each tab's pane, by the tab's name in TAB_ROUTES; the settings tab has none. */
const TAB_PANES: Record<TabName, TabPane | null> = {
	Map: 'map',
	'Photo History': 'collection',
	News: 'news',
	'Settings Menu': null
}

/**
 * The pane on the tab with this route: `index` is the map, and so is no tab at all, as the tabs
 * open on it (tabName).
 */
export const paneOfTab = (route?: string): TabPane | null => TAB_PANES[tabName(route)]

/**
 * The photo a photo screen shows. Its route's params say so even after links or the nearby photos
 * opened others in place: the screen moves them along with each one (usePhotoTrail).
 */
export const shownPhoto = (route: NavRoute): PanePhoto | null =>
	resolveRouteParams<PanePhoto | undefined>(route.params) ?? null

/**
 * The post a news screen shows, whole. Null for one opened by a link from outside the app
 * (pastvu://post/N), which carries only the cid where the pane needs the author too.
 */
export const shownPost = (route: NavRoute): NewsItems | null => {
	const post = resolveRouteParams<Partial<NewsItems> | undefined>(route.params)
	return post?._id ? (post as NewsItems) : null
}

/**
 * Narrow to wide: the tabs as they are, and the topmost profile over them, if any; what was open
 * over that profile, or over the tab, moves into its pane, then-and-now over the photo with it. The
 * viewer in front stays in front if it shows the photo moving into the pane. Profiles further down
 * and the screens between are dropped, as no wide pane has a place for them.
 *
 * The tabs, the profile and the viewer stay as they are, with their keys, so their screens stay
 * mounted through the switch (the map, a profile's tab, filter and scroll). Options set through
 * setOptions live by the route's key, so the profile sets its header's for both widths itself.
 */
export const toWide = (stack: NavStack): WidePlan => {
	const routes = shownRoutes(stack)
	const tabs = stack.routes.find(route => route.name === TABS)
	const profileAt = lastIndex(routes, PROFILE)
	const profile = profileAt >= 0 ? routes[profileAt] : null
	const front = frontTabRoute(stack)
	const host: PaneHost | null = profile ? `profile:${profile.key}` : paneOfTab(front)
	// Only what was opened over the profile, or else over the tabs.
	const above = routes.slice((profile ? profileAt : routes.findIndex(r => r.name === TABS)) + 1)
	const lastOf = (name: string, before = above.length) => lastIndex(above.slice(0, before), name)
	const nothing = { photo: null, post: null, photoFromPost: false, compare: null }
	let pane: PaneMove | null = null
	if (host) {
		const photoAt = lastOf(PHOTO)
		const postAt = lastOf(POST)
		if (photoAt >= 0 && photoAt > postAt) {
			const photo = shownPhoto(above[photoAt])
			// The news pane keeps the post the photo was opened from, for back to return to; a
			// profile's photo takes the place of its news.
			const post = host === 'news' && postAt >= 0 ? shownPost(above[postAt]) : null
			// Then-and-now opened over this photo goes into the pane with it, in the mode it is in.
			const compareAt = lastOf(COMPARE)
			const compared =
				compareAt > photoAt
					? resolveRouteParams<CompareRouteParams | undefined>(above[compareAt].params)
					: undefined
			const compare = compared && photo && compared.cid === photo.cid ? compared.mode : null
			pane = { host, photo, post, photoFromPost: post !== null, compare }
		} else if (postAt >= 0) {
			if (host === 'news' || host.startsWith('profile:')) {
				const post = shownPost(above[postAt])
				if (post) pane = { host, ...nothing, post }
			} else {
				// The map and the collection have no place for a post: the photo under it moves instead.
				const below = lastOf(PHOTO, postAt)
				if (below >= 0) pane = { host, ...nothing, photo: shownPhoto(above[below]) }
			}
		}
		if (pane && !pane.photo && !pane.post) pane = null
	}
	// The section open over the settings tab, for the wide window to show beside the menu; the
	// menu alone shows General there as if nothing was picked.
	let section: SettingsSection | 'menu' | null = null
	if (!profile && tabName(front) === 'Settings Menu') {
		section = 'menu'
		for (let i = above.length - 1; i >= 0 && section === 'menu'; i--) {
			const name = above[i].name
			if (Object.prototype.hasOwnProperty.call(ROUTE_SECTION, name)) section = ROUTE_SECTION[name]
		}
	}
	const base: NewRoute[] = tabs ? [tabs] : []
	const kept = profile ? [...base, profile] : base
	const viewer = frontViewer(routes, pane?.photo)
	return { routes: viewer ? [...kept, viewer] : kept, pane, section }
}

/**
 * Wide to narrow: the tabs and the topmost profile over them, if any, as they are (see toWide), and
 * over that what its pane, or the tab's, shows: the post when the photo came from it or there is no
 * photo, then the photo, then-and-now over it. With the settings tab in front, the section that
 * was open beside the menu (`section`, null for none picked) goes over it. The viewer in front
 * stays in front if it shows the photo put on top. Whatever else was over the profile (a screen a
 * link opened) and profiles further down are dropped.
 */
export const toNarrow = (
	stack: NavStack,
	read: ReadPane,
	section: SettingsSection | null
): NarrowPlan => {
	const routes = shownRoutes(stack)
	const tabs = stack.routes.find(route => route.name === TABS)
	const profileAt = lastIndex(routes, PROFILE)
	const profile = profileAt >= 0 ? routes[profileAt] : null
	const front = frontTabRoute(stack)
	const host: PaneHost | null = profile ? `profile:${profile.key}` : paneOfTab(front)
	const result: NewRoute[] = tabs ? [tabs] : []
	if (profile) result.push(profile)
	// The photo put on top, for the viewer to stay over.
	let photoOnTop: PanePhoto | null = null
	if (host) {
		const { photo, post, photoFromPost, compareScreen } = read(host)
		if (post && (!photo || photoFromPost)) {
			result.push({ name: POST, params: routeParams('News Post', post) })
		}
		if (photo) {
			result.push({ name: PHOTO, params: routeParams('Photo Detail', photo) })
			photoOnTop = photo
			if (compareScreen?.cid === photo.cid) {
				result.push({ name: COMPARE, params: routeParams('Compare', compareScreen) })
			}
		}
	} else if (section && tabName(front) === 'Settings Menu') {
		// No profile and no pane: the settings tab, its section now a screen over the menu, with no
		// params, as navigateTo opens one.
		const route = SECTION_ROUTE[section]
		result.push({ name: ROUTES[route], params: routeParams(route) })
	}
	const viewer = frontViewer(routes, photoOnTop)
	if (viewer) result.push(viewer)
	return { routes: result }
}
