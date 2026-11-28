import ApiService from '../api/apiService'
import { loadNews, savedNews } from '../services/news'
import type { CollectionItem } from '../services/photoPost'
import type { NewsItems } from '../types/apiNews'
import { getRegionPath } from '../utils/getRegionPath'
import { Store } from './Store'

/**
 * The news tab's two lists: the feed of posts and the photos recently added. One for the app's run,
 * loaded once (start), so the tab's screen, which outlives a fold, does not load them again as the
 * width changes; links into news look posts up through findNews (core/services/news), which shares
 * the feed's download.
 */
class NewsFeedStore extends Store {
	/**
	 * Read on first use rather than when the module loads: the feed kept on the device is 160 KB,
	 * and the first to read it is the news tab's screen as it mounts.
	 */
	private feed: NewsItems[] | undefined
	newsLoading = true
	newsError = false
	/** The photos tab's rows, each with its year and region in the description. */
	photos: CollectionItem[] = []
	photosLoading = true
	photosError = false
	private started = false

	/**
	 * The feed kept from the last visit shows at once; the fresh one replaces it, whole. A
	 * reference: the feed is replaced, never edited, so its 154 posts need no copying.
	 */
	get news(): NewsItems[] {
		if (!this.feed) this.feed = savedNews() ?? []
		return this.feed
	}

	/** Loads both lists, whichever tab shows; once for the app's run, as the tab is opened. */
	start = () => {
		if (this.started) return
		this.started = true
		Promise.allSettled([this.loadNews(), this.loadPhotos()])
	}

	loadNews = async () => {
		// The spinner only stands in for an empty list: news kept from the last visit stay shown.
		this.newsLoading = this.news.length === 0
		this.newsError = false
		this.emit()
		try {
			this.feed = await loadNews(true)
		} catch (error) {
			if (__DEV__) console.log('❌ Error loading news:', error)
			this.newsError = true
		} finally {
			this.newsLoading = false
			this.emit()
		}
	}

	loadPhotos = async () => {
		this.photosLoading = true
		this.photosError = false
		this.emit()
		try {
			// The photos bring the names of their regions.
			const { photos, rhash } = await ApiService.getRecentPhotos()
			this.photos = photos.map(photo => ({
				title: photo.title,
				description: [photo.year, getRegionPath(photo.rs, rhash)].filter(Boolean).join(', '),
				cid: photo.cid.toString(),
				file: photo.file
			}))
		} catch (error) {
			if (__DEV__) console.log('❌ Error loading photos:', error)
			this.photosError = true
		} finally {
			this.photosLoading = false
			this.emit()
		}
	}

	/**
	 * A post of the feed in hand, at once. Only the wide window's news pane looks its links up here,
	 * as it always has; the other screens ask findNews, which may download a fresher feed.
	 */
	find = (cid: number): NewsItems | undefined => this.news.find(post => post.cid === cid)
}

export default new NewsFeedStore()
