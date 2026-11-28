import { useState } from 'react'
import type {
	SegmentedControlOption
} from '../../core/components/ui/segmentedControl/SegmentedControl'
import { t } from '../../core/i18n'
import NewsFeedStore from '../../core/store/NewsFeed.store'
import { Store } from '../../core/store/Store'
import type { NewsItems } from '../../core/types/apiNews'

export type NewsTab = 'posts' | 'photos'

/**
 * The news tab's own state, the same in either width: the tab picked, and in a wide window the
 * card lit up and the posts the pane's back arrow returns to. The lists are NewsFeedStore's, which
 * the model follows, so its subscribers hear them load. What the pane shows is `selection`'s.
 */
export class NewsModel extends Store {
	tab: NewsTab = 'posts'
	/**
	 * The card lit up in a wide window: the post last opened from the list. It stays on that post
	 * while a link opens another one or a photo covers it.
	 */
	listPostId: string | null = null
	/** The posts a link in the pane left behind, the last one last, for its back arrow. */
	postTrail: NewsItems[] = []

	constructor() {
		super()
		this.follow(NewsFeedStore)
	}

	// A getter, not a field: a field is evaluated once when the model is made and would keep the
	// language that was active back then.
	get segmentOptions(): SegmentedControlOption[] {
		return [
			{ label: t('news.posts'), value: 'posts' },
			{ label: t('news.photos'), value: 'photos' }
		]
	}

	get canGoBack() {
		return this.postTrail.length > 0
	}

	setTab = (tab: NewsTab) => {
		this.tab = tab
		this.emit()
	}

	/** Loads the tab shown again, after it failed. */
	retry = async () => {
		if (this.tab === 'posts') await NewsFeedStore.loadNews()
		else await NewsFeedStore.loadPhotos()
	}

	/** A card tapped in a wide window: it lights up, and the way back starts over. */
	openFromList = (post: NewsItems) => {
		this.listPostId = post._id
		this.postTrail = []
		this.emit()
	}

	/**
	 * The post a link in the pane is leaving, for the back arrow. None when the pane showed no post
	 * (a photo from the photos tab): back would have led to an empty pane.
	 */
	pushTrail = (current: NewsItems | null) => {
		if (!current) return
		this.postTrail = [...this.postTrail, current]
		this.emit()
	}

	/** Takes the last post off the way back and gives it, for the caller to show; null at the end. */
	backToPost = (): NewsItems | null => {
		const previous = this.postTrail[this.postTrail.length - 1]
		if (!previous) return null
		this.postTrail = this.postTrail.slice(0, -1)
		this.emit()
		return previous
	}

	/**
	 * Forgets the highlight and the way back, as the width starts to change: they belong to the form
	 * they were made in, and a pane filled afresh after the next unfold must not light up an old
	 * card or lead back to an older post.
	 */
	resetPane = () => {
		if (this.listPostId === null && this.postTrail.length === 0) return
		this.listPostId = null
		this.postTrail = []
		this.emit()
	}
}

/** The news screen's model, for the screen's life: a width change keeps the tab picked. */
export const useNewsModel = () => useState(() => new NewsModel())[0]
