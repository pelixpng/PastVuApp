import { FC } from 'react'
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useTheme } from 'expo-router'
import { ConfirmationSheet } from '../../core/components/ui/confirmationSheet/ConfirmationSheet'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import { useLayout } from '../shell/layout'

type ConfirmProps = {
	visible: boolean
	title: string
	onConfirm: () => void
	onCancel: () => void
}

const DIALOG_WIDTH = 360
/** The delete dialog keeps at least this much from the window's sides when the window is narrow. */
const DIALOG_MARGIN = 16

/** The wide window's: a card in the middle of the window, which answers at once. */
const CenterConfirmDialog: FC<ConfirmProps> = ({ visible, title, onConfirm, onCancel }) => {
	const { colors } = useTheme()
	const layout = useLayout()
	const dialogWidth = Math.min(DIALOG_WIDTH, layout.width - 2 * DIALOG_MARGIN)
	return (
		<Modal
			visible={visible}
			transparent
			animationType="fade"
			// A modal is portrait-only by default on iOS, which would turn a landscape app around.
			supportedOrientations={[
				'portrait',
				'portrait-upside-down',
				'landscape-left',
				'landscape-right'
			]}
			onRequestClose={onCancel}>
			<Pressable style={s.overlay} onPress={onCancel}>
				<View
					style={[s.modalContainer, { width: dialogWidth, backgroundColor: colors.baseSecond }]}>
					<Text style={[s.modalTitle, { color: colors.textThird }]}>{title}</Text>
					<Spacer height={17} />
					<TouchableOpacity
						style={[s.modalButton, { backgroundColor: colors.baseFourth }]}
						onPress={onConfirm}
						activeOpacity={0.7}>
						<Text style={[s.modalButtonText, { color: colors.textFirst }]}>
							{t('common.delete')}
						</Text>
					</TouchableOpacity>
					<Spacer height={8} />
					<TouchableOpacity style={s.modalCancelButton} onPress={onCancel} activeOpacity={0.7}>
						<Text style={[s.modalButtonText, { color: colors.textFirst }]}>
							{t('common.cancel')}
						</Text>
					</TouchableOpacity>
				</View>
			</Pressable>
		</Modal>
	)
}

/**
 * Asks before a photo leaves the collection's list: the sheet from the bottom in a narrow window
 * (which answers once it has slid away), the dialog in the middle in a wide one.
 */
export const DeleteConfirm: FC<ConfirmProps & { wide: boolean }> = ({ wide, ...confirm }) =>
	wide ? <CenterConfirmDialog {...confirm} /> : <ConfirmationSheet {...confirm} />

const s = StyleSheet.create({
	overlay: {
		flex: 1,
		backgroundColor: 'rgba(0, 0, 0, 0.5)',
		justifyContent: 'center',
		alignItems: 'center'
	},
	modalContainer: {
		borderRadius: 32,
		paddingBottom: 16,
		paddingTop: 29,
		paddingHorizontal: 24
	},
	modalTitle: {
		fontSize: 14,
		lineHeight: 20,
		textAlign: 'center',
		fontWeight: '400'
	},
	modalButton: {
		paddingVertical: 10,
		borderRadius: 12,
		alignItems: 'center'
	},
	modalButtonText: {
		fontSize: 15,
		lineHeight: 24,
		fontWeight: '800'
	},
	modalCancelButton: {
		paddingVertical: 10,
		alignItems: 'center'
	}
})
