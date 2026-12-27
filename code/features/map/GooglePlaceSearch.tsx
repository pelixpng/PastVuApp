import { ComponentRef, FC, useEffect, useRef, useState } from 'react'
import {
	Keyboard,
	KeyboardEvent,
	Platform,
	StyleSheet,
	TextInput,
	View,
	useWindowDimensions
} from 'react-native'
import { useTheme } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MaterialIcons } from '../../core/components/ui/icons'
import { Spacer } from '../../core/components/ui/Spacer'
import {
	SEARCH_FIELD_HEIGHT,
	SearchFieldBesideCamera
} from '../../core/components/map/SearchPlace'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import { GooglePlaceChoice, GooglePlaceSearchResults } from '../../modules/places-ui'

/** Shorter texts are not sent: each search is a request Google bills. */
const MIN_QUERY = 3
/** How long typing has to pause before the text is searched. */
const DEBOUNCE_MS = 600
/** Between the field and the list, and between the list and the keyboard. */
const GAP = 8

type GooglePlaceSearchProps = {
	/** The map's centre: places near it come first. */
	near: { latitude: number; longitude: number }
	onChoice: (choice: GooglePlaceChoice) => void
	/**
	 * Google's search failed: the text typed, for LocationIQ's search to take over, and whether
	 * Google's daily quota is used up (else no connection or the like). Called once.
	 */
	onUnavailable: (text: string, quotaUsedUp: boolean) => void
	onClose: () => void
	/** Called as the field takes focus, e.g. to put the nearby sheet away. */
	onFocus?: () => void
	/** As the app's own search field (see SearchPlace): the wide map's column, or the whole width. */
	column?: { left: number; width: number }
	besideCamera?: SearchFieldBesideCamera | null
	/**
	 * How much of the window's bottom the list keeps clear when the keyboard is down: the panel or
	 * the years slider, and the map's logo above it, which Apple's and Yandex's terms want in sight.
	 */
	bottomInset: number
	/** A new value gives the field its focus again, e.g. as the search button is pressed. */
	focusKey: number
}

/**
 * The top of a keyboard docked at the bottom of the window, or null for none: a floating or split
 * keyboard on iPad, or a frame reported as 0 (with Reduce Motion's cross-fade), leaves the list its
 * room. Android gives the keyboard's top itself (the visible area's bottom) and a height without
 * the navigation bar, which a floating keyboard has none of.
 */
const dockedKeyboardTop = (event: KeyboardEvent, windowHeight: number): number | null => {
	const { screenY, height } = event.endCoordinates
	if (height <= 0 || screenY <= 0) return null
	if (Platform.OS === 'android') return screenY
	return screenY + height >= windowHeight - 1 ? screenY : null
}

/**
 * The search field over the map with Google's results under it as the text is typed (Places UI Kit
 * Place Search), for Google's search picked in the settings. The field is the app's own; the list
 * is Google's, its attribution at the top, nothing of it rearranged or mixed with other results.
 * Unlike the app's own field it does not go as it loses focus, as the keyboard's search key takes
 * it: the list stays to be chosen from. The cross clears the text, then closes.
 */
export const GooglePlaceSearch: FC<GooglePlaceSearchProps> = ({
	near,
	onChoice,
	onUnavailable,
	onClose,
	onFocus,
	column,
	besideCamera,
	bottomInset,
	focusKey
}) => {
	useStore(LocaleStore)
	const { colors, dark } = useTheme()
	const { top } = useSafeAreaInsets()
	const { height: windowHeight } = useWindowDimensions()
	const input = useRef<ComponentRef<typeof TextInput>>(null)
	const [text, setText] = useState('')
	const long = text.trim().length >= MIN_QUERY
	// What Google searches: the text once typing has paused. A shorter text only hides the list and
	// leaves the last search as it is, so coming back to the same text costs no new request.
	const [query, setQuery] = useState('')
	const [listHeight, setListHeight] = useState(0)
	// A failure is handed on once, though Google may report another before the field goes.
	const failed = useRef(false)
	useEffect(() => {
		const trimmed = text.trim()
		if (trimmed.length < MIN_QUERY) return
		const id = setTimeout(() => setQuery(trimmed), DEBOUNCE_MS)
		return () => clearTimeout(id)
	}, [text])
	// The search button pressed again while the field is open, its focus lost to the keyboard's
	// search key: the field takes it again.
	const firstFocus = useRef(focusKey)
	useEffect(() => {
		if (focusKey !== firstFocus.current) input.current?.focus()
	}, [focusKey])
	// The list ends above the keyboard, where all of it can be reached.
	const [keyboardTop, setKeyboardTop] = useState<number | null>(null)
	useEffect(() => {
		const shown = Keyboard.addListener(
			Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow',
			event => setKeyboardTop(dockedKeyboardTop(event, windowHeight))
		)
		const hidden = Keyboard.addListener(
			Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
			() => setKeyboardTop(null)
		)
		return () => {
			shown.remove()
			hidden.remove()
		}
	}, [windowHeight])
	const fieldTop = besideCamera?.top ?? top
	const bottomEdge = Math.min(keyboardTop ?? windowHeight, windowHeight - bottomInset)
	const room = Math.max(0, bottomEdge - fieldTop - SEARCH_FIELD_HEIGHT - 2 * GAP)
	if (!GooglePlaceSearchResults) return null
	return (
		<View
			style={[
				s.container,
				{ top: fieldTop },
				column
					? { width: column.width, left: column.left }
					: {
							width: '100%',
							paddingLeft: besideCamera?.paddingLeft ?? 16,
							paddingRight: besideCamera?.paddingRight ?? 16
						}
			]}
		>
			<View style={[s.field, { backgroundColor: colors.backgroundApp }]}>
				<MaterialIcons name="search" size={25} color={colors.textThird} />
				<Spacer width={5} />
				<TextInput
					ref={input}
					style={[s.input, { color: colors.textFirst }]}
					placeholder={t('map.searchPlaceholder')}
					placeholderTextColor={colors.textSecond}
					value={text}
					onChangeText={setText}
					// Place names, not words (see SearchPlace).
					autoCorrect={Platform.OS === 'ios' ? false : undefined}
					autoFocus
					returnKeyType="search"
					onFocus={onFocus}
				/>
				<MaterialIcons
					name="close"
					size={21}
					color={colors.textThird}
					accessibilityRole="button"
					accessibilityLabel={t('common.close')}
					onPress={() => {
						if (text.length > 0) setText('')
						else {
							Keyboard.dismiss()
							onClose()
						}
					}}
				/>
			</View>
			<Spacer height={GAP} />
			{/* Google's list, as tall as it wants up to the room there is, scrolling inside it from its
			    top, where its attribution is; none for a text too short. Nothing of ours under it: Google
			    draws its own card, with its own colour, border and corners, and ours would show around
			    them as a second frame. */}
			<View
				style={[s.list, { height: long && query ? Math.min(listHeight, room) : 0 }]}
			>
				<GooglePlaceSearchResults
					style={StyleSheet.absoluteFill}
					query={query}
					biasLatitude={near.latitude}
					biasLongitude={near.longitude}
					dark={dark}
					onContentSize={event => setListHeight(event.nativeEvent.height)}
					onSearchError={event => {
						if (failed.current) return
						failed.current = true
						onUnavailable(text, event.nativeEvent.quotaUsedUp)
					}}
					onChoice={event => {
						Keyboard.dismiss()
						onChoice(event.nativeEvent)
					}}
				/>
			</View>
		</View>
	)
}

const s = StyleSheet.create({
	container: { position: 'absolute', zIndex: 9 },
	field: {
		flexDirection: 'row',
		paddingLeft: 12,
		paddingRight: 8,
		height: SEARCH_FIELD_HEIGHT,
		alignItems: 'center',
		borderRadius: 12
	},
	input: { fontSize: 15, fontWeight: 'medium', flex: 1 },
	list: { borderRadius: 12, overflow: 'hidden' }
})
