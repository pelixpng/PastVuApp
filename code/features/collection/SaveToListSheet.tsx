import { FC, useEffect, useRef, useState } from 'react'
import {
	KeyboardAvoidingView,
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	TextInput,
	useWindowDimensions,
	View
} from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { t } from '../../core/i18n'
import type { CollectionItem } from '../../core/services/photoPost'
import CollectionStore from '../../core/store/Collection.store'
import LocaleStore from '../../core/store/Locale.store'
import PhotoListsStore, { LIST_NAME_LIMIT } from '../../core/store/PhotoLists.store'
import { useStore } from '../../core/store/Store'
import { useBeforeWidthChange } from '../shell/layout'
import { saveToList } from './saveToList'
import {
	look,
	SheetButton,
	SheetGrabber,
	SheetHeader,
	SheetRow,
	SheetTick,
	useSheetColors,
	useSheetFieldFocus,
	useSwipeDown
} from './sheetLook'

/** What Android's back does now, set by the sheet: back to the lists while naming, else closing. */
const back = { current: () => saveToList.close() }

/**
 * The sheet that saves a photo to the favourites and the user's lists, ticking and unticking them at
 * once, with a new list made right there. Mounted once at the root (see saveToList): it opens over a
 * narrow window's photo screen and a wide window's pane alike, and a width change closes it.
 *
 * Naming a new list takes the lists' place in this same modal: one modal over another is lost on
 * iOS (see MapProviderSheet).
 */
export const SaveToListSheet: FC = () => {
	const item = useStore(saveToList, current => current.item)
	return (
		<Modal
			visible={item !== null}
			transparent
			animationType="none"
			// A modal is portrait-only by default on iOS, which would turn a landscape app around.
			supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}
			onRequestClose={() => back.current()}
		>
			{/* A modal is a window of its own: the insets are measured in it. */}
			<SafeAreaProvider>{item && <Sheet item={item} onBack={back} />}</SafeAreaProvider>
		</Modal>
	)
}

const Sheet: FC<{ item: CollectionItem; onBack: typeof back }> = ({ item, onBack }) => {
	useStore(LocaleStore)
	useStore(CollectionStore)
	const { lists } = useStore(PhotoListsStore)
	const colors = useSheetColors()
	const { height } = useWindowDimensions()
	// How far below its place the sheet starts and ends: the window's height, more than it is tall
	// with many lists.
	const away = height
	// The app runs edge to edge: without this the system navigation buttons cover Done.
	const { bottom } = useSafeAreaInsets()
	const translateY = useSharedValue(away)
	const opacity = useSharedValue(0)
	const [naming, setNaming] = useState(false)
	const [name, setName] = useState('')
	// On its way out, when a tap that still lands on it must not change anything unseen.
	const closing = useRef(false)
	// Sliding down to turn, when a second tap must not turn it again or make the list twice.
	const turning = useRef(false)

	useEffect(() => {
		opacity.value = withTiming(1, { duration: 200 })
	}, [opacity])

	// Up as it opens, then each time it turns between the lists and the name.
	useEffect(() => {
		turning.current = false
		if (closing.current) return
		translateY.value = away
		translateY.value = withTiming(0, { duration: 250 })
		// Not again for a new height: a width change closes the sheet.
	}, [naming, translateY])

	const close = () => {
		if (closing.current) return
		closing.current = true
		// Just the function: the worklet below runs on the UI thread, which cannot take the store.
		const hide = saveToList.close
		opacity.value = withTiming(0, { duration: 200 })
		translateY.value = withTiming(away, { duration: 250 }, finished => {
			if (finished) scheduleOnRN(hide)
		})
	}

	// Down with the one and up with the other; the shade stays.
	const turnTo = (toNaming: boolean) => {
		if (closing.current || turning.current) return
		turning.current = true
		translateY.value = withTiming(away, { duration: 250 }, finished => {
			if (finished) scheduleOnRN(setNaming, toNaming)
		})
	}

	const startNaming = () => {
		setName('')
		turnTo(true)
	}

	const create = () => {
		if (closing.current || turning.current || !name.trim()) return
		PhotoListsStore.create(name, item)
		turnTo(false)
	}

	const goBack = naming ? () => turnTo(false) : close
	onBack.current = goBack
	// A width change closes it at once, without the slide: the window it lay over is going.
	useBeforeWidthChange(saveToList.close)

	const overlayStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
	const containerStyle = useAnimatedStyle(() => ({
		transform: [{ translateY: translateY.value }]
	}))

	// A tick only while the sheet stays: on its way down a second tap lands on whatever row slid
	// under the finger, and would change a list unseen.
	const tick = (change: () => void) => () => {
		if (!closing.current && !turning.current) change()
	}

	// Swiped down by its top, not by the albums: they scroll.
	const swipe = useSwipeDown(translateY, goBack, true)
	const field = useSheetFieldFocus(naming)

	const favorite = CollectionStore.isFavorite(item.cid)
	return (
		<Animated.View style={[s.overlay, overlayStyle]}>
			<KeyboardAvoidingView
				style={s.avoider}
				// Padding by how far the keyboard overlaps it, on Android too: there a modal runs edge to
				// edge and may not shrink for the keyboard; if it does, there is no overlap left to pad.
				behavior="padding"
			>
				<Pressable style={s.overlayPressable} onPress={goBack} />
				<Animated.View
					style={[
						look.sheet,
						{ backgroundColor: colors.sheet, paddingBottom: bottom + 8 },
						containerStyle
					]}
				>
					<View {...swipe}>
						<SheetGrabber />
						{naming ? (
							<SheetHeader title={t('collection.newList')} />
						) : (
							<SheetHeader title={t('collection.saveToList')} subtitle={item.title} />
						)}
					</View>
					{naming ? (
						<>
							<TextInput
								value={name}
								onChangeText={setName}
								placeholder={t('collection.listName')}
								placeholderTextColor={colors.muted}
								maxLength={LIST_NAME_LIMIT}
								ref={field.ref}
								autoFocus={field.autoFocus}
								returnKeyType="done"
								onSubmitEditing={create}
								style={[look.field, { color: colors.text, backgroundColor: colors.field }]}
							/>
							<SheetButton text={t('collection.create')} onPress={create} disabled={!name.trim()} />
						</>
					) : (
						<>
							{/* The albums scroll once there are many. */}
							<ScrollView style={{ maxHeight: height * 0.5 }} bounces={false}>
								<SheetRow
									icon="favorite-border"
									text={t('collection.favorites')}
									checked={favorite}
									trailing={<SheetTick checked={favorite} />}
									onPress={tick(() => CollectionStore.setFavorite(item, !favorite))}
								/>
								{lists.map(list => {
									const ticked = list.items.some(entry => entry.cid === item.cid)
									return (
										<SheetRow
											key={list.id}
											icon="photo-library"
											text={list.name}
											checked={ticked}
											trailing={<SheetTick checked={ticked} />}
											onPress={tick(() => PhotoListsStore.setIn(list.id, item, !ticked))}
										/>
									)
								})}
								<SheetRow icon="add" text={t('collection.newList')} accent onPress={startNaming} />
							</ScrollView>
							<SheetButton text={t('common.done')} onPress={close} />
						</>
					)}
				</Animated.View>
			</KeyboardAvoidingView>
		</Animated.View>
	)
}

const s = StyleSheet.create({
	overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)' },
	avoider: { flex: 1, justifyContent: 'flex-end' },
	overlayPressable: { flex: 1 }
})
