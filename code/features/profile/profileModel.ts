import { useEffect, useState } from 'react'
import type { FilterChip } from '../../core/components/ui/FilterChips'
import type {
	SegmentedControlOption
} from '../../core/components/ui/segmentedControl/SegmentedControl'
import { t } from '../../core/i18n'
import {
	type CommentCounts,
	type CommentTarget,
	PagedList,
	type PagedListState,
	type ProfilePhotoRow,
	type ProfileRow,
	type ProfileState,
	type ProfileTab,
	type UserCommentItem,
	commentAuthor,
	fetchCommentsPage,
	fetchPhotosPage,
	groupComments,
	loadProfileState,
	shareProfileLink
} from '../../core/services/userProfile'
import LocaleStore, { type AppLocale } from '../../core/store/Locale.store'
import { Store } from '../../core/store/Store'
import type { Users } from '../../core/types/apiPhotoComment'
import { formatNumber } from '../../core/utils/formatNumber'

/**
 * A user's profile, the same in either width: the profile itself, the tab and the comment filter
 * picked, and the user's photos and comments page by page. One per login: the route mounts the
 * screen anew for another (key={login}). The screen keeps what its pane shows (selection) and where
 * rows and links lead (open.ts), so the tab, the filter and the pages loaded outlive a fold.
 */
export class ProfileModel extends Store {
	/** From the route the screen belongs to, never the focused one: see app/profile/[login]. */
	readonly login: string
	state: ProfileState = { status: 'loading' }
	tab: ProfileTab = 'photos'
	/** Which comments the comments tab shows: under photos or under news. */
	commentTarget: CommentTarget = 'photo'
	commentCounts: CommentCounts | null = null
	/**
	 * The author of every comment in the tab, for their avatar next to each one. Set with `state`,
	 * once per loaded profile: a new object draws every comment on screen again.
	 */
	commentUsers: Users | null = null
	/**
	 * Wide: the news post a row asked the pane for, lit up while the post is looked up and after.
	 * Dropped as the width changes, as it belongs to the wide form it was lit in; the pane's own post
	 * lights its row up then (see ProfileScreen).
	 */
	paneNewsCid: string | null = null
	readonly photos: PagedList<ProfilePhotoRow>
	readonly photoComments: PagedList<UserCommentItem>
	readonly newsComments: PagedList<UserCommentItem>

	/** Counts the loads, so a slower answer to an earlier one (Retry pressed twice) is dropped. */
	private request = 0
	private alive = true
	/** The comment rows last grouped, and what from (see `rows`). */
	private grouped: {
		items: UserCommentItem[]
		locale: AppLocale
		rows: ProfileRow[]
	} | null = null

	constructor(login: string) {
		super()
		this.login = login
		this.photos = new PagedList<ProfilePhotoRow>(page => fetchPhotosPage(login, page))
		this.photoComments = new PagedList<UserCommentItem>(page =>
			fetchCommentsPage(login, page, 'photo', this.setCommentCounts)
		)
		this.newsComments = new PagedList<UserCommentItem>(page =>
			fetchCommentsPage(login, page, 'news', this.setCommentCounts)
		)
	}

	// Getters, not fields, so the labels follow a language switch.
	get tabs(): SegmentedControlOption[] {
		return [
			{ label: t('news.photos'), value: 'photos' },
			{ label: t('photo.comments'), value: 'comments' }
		]
	}

	/** The comment filter, with the totals once the first page has brought them. */
	get commentFilters(): FilterChip[] {
		const counts = this.commentCounts
		return [
			{
				value: 'photo',
				label: t('profile.commentsOnPhotos'),
				count: counts ? formatNumber(counts.photo) : undefined
			},
			{
				value: 'news',
				label: t('profile.commentsOnNews'),
				count: counts ? formatNumber(counts.news) : undefined
			}
		]
	}

	get commentList(): PagedList<UserCommentItem> {
		return this.commentTarget === 'photo' ? this.photoComments : this.newsComments
	}

	/** The list on screen; a store of its own, which the list's footer follows. */
	get activeList(): PagedListState {
		return this.tab === 'photos' ? this.photos : this.commentList
	}

	/**
	 * Photos as collection rows; comments grouped under the photo or post they were left on. The
	 * grouping is kept until the comments or the language change (a news row says how many comments
	 * it has), so the list gets the same rows on every render until then: new rows would draw every
	 * row on screen again.
	 */
	get rows(): ProfileRow[] {
		if (this.tab === 'photos') return this.photos.items
		const items = this.commentList.items
		const locale = LocaleStore.locale
		const last = this.grouped
		if (last && last.items === items && last.locale === locale) return last.rows
		const rows = groupComments(items, this.login)
		this.grouped = { items, locale, rows }
		return rows
	}

	/** Whether the screen is still there: an answer it asked for may come after it left. */
	get isAlive() {
		return this.alive
	}

	/** The profile; also Retry. The first page of the list shown goes out with it. */
	load = async () => {
		const request = ++this.request
		this.state = { status: 'loading' }
		this.commentUsers = null
		this.emit()
		// The first page needs only the login, so it goes out with the profile rather than after it;
		// the list stays hidden until the profile is in.
		const list = this.tab === 'photos' ? this.photos : this.commentList
		if (list.items.length === 0) list.loadMore()
		const state = await loadProfileState(this.login)
		if (request !== this.request) return
		this.state = state
		this.commentUsers = state.status === 'ready' ? commentAuthor(state.profile) : null
		this.emit()
	}

	/** The profile's page on the site, under the user's name once it is known. */
	share = () => {
		const name = this.state.status === 'ready' ? this.state.profile.disp : undefined
		shareProfileLink(this.login, name)
	}

	setTab = (tab: ProfileTab) => {
		this.tab = tab
		this.emit()
		this.loadFirstPage()
	}

	setCommentTarget = (target: CommentTarget) => {
		this.commentTarget = target
		this.emit()
		this.loadFirstPage()
	}

	setPaneNews = (cid: string | null) => {
		if (this.paneNewsCid === cid) return
		this.paneNewsCid = cid
		this.emit()
	}

	/** The screen is gone: a profile still on its way is dropped. */
	dispose = () => {
		this.alive = false
		this.request++
	}

	/**
	 * Each list loads the first time it is shown. One that failed waits for the Retry in its
	 * footer, rather than going out again on every switch.
	 */
	private loadFirstPage() {
		const list = this.tab === 'photos' ? this.photos : this.commentList
		if (list.items.length === 0 && !list.failed) list.loadMore()
	}

	private setCommentCounts = (counts: CommentCounts) => {
		// Every page brings them; the same totals again would only redraw the list.
		const current = this.commentCounts
		if (current?.photo === counts.photo && current.news === counts.news) return
		this.commentCounts = counts
		this.emit()
	}
}

/**
 * The profile model for `login`, owned by the calling component, which loads it once mounted. The
 * login is read once: the route mounts the screen anew for another. Does not subscribe the caller:
 * read the model with useStore, whole or by selectors.
 */
export function useProfile(login: string): ProfileModel {
	const [model] = useState(() => new ProfileModel(login))
	useEffect(() => {
		model.load()
	}, [model])
	useEffect(() => () => model.dispose(), [model])
	return model
}
