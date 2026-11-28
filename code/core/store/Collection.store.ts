import { MMKVStorage } from '../storage/mmkv'
import {
	CollectionItem,
	recordHistory,
	saveHistory,
	toCollectionItem
} from '../services/photoPost'
import { Store } from './Store'

/** Whether the two lists hold the same entries in the same order. */
const sameItems = (a: CollectionItem[], b: CollectionItem[]) =>
	a.length === b.length &&
	a.every((item, i) => {
		const other = b[i]
		return (
			item.cid === other.cid &&
			item.title === other.title &&
			item.description === other.description &&
			item.file === other.file
		)
	})

/**
 * The viewing history and the favourites, and the only owner of both in storage: every screen and
 * every photo post reads them here and changes them through here, so a change shows at once
 * wherever they appear (the collection's lists, the heart in any post's header). The history's
 * start is mirrored to the iOS widgets (saveHistory), which only read it.
 */
class CollectionStore extends Store {
	/** The photos whose posts were opened, the last one first, at most HISTORY_LIMIT of them. */
	history: CollectionItem[] = MMKVStorage.get('History') ?? []
	/** The last one added first. */
	favorites: CollectionItem[] = MMKVStorage.get('Favorites') ?? []

	/**
	 * Puts the photo at the top of the history. Only for a post that loaded and is still the one
	 * asked for: a photo tapped past, or one that failed to load, stays out. Returns the history.
	 */
	record(photo: Photo, cid: string): CollectionItem[] {
		this.history = recordHistory(photo, cid, this.history)
		this.emit()
		return this.history
	}

	isFavorite(cid: string): boolean {
		return this.favorites.some(item => item.cid === cid)
	}

	/** Adds the photo to the favourites, at their top, or takes it out; returns whether it is in. */
	toggleFavorite(photo: Photo, cid: string): boolean {
		const wasFavorite = this.isFavorite(cid)
		this.favorites = wasFavorite
			? this.favorites.filter(item => item.cid !== cid)
			: [toCollectionItem(photo, cid), ...this.favorites]
		MMKVStorage.set('Favorites', this.favorites)
		this.emit()
		return !wasFavorite
	}

	/** Through saveHistory, so the photo leaves the iOS widgets too. */
	removeFromHistory(cid: string) {
		this.history = this.history.filter(item => item.cid !== cid)
		saveHistory(this.history)
		this.emit()
	}

	removeFromFavorites(cid: string) {
		this.favorites = this.favorites.filter(item => item.cid !== cid)
		MMKVStorage.set('Favorites', this.favorites)
		this.emit()
	}

	/**
	 * Reads both lists from storage again; the collection tab calls it whenever it comes into
	 * focus. Every write goes through here, so they should match: it emits only if not, and then
	 * the lists and every heart follow. Otherwise each focus would re-render every
	 * post on screen, as they all follow this store.
	 */
	reload() {
		const history: CollectionItem[] = MMKVStorage.get('History') ?? []
		const favorites: CollectionItem[] = MMKVStorage.get('Favorites') ?? []
		if (sameItems(history, this.history) && sameItems(favorites, this.favorites)) return
		this.history = history
		this.favorites = favorites
		this.emit()
	}
}

export default new CollectionStore()
