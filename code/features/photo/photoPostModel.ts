import { useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import ApiStore from '../../core/store/Api.store'
import CollectionStore from '../../core/store/Collection.store'
import PhotoListsStore from '../../core/store/PhotoLists.store'
import { PostColorize } from '../../core/store/PostColorize'
import { Store } from '../../core/store/Store'
import { type CompareRouteParams, navigateTo } from '../../core/navigation/routes'
import * as PhotoPost from '../../core/services/photoPost'
import * as StreetView from '../../core/services/streetView'
import type { CompareMode, ComparePhoto } from '../../core/components/compare/CompareView'
import type { IComment, Users } from '../../core/types/apiPhotoComment'
import { saveLocalImage, savePhoto, sharePhoto } from '../../core/utils/getPhoto'
import { t } from '../../core/i18n'
import { saveToList } from '../collection/saveToList'
import { useBeforeWidthChange } from '../shell/layout'
import { type PaneHost, selection } from '../shell/selection'

export type PhotoPostOptions = {
	/**
	 * The palette follows the photo opened at once, not its post once loaded. The narrow window's
	 * post screen freezes its header while loading, so it can know the colour version early; a pane
	 * hides the palette until the post is in, as its header keeps the previous photo's buttons.
	 */
	eagerColorize?: boolean
}

/**
 * One photo post, wherever it shows: the narrow window's post screen and the panes of the map, the
 * collection, the news and the profile. The photo picked, its post and comments, Street View,
 * then-and-now, the colour version, favourites, saving and sharing. The screen keeps how photos are
 * picked and where links lead.
 *
 * Its subscribers hear the photo quality setting (imageLink), the colour version (comparePhoto) and
 * the favourites and lists (isSaved) change too; see Store.follow. The hook below does not subscribe the
 * component that owns the model, so a screen that reads a few fields (the map) re-renders only on
 * those.
 */
export class PhotoPostModel extends Store {
	/** The photo picked; its post follows once loaded. */
	cid: string | null = null
	// Server data is replaced whole, never edited in place.
	postInfo: Photo | null = null
	comments: IComment[] = []
	users: Users | null = null
	/** A pane's loader covers the post until its photo is in; the narrow screen does not read it. */
	isImageLoaded = false
	streetView: StreetView.StreetViewInfo | null = null
	/** A pane shows the then-and-now view in place of the post, in this mode. */
	compareMode: CompareMode | null = null

	/**
	 * The open photo's colour version: palette, colour photo, comparison with the original. Told of
	 * every change of the photo and of its post through `photoChanged()`.
	 */
	readonly colorize: PostColorize

	/**
	 * The photo whose post loaded last, whose heart the header shows. Kept while the next photo
	 * loads, as a pane's header still shows the previous photo's buttons meanwhile.
	 */
	private favoriteCid: string | null = null

	/**
	 * Then-and-now asked for with the photo, before its post is in (a width change carried it over
	 * from the narrow window's compare screen): it opens once the post and Google's answer on a
	 * panorama both are, so it never opens on "no panorama here" with the panorama a moment away.
	 */
	private pendingCompare: CompareMode | null = null

	/**
	 * The preview's size once it has loaded, which full screen takes instead of measuring the photo
	 * again. From the loaded file, not the post data: a /h/ thumbnail is cut to its own proportions.
	 */
	private loadedResolution: {
		uri: string
		resolution: PhotoPost.Resolution
	} | null = null

	constructor(options?: PhotoPostOptions) {
		super()
		this.colorize = new PostColorize(
			options?.eagerColorize
				? () => this.cid
				: () => (this.postInfo ? this.postInfo.cid.toString() : null),
			() => this.imageLink,
			() => this.postInfo?.file
		)
		// CollectionStore for the heart: a photo taken out of the favourites elsewhere (the
		// collection's list) loses it here too.
		this.follow(ApiStore, this.colorize, CollectionStore, PhotoListsStore)
	}

	// ------------------------------------------ Computed ------------------------------------------

	get imageLink() {
		return `https://img.pastvu.com/${ApiStore.photoQualitySettings}/${this.postInfo?.file}`
	}

	/** Known from the post data, so the preview keeps its height before the image arrives. */
	get imageResolution() {
		return this.postInfo ? PhotoPost.photoResolution(this.postInfo) : undefined
	}

	/**
	 * The heart, filled while the photo is saved anywhere: among the favourites or in a list (see
	 * favoriteCid). Saved to a list alone, an empty heart would read as not saved at all.
	 */
	get isSaved() {
		const cid = this.favoriteCid
		return cid !== null && (CollectionStore.isFavorite(cid) || PhotoListsStore.contains(cid))
	}

	/** Google confirmed a panorama, or could not be asked: either way the header offers it. */
	get hasStreetView() {
		return this.streetView !== null && this.streetView.available !== false
	}

	get streetViewTarget() {
		return StreetView.streetViewTarget(this.postInfo)
	}

	/** Live: a pane's comparison follows the colour version as it is switched on and off. */
	get comparePhoto(): ComparePhoto | null {
		return this.postInfo
			? {
					uri: this.colorize.displayLink,
					year: this.postInfo.y,
					...PhotoPost.photoResolution(this.postInfo)
				}
			: null
	}

	// ------------------------------------------ Actions ------------------------------------------

	/**
	 * Opens the photo, or closes the post with null. Without `reload` the photo whose post is
	 * already shown stays as it is (a list row tapped again); with it the post loads again (a marker
	 * tapped again, a photo opened in place on the narrow screen). `compare` opens then-and-now over
	 * it, in that mode, once its post is in.
	 */
	open = (cid: string | null, opts?: { reload?: boolean; compare?: CompareMode | null }) => {
		const compare = cid !== null ? (opts?.compare ?? null) : null
		if (!opts?.reload && cid !== null && cid === this.postInfo?.cid.toString()) {
			if (compare && !this.compareMode) {
				this.compareMode = compare
				this.emit()
			}
			return
		}
		this.cid = cid
		this.pendingCompare = compare
		// Closing clears the post and what came with it (clearPost); another photo clears them only
		// when a post was shown. The heart's photo and the preview's size stay (see favoriteCid and
		// loadedResolution).
		if (this.postInfo || cid === null) this.clearPost()
		// Even with no post to clear: the eager palette follows the cid itself.
		this.colorize.photoChanged()
		this.emit()
		if (cid !== null) this.load(cid)
	}

	/** Opens the photo; the one already open loads again. */
	show = (cid: string) => this.open(cid, { reload: true })

	/** Opens the photo, unless its post is the one already shown. */
	select = (cid: string) => this.open(cid)

	close = () => this.open(null)

	/**
	 * The owner is gone: a response still in flight finds another cid and is dropped. Nothing
	 * subscribes any more, so no emit.
	 */
	dispose = () => {
		this.cid = null
	}

	/** The caller tells the colour version and emits. */
	private clearPost() {
		this.postInfo = null
		this.streetView = null
		this.compareMode = null
		this.comments = []
		this.users = null
		this.isImageLoaded = false
	}

	private async load(cid: string) {
		try {
			const { photo, users, comments, streetView } = await PhotoPost.loadPost(cid)
			// Another photo may have been opened, or the post closed, while this request was in
			// flight; without this the slower, older response would overwrite the newer one.
			if (this.cid !== cid) return
			// Only now, past that check: a photo tapped past, or one that failed, stays out of the
			// history.
			CollectionStore.record(photo, cid)
			this.postInfo = photo
			this.users = users
			this.comments = comments
			this.favoriteCid = cid
			this.colorize.photoChanged()
			this.emit()
			this.checkStreetView(cid, streetView)
		} catch {
			Alert.alert(t('common.error'), t('photo.infoError'))
		}
	}

	/**
	 * Runs once the post is shown: the button appears when Google confirms a panorama. The question
	 * went out with the post, as soon as the photo brought its place. Then-and-now asked for with the
	 * photo opens now (see pendingCompare); the check never fails, and answers null with no place.
	 */
	private async checkStreetView(
		cid: string,
		check: Promise<StreetView.StreetViewInfo | null>
	) {
		const info = await check
		if (this.cid !== cid) return
		if (info) this.streetView = info
		const compare = this.pendingCompare
		this.pendingCompare = null
		if (compare) this.compareMode = compare
		if (info || compare) this.emit()
	}

	/**
	 * In a pane the comparison replaces the post inside the same pane, not a new screen. It always
	 * opens on Street View, even without a panorama, so the camera never pops up unasked.
	 */
	openCompare = () => {
		this.pendingCompare = null
		this.compareMode = 'streetView'
		this.emit()
	}

	/** Also one still waiting for the post: closed by hand, it must not open a moment later. */
	closeCompare = () => {
		this.pendingCompare = null
		this.compareMode = null
		this.emit()
	}

	/**
	 * The mode then-and-now was switched to in the pane, for compareHandOver. No emit: CompareView
	 * keeps its mode itself, and the screens only ask whether then-and-now is open.
	 */
	noteCompareMode = (mode: CompareMode) => {
		if (this.compareMode) this.compareMode = mode
	}

	/**
	 * The pane's then-and-now as the narrow window's compare screen takes it, in the mode it is in;
	 * null while it is closed. Read as the width starts to change (useCompareHandOver).
	 */
	compareHandOver = (): CompareRouteParams | null => {
		const mode = this.compareMode
		const params = mode ? this.compareParams() : null
		return mode && params ? { ...params, mode } : null
	}

	/**
	 * The narrow window's then-and-now, a screen of its own: what its route takes, as things stand
	 * now. A Street View answer arriving after it opened does not reach it. Always on Street View,
	 * even where Google has no panorama (the screen says so): jumping straight into a live camera
	 * would be a surprise. Null until the post is in, as the post screen's header keeps the previous
	 * photo's buttons while the next one loads.
	 */
	compareParams = (): CompareRouteParams | null => {
		if (!this.postInfo || this.cid === null) return null
		const photo = this.postInfo
		return {
			mode: 'streetView',
			// The cid the palette follows on that screen: this model's, as the post screen's colour
			// version goes by it (eagerColorize).
			cid: this.cid,
			photo: { uri: this.imageLink, year: photo.y, ...this.imageResolution },
			target:
				this.hasStreetView && this.streetViewTarget
					? { ...this.streetViewTarget, panoId: this.streetView?.panoId }
					: null,
			year: this.streetView?.year
		}
	}

	/**
	 * The colour version while it is on; `original` for the black-and-white photo under it. The
	 * full-screen route is the same in both widths, over whatever is open.
	 */
	openFullScreen = (original = false) => {
		// The header keeps the previous photo's buttons while the next one loads.
		if (!this.postInfo) return
		const cid = this.postInfo.cid.toString()
		const colour = original ? undefined : this.colorize.localFile
		const uri = colour ?? this.imageLink
		const loaded = this.loadedResolution
		const params: PhotoPost.FullScreenParams = {
			title: this.postInfo.title,
			cid,
			uri,
			file: this.postInfo.file,
			localFile: colour,
			// Only for that same file. After a quality change the preview's size is the previous
			// file's until the new one loads, the colour version may have been made at another
			// quality, and a late load from the previous photo carries its own link; a local colour
			// file is cheap to measure.
			resolution: loaded?.uri === uri ? loaded.resolution : undefined
		}
		navigateTo('Full Screen Image', params)
	}

	onImageLoad = () => {
		this.isImageLoaded = true
		this.emit()
	}

	/** Not shown: full screen reads it when it opens. */
	onImageResolution = (resolution: PhotoPost.Resolution, uri: string) => {
		this.loadedResolution = { uri, resolution }
	}

	/**
	 * The heart: the sheet that saves the photo to the favourites and the user's lists. They are
	 * CollectionStore's and PhotoListsStore's, which this model follows for the heart.
	 */
	openSaveToList = () => {
		if (!this.postInfo) return
		saveToList.open(PhotoPost.toCollectionItem(this.postInfo, this.postInfo.cid.toString()))
	}

	share = () => {
		if (!this.postInfo) return
		sharePhoto(this.postInfo.title, this.postInfo.cid.toString())
	}

	saveImage = () => {
		if (!this.postInfo) return
		// The colour version when it is on: saving gives what the post shows.
		const local = this.colorize.localFile
		if (local) saveLocalImage(local)
		else savePhoto(this.postInfo.title, this.postInfo.file)
	}

	/** The palette button: colours the photo on device, or goes back to the original. */
	toggleColorize = () => {
		// The header keeps the previous photo's buttons while the next one loads.
		if (this.postInfo) this.colorize.toggle()
	}
}

/**
 * A post model owned by the calling component, opened on `cid`. A new `nonce` opens the same cid
 * again: with `reload` that loads its post again (a marker tapped twice), without it the post
 * already shown stays. Each owner passes the same `reload` for its life. `compare` opens
 * then-and-now over the photo (see selection's `compare`): read as the photo opens, as it changes
 * only with the photo or the nonce. The other options are read once, when the model is made. Does
 * not subscribe the caller: read the model with useStore, whole or by selectors.
 */
export function usePhotoPost(
	cid: string | null,
	opts?: PhotoPostOptions & {
		reload?: boolean
		nonce?: unknown
		compare?: CompareMode | null
	}
): PhotoPostModel {
	const [model] = useState(() => new PhotoPostModel(opts))
	const reload = opts?.reload
	const nonce = opts?.nonce
	// Not a reason to open the photo again: with `reload` that would load the map's post anew.
	const compare = useRef<CompareMode | null>(null)
	compare.current = opts?.compare ?? null
	useEffect(() => {
		model.open(cid, { reload, compare: compare.current })
	}, [model, cid, nonce, reload])
	useEffect(() => () => model.dispose(), [model])
	return model
}

/**
 * A pane's then-and-now across a width change, one way: handed over as the window starts to
 * narrow, for the compare screen the narrow window opens over the photo (reconcile.toNarrow). The
 * other way it comes in through usePhotoPost's `compare`.
 */
export const useCompareHandOver = (host: PaneHost, model: PhotoPostModel) =>
	useBeforeWidthChange(() => selection.handOverCompare(host, model.compareHandOver()))
