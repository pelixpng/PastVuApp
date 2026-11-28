import { useState } from 'react'
import type {
	SegmentedControlOption
} from '../../core/components/ui/segmentedControl/SegmentedControl'
import { t } from '../../core/i18n'
import type { CollectionItem } from '../../core/services/photoPost'
import CollectionStore from '../../core/store/Collection.store'
import { Store } from '../../core/store/Store'

export type CollectionTab = 'favorites' | 'viewed'

/**
 * The collection tab's own state, the same in either width: which list it shows, and the photo a
 * removal waits on the user's answer for. The lists themselves are CollectionStore's, which the
 * model follows, so its subscribers hear them change (a photo opened anywhere tops the history).
 */
export class CollectionModel extends Store {
	tab: CollectionTab = 'favorites'
	/**
	 * The photo the delete confirmation asks about, while it is open. Kept until the answer: the
	 * narrow window's sheet gives it only once it has slid away.
	 */
	pendingDeleteCid: string | null = null

	constructor() {
		super()
		this.follow(CollectionStore)
	}

	get isDeleteVisible() {
		return this.pendingDeleteCid !== null
	}

	// A getter, not a field: a field is evaluated once when the model is made and would keep the
	// language that was active back then.
	get segmentOptions(): SegmentedControlOption[] {
		return [
			{ label: t('collection.favorites'), value: 'favorites' },
			{ label: t('collection.recent'), value: 'viewed' }
		]
	}

	get items(): CollectionItem[] {
		return this.tab === 'viewed' ? CollectionStore.history : CollectionStore.favorites
	}

	get deleteTitle(): string {
		return this.tab === 'viewed'
			? t('collection.removeFromHistory')
			: t('collection.removeFromFavorites')
	}

	setTab = (tab: CollectionTab) => {
		this.tab = tab
		this.emit()
	}

	askDelete = (cid: string) => {
		this.pendingDeleteCid = cid
		this.emit()
	}

	/** Also as the width starts to change, so the question never shows in the other width's form. */
	cancelDelete = () => {
		if (this.pendingDeleteCid === null) return
		this.pendingDeleteCid = null
		this.emit()
	}

	/**
	 * Removes the photo from the list shown now. Nothing once the question is gone: the sheet's
	 * answer coming in after the width changed. A pane showing the photo stays open.
	 */
	confirmDelete = () => {
		const cid = this.pendingDeleteCid
		if (cid === null) return
		if (this.tab === 'viewed') CollectionStore.removeFromHistory(cid)
		else CollectionStore.removeFromFavorites(cid)
		this.cancelDelete()
	}
}

/** The collection screen's model, for the screen's life: a width change keeps the tab picked. */
export const useCollectionModel = () => useState(() => new CollectionModel())[0]
