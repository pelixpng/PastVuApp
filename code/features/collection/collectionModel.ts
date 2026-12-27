import { useState } from 'react'
import type {
	SegmentedControlOption
} from '../../core/components/ui/segmentedControl/SegmentedControl'
import { t } from '../../core/i18n'
import type { CollectionItem } from '../../core/services/photoPost'
import CollectionStore from '../../core/store/Collection.store'
import PhotoListsStore, { type PhotoList } from '../../core/store/PhotoLists.store'
import { Store } from '../../core/store/Store'

export type CollectionTab = 'favorites' | 'lists' | 'viewed'

/** What the tab's dialog shows while it is open (see CollectionDialog). */
export type CollectionDialogState =
	/** A photo row's actions: save it to lists, or take it out of what the tab shows. */
	| { kind: 'photo'; item: CollectionItem }
	/** Whether to delete the list. */
	| { kind: 'deleteList'; id: string }
	/** The name of a new list. */
	| { kind: 'newList' }

/**
 * The collection tab's own state, the same in either width: the tab picked, the list open in the
 * lists tab, and the dialog open over them. The photos and lists themselves are CollectionStore's
 * and PhotoListsStore's, which the model follows, so its subscribers hear them change (a photo
 * opened anywhere tops the history, a photo saved from its post joins a list).
 */
export class CollectionModel extends Store {
	tab: CollectionTab = 'favorites'
	/**
	 * The list whose photos the lists tab shows in place of the lists. Kept while another tab is
	 * picked, so coming back finds it open.
	 */
	openListId: string | null = null
	dialog: CollectionDialogState | null = null
	/** The open list's name is being edited in place, in the row over its photos. */
	renamingList = false
	/**
	 * How far the lists were scrolled, for coming back to them from a list where they were left.
	 * Written as they scroll, never emitted: nothing redraws for it.
	 */
	listsOffset = 0

	constructor() {
		super()
		this.follow(CollectionStore)
		this.follow(PhotoListsStore)
	}

	// A getter, not a field: a field is evaluated once when the model is made and would keep the
	// language that was active back then.
	get segmentOptions(): SegmentedControlOption[] {
		return [
			{ label: t('collection.favorites'), value: 'favorites' },
			{ label: t('collection.lists'), value: 'lists' },
			{ label: t('collection.recent'), value: 'viewed' }
		]
	}

	/** The list open in the lists tab while it is picked; none once that list is deleted. */
	get shownList(): PhotoList | undefined {
		if (this.tab !== 'lists' || this.openListId === null) return undefined
		return PhotoListsStore.get(this.openListId)
	}

	/** The photos shown: the favourites, the open list's or the history; none over the lists. */
	get items(): CollectionItem[] {
		if (this.tab === 'viewed') return CollectionStore.history
		if (this.tab === 'favorites') return CollectionStore.favorites
		return this.shownList?.items ?? []
	}

	/** The photo menu's way out of what the tab shows. */
	get removeText(): string {
		if (this.tab === 'viewed') return t('collection.removeFromHistory')
		if (this.tab === 'favorites') return t('collection.removeFromFavorites')
		return t('collection.removeFromList')
	}

	setTab = (tab: CollectionTab) => {
		this.tab = tab
		// The field goes with the row: a name half typed is dropped.
		this.renamingList = false
		this.emit()
	}

	openList = (id: string) => {
		this.openListId = id
		this.emit()
	}

	/** Back to the lists; false when none is open, for Android's back to go on. */
	closeList = (): boolean => {
		if (!this.shownList) return false
		this.openListId = null
		this.renamingList = false
		this.emit()
		return true
	}

	startRename = () => {
		if (!this.shownList) return
		this.renamingList = true
		this.emit()
	}

	/**
	 * The name typed in place, once the field is done with (Done, or a tap elsewhere): both come in
	 * for one edit, so the second does nothing. An empty name keeps the old one.
	 */
	finishRename = (name: string) => {
		if (!this.renamingList) return
		this.renamingList = false
		const list = this.shownList
		if (list) PhotoListsStore.rename(list.id, name)
		this.emit()
	}

	showDialog = (dialog: CollectionDialogState) => {
		this.dialog = dialog
		this.emit()
	}

	photoMenu = (item: CollectionItem) => this.showDialog({ kind: 'photo', item })
	askDeleteList = (id: string) => this.showDialog({ kind: 'deleteList', id })
	newList = () => this.showDialog({ kind: 'newList' })

	/** Also as the width starts to change, so the dialog never shows in the other width's form. */
	closeDialog = () => {
		if (this.dialog === null) return
		this.dialog = null
		this.emit()
	}

	/** Takes the photo out of what the tab shows now. A pane showing it stays open. */
	removePhoto = (cid: string) => {
		if (this.tab === 'viewed') CollectionStore.removeFromHistory(cid)
		else if (this.tab === 'favorites') CollectionStore.removeFromFavorites(cid)
		else if (this.shownList) PhotoListsStore.removeItem(this.shownList.id, cid)
	}

	deleteList = (id: string) => {
		// Before the store emits, so the tab hears the list closed along with it.
		if (this.openListId === id) this.openListId = null
		PhotoListsStore.remove(id)
	}

	/** A new list, which shows at the top of the lists. */
	createList = (name: string) => {
		PhotoListsStore.create(name)
	}
}

/** The collection screen's model, for the screen's life: a width change keeps the tab picked. */
export const useCollectionModel = () => useState(() => new CollectionModel())[0]
