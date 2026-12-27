import { FC, RefObject, useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import PhotoListsStore, { LIST_NAME_LIMIT, cleanListName } from '../../core/store/PhotoLists.store'
import { useStore } from '../../core/store/Store'
import { countPhrase } from '../../core/utils/formatNumber'
import { useLayout } from '../shell/layout'
import type { CollectionDialogState, CollectionModel } from './collectionModel'
import { saveToList } from './saveToList'
import {
	look,
	SheetButton,
	SheetGrabber,
	SheetHeader,
	SheetRow,
	useSheetColors,
	useSheetFieldFocus,
	useSwipeDown
} from './sheetLook'
import type { MaterialIcons } from '../../core/components/ui/icons'

/** How far below its place the narrow window's sheet starts and ends: more than it is tall. */
const AWAY = 600
const DIALOG_WIDTH = 360
/** The wide window's card keeps at least this much from the window's sides. */
const DIALOG_MARGIN = 16

type Action = {
	icon: keyof typeof MaterialIcons.glyphMap
	text: string
	/** Runs once the dialog is gone. */
	run?: () => void
	/** What it runs opens a modal of its own, which iOS shows only once this one is dismissed. */
	opensModal?: boolean
	/** Takes something away: in red. */
	destructive?: boolean
}

type Described = {
	title: string
	/** Under the title, e.g. how many photos the album holds. */
	subtitle?: string
	/** The name field, for a new list. */
	naming?: boolean
	actions: Action[]
	/** A Cancel row under the actions, for a question that takes something away. */
	cancelRow?: boolean
}

/** What the dialog says and offers; none once the list it is about is gone. */
const describe = (dialog: CollectionDialogState, model: CollectionModel): Described | null => {
	switch (dialog.kind) {
		case 'photo': {
			const { item } = dialog
			return {
				title: item.title,
				subtitle: item.description,
				actions: [
					{
						icon: 'photo-library',
						text: t('collection.saveToList'),
						run: () => saveToList.open(item),
						opensModal: true
					},
					{
						icon: 'delete-outline',
						text: model.removeText,
						run: () => model.removePhoto(item.cid),
						destructive: true
					}
				]
			}
		}
		case 'deleteList': {
			const list = PhotoListsStore.get(dialog.id)
			if (!list) return null
			return {
				title: t('collection.deleteListQuestion', { name: list.name }),
				subtitle: countPhrase('profile.photosCount', list.items.length),
				actions: [
					{
						icon: 'delete-outline',
						text: t('common.delete'),
						run: () => model.deleteList(list.id),
						destructive: true
					}
				],
				cancelRow: true
			}
		}
		case 'newList':
			return { title: t('collection.newList'), naming: true, actions: [] }
	}
}

const keyOf = (dialog: CollectionDialogState) =>
	dialog.kind === 'photo'
		? `photo:${dialog.item.cid}`
		: dialog.kind === 'deleteList'
			? `deleteList:${dialog.id}`
			: dialog.kind

type DialogProps = { model: CollectionModel; wide: boolean }

/**
 * The collection tab's one dialog: a photo row's actions, deleting a list and a new list's name. A
 * sheet from the bottom in a narrow window, which acts once it has slid away; a card in the middle
 * of a wide one, which acts at once.
 */
export const CollectionDialog: FC<DialogProps> = ({ model, wide }) => {
	const dialog = useStore(model, current => current.dialog)
	// Each opening gets a fresh frame. The wide window's card stays as it was while the modal fades
	// out; the narrow window's sheet has already slid away by then.
	const session = useRef({ count: 0, open: false, last: null as CollectionDialogState | null })
	const now = session.current
	if (dialog && !now.open) now.count += 1
	now.open = dialog !== null
	if (dialog) now.last = dialog
	// Closed in a narrow window, nothing is left to fade: a fold opening meanwhile must not bring
	// the dialog back in the wide form.
	else if (!wide) now.last = null
	const shown = dialog ?? (wide ? now.last : null)
	// What Android's back does now, set by the open dialog.
	const back = useRef(() => model.closeDialog())
	// What waits for the modal to be dismissed on iOS (see Action.opensModal).
	const afterDismiss = useRef<(() => void) | null>(null)
	const dismissed = () => {
		const run = afterDismiss.current
		afterDismiss.current = null
		run?.()
	}
	return (
		<Modal
			visible={dialog !== null}
			transparent
			animationType={wide ? 'fade' : 'none'}
			// A modal is portrait-only by default on iOS, which would turn a landscape app around.
			supportedOrientations={[
				'portrait',
				'portrait-upside-down',
				'landscape-left',
				'landscape-right'
			]}
			onRequestClose={() => back.current()}
			onDismiss={dismissed}>
			{shown && (
				<Frame
					key={now.count}
					dialog={shown}
					model={model}
					wide={wide}
					back={back}
					afterDismiss={afterDismiss}
				/>
			)}
		</Modal>
	)
}

type FrameProps = DialogProps & {
	dialog: CollectionDialogState
	back: RefObject<() => void>
	afterDismiss: RefObject<(() => void) | null>
}

/** The shade and the sheet or card. */
const Frame: FC<FrameProps> = ({ dialog, model, wide, back, afterDismiss }) => {
	useStore(LocaleStore)
	useStore(PhotoListsStore)
	const { sheet } = useSheetColors()
	const layout = useLayout()
	// The app runs edge to edge: without this the system navigation buttons cover Cancel.
	const { bottom } = useSafeAreaInsets()
	// The card in a wide window comes and goes with the modal's own fade.
	const translateY = useSharedValue(wide ? 0 : AWAY)
	const opacity = useSharedValue(wide ? 1 : 0)
	// On its way out, when a tap that still lands on it must not do anything more.
	const closing = useRef(false)
	const pending = useRef<Pick<Action, 'run' | 'opensModal'> | null>(null)

	useEffect(() => {
		if (!wide) opacity.value = withTiming(1, { duration: 200 })
	}, [wide, opacity])

	// Up as it opens.
	useEffect(() => {
		if (wide || closing.current) return
		translateY.value = AWAY
		translateY.value = withTiming(0, { duration: 250 })
	}, [dialog, wide, translateY])

	const fresh = describe(dialog, model)
	const kept = useRef<Described | null>(null)
	if (fresh) kept.current = fresh
	// On its way out it stays as it was: deleting a list takes away what it asked about.
	const described = fresh ?? (closing.current ? kept.current : null)
	// Nothing to ask about any more.
	const gone = !described
	useEffect(() => {
		if (gone) model.closeDialog()
	}, [gone, model])

	const done = () => {
		const action = pending.current
		pending.current = null
		if (action?.run && action.opensModal && Platform.OS === 'ios') {
			afterDismiss.current = action.run
			model.closeDialog()
		} else {
			model.closeDialog()
			action?.run?.()
		}
	}

	const finish = (action: Pick<Action, 'run' | 'opensModal'> | null) => {
		if (closing.current) return
		closing.current = true
		pending.current = action
		if (wide) return done()
		opacity.value = withTiming(0, { duration: 200 })
		translateY.value = withTiming(AWAY, { duration: 250 }, finished => {
			if (finished) scheduleOnRN(done)
		})
	}

	const press = (action: Action) => finish(action)
	const cancel = () => finish(null)
	back.current = cancel
	// Only the sheet from the bottom is swiped away; the card in the middle closes with a tap beside.
	const swipe = useSwipeDown(translateY, cancel, !wide)

	const overlayStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
	const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }))

	if (!described) return null
	return (
		<Animated.View style={[s.overlay, overlayStyle]}>
			<KeyboardAvoidingView
				style={[s.avoider, wide ? s.centred : s.bottom]}
				// Padding by how far the keyboard overlaps it, on Android too: there a modal runs edge to
				// edge and may not shrink for the keyboard; if it does, there is no overlap left to pad.
				behavior="padding">
				<Pressable style={StyleSheet.absoluteFill} onPress={cancel} />
				<Animated.View
					{...swipe}
					style={[
						wide
							? [
									look.card,
									{ width: Math.min(DIALOG_WIDTH, layout.width - 2 * DIALOG_MARGIN) },
									// Ending on the Create button, the card leaves as much under it as at its sides;
									// rows have that room inside them.
									described.naming && s.cardUnderButton
								]
							: [look.sheet, { paddingBottom: bottom + 8 }],
						{ backgroundColor: sheet },
						sheetStyle
					]}>
					{/* A grabber only on the sheet from the bottom, not on the card in the middle. */}
					{!wide && <SheetGrabber />}
					<Content
						key={keyOf(dialog)}
						described={described}
						onPress={press}
						onCreate={name => finish({ run: () => model.createList(name) })}
						onCancel={cancel}
					/>
				</Animated.View>
			</KeyboardAvoidingView>
		</Animated.View>
	)
}

type ContentProps = {
	described: Described
	onPress: (action: Action) => void
	onCreate: (name: string) => void
	onCancel: () => void
}

/** One question: keyed by it, so a name typed for one list never shows for another. */
const Content: FC<ContentProps> = ({ described, onPress, onCreate, onCancel }) => {
	const colors = useSheetColors()
	const [name, setName] = useState('')
	const field = useSheetFieldFocus(!!described.naming)
	const canSave = !!cleanListName(name)
	const save = () => {
		if (described.naming && canSave) onCreate(name)
	}
	return (
		<>
			<SheetHeader title={described.title} subtitle={described.subtitle} />
			{described.naming && (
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
						onSubmitEditing={save}
						style={[look.field, { color: colors.text, backgroundColor: colors.field }]}
					/>
					<SheetButton text={t('collection.create')} onPress={save} disabled={!canSave} />
				</>
			)}
			{described.actions.map(action => (
				<SheetRow
					key={action.text}
					icon={action.icon}
					text={action.text}
					destructive={action.destructive}
					onPress={() => onPress(action)}
				/>
			))}
			{described.cancelRow && <SheetRow icon="close" text={t('common.cancel')} onPress={onCancel} />}
		</>
	)
}

const s = StyleSheet.create({
	overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)' },
	avoider: { flex: 1 },
	bottom: { justifyContent: 'flex-end' },
	centred: { justifyContent: 'center', alignItems: 'center' },
	// The button's sides (look.button's marginHorizontal).
	cardUnderButton: { paddingBottom: 20 }
})
