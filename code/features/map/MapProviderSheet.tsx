import { FC, useEffect, useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity } from 'react-native'
import { useTheme } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { MapProviderRadio, yandexQuestion } from '../../core/components/settings/MapProviderRadio'
import { ConfirmationContent } from '../../core/components/ui/confirmationSheet/ConfirmationSheet'
import { Spacer } from '../../core/components/ui/Spacer'
import { SettingsOptions } from '../../core/constants/settings'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import MapStore from '../../core/store/Map.store'
import { useStore } from '../../core/store/Store'

/** How far below its place the sheet starts and ends: more than it is tall. */
const AWAY = 400

type MapProviderSheetProps = {
	visible: boolean
	onClose: () => void
}

/**
 * The choice of the map's provider, from the button in the map's panel: the settings' own in a sheet
 * that looks like ConfirmationSheet, closing once a map is picked. A modal, so it lies over the panel,
 * the tab bar and a photo's panel alike, and Android's back closes it.
 *
 * The question before Yandex's map takes the choice's place in this modal. One modal over another
 * cannot go together with it (the phone folded with the question open): on iOS a view controller that
 * presents another dismisses only that one, so this one would stay over the app, unseen and taking
 * every touch.
 */
export const MapProviderSheet: FC<MapProviderSheetProps> = ({ visible, onClose }) => {
	useStore(LocaleStore)
	const { colors } = useTheme()
	// The app runs edge to edge: without this the system navigation buttons cover Cancel.
	const { bottom } = useSafeAreaInsets()
	const translateY = useSharedValue(AWAY)
	const opacity = useSharedValue(0)
	const [asking, setAsking] = useState(false)
	// Whichever way it closed, it opens at the choice.
	if (asking && !visible) setAsking(false)
	// On its way out, when a tap that still lands on it must not turn it to the question, unseen.
	const closing = useRef(false)

	// From out of sight each time: it can also go at once, as the window's width changes.
	useEffect(() => {
		if (!visible) return
		closing.current = false
		opacity.value = 0
		opacity.value = withTiming(1, { duration: 200 })
	}, [visible, opacity])

	// With the choice as it opens, then with whatever it has been turned to.
	useEffect(() => {
		if (!visible || closing.current) return
		translateY.value = AWAY
		translateY.value = withTiming(0, { duration: 250 })
	}, [visible, asking, translateY])

	const close = () => {
		closing.current = true
		opacity.value = withTiming(0, { duration: 200 })
		translateY.value = withTiming(AWAY, { duration: 250 }, finished => {
			if (finished) scheduleOnRN(onClose)
		})
	}

	// Down with the one and up with the other; the shade stays.
	const turnTo = (question: boolean) => {
		if (closing.current) return
		translateY.value = withTiming(AWAY, { duration: 250 }, finished => {
			if (finished) scheduleOnRN(setAsking, question)
		})
	}

	const agree = () => {
		MapStore.acceptYandex()
		close()
	}

	// The question's Cancel, a tap beside it and Android's back lead to the choice again.
	const back = asking ? () => turnTo(false) : close

	const overlayStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
	const containerStyle = useAnimatedStyle(() => ({
		transform: [{ translateY: translateY.value }]
	}))

	return (
		<Modal
			visible={visible}
			transparent
			animationType="none"
			// A modal is portrait-only by default on iOS, which would turn a landscape app around.
			supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}
			onRequestClose={back}
		>
			<Animated.View style={[s.overlay, overlayStyle]}>
				<Pressable style={s.overlayPressable} onPress={back} />
				<Animated.View
					style={[
						s.container,
						{ backgroundColor: colors.baseSecond, paddingBottom: bottom + 16 },
						containerStyle
					]}
				>
					{asking ? (
						<ConfirmationContent {...yandexQuestion()} onConfirm={agree} onCancel={back} />
					) : (
						<>
							<Text style={[s.title, { color: colors.textThird }]}>
								{t('appSettings.mapProviderSection')}
							</Text>
							<Spacer height={17} />
							<MapProviderRadio
								options={SettingsOptions.mapProviderOptions()}
								onSelect={close}
								onAsk={() => turnTo(true)}
							/>
							<Spacer height={16} />
							<TouchableOpacity style={s.cancelButton} onPress={close} activeOpacity={0.7}>
								<Text style={[s.cancelText, { color: colors.textFirst }]}>
									{t('common.cancel')}
								</Text>
							</TouchableOpacity>
						</>
					)}
				</Animated.View>
			</Animated.View>
		</Modal>
	)
}

// ConfirmationSheet's.
const s = StyleSheet.create({
	overlay: {
		flex: 1,
		backgroundColor: 'rgba(0, 0, 0, 0.5)',
		justifyContent: 'flex-end'
	},
	overlayPressable: { flex: 1 },
	// Full width on a phone; in a wide window a column of phone width, centred.
	container: {
		width: '100%',
		maxWidth: 520,
		alignSelf: 'center',
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24,
		paddingTop: 29,
		paddingHorizontal: 24
	},
	title: { fontSize: 13, textAlign: 'center', fontWeight: '500' },
	cancelButton: { paddingVertical: 10, alignItems: 'center' },
	cancelText: { fontSize: 15, fontWeight: '800' }
})
