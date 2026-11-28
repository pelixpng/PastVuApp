import { router } from 'expo-router'
import type { NavigationContainerRef, ParamListBase } from 'expo-router/react-navigation'
import type { CompareMode, ComparePhoto } from '../components/compare/CompareView'
import type { FullScreenParams } from '../services/photoPost'
import type { StreetViewTarget } from '../services/streetView'
import type { NewsItems } from '../types/apiNews'

/**
 * The app's root navigation container, which expo-router creates: set by app/_layout.tsx. The width
 * switch reads and resets the whole stack through it (features/shell/LayoutProvider).
 */
export const NavigationRef: { current: NavigationContainerRef<ParamListBase> | null } = {
	current: null
}

/** What the then-and-now route takes: a snapshot of the post when it was opened. */
export type CompareRouteParams = {
	/** Ties the palette button there to the post's colour version. */
	cid: string
	/** The original; the colour version, when it is on, comes from ColorizeStore. */
	photo: ComparePhoto
	mode: CompareMode
	target?: StreetViewTarget | null
	year?: number
}

/**
 * The screens the code opens by name, by the names they had under React Navigation, and what each
 * takes. A wide window opens only the viewer and the profile this way; the rest are the narrow
 * window's screens over the tabs, which a link from outside the app opens in either width.
 */
export type RouteParams = {
	'Photo Detail': { cid: string; title: string }
	'News Post': NewsItems
	Compare: CompareRouteParams
	'Full Screen Image': FullScreenParams
	Profile: { login: string }
	'App Settings': undefined
	'About App': undefined
	'Support Contacts': undefined
}

export type RouteName = keyof RouteParams

/** The params a route is opened with: none for one that takes none, its own type otherwise. */
type ParamsArg<N extends RouteName> = [RouteParams[N]] extends [undefined]
	? [params?: undefined]
	: [params: RouteParams[N]]

/** The route of each, as a file under app/ names it in the root stack. */
export const ROUTES: Record<RouteName, string> = {
	'Photo Detail': 'photo/[cid]',
	'News Post': 'post/[cid]',
	Compare: 'compare/[cid]',
	'Full Screen Image': 'viewer',
	Profile: 'profile/[login]',
	'App Settings': 'app-settings',
	'About App': 'about',
	'Support Contacts': 'support'
}

/** The tabs, by the names they had under React Navigation. */
export type TabName = 'Map' | 'Photo History' | 'News' | 'Settings Menu'

/** The tabs' routes (app/(tabs)), by those names. */
export const TAB_ROUTES: Record<TabName, string> = {
	Map: 'index',
	'Photo History': 'collection',
	News: 'news',
	'Settings Menu': 'settings'
}

/** The other way round: the tab's name for its route. */
export const tabName = (route: string | undefined): TabName =>
	(Object.keys(TAB_ROUTES) as TabName[]).find(name => TAB_ROUTES[name] === route) ?? 'Map'

/**
 * Route params as the screens pass them: whole objects (a news post, a photo to compare), kept here
 * while the route only carries a key to them. A route's params are strings in expo-router, and a
 * string with a `%` in it does not survive its decoding; the screens get back exactly what was
 * passed. Only for this run of the app, which is all a route lives for: nothing restores the stack
 * from a link or from storage.
 */
const kept = new Map<string, object>()
let lastKey = 0
const KEEP = 200

const keep = (params: object): string => {
	const key = String(++lastKey)
	kept.set(key, params)
	// The oldest go first; a route that old has long left the stack.
	if (kept.size > KEEP) kept.delete(kept.keys().next().value as string)
	return key
}

/**
 * Lets go of the object kept for a key once no route carries it: a screen that changes its own
 * params time and again (the narrow photo screen, with each photo opened in place) would otherwise
 * push out the objects of the routes under it, which the width switch reads (reconcile.shownPost).
 */
export const forgetRouteParams = (key: string) => {
	kept.delete(key)
}

/** What a route was opened with: the object kept for its key, or its params as they are. */
export function resolveRouteParams<T>(params: object | undefined): T {
	const key = (params as { p?: unknown } | undefined)?.p
	const stored = typeof key === 'string' ? kept.get(key) : undefined
	return (stored ?? params) as T
}

/**
 * The route's params: the ones its path names (`cid`, `login`), as strings, and the key to the whole
 * object.
 */
const pathParams = (name: RouteName, params?: object): Record<string, string> => {
	const result: Record<string, string> = {}
	if (!params) return result
	const path = ROUTES[name]
	for (const segment of path.matchAll(/\[(\w+)\]/g)) {
		const value = (params as Record<string, unknown>)[segment[1]]
		result[segment[1]] = String(value ?? '')
	}
	result.p = keep(params)
	return result
}

/** The same, checked against the route's type: for a reset, or a screen changing its own params. */
export const routeParams = <N extends RouteName>(
	name: N,
	params?: RouteParams[N]
): Record<string, string> => pathParams(name, params)

/**
 * Opens the screen, or, when the same one is already on top (a second tap on a marker before the
 * first photo is in), gives it the new params instead of opening a second copy.
 */
export function navigateTo<N extends RouteName>(name: N, ...params: ParamsArg<N>): void
export function navigateTo(name: RouteName, params?: object) {
	router.navigate({ pathname: `/${ROUTES[name]}`, params: pathParams(name, params) } as never)
}

/** Opens the screen on top even when one of the same name is in the stack (profile → photo → profile). */
export function pushTo<N extends RouteName>(name: N, ...params: ParamsArg<N>): void
export function pushTo(name: RouteName, params?: object) {
	router.push({ pathname: `/${ROUTES[name]}`, params: pathParams(name, params) } as never)
}
