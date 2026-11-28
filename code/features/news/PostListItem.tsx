import { FC, memo, useMemo } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useTheme } from 'expo-router'
import StandardAvatar from '../../assets/avatar.png'
import { Spacer } from '../../core/components/ui/Spacer'
import { decodeEntities } from '../../core/components/ui/htmlTree'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import type { NewsUser } from '../../core/types/apiNews'
import { formatDate } from '../../core/utils/getTime'

type PostCardProps = {
	onPress: () => void
	title: string
	notice: string
	pdate: string
	ccount: number
	user: NewsUser
}

type WidePostCardProps = PostCardProps & {
	/** The post shows in the pane beside the list. */
	isSelected?: boolean
}

export type PostListItemProps =
	| ({ wide: false } & PostCardProps)
	| ({ wide: true } & WidePostCardProps)

// Entities are decoded once the tags are gone, the way the post itself shows them: a "—" or a
// "&" written as `&mdash;` or `&amp;` is part of the sentence, not a gap in it.
const stripHtml = (html: string) =>
	decodeEntities(html.replace(/<[^>]*>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim()

/**
 * A post's card in the news feed: the author, the title, the start of the text under a "show more"
 * fade, the date and the comment count.
 * - Narrow: the author's name on as many lines as it takes, 8 above the text.
 * - Wide: the card of the post in the pane lights up; the name on one line, 4 above the text, and
 *   the comment count goes under the date in a narrow column.
 * Two cards rather than one with options: the narrow and the wide feed each have their own.
 */
export const PostListItem: FC<PostListItemProps> = props =>
	props.wide ? <WideCard {...props} /> : <NarrowCard {...props} />

const NarrowCard: FC<PostCardProps> = memo(
	({ title, notice, pdate, ccount, user, onPress }: PostCardProps) => {
		// The date and the labels are in the app's language.
		useStore(LocaleStore)
		const { colors } = useTheme()
		const avatarUri = user.avatar ? `https://pastvu.com/_a/h/${user.avatar}` : null
		const formattedDate = formatDate(pdate)

		return (
			<TouchableOpacity
				style={[s.mainContainer, { backgroundColor: colors.baseFifth }]}
				onPress={onPress}>
				<View style={narrow.infoContainer}>
					<View style={s.headerContainer}>
						<Image
							source={avatarUri ? { uri: avatarUri } : StandardAvatar}
							style={s.avatar}
							cachePolicy="disk"
						/>
						<Spacer width={8} />
						<Text style={[narrow.userNameText, { color: colors.textFirst }]}>
							{user.disp || user.login}
						</Text>
					</View>
					<Spacer height={8} />
					<Text numberOfLines={1} style={[s.titleText, { color: colors.textFirst }]}>
						{title}
					</Text>
					{notice ? (
						<>
							<Spacer height={8} />
							<View style={s.noticeContainer}>
								<Text
									style={{
										color: colors.textSecond,
										fontWeight: '500',
										fontSize: 13,
										lineHeight: 20
									}}
									numberOfLines={3}>
									{stripHtml(notice)}
								</Text>
								<LinearGradient
									colors={[colors.baseFifth + '99', colors.baseFifth]}
									start={{ x: 0, y: 0.5 }}
									end={{ x: 0.5, y: 0.5 }}
									style={s.showMoreGradient}>
									<Text
										style={[
											s.showMoreText,
											{
												color: colors.textSecond,
												backgroundColor: colors.baseFifth
											}
										]}>
										{t('common.showMore')}
									</Text>
								</LinearGradient>
							</View>
						</>
					) : null}
					<Spacer height={8} />
					<View style={narrow.footerContainer}>
						<Text style={[s.dateText, { color: colors.textThird }]}>{formattedDate}</Text>
						{ccount > 0 && (
							<Text style={[s.commentsText, { color: colors.textThird }]}>
								{t('photo.commentsCount', { count: ccount })}
							</Text>
						)}
					</View>
				</View>
			</TouchableOpacity>
		)
	}
)

const WideCard: FC<WidePostCardProps> = memo(
	({ title, notice, pdate, ccount, user, onPress, isSelected }) => {
		useStore(LocaleStore)
		const { colors, names } = useTheme()
		// The light grey is too faint on the selected row's dark grey.
		const metaColor =
			isSelected && names.themeName === 'dark' ? colors.textSecond : colors.textThird
		const avatarUri = user.avatar ? `https://pastvu.com/_a/h/${user.avatar}` : null
		const formattedDate = formatDate(pdate)
		const backgroundColor = useMemo(
			() => (isSelected ? colors.baseThird : colors.baseFifth),
			[isSelected, colors]
		)
		const gradientBg = isSelected ? colors.baseThird : colors.baseFifth

		return (
			<TouchableOpacity style={[s.mainContainer, { backgroundColor }]} onPress={onPress}>
				<View style={s.headerContainer}>
					<Image
						source={avatarUri ? { uri: avatarUri } : StandardAvatar}
						style={s.avatar}
						cachePolicy="disk"
					/>
					<Spacer width={8} />
					<Text numberOfLines={1} style={[wide.userNameText, { color: colors.textFirst }]}>
						{user.disp || user.login}
					</Text>
				</View>
				<Spacer height={8} />
				<Text numberOfLines={1} style={[s.titleText, { color: colors.textFirst }]}>
					{title}
				</Text>
				{notice ? (
					<>
						<Spacer height={4} />
						<View style={s.noticeContainer} pointerEvents="none">
							<Text
								style={{
									color: colors.textSecond,
									fontWeight: '500',
									fontSize: 13,
									lineHeight: 20
								}}
								numberOfLines={3}>
								{stripHtml(notice)}
							</Text>
							<LinearGradient
								colors={[gradientBg + '99', gradientBg]}
								start={{ x: 0, y: 0.5 }}
								end={{ x: 0.5, y: 0.5 }}
								style={s.showMoreGradient}>
								<Text
									style={[
										s.showMoreText,
										{
											color: colors.textSecond,
											backgroundColor: gradientBg
										}
									]}>
									{t('common.showMore')}
								</Text>
							</LinearGradient>
						</View>
					</>
				) : null}
				<Spacer height={8} />
				<View style={wide.footerContainer}>
					<Text style={[s.dateText, { color: metaColor }]}>{formattedDate}</Text>
					{ccount > 0 && (
						<Text style={[s.commentsText, { color: metaColor }]}>
							{t('photo.commentsCount', { count: ccount })}
						</Text>
					)}
				</View>
			</TouchableOpacity>
		)
	}
)

const s = StyleSheet.create({
	mainContainer: {
		padding: 16,
		borderRadius: 16
	},
	headerContainer: {
		flexDirection: 'row',
		alignItems: 'center'
	},
	avatar: {
		width: 32,
		height: 32,
		borderRadius: 99
	},
	titleText: {
		fontSize: 15,
		lineHeight: 22,
		fontWeight: '800'
	},
	noticeContainer: {},
	showMoreGradient: {
		position: 'absolute',
		bottom: 0,
		right: 0,
		flexDirection: 'row',
		alignItems: 'flex-end',
		paddingLeft: 40
	},
	showMoreText: {
		fontWeight: '800',
		fontSize: 13,
		lineHeight: 20
	},
	dateText: {
		fontSize: 12,
		fontWeight: '500'
	},
	commentsText: {
		fontSize: 12,
		fontWeight: '500'
	}
})

const narrow = StyleSheet.create({
	infoContainer: {
		flex: 1
	},
	userNameText: {
		fontSize: 13,
		lineHeight: 20,
		fontWeight: '800'
	},
	footerContainer: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center'
	}
})

const wide = StyleSheet.create({
	userNameText: {
		flexShrink: 1,
		fontSize: 13,
		lineHeight: 20,
		fontWeight: '800'
	},
	// In a narrow column (an unfolded iPhone in portrait) the comment count goes under the date
	// rather than past the card's edge.
	footerContainer: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		justifyContent: 'space-between',
		alignItems: 'center',
		columnGap: 8
	}
})
