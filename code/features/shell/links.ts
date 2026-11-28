import { userLoginFromLink } from '../../core/utils/userLink'

/** What a link in a post or a comment points to. */
export type ParsedLink =
	| { kind: 'photo'; cid: string }
	| { kind: 'news'; cid: number }
	| { kind: 'profile'; login: string }
	| { kind: 'external'; href: string }

/** The page every link in a post or a comment was written on, as far as its relative links go. */
const SITE = 'https://pastvu.com/'

/** The site's own hosts: other hosts have `/news/N` and `/p/N` pages of their own. */
const PASTVU_HOST = /^(?:www\.|ru\.)?pastvu\.(?:com|ru)$/

/** A link that names its scheme (`https:`, `mailto:`, `tel:`): it needs no site to be read on. */
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** The link read the way the site's own page reads it, or null when it is no address at all. */
const resolve = (href: string): URL | null => {
	try {
		return new URL(href.trim(), SITE)
	} catch {
		// `//`, `///` and the like: not an address, on the site either.
		return null
	}
}

/**
 * The address a link leads to, for the browser: `/rules`, `/ps?f=…` or `//pastvu.com/news/98`
 * made absolute on pastvu.com, as on the site, since Linking cannot open a link with no scheme.
 * One that names its scheme stays exactly as written. Null when there is no address to make.
 */
export const absoluteLink = (href: string): string | null => {
	const trimmed = href.trim()
	if (HAS_SCHEME.test(trimmed)) return trimmed
	// `href=" "` or a bare `#anchor` means the very page the link is on: the app has no such page to
	// open, and the site's front page would be the wrong one. Null, so a tap on it does nothing.
	if (trimmed === '' || trimmed.startsWith('#')) return null
	return resolve(trimmed)?.href ?? null
}

/**
 * The path of a link to a page of PastVu itself (relative ones included), else null. Read up to
 * the first space: what follows one is a stray attribute of a broken tag
 * (`https://pastvu.com/u/Guaglione target=`), not a part of the address.
 */
const pastvuPath = (href: string): string | null => {
	const url = resolve(href.trim().split(/\s/, 1)[0])
	if (!url || !/^https?:$/.test(url.protocol) || !PASTVU_HOST.test(url.hostname)) return null
	return url.pathname
}

/**
 * Reads a link the way every screen has: a photo (`/p/N`), then a news post (`/news/N`), then a
 * profile (`/u/login`), else a page for the browser. All three only on PastVu's own hosts (or a
 * link relative to the site) and by the path from its start: `iz.ru/news/250184` or an image
 * under `/_p/…/p/1/` is someone else's page, not post 250184 or photo 1.
 */
export const parseLink = (href: string): ParsedLink => {
	const path = pastvuPath(href)
	if (path !== null) {
		const photo = path.match(/^\/p\/(\d+)(?:\/|$)/)
		if (photo) return { kind: 'photo', cid: photo[1] }
		const news = path.match(/^\/news\/(\d+)(?:\/|$)/)
		if (news) return { kind: 'news', cid: Number(news[1]) }
		// The path alone, which userLoginFromLink takes as the site's: so `//pastvu.com/u/…` and the
		// site's other hosts count too.
		const login = userLoginFromLink(path)
		if (login) return { kind: 'profile', login }
	}
	return { kind: 'external', href: absoluteLink(href) ?? href }
}
