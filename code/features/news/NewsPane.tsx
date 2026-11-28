import { FC, memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from 'expo-router'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import type { NewsPostModel } from './newsPostModel'
import { NewsPostView } from './NewsPostView'

type NewsPaneProps = {
	model: NewsPostModel
	onLinkPress: (href: string) => void
	onOpenProfile: (login: string) => void
}

/**
 * The news post's pane beside the feed in a wide window, out to the window's right edge, or a
 * prompt to pick a post, on the photos tab too. Subscribes to the model: the post and its comments
 * come from it.
 */
export const NewsPane: FC<NewsPaneProps> = memo(({ model, onLinkPress, onOpenProfile }) => {
	useStore(model)
	useStore(LocaleStore)
	const { colors } = useTheme()
	const { post, comments, users } = model

	if (!post) {
		return (
			<View style={s.container}>
				<Spacer height={18} />
				<View style={s.emptyContainer}>
					<Text style={[s.emptyText, { color: colors.textThird }]}>{t('news.selectPost')}</Text>
				</View>
			</View>
		)
	}

	// Keyed by the post: another post is a new list, read from its top, not from where the last one
	// was left.
	return (
		<NewsPostView
			key={post.cid}
			wide
			post={post}
			comments={comments}
			users={users}
			onLinkPress={onLinkPress}
			onOpenProfile={onOpenProfile}
		/>
	)
})

const s = StyleSheet.create({
	// The rest of the row beside the list, out to the window's right edge.
	container: {
		flex: 1
	},
	emptyContainer: {
		flex: 1,
		justifyContent: 'center',
		alignItems: 'center'
	},
	emptyText: {
		fontSize: 15,
		fontWeight: '500'
	}
})
