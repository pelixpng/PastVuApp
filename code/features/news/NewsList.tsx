import { FC, ReactElement, memo, useCallback } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native'
import { useTheme } from 'expo-router'
import { PhotoRow } from '../../core/components/photo/PhotoRow'
import { SegmentedControl } from '../../core/components/ui/segmentedControl/SegmentedControl'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import type { CollectionItem } from '../../core/services/photoPost'
import LocaleStore from '../../core/store/Locale.store'
import NewsFeedStore from '../../core/store/NewsFeed.store'
import { useStore } from '../../core/store/Store'
import type { NewsItems } from '../../core/types/apiNews'
import type { PanePhoto } from '../shell/selection'
import type { NewsModel, NewsTab } from './newsModel'
import { PostListItem } from './PostListItem'

const Separator8 = () => <Spacer height={8} />
const Separator16 = () => <Spacer height={16} />
const ListHeader = () => <Spacer height={16} />
const ListFooter = () => <Spacer height={80} />

const postKeyExtractor = (item: NewsItems) => item._id
const photoKeyExtractor = (item: CollectionItem) => item.cid

type NewsListProps = {
	model: NewsModel
	wide: boolean
	/** The photo in the pane beside the list, whose row lights up; none in a narrow window. */
	selectedPhotoCid: string | null
	onOpenPost: (post: NewsItems) => void
	onOpenPhoto: (photo: PanePhoto) => void
}

/**
 * The news tab's two lists, the feed of posts and the photos recently added, under the tabs that
 * switch them: the whole screen in a narrow window, the left column in a wide one (see SplitView),
 * the margins inside it its own.
 * - Narrow: 16 in from each side of everything, 16 under the tabs outside the list; posts 8 apart,
 *   photos 16 apart (`plain` rows).
 * - Wide: the lists 16 in from each side of the column, 16 over the first row and 80 under the
 *   last inside the list; both 8 apart; the card of the post or the row of the photo the pane shows
 *   lights up (`card` rows).
 * The same views in both, only their styles and props told apart, so a width change keeps each
 * list's scroll position.
 */
export const NewsList: FC<NewsListProps> = memo(
	({ model, wide, selectedPhotoCid, onOpenPost, onOpenPhoto }) => {
		// The model follows the feed: its lists come in through it.
		useStore(model)
		useStore(LocaleStore)
		const { colors } = useTheme()
		const { listPostId } = model

		const renderPost = useCallback(
			({ item }: { item: NewsItems }) => {
				const open = () => onOpenPost(item)
				return wide ? (
					<PostListItem
						wide
						title={item.title}
						notice={item.notice}
						pdate={item.pdate}
						ccount={item.ccount}
						user={item.user}
						isSelected={listPostId === item._id}
						onPress={open}
					/>
				) : (
					<PostListItem
						wide={false}
						title={item.title}
						notice={item.notice}
						pdate={item.pdate}
						ccount={item.ccount}
						user={item.user}
						onPress={open}
					/>
				)
			},
			[wide, listPostId, onOpenPost]
		)

		const renderPhoto = useCallback(
			({ item }: { item: CollectionItem }) => {
				const open = () => onOpenPhoto({ cid: item.cid, title: item.title })
				return wide ? (
					<PhotoRow
						variant="card"
						title={item.title}
						description={item.description}
						file={item.file}
						isSelected={selectedPhotoCid === item.cid}
						onPress={open}
					/>
				) : (
					// A broken thumbnail alerts here, as in a narrow window it always has.
					<PhotoRow
						variant="plain"
						title={item.title}
						description={item.description}
						file={item.file}
						onPress={open}
					/>
				)
			},
			[wide, selectedPhotoCid, onOpenPhoto]
		)

		const status = (loading: boolean, failed: boolean, errorText: string, emptyText: string) =>
			loading ? (
				<View style={s.emptyContainer}>
					<ActivityIndicator size="large" color="gray" />
				</View>
			) : failed ? (
				<View style={s.emptyContainer}>
					<Text style={{ color: colors.text, marginBottom: 12 }}>{errorText}</Text>
					<Text onPress={model.retry} style={s.retryText}>
						{t('common.retry')}
					</Text>
				</View>
			) : (
				<Text style={{ padding: 16, color: colors.text }}>{emptyText}</Text>
			)

		// What tells the two widths apart, beyond the rows.
		const look = (selected: string | null, separator: () => ReactElement) =>
			wide
				? {
						// Rows read the selection inside renderItem, which the list does not track.
						extraData: selected,
						style: s.list,
						contentContainerStyle: s.listContent,
						ListHeaderComponent: ListHeader,
						ListFooterComponent: ListFooter,
						ItemSeparatorComponent: Separator8
					}
				: { ItemSeparatorComponent: separator }

		return (
			<View style={wide ? s.fill : s.narrowRoot}>
				<Spacer height={18} />
				<View style={wide ? s.padding : undefined}>
					<SegmentedControl
						options={model.segmentOptions}
						selectedValue={model.tab}
						onChange={value => model.setTab(value as NewsTab)}
					/>
					{/* Wide, the list's header keeps 16 there instead, inside the list. */}
					{!wide && <Spacer height={16} />}
				</View>
				<View style={s.fill}>
					{model.tab === 'posts' ? (
						<FlatList<NewsItems>
							data={NewsFeedStore.news}
							keyExtractor={postKeyExtractor}
							renderItem={renderPost}
							initialNumToRender={10}
							maxToRenderPerBatch={5}
							windowSize={5}
							showsVerticalScrollIndicator={false}
							ListEmptyComponent={status(
								NewsFeedStore.newsLoading,
								NewsFeedStore.newsError,
								t('news.postsError'),
								t('news.noPosts')
							)}
							{...look(listPostId, Separator8)}
						/>
					) : (
						<FlatList<CollectionItem>
							data={NewsFeedStore.photos}
							keyExtractor={photoKeyExtractor}
							renderItem={renderPhoto}
							initialNumToRender={10}
							maxToRenderPerBatch={5}
							windowSize={5}
							showsVerticalScrollIndicator={false}
							ListEmptyComponent={status(
								NewsFeedStore.photosLoading,
								NewsFeedStore.photosError,
								t('news.photosError'),
								t('news.noPhotos')
							)}
							{...look(selectedPhotoCid, Separator16)}
						/>
					)}
				</View>
			</View>
		)
	}
)

const s = StyleSheet.create({
	fill: { flex: 1 },
	// The narrow window's screen: everything 16 in from each side. Its background is SplitView's.
	narrowRoot: { flex: 1, paddingHorizontal: 16 },
	padding: { paddingHorizontal: 16 },
	// 16 in from each side, in line with the floating tab bar under the list.
	list: { flex: 1, paddingHorizontal: 16 },
	listContent: { paddingBottom: 16 },
	emptyContainer: {
		flex: 1,
		justifyContent: 'center',
		alignItems: 'center',
		paddingVertical: 32
	},
	retryText: {
		color: '#428BF9',
		fontSize: 16,
		fontWeight: '600',
		marginTop: 8
	}
})
