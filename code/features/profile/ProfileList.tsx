import { FC, memo, useCallback } from 'react'
import { FlatList, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Comment } from '../../core/components/comment/Comment'
import { PhotoRow } from '../../core/components/photo/PhotoRow'
import {
	ProfileListFooter,
	ProfileStatus,
	ProfileSummary
} from '../../core/components/profile/ProfileView'
import {
	ReplyThread,
	THREAD_WIDTH,
	THREAD_X,
	useThreadColor
} from '../../core/components/profile/ReplyThread'
import { FilterChips } from '../../core/components/ui/FilterChips'
import { SegmentedControl } from '../../core/components/ui/segmentedControl/SegmentedControl'
import { Spacer } from '../../core/components/ui/Spacer'
import { useTabsAnchor } from '../../core/hooks/useTabsAnchor'
import { t } from '../../core/i18n'
import type { CommentTarget, ProfileRow, ProfileTab } from '../../core/services/userProfile'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import type { ProfileModel } from './profileModel'

const keyExtractor = (row: ProfileRow) => row.key
/** The content's top padding, where the list header starts. */
const CONTENT_TOP = 16

type ProfileListProps = {
	model: ProfileModel
	wide: boolean
	/** Wide: the photo in the pane, whose rows light up. */
	selectedPhotoCid: string | null
	/** Wide: the news post in the pane, or asked for, whose row lights up. */
	selectedNewsCid: string | null
	onRow: (row: ProfileRow) => void
	onLinkPress: (href: string) => void
}

/**
 * The profile and its two lists, the user's photos and comments: the whole screen in a narrow
 * window, the left column in a wide one (see SplitView), the margins inside it its own. A spinner
 * or why the profile could not be shown until it is in.
 * - Narrow: rows flush with the 16 pt padding (`plain`), 16 apart, groups of comments 24 apart, the
 *   thread line's start in the flow under a row; 16 under the filter; sharing in the header.
 * - Wide: rows in cards 16 in from each side of the column, with no gap between them (`card`), the
 *   row of the photo or post in the pane lit up; the thread line's start laid over the card; 8
 *   under the filter; sharing beside the name, as the header holds the pane's buttons.
 * One list in both, only its props told apart, so a width change keeps its scroll position.
 */
export const ProfileList: FC<ProfileListProps> = memo(
	({ model, wide, selectedPhotoCid, selectedNewsCid, onRow, onLinkPress }) => {
		useStore(model)
		useStore(LocaleStore)
		// The rows come from the lists' items; their loading state goes to the footer, which follows
		// the list by itself.
		useStore(model.photos, list => list.items)
		useStore(model.photoComments, list => list.items)
		useStore(model.newsComments, list => list.items)
		const { bottom } = useSafeAreaInsets()
		const threadColor = useThreadColor()
		// Switching photos and comments must not throw a scrolled page back up to the header.
		const tabs = useTabsAnchor<ProfileRow>(CONTENT_TOP)

		const renderItem = useCallback(
			({ item, index }: { item: ProfileRow; index: number }) => {
				if (item.kind === 'comment') {
					return (
						// The whole comment opens what it was left on; links in the text open on their own.
						<Pressable
							onPress={() => onRow(item)}
							style={({ pressed }) =>
								wide ? [s.wideReplyRow, pressed && s.pressed] : pressed && s.pressed
							}>
							<ReplyThread last={item.lastInGroup} />
							<Comment
								comment={item.comment}
								users={model.commentUsers}
								onLinkPress={onLinkPress}
								style={s.reply}
								authorPressable={false}
							/>
						</Pressable>
					)
				}
				const commentsTab = model.tab === 'comments'
				if (wide) {
					const selected =
						item.kind === 'photo' ? selectedPhotoCid === item.cid : selectedNewsCid === item.cid
					return (
						<View>
							<PhotoRow
								variant="card"
								title={item.title}
								description={item.description}
								file={item.kind === 'photo' ? item.file : ''}
								icon={item.kind === 'news' ? 'article' : undefined}
								isSelected={selected}
								onPress={() => onRow(item)}
							/>
							{/* The start of the line that leads down to the comments under it. */}
							{commentsTab && <View style={[s.wideStem, { backgroundColor: threadColor }]} />}
						</View>
					)
				}
				return (
					<View style={index > 0 && (commentsTab ? s.groupGap : s.photoGap)}>
						<PhotoRow
							variant="plain"
							title={item.title}
							description={item.description}
							file={item.kind === 'photo' ? item.file : ''}
							icon={item.kind === 'news' ? 'article' : undefined}
							quietImageErrors
							onPress={() => onRow(item)}
						/>
						{/* The start of the line that leads down to the comments under it. */}
						{commentsTab && <View style={[s.narrowStem, { backgroundColor: threadColor }]} />}
					</View>
				)
			},
			[model, wide, selectedPhotoCid, selectedNewsCid, onRow, onLinkPress, threadColor]
		)

		const { state } = model
		if (state.status !== 'ready') return <ProfileStatus state={state} onRetry={model.load} />

		const photosTab = model.tab === 'photos'

		return (
			<FlatList
				ref={tabs.listRef}
				style={wide ? s.wideList : undefined}
				onLayout={tabs.onListLayout}
				onScroll={tabs.onScroll}
				scrollEventThrottle={16}
				data={model.rows}
				// Rows read the tab and, wide, the selection inside renderItem, which the list does not
				// track.
				extraData={
					wide
						? `${model.tab}:${model.commentTarget}:${selectedPhotoCid}:${selectedNewsCid}`
						: `${model.tab}:${model.commentTarget}`
				}
				keyExtractor={keyExtractor}
				renderItem={renderItem}
				ListHeaderComponent={
					<View>
						<ProfileSummary profile={state.profile} onShare={wide ? model.share : undefined} />
						<Spacer height={24} />
						<View onLayout={tabs.onTabsLayout}>
							<SegmentedControl
								options={model.tabs}
								selectedValue={model.tab}
								onChange={value => {
									tabs.keepTabsInPlace()
									model.setTab(value as ProfileTab)
								}}
							/>
						</View>
						{!photosTab && (
							<>
								<Spacer height={12} />
								<FilterChips
									options={model.commentFilters}
									selectedValue={model.commentTarget}
									onChange={value => {
										tabs.keepTabsInPlace()
										model.setCommentTarget(value as CommentTarget)
									}}
								/>
							</>
						)}
						{/* Wide, 8: a card row keeps 8 of its own above its content. */}
						<Spacer height={wide ? 8 : 16} />
					</View>
				}
				ListFooterComponent={
					<ProfileListFooter
						list={model.activeList}
						emptyText={photosTab ? t('news.noPhotos') : t('profile.noComments')}
						errorText={photosTab ? t('news.photosError') : t('profile.commentsError')}
					/>
				}
				onEndReached={model.activeList.loadMore}
				onEndReachedThreshold={0.5}
				contentContainerStyle={[
					wide ? s.wideContent : s.narrowContent,
					{ paddingBottom: bottom + 16, minHeight: tabs.contentMinHeight }
				]}
				showsVerticalScrollIndicator={false}
				initialNumToRender={10}
				maxToRenderPerBatch={10}
				windowSize={7}
			/>
		)
	}
)

const s = StyleSheet.create({
	narrowContent: { paddingHorizontal: 16, paddingTop: CONTENT_TOP },
	// The header and the rows' highlight 16 in from each side, the rows' content another 16, as on
	// the collection and news screens.
	wideList: { paddingHorizontal: 16 },
	wideContent: { paddingTop: CONTENT_TOP },
	// The same spacing as between items in the collection.
	photoGap: { marginTop: 16 },
	// A comment already ends with 12 of margin; this makes 24 between one group and the next.
	groupGap: { marginTop: 12 },
	// From the bottom of the thumbnail to the first comment, centred under the thumbnail.
	narrowStem: { marginLeft: THREAD_X - THREAD_WIDTH / 2, width: THREAD_WIDTH, height: 12 },
	// From the bottom of the thumbnail (8 of row padding plus 80) down to the first comment.
	wideStem: {
		position: 'absolute',
		left: 16 + THREAD_X - THREAD_WIDTH / 2,
		top: 88,
		bottom: 0,
		width: THREAD_WIDTH
	},
	// A margin, not padding: the thread line inside is positioned from the row's own edge.
	wideReplyRow: { marginHorizontal: 16 },
	pressed: { opacity: 0.6 },
	// Indented like a reply in a discussion, since each comment answers the row above it.
	reply: { width: '80%' }
})
