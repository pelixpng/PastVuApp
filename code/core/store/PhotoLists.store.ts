import { MMKVStorage } from '../storage/mmkv'
import type { CollectionItem } from '../services/photoPost'
import { Store } from './Store'

/** A list of photos the user named, the photo added last first. */
export type PhotoList = {
	id: string
	name: string
	items: CollectionItem[]
}

/** Longer names are cut: a list's name is a line in a row and a header. */
export const LIST_NAME_LIMIT = 60

export const cleanListName = (name: string) => name.trim().slice(0, LIST_NAME_LIMIT)

/**
 * The user's own lists of photos, apart from the favourites (CollectionStore), which stay as they
 * were under their own key; the only owner of the lists in storage. Every open post follows both
 * for its heart, filled while the photo is saved in either (PhotoPostModel.isSaved).
 *
 * The list made last comes first, and the lists keep that order: adding a photo does not move one,
 * so a row does not jump away under the finger in the sheet that ticks them. A photo can be in any
 * number of lists, the favourites included.
 */
class PhotoListsStore extends Store {
	lists: PhotoList[] = MMKVStorage.get('PhotoLists') ?? []

	private save() {
		MMKVStorage.set('PhotoLists', this.lists)
		this.emit()
	}

	get(id: string): PhotoList | undefined {
		return this.lists.find(list => list.id === id)
	}

	/** Whether the photo is in any of the lists. */
	contains(cid: string): boolean {
		return this.lists.some(list => list.items.some(item => item.cid === cid))
	}

	/** Makes a list, with the photo in it if one is given; returns its id, none for an empty name. */
	create(name: string, first?: CollectionItem): string | null {
		const cleaned = cleanListName(name)
		if (!cleaned) return null
		const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
		this.lists = [{ id, name: cleaned, items: first ? [first] : [] }, ...this.lists]
		this.save()
		return id
	}

	/** Keeps the old name for an empty one. */
	rename(id: string, name: string) {
		const cleaned = cleanListName(name)
		if (!cleaned) return
		this.lists = this.lists.map(list => (list.id === id ? { ...list, name: cleaned } : list))
		this.save()
	}

	remove(id: string) {
		this.lists = this.lists.filter(list => list.id !== id)
		this.save()
	}

	/** Puts the photo at the top of the list, or takes it out. */
	setIn(id: string, item: CollectionItem, on: boolean) {
		const list = this.get(id)
		if (!list || list.items.some(entry => entry.cid === item.cid) === on) return
		const items = on ? [item, ...list.items] : list.items.filter(entry => entry.cid !== item.cid)
		this.lists = this.lists.map(other => (other.id === id ? { ...other, items } : other))
		this.save()
	}

	removeItem(id: string, cid: string) {
		const item = this.get(id)?.items.find(entry => entry.cid === cid)
		if (item) this.setIn(id, item, false)
	}
}

export default new PhotoListsStore()
