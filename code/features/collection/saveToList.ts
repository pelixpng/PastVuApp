import type { CollectionItem } from '../../core/services/photoPost'
import { Store } from '../../core/store/Store'

/**
 * The photo the sheet that saves it to lists is open for (SaveToListSheet, mounted once at the root):
 * any post's heart and the collection's row menu open it from wherever they are.
 */
class SaveToList extends Store {
	item: CollectionItem | null = null

	open = (item: CollectionItem) => {
		this.item = item
		this.emit()
	}

	close = () => {
		if (this.item === null) return
		this.item = null
		this.emit()
	}
}

export const saveToList = new SaveToList()
