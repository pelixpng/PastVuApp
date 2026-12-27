import { StyleSheet, View } from 'react-native'
import { useTheme } from 'expo-router'
import Animated, { Easing, ZoomIn, ZoomOut } from 'react-native-reanimated'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import { TranslateButton } from '../../core/components/translate/TranslateButton'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'

/**
 * Everything the buttons show, taken by the post screen when it sets its header, never read from
 * the model here: while the next photo loads the header keeps the previous one's buttons, and it
 * redraws meanwhile (a photo opened in place changes the route's params, which redraws the stack).
 */
export type ScreenPhotoActionsProps = {
	/** The post the header was set for, for the translate button. */
	cid: number
	title: string
	desc: string
	/** The space between the buttons, which shrinks for them to fit the window (see headerGap). */
	gap: number
	isColorized: boolean
	isColorizing: boolean
	canColorize: boolean
	isComparingOriginal: boolean
	/** Saved among the favourites or in a list: the heart is filled. */
	isSaved: boolean
	onToggleCompareOriginal: () => void
	onToggleColorize: () => void
	onCompare: () => void
	/** The heart: the sheet that saves the photo to the favourites and lists. */
	onSaveToList: () => void
	onSave: () => void
	onShare: () => void
}

/**
 * The narrow window's photo header: compare with the original, translate, palette, then-and-now,
 * favourite, save and share, in that order. A wide window's panes have a row of their own, with
 * translate first. Not memoized: the labels follow the app's language whenever the header redraws.
 */
export const ScreenPhotoActions = ({
	cid,
	title,
	desc,
	gap,
	isColorized,
	isColorizing,
	canColorize,
	isComparingOriginal,
	isSaved,
	onToggleCompareOriginal,
	onToggleColorize,
	onCompare,
	onSaveToList,
	onSave,
	onShare
}: ScreenPhotoActionsProps) => {
	const { colors } = useTheme()
	const showsCompareOriginal = isColorized && !isColorizing
	const showsPalette = isColorizing || canColorize
	return (
		<View style={s.backIcon}>
			{/* Once coloured: the colour version above the black-and-white original. Grows in, so
			    a button turning up in the header does not go unnoticed. */}
			{showsCompareOriginal && (
				<Animated.View style={{ marginRight: gap }} entering={BUTTON_IN} exiting={BUTTON_OUT}>
					<HeaderIconButton
						name="view-agenda"
						color={isComparingOriginal ? colors.basePrimary : colors.textFirst}
						onPress={onToggleCompareOriginal}
						accessibilityLabel={
							isComparingOriginal ? t('colorize.compareHide') : t('colorize.compare')
						}
					/>
				</Animated.View>
			)}
			{/* Only on a title or description in a language other than the app's. */}
			<TranslateButton cid={cid} title={title} desc={desc} gap={gap} />
			{/* Colours the photo everywhere it shows, and back to the original on a second press.
			    Only on black-and-white photos. Greyed out while colouring: the photo itself shows
			    the progress. */}
			{isColorizing ? (
				<HeaderIconButton
					name="palette"
					color={colors.textThird}
					disabled
					accessibilityLabel={t('colorize.processing')}
				/>
			) : canColorize ? (
				<HeaderIconButton
					name="palette"
					color={isColorized ? colors.basePrimary : colors.textFirst}
					onPress={onToggleColorize}
					accessibilityLabel={isColorized ? t('colorize.original') : t('colorize.start')}
				/>
			) : null}
			{showsPalette && <Spacer width={gap} />}
			<HeaderIconButton name="compare" color={colors.textFirst} onPress={onCompare} />
			<Spacer width={gap} />
			<HeaderIconButton
				name={isSaved ? 'favorite' : 'favorite-border'}
				color={colors.textFirst}
				onPress={onSaveToList}
				accessibilityLabel={t('collection.saveToList')}
			/>
			<Spacer width={gap} />
			<HeaderIconButton name="save-alt" color={colors.textFirst} onPress={onSave} />
			<Spacer width={gap} />
			<HeaderIconButton name="share" color={colors.textFirst} onPress={onShare} />
		</View>
	)
}

const BUTTON_IN = ZoomIn.duration(220).easing(Easing.out(Easing.cubic))
const BUTTON_OUT = ZoomOut.duration(160)

const s = StyleSheet.create({
	backIcon: { flexDirection: 'row', marginRight: 6 }
})
