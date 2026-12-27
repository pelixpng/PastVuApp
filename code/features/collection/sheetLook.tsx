import { ComponentRef, FC, ReactNode, useEffect, useMemo, useRef } from 'react'
import {
	PanResponder,
	Platform,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	TouchableOpacity,
	View
} from 'react-native'
import { useTheme } from 'expo-router'
import { type SharedValue, withTiming } from 'react-native-reanimated'
import { MaterialIcons } from '../../core/components/ui/icons'

/**
 * The look of the collection's sheets (CollectionDialog, SaveToListSheet), as a messenger's: a
 * plain sheet with a grabber, a title on the left with a grey line under it, and rows of an icon and
 * a label, with no plates or lines between them; what takes something away in red. It closes with a
 * swipe down, a tap beside it or back. Plain RN touchables: they sit in a Modal.
 */
export const useSheetColors = () => {
	const { colors, names } = useTheme()
	const dark = names.themeName === 'dark'
	return {
		sheet: colors.baseSecond,
		pressed: dark ? colors.baseThird : colors.baseFifth,
		field: dark ? colors.baseThird : colors.baseFifth,
		text: colors.textFirst,
		muted: colors.textThird,
		icon: colors.textSecond,
		accent: colors.basePrimary,
		// The system's red, a little lighter on dark as Apple's own.
		destructive: dark ? '#FF453A' : '#FF3B30'
	}
}

export const SheetGrabber: FC = () => {
	const { muted } = useSheetColors()
	return (
		<View style={look.grabber}>
			<View style={[look.grabberBar, { backgroundColor: muted }]} />
		</View>
	)
}

export const SheetHeader: FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => {
	const { text, muted } = useSheetColors()
	return (
		<View style={look.header}>
			<Text numberOfLines={2} style={[look.title, { color: text }]}>
				{title}
			</Text>
			{!!subtitle && (
				<Text numberOfLines={1} style={[look.subtitle, { color: muted }]}>
					{subtitle}
				</Text>
			)}
		</View>
	)
}

type SheetRowProps = {
	icon: keyof typeof MaterialIcons.glyphMap
	text: string
	onPress: () => void
	/** Takes something away: icon and label in red. */
	destructive?: boolean
	/** Makes something new: icon and label in blue. */
	accent?: boolean
	/** On the right, e.g. a tick. */
	trailing?: ReactNode
	checked?: boolean
}

/** A row of an icon and a label, lit while pressed. */
export const SheetRow: FC<SheetRowProps> = ({
	icon,
	text,
	onPress,
	destructive,
	accent,
	trailing,
	checked
}) => {
	const colors = useSheetColors()
	const tint = destructive ? colors.destructive : accent ? colors.accent : undefined
	return (
		<Pressable
			onPress={onPress}
			style={({ pressed }) => [look.row, pressed && { backgroundColor: colors.pressed }]}
			accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
			accessibilityState={checked === undefined ? undefined : { checked }}>
			<MaterialIcons name={icon} size={24} color={tint ?? colors.icon} />
			<Text numberOfLines={1} style={[look.rowText, { color: tint ?? colors.text }]}>
				{text}
			</Text>
			{trailing}
		</Pressable>
	)
}

/** The round tick on a row's right: filled while the photo is in that album. */
export const SheetTick: FC<{ checked: boolean }> = ({ checked }) => {
	const colors = useSheetColors()
	return (
		<View
			style={[
				look.tick,
				checked ? { backgroundColor: colors.accent } : [look.tickEmpty, { borderColor: colors.muted }]
			]}>
			{checked && <Text style={look.tickMark}>✓</Text>}
		</View>
	)
}

/** The blue button at the sheet's foot (create, done), the app's own (MyButton) a little taller. */
export const SheetButton: FC<{ text: string; onPress: () => void; disabled?: boolean }> = ({
	text,
	onPress,
	disabled
}) => {
	const { accent } = useSheetColors()
	return (
		<TouchableOpacity
			style={[look.button, { backgroundColor: accent }, disabled && look.buttonDisabled]}
			onPress={onPress}
			disabled={disabled}
			activeOpacity={0.7}
			accessibilityRole="button"
			accessibilityState={disabled ? { disabled } : undefined}>
			<Text numberOfLines={1} style={look.buttonText}>
				{text}
			</Text>
		</TouchableOpacity>
	)
}

/**
 * Focus for a sheet's name field, while `active`: give `ref` and `autoFocus` to the field. On iOS
 * autoFocus opens the keyboard. On Android the modal's window is not focused yet as the field
 * mounts: it takes the focus but the keyboard stays shut, so it is focused a moment later instead.
 */
export const useSheetFieldFocus = (active: boolean) => {
	const ref = useRef<ComponentRef<typeof TextInput>>(null)
	useEffect(() => {
		if (!active || Platform.OS !== 'android') return
		const id = setTimeout(() => ref.current?.focus(), 300)
		return () => clearTimeout(id)
	}, [active])
	return { ref, autoFocus: Platform.OS === 'ios' }
}

/** How far down a swipe closes the sheet, or how fast. */
const CLOSE_DISTANCE = 80
const CLOSE_VELOCITY = 0.8

/**
 * The handlers that let the sheet be swiped down to close: it follows the finger down, and either
 * goes on to `onClose` or settles back. A vertical move takes over from a row under the finger, so
 * a tap still presses the row. Not on a scrolling list: give them to its header only.
 */
export const useSwipeDown = (
	translateY: SharedValue<number>,
	onClose: () => void,
	enabled: boolean
) => {
	const latest = useRef(onClose)
	latest.current = onClose
	return useMemo(() => {
		const settle = () => {
			translateY.value = withTiming(0, { duration: 200 })
		}
		return PanResponder.create({
			// A touch on the sheet itself, beside its rows, is the sheet's from the start: left
			// unclaimed, a view higher up takes it, and a move is then never offered here.
			onStartShouldSetPanResponder: () => enabled,
			// One that began on a row is taken over once it moves down.
			onMoveShouldSetPanResponder: (_, move) =>
				enabled && move.dy > 6 && Math.abs(move.dy) > Math.abs(move.dx),
			onPanResponderMove: (_, move) => {
				translateY.value = Math.max(0, move.dy)
			},
			onPanResponderRelease: (_, move) => {
				if (move.dy > CLOSE_DISTANCE || move.vy > CLOSE_VELOCITY) latest.current()
				else settle()
			},
			onPanResponderTerminate: settle
		}).panHandlers
	}, [enabled, translateY])
}

/** The sheet's shape and spacing, the same in a narrow window's sheet and a wide one's card. */
export const look = StyleSheet.create({
	sheet: {
		width: '100%',
		maxWidth: 520,
		alignSelf: 'center',
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24
	},
	card: { borderRadius: 24, paddingTop: 8, paddingBottom: 8, overflow: 'hidden' },
	grabber: { alignItems: 'center', paddingTop: 8, paddingBottom: 4 },
	grabberBar: { width: 36, height: 5, borderRadius: 3, opacity: 0.4 },
	header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10 },
	title: { fontSize: 18, lineHeight: 24, fontWeight: '800' },
	subtitle: { fontSize: 13, lineHeight: 18, fontWeight: '500', marginTop: 2 },
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		minHeight: 52,
		paddingHorizontal: 20,
		gap: 16
	},
	rowText: { flex: 1, fontSize: 16, fontWeight: '600' },
	tick: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
	tickEmpty: { borderWidth: 1.5 },
	tickMark: { fontSize: 13, lineHeight: 16, fontWeight: '800', color: 'white' },
	field: {
		marginHorizontal: 20,
		marginTop: 4,
		height: 48,
		borderRadius: 14,
		paddingHorizontal: 14,
		fontSize: 16,
		fontWeight: '600'
	},
	button: {
		marginHorizontal: 20,
		marginTop: 12,
		height: 48,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 12
	},
	buttonDisabled: { opacity: 0.4 },
	buttonText: { fontSize: 16, fontWeight: '800', color: 'white' }
})
