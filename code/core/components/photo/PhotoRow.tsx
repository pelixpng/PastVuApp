import { FC, useMemo, useState } from 'react'
import { Image } from 'expo-image'
import {
	type AccessibilityActionEvent,
	Alert,
	StyleSheet,
	TouchableOpacity,
	View,
	Text
} from 'react-native'
import { useTheme } from 'expo-router'
import { Feather, MaterialIcons } from '../ui/icons'
import { Spacer } from '../ui/Spacer'
import { t } from '../../i18n'

type PhotoRowBase = {
	onPress: () => void
	title: string
	description: string
	file: string
	/** The row's actions, under the "…" button and a long press on the row (the collection's). */
	onMore?: () => void
	/** An icon in place of the thumbnail, for rows with no picture (a news post). */
	icon?: keyof typeof MaterialIcons.glyphMap
}

type PlainRowProps = PhotoRowBase & {
	/** Shows the placeholder alone when the thumbnail fails, without the alert. */
	quietImageErrors?: boolean
}

type CardRowProps = PhotoRowBase & {
	/** The row whose photo or post the pane beside the list shows. */
	isSelected?: boolean
}

/**
 * A row of a list of photos (the collection, the news' photos, a profile's photos and news).
 * - `plain`: the narrow window's, flush with the list's padding; a broken thumbnail alerts unless
 *   `quietImageErrors`.
 * - `card`: the wide window's, padded inside a rounded card that lights up while its photo is open
 *   in the pane beside the list; a broken thumbnail never alerts.
 * Two separate rows rather than one with options: they differ in padding, the thumbnail's fade and
 * background, the gap under the title and the alert, and each keeps its look exactly.
 */
export type PhotoRowProps =
	| ({ variant: 'plain' } & PlainRowProps)
	| ({ variant: 'card' } & CardRowProps)

/**
 * The row's actions for screen readers. The row reads as one element, so the "…" inside it is
 * never focused on its own: the actions are offered on the row, as a custom action.
 */
const moreAction = (onMore?: () => void) =>
	onMore
		? {
				accessibilityActions: [{ name: 'more', label: t('common.more') }],
				onAccessibilityAction: (event: AccessibilityActionEvent) => {
					if (event.nativeEvent.actionName === 'more') onMore()
				}
			}
		: {}

export const PhotoRow: FC<PhotoRowProps> = props =>
	props.variant === 'card' ? <CardRow {...props} /> : <PlainRow {...props} />

const PlainRow: FC<PlainRowProps> = ({
	title,
	description,
	file,
	onPress,
	onMore,
	quietImageErrors,
	icon
}) => {
	const { colors } = useTheme()
	const [imageFailed, setImageFailed] = useState(false)
	return (
		<TouchableOpacity
			style={plainRow.mainContainer}
			onPress={onPress}
			onLongPress={onMore}
			{...moreAction(onMore)}>
			{icon || imageFailed ? (
				// Removed photos keep their title but lose their files.
				<View style={[plainRow.image, plainRow.placeholder, { backgroundColor: colors.baseFifth }]}>
					<MaterialIcons name={icon ?? 'no-photography'} size={28} color={colors.textThird} />
				</View>
			) : (
				// A grey square until the thumbnail arrives and fades in.
				<Image
					source={{ uri: `https://img.pastvu.com/h/${file}` }}
					style={[plainRow.image, { backgroundColor: colors.baseFifth }]}
					transition={200}
					onError={() => {
						setImageFailed(true)
						if (!quietImageErrors) Alert.alert(t('common.error'), t('photo.imageError'))
					}}
					cachePolicy="disk"
				/>
			)}
			<Spacer width={12} />
			<View style={plainRow.infoContainer}>
				<Text numberOfLines={1} style={[plainRow.titleText, { color: colors.textFirst }]}>
					{title}
				</Text>
				<Spacer height={4} />
				<Text numberOfLines={2} style={[plainRow.descriptionText, { color: colors.textThird }]}>
					{description}
				</Text>
			</View>
			{onMore && (
				<TouchableOpacity
					style={plainRow.moreButton}
					onPress={onMore}
					accessibilityRole="button"
					accessibilityLabel={t('common.more')}>
					<Feather name="more-horizontal" size={25} color={colors.textThird} />
				</TouchableOpacity>
			)}
		</TouchableOpacity>
	)
}

const CardRow: FC<CardRowProps> = ({
	title,
	description,
	file,
	onPress,
	isSelected,
	onMore,
	icon
}) => {
	const { colors, names } = useTheme()
	// The light grey is too faint on the selected row's dark grey.
	const descriptionColor =
		isSelected && names.themeName === 'dark' ? colors.textSecond : colors.textThird
	const [imageFailed, setImageFailed] = useState(false)
	const backgroundColor = useMemo(
		() => (isSelected ? colors.baseThird : null),
		[isSelected, colors]
	)
	return (
		<TouchableOpacity
			style={[cardRow.mainContainer, { backgroundColor }]}
			onPress={onPress}
			onLongPress={onMore}
			{...moreAction(onMore)}>
			{icon || imageFailed ? (
				// Removed photos keep their title but lose their files.
				<View style={[cardRow.image, cardRow.placeholder, { backgroundColor: colors.baseFifth }]}>
					<MaterialIcons name={icon ?? 'no-photography'} size={28} color={colors.textThird} />
				</View>
			) : (
				<Image
					source={{ uri: `https://img.pastvu.com/h/${file}` }}
					style={cardRow.image}
					onError={() => setImageFailed(true)}
					cachePolicy="disk"
				/>
			)}
			<Spacer width={12} />
			<View style={cardRow.infoContainer}>
				<Text numberOfLines={1} style={[cardRow.titleText, { color: colors.textFirst }]}>
					{title}
				</Text>
				<Spacer height={2} />
				<Text numberOfLines={2} style={[cardRow.descriptionText, { color: descriptionColor }]}>
					{description}
				</Text>
			</View>
			{onMore && (
				<TouchableOpacity
					style={cardRow.moreButton}
					onPress={onMore}
					accessibilityRole="button"
					accessibilityLabel={t('common.more')}>
					<Feather name="more-horizontal" size={25} color={colors.textThird} />
				</TouchableOpacity>
			)}
		</TouchableOpacity>
	)
}

/** The plain row's look, which the map's nearby photos list borrows for its own rows. */
export const plainRow = StyleSheet.create({
	image: {
		width: 80,
		height: 80,
		borderRadius: 16
	},
	mainContainer: { flexDirection: 'row', alignItems: 'center' },
	placeholder: { justifyContent: 'center', alignItems: 'center' },
	infoContainer: { flex: 1 },
	moreButton: {
		padding: 6
	},
	titleText: {
		fontSize: 13,
		lineHeight: 20,
		fontWeight: '800'
	},
	descriptionText: {
		fontWeight: '500',
		fontSize: 13,
		lineHeight: 20
	}
})

const cardRow = StyleSheet.create({
	image: {
		width: 80,
		height: 80,
		borderRadius: 16
	},
	// The selected row's highlight is a card, rounded like the news cards beside it.
	mainContainer: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingVertical: 8,
		paddingHorizontal: 16,
		borderRadius: 16
	},
	placeholder: { justifyContent: 'center', alignItems: 'center' },
	infoContainer: { flex: 1 },
	titleText: {
		fontSize: 13,
		lineHeight: 20,
		fontWeight: '800'
	},
	descriptionText: {
		fontWeight: '500',
		fontSize: 13,
		lineHeight: 20
	},
	moreButton: {
		padding: 6
	}
})
