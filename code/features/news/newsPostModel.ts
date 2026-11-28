import { useLayoutEffect, useState } from 'react'
import { Share } from 'react-native'
import ApiService from '../../core/api/apiService'
import { Store } from '../../core/store/Store'
import type { NewsItems } from '../../core/types/apiNews'
import type { IComment, Users } from '../../core/types/apiPhotoComment'

export type NewsPostOptions = {
	/** When the comments fail to load; without it they stay empty, with no word of it. */
	onCommentsError?: () => void
}

/**
 * One news post with its comments, wherever it shows: the narrow window's post screen and the wide
 * window's news and profile panes. The screen keeps which post that is, and where its
 * links lead.
 */
export class NewsPostModel extends Store {
	// Server data is replaced whole, never edited in place.
	post: NewsItems | null
	comments: IComment[] = []
	users: Users | null = null

	private readonly onCommentsError?: () => void

	/** `post` shows from the first render on; its comments load once it is opened. */
	constructor(post: NewsItems | null, options?: NewsPostOptions) {
		super()
		this.post = post
		this.onCommentsError = options?.onCommentsError
	}

	/**
	 * Shows the post and loads its comments, every time, the same post included: whether to call it
	 * is the owner's (a card tapped again loads them again).
	 */
	open = (post: NewsItems | null) => {
		this.post = post
		this.comments = []
		this.users = null
		this.emit()
		if (post) this.loadComments(post)
	}

	private async loadComments(post: NewsItems) {
		try {
			const { users, comments } = await ApiService.getNewsComments(post.cid)
			// Another post may have been opened while this request was in flight. Without this the
			// slower, older response would put its comments under the newer post.
			if (this.post !== post) return
			this.users = users
			this.comments = comments
			this.emit()
		} catch (error) {
			if (__DEV__) console.log('Error loading news comments:', error)
			// Reported even when another post shows by now, unlike the comments above, which are dropped.
			this.onCommentsError?.()
		}
	}

	/**
	 * The post's title and link, to share. Nothing without a post: the button is in the header from
	 * the start, and the post may have gone by the time it is pressed.
	 */
	share = () => {
		const post = this.post
		if (!post) return
		Share.share({ message: `${post.title}: https://pastvu.com/news/${post.cid}` })
	}

	/** The owner is gone: a response still on its way finds another post and is dropped. */
	dispose = () => {
		this.post = null
	}
}

/**
 * A news post model owned by the calling component, opened on `post`; a new `nonce` opens it
 * again (and reloads its comments). The post shows from the first render, so a screen opened with
 * it never draws without it. Opened in a layout effect rather than a passive one, so a post that
 * takes the place of another (or of a photo, in a pane) is drawn without the previous one's
 * comments in the frame it appears. Does not subscribe the caller: read the model with
 * useStore, whole or by selectors.
 */
export function useNewsPost(
	post: NewsItems | null,
	opts?: NewsPostOptions & { nonce?: unknown }
): NewsPostModel {
	const [model] = useState(() => new NewsPostModel(post, opts))
	const nonce = opts?.nonce
	useLayoutEffect(() => {
		model.open(post)
	}, [model, post, nonce])
	useLayoutEffect(() => () => model.dispose(), [model])
	return model
}
