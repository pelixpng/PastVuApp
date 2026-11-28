import { FC, ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTheme } from 'expo-router'
import { useLayout } from './layout'

type SplitViewProps = {
	/** The list or the menu: the whole screen in a narrow window, the left column in a wide one. */
	list: ReactNode
	/** Beside the column, in a wide window only. */
	pane: ReactNode
	/**
	 * The column's bottom margin in a wide window: the tab bar's height on a tab, so the rows scroll
	 * out of sight above the floating bar rather than showing around it; 0 elsewhere (the settings,
	 * the profile, which is outside the tabs, where their height cannot be read).
	 */
	listBottom: number
	/** On the root view's layout (the profile's refreshWindowRegion, on Android). */
	onLayout?: () => void
}

/**
 * A list beside a pane in a wide window, the list alone in a narrow one. The same views in both,
 * only restyled, and the pane last, so the list keeps its scroll position as the width changes.
 * The margins inside the column are the list's own.
 */
export const SplitView: FC<SplitViewProps> = ({ list, pane, listBottom, onLayout }) => {
	const { wide, listWidth, leftInset, panelWidth } = useLayout()
	const { colors } = useTheme()
	return (
		<View
			style={[s.fill, wide && s.row, { backgroundColor: colors.backgroundApp }]}
			onLayout={onLayout}>
			<View
				style={wide ? { width: listWidth, marginLeft: leftInset, marginBottom: listBottom } : s.fill}>
				{list}
			</View>
			{/* By number, not flex: after a turn a flex pane kept its old width. */}
			{wide && <View style={{ width: panelWidth }}>{pane}</View>}
		</View>
	)
}

const s = StyleSheet.create({
	fill: { flex: 1 },
	row: { flexDirection: 'row' }
})
