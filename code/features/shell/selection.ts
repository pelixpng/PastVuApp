import { useLayoutEffect } from 'react'
import type { CompareMode } from '../../core/components/compare/CompareView'
import type { CompareRouteParams } from '../../core/navigation/routes'
import { Store, useStore } from '../../core/store/Store'
import type { NewsItems } from '../../core/types/apiNews'

/**
 * A screen with a pane beside its list or map in a wide window: a tab, or a profile by its route's
 * key, as profiles stack up over each other.
 */
export type PaneHost = 'map' | 'collection' | 'news' | `profile:${string}`

/**
 * A photo in a pane. The title goes along as whoever opened the photo named it (`#N` for a link),
 * and moves with the photo as the device folds; nothing shows it, as the narrow window's photo
 * screen has no title in its header.
 */
export type PanePhoto = { cid: string; title: string }

export type PaneContent = {
	photo: PanePhoto | null
	/** A whole news post, as its route carries it: it moves between the route and the pane as is. */
	post: NewsItems | null
	/**
	 * The photo was opened from the post in this pane. Folded, the post then goes under the photo in
	 * the stack, so back leads to it; a photo picked from a list leaves an older post out.
	 */
	photoFromPost: boolean
	/**
	 * Grows with every showPhoto, even of the same photo: whether that reloads the post is the
	 * screen's call (the map reloads on a second tap on a marker, the lists do not).
	 */
	photoNonce: number
	/**
	 * Grows with every showPost. Apart from photoNonce, so a photo opened over a post does not reload
	 * its comments, nor a post shown in place of a photo reload that.
	 */
	postNonce: number
	/**
	 * The photos this one was opened over in place, from a link or the nearby photos in the pane, the
	 * last one last: Android's back button returns along them (see features/shell/paneBack), as the
	 * narrow window's photo screen does (usePhotoTrail). Any other photo, or none, starts it over; a
	 * width change does not carry it.
	 */
	trail: readonly PanePhoto[]
	/**
	 * Then-and-now to open over the photo, in this mode: a narrow window's compare screen moving into
	 * the pane as the device unfolds. Set only with the photo (showPhoto); the host's model takes it
	 * as it opens that photo (usePhotoPost's `compare`) and owns then-and-now from then on.
	 */
	compare: CompareMode | null
}

const NO_TRAIL: readonly PanePhoto[] = Object.freeze([])

const EMPTY: PaneContent = Object.freeze({
	photo: null,
	post: null,
	photoFromPost: false,
	photoNonce: 0,
	postNonce: 0,
	trail: NO_TRAIL,
	compare: null
})

/**
 * The trail as `next` opens in place over the photo shown. The same photo again is not a step back:
 * a pane that keeps a post already shown would show nothing new on the way back to it.
 */
const trailOver = (pane: PaneContent, next: PanePhoto): readonly PanePhoto[] => {
	if (pane.photo === null) return NO_TRAIL
	return pane.photo.cid === next.cid ? pane.trail : [...pane.trail, pane.photo]
}

/**
 * What each pane shows in a wide window. One store for every screen with a pane, so LayoutProvider
 * moves a photo or a post between a pane and the narrow window's routes without asking the screen.
 * The news posts gone back from stay with the news screen; the photos opened in place are kept
 * here, as `trail`.
 */
class SelectionStore extends Store {
	private panes = new Map<PaneHost, PaneContent>()
	/** One sequence for both nonces of every host, so none repeats after a clear. */
	private nonce = 0
	/**
	 * Each host's then-and-now as the width started to change, for the narrow window's compare
	 * screen (see useCompareHandOver). Apart from the panes and with no emit: nothing draws from it.
	 */
	private comparing = new Map<PaneHost, CompareRouteParams>()

	/** The same object between changes of this host: fit for a useStore selector. */
	of = (host: PaneHost): PaneContent => this.panes.get(host) ?? EMPTY

	private write(host: PaneHost, content: PaneContent) {
		this.panes.set(host, content)
		this.emit()
	}

	/**
	 * Opens the photo, even the one already open. `keepPost` leaves the post under it, for back to
	 * return to (news); without it the post goes (a profile's photo takes the place of its news).
	 * `fromPost`, only with `keepPost`: whether the photo came from that post; left out, it carries
	 * over from the photo shown (a link in the photo's pane), or is false. `inPlace`: over the photo
	 * shown, from a link or the nearby photos in it, for back to return to (`trail`). `compare`:
	 * then-and-now over it, as the device unfolds.
	 */
	showPhoto = (
		host: PaneHost,
		photo: PanePhoto,
		opts?: {
			keepPost?: boolean
			fromPost?: boolean
			inPlace?: boolean
			compare?: CompareMode | null
		}
	) => {
		const pane = this.of(host)
		const post = opts?.keepPost ? pane.post : null
		const photoFromPost =
			post !== null && (opts?.fromPost ?? (pane.photo !== null && pane.photoFromPost))
		this.write(host, {
			...pane,
			photo,
			post,
			photoFromPost,
			trail: opts?.inPlace ? trailOver(pane, photo) : NO_TRAIL,
			compare: opts?.compare ?? null,
			photoNonce: ++this.nonce
		})
	}

	/**
	 * One photo back along the trail, its post loaded again as on the narrow window's photo screen;
	 * false at the trail's end.
	 */
	backPhoto = (host: PaneHost): boolean => {
		const pane = this.of(host)
		const previous = pane.trail[pane.trail.length - 1]
		if (!previous) return false
		this.write(host, {
			...pane,
			photo: previous,
			trail: pane.trail.slice(0, -1),
			compare: null,
			photoNonce: ++this.nonce
		})
		return true
	}

	/** Closes the photo; a post under it stays, as the news pane's back arrow returns to it. */
	closePhoto = (host: PaneHost) => {
		const pane = this.of(host)
		if (pane.photo === null && !pane.photoFromPost) return
		this.write(host, { ...pane, photo: null, photoFromPost: false, trail: NO_TRAIL, compare: null })
	}

	/**
	 * Shows the post in the pane, closing its photo, unless `keepPhoto`: the news pane's arrow back
	 * along the posts goes back under a photo still loading, which then comes in over that post. A
	 * second tap on the same post reloads it (a new postNonce).
	 */
	showPost = (host: PaneHost, post: NewsItems, opts?: { keepPhoto?: boolean }) => {
		const pane = this.of(host)
		const photo = opts?.keepPhoto ? pane.photo : null
		const photoFromPost = photo !== null && pane.photoFromPost
		// A photo kept keeps its way back too.
		const trail = photo !== null ? pane.trail : NO_TRAIL
		const compare = photo !== null ? pane.compare : null
		this.write(host, {
			...pane,
			photo,
			photoFromPost,
			post,
			trail,
			compare,
			postNonce: ++this.nonce
		})
	}

	closePost = (host: PaneHost) => {
		const pane = this.of(host)
		if (pane.post === null) return
		this.write(host, { ...pane, post: null, photoFromPost: false })
	}

	clear = (host: PaneHost) => {
		this.comparing.delete(host)
		if (!this.panes.delete(host)) return
		this.emit()
	}

	clearAll = () => {
		this.comparing.clear()
		if (this.panes.size === 0) return
		this.panes.clear()
		this.emit()
	}

	/**
	 * The host's then-and-now as the width starts to change, as the narrow window's compare screen
	 * takes it; null when it is closed (useCompareHandOver).
	 */
	handOverCompare = (host: PaneHost, params: CompareRouteParams | null) => {
		if (params) this.comparing.set(host, params)
		else this.comparing.delete(host)
	}

	/** What the host's pane shows, with its then-and-now: for LayoutProvider as the window narrows. */
	leaving = (host: PaneHost) => ({
		...this.of(host),
		compareScreen: this.comparing.get(host) ?? null
	})
}

export const selection = new SelectionStore()

/**
 * For the screen that owns a pane, one per host: what the pane shows, through a selector, so only
 * this host's changes re-render. Clears the pane once the screen unmounts (a profile leaving the
 * stack; the tabs stay mounted). Called whatever the width, as hooks are: a narrow window leaves
 * its panes empty, and LayoutProvider fills them as the device unfolds.
 */
export const usePane = (host: PaneHost): PaneContent => {
	useLayoutEffect(() => () => selection.clear(host), [host])
	return useStore(selection, store => store.of(host))
}
