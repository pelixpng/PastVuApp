import { FC, memo, useCallback, useMemo } from 'react'
import { FlatList, Pressable, StyleSheet, Text, TextStyle, View } from 'react-native'
import { Image } from 'expo-image'
import { useTheme } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import StandardAvatar from '../../assets/avatar.png'
import { Comment } from '../../core/components/comment/Comment'
import { Container } from '../../core/components/ui/Container'
import { HtmlText } from '../../core/components/ui/HtmlText'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import type { NewsItems } from '../../core/types/apiNews'
import type { IComment, Users } from '../../core/types/apiPhotoComment'
import { formatDate } from '../../core/utils/getTime'
// The same padding as a photo's pane in this place, so the two line up as the pane switches.
import { PANE_PADDING } from '../photo/PhotoPane'
import { useLayout } from '../shell/layout'

const Separator = () => <Spacer height={12} />
const keyExtractor = (item: IComment) => item.cid

type PostHeaderProps = {
	post: NewsItems
	wide: boolean
	/** The widest the post's images may be; the window's width without it. */
	contentWidth?: number
	onLinkPress: (href: string) => void
	onOpenProfile: (login: string) => void
}

/**
 * The post above its comments: author, date, title, text and the comment count. Its own component,
 * handed to the list as an element, so the list updates it in place: an inline component would be
 * a new type on every render, and the list would mount it again and parse the post's HTML anew,
 * as on each step of a turn or a window resize.
 * - Narrow: 18 above it, inside the list, and 12 around the title.
 * - Wide: 4 above it under the pane's 18, and 16 around the title.
 */
const PostHeader = memo(function PostHeader({
	post,
	wide,
	contentWidth,
	onLinkPress,
	onOpenProfile
}: PostHeaderProps) {
	// The date and the comments' heading are in the app's language. The narrow screen follows it,
	// as if drawn anew whole on a change; the wide pane's header keeps the language it was drawn in
	// until another post, so it does not listen.
	useStore(LocaleStore, store => (wide ? null : store.locale))
	const { colors } = useTheme()
	const html = `<p>${post.txt || ''}</p>`
	// Memoised, as the post's HTML is: HtmlText then draws the post again only when they change.
	const baseStyle = useMemo<TextStyle>(
		() => ({ fontSize: 13, lineHeight: 20, color: colors.textSecond }),
		[colors.textSecond]
	)
	const tagsStyles = useMemo<Record<string, TextStyle>>(
		() => ({ a: { color: colors.basePrimary, textDecorationLine: 'underline' } }),
		[colors.basePrimary]
	)
	const avatarUri = post.user?.avatar ? `https://pastvu.com/_a/h/${post.user.avatar}` : null
	const formattedDate = post.pdate ? formatDate(post.pdate) : ''
	const gap = wide ? 16 : 12
	return (
		<View style={wide ? s.wideHeader : s.narrowHeader}>
			<Pressable
				style={s.userRow}
				disabled={!post.user?.login}
				onPress={() => {
					if (!post.user?.login) return
					onOpenProfile(post.user.login)
				}}
				accessibilityRole="link">
				<Image
					source={avatarUri ? { uri: avatarUri } : StandardAvatar}
					style={s.avatar}
					cachePolicy="disk"
				/>
				<Spacer width={8} />
				<View>
					<Text style={[s.userName, { color: colors.textFirst }]}>
						{post.user?.disp || post.user?.login}
					</Text>
					<Text style={[s.date, { color: colors.textThird }]}>{formattedDate}</Text>
				</View>
			</Pressable>
			<Spacer height={gap} />
			<Text style={[s.title, { color: colors.textFirst }]}>{post.title}</Text>
			<Spacer height={gap} />
			<HtmlText
				html={html}
				contentWidth={contentWidth}
				baseStyle={baseStyle}
				tagsStyles={tagsStyles}
				onLinkPress={onLinkPress}
			/>
			<Spacer height={24} />
			<View style={s.commentsHeader}>
				<Text style={[s.commentsTitle, { color: colors.textFirst }]}>{t('photo.comments')} </Text>
				<Text style={[s.commentsCount, { color: colors.textThird }]}>{post.ccount || 0}</Text>
			</View>
			<Spacer height={12} />
		</View>
	)
})

type NewsPostViewProps = {
	wide: boolean
	post: NewsItems
	comments: IComment[]
	users: Users | null
	onLinkPress: (href: string) => void
	onOpenProfile: (login: string) => void
}

/**
 * A news post with its comments under it.
 * - Narrow (the post screen, NewsPostScreen): the screen's background edge to edge, 16 in from
 *   each side; pictures in the post fit the window, not the column, so wide ones reach out over
 *   the list's padding; replies 88% wide.
 * - Wide (the news pane, NewsPane): 18 above the list, outside it, the pane's padding at the sides;
 *   pictures fit the text column inside it; replies 94% wide.
 */
export const NewsPostView: FC<NewsPostViewProps> = ({
	wide,
	post,
	comments,
	users,
	onLinkPress,
	onOpenProfile
}) => {
	const { bottom } = useSafeAreaInsets()
	// The pane is what the list leaves of the window, as wide as a photo's (see PhotoPane): the
	// post's images are fitted to the text column inside its padding.
	const { panelWidth } = useLayout()
	const contentWidth = wide ? panelWidth - 2 * PANE_PADDING : undefined
	const replyWidth = wide ? '94%' : '88%'
	const renderItem = useCallback(
		({ item }: { item: IComment }) => (
			<Comment comment={item} users={users} onLinkPress={onLinkPress} replyWidth={replyWidth} />
		),
		[users, onLinkPress, replyWidth]
	)
	const list = (
		<FlatList
			// The screen runs edge to edge, so the last comments ended up under the system navigation
			// buttons with no way to scroll past them.
			contentContainerStyle={{ paddingBottom: bottom + 16 }}
			showsVerticalScrollIndicator={false}
			data={comments}
			renderItem={renderItem}
			keyExtractor={keyExtractor}
			ListHeaderComponent={
				<PostHeader
					post={post}
					wide={wide}
					contentWidth={contentWidth}
					onLinkPress={onLinkPress}
					onOpenProfile={onOpenProfile}
				/>
			}
			ItemSeparatorComponent={Separator}
			style={wide ? s.paneList : s.screenList}
		/>
	)
	if (!wide) return <Container>{list}</Container>
	return (
		<View style={s.pane}>
			<Spacer height={18} />
			{list}
		</View>
	)
}

const s = StyleSheet.create({
	screenList: {
		paddingHorizontal: 16
	},
	// The pane beside the list, out to the window's right edge.
	pane: {
		flex: 1
	},
	paneList: {
		paddingHorizontal: PANE_PADDING
	},
	narrowHeader: {
		paddingTop: 18
	},
	wideHeader: {
		paddingTop: 4
	},
	userRow: {
		flexDirection: 'row',
		alignItems: 'center'
	},
	avatar: {
		width: 40,
		height: 40,
		borderRadius: 99
	},
	userName: {
		fontSize: 13,
		lineHeight: 20,
		fontWeight: '800'
	},
	date: {
		fontSize: 13,
		lineHeight: 20,
		fontWeight: '500'
	},
	title: {
		fontSize: 20,
		fontWeight: '800',
		lineHeight: 24
	},
	commentsHeader: {
		flexDirection: 'row'
	},
	commentsTitle: {
		fontSize: 17,
		fontWeight: '800'
	},
	commentsCount: {
		fontSize: 17,
		fontWeight: '800'
	}
})
