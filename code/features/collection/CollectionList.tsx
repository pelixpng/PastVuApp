import { FC, memo, useCallback, useMemo } from 'react'
import {
	FlatList,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	StyleSheet,
	Text,
	TextInput,
	View
} from 'react-native'
import { useTheme } from 'expo-router'
import { PhotoRow } from '../../core/components/photo/PhotoRow'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import { MyButton } from '../../core/components/ui/buttons/MyButton'
import { MenuButton } from '../../core/components/ui/buttons/menuButton/MenuButton'
import { SegmentedControl } from '../../core/components/ui/segmentedControl/SegmentedControl'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import type { CollectionItem } from '../../core/services/photoPost'
import LocaleStore from '../../core/store/Locale.store'
import PhotoListsStore, { LIST_NAME_LIMIT, type PhotoList } from '../../core/store/PhotoLists.store'
import { useStore } from '../../core/store/Store'
import { countPhrase } from '../../core/utils/formatNumber'
import type { PanePhoto } from '../shell/selection'
import type { CollectionModel, CollectionTab } from './collectionModel'

const Separator = () => <Spacer height={16} />
const ListHeader = () => <Spacer height={8} />
const ListFooter = () => <Spacer height={80} />

const keyExtractor = (item: CollectionItem) => item.cid
const listKeyExtractor = (list: PhotoList) => list.id

type CollectionListProps = {
	model: CollectionModel
	wide: boolean
	/** The photo in the pane beside the list, whose row lights up; none in a narrow window. */
	selectedCid: string | null
	onOpen: (photo: PanePhoto) => void
}

/**
 * The collection's tabs and list: the whole screen in a narrow window, the left column in a wide
 * one (see SplitView), the margins inside it its own.
 * - Narrow: 16 under the tabs, rows flush with the 16 pt padding and 16 apart (`plain`).
 * - Wide: rows in cards 16 in from each side of the column, with no gap between them (`card`), 8
 *   over the first and 80 under the last; the row whose photo the pane shows lights up.
 * The lists tab shows the user's lists under a button that makes a new one, and in their place the
 * photos of the list opened, under a row with its name. One list of photos for every tab, only its
 * props told apart, so a width change keeps its scroll position.
 */
export const CollectionList: FC<CollectionListProps> = memo(
	({ model, wide, selectedCid, onOpen }) => {
		useStore(model)
		// Also handed to the lists as extraData: their rows' texts follow the language, and a row
		// redraws only when something it is given changes.
		const { locale } = useStore(LocaleStore)
		const { colors } = useTheme()
		const renderItem = useCallback(
			({ item }: { item: CollectionItem }) => {
				const open = () => onOpen({ cid: item.cid, title: item.title })
				const more = () => model.photoMenu(item)
				return wide ? (
					<PhotoRow
						variant="card"
						title={item.title}
						description={item.description}
						file={item.file}
						isSelected={selectedCid === item.cid}
						onPress={open}
						onMore={more}
					/>
				) : (
					<PhotoRow
						variant="plain"
						title={item.title}
						description={item.description}
						file={item.file}
						onPress={open}
						onMore={more}
					/>
				)
			},
			[model, wide, selectedCid, onOpen]
		)
		const renderList = useCallback(
			({ item }: { item: PhotoList }) => {
				// The photo added last is the cover; an empty list shows the lists' icon.
				const cover = item.items[0]
				// A new cover loads afresh, rather than keep the failure of the one before.
				const key = cover?.cid ?? 'empty'
				const row = {
					title: item.name,
					description: countPhrase('profile.photosCount', item.items.length),
					file: cover?.file ?? '',
					icon: cover ? undefined : ('photo-library' as const),
					// No menu of its own: the album is renamed and deleted from inside.
					onPress: () => model.openList(item.id)
				}
				return wide ? (
					<PhotoRow key={key} variant="card" {...row} />
				) : (
					<PhotoRow key={key} variant="plain" quietImageErrors {...row} />
				)
			},
			[model, wide]
		)

		const list = model.shownList
		const showsLists = model.tab === 'lists' && !list
		// Taken each time the lists show again, then left alone: given anew as they scroll, it would
		// pull them back.
		const keepOffset = useCallback(
			(event: NativeSyntheticEvent<NativeScrollEvent>) => {
				model.listsOffset = event.nativeEvent.contentOffset.y
			},
			[model]
		)
		const listsStart = useMemo(
			() => ({ x: 0, y: showsLists ? model.listsOffset : 0 }),
			[showsLists, model]
		)
		const empty = list ? (
			<MenuButton
				title={t('collection.emptyList')}
				description={t('collection.addHint')}
				icon="photo-library"
			/>
		) : (
			<MenuButton
				title={model.tab === 'viewed' ? t('collection.historyTitle') : t('collection.favorites')}
				description={
					model.tab === 'viewed' ? t('collection.historyHint') : t('collection.favoritesHint')
				}
				icon="history"
			/>
		)
		const newList = <MyButton title={t('collection.createList')} func={model.newList} />
		const look = wide
			? {
					style: s.list,
					contentContainerStyle: s.listContent,
					ListFooterComponent: ListFooter
				}
			: {
					contentContainerStyle: s.padding,
					ItemSeparatorComponent: Separator
				}
		return (
			<>
				<Spacer height={18} />
				<View style={s.padding}>
					<SegmentedControl
						options={model.segmentOptions}
						selectedValue={model.tab}
						onChange={value => model.setTab(value as CollectionTab)}
					/>
					{/* Wide, the list's header keeps 8 there instead. */}
					{!wide && <Spacer height={16} />}
				</View>
				{list && (
					// In line with the rows: the arrow's glyph with their pictures, the bin with their dots.
					<View style={[s.listHeader, wide ? s.listHeaderWide : s.listHeaderNarrow]}>
						<View style={s.back}>
							<HeaderIconButton
								name="arrow-back"
								color={colors.textFirst}
								onPress={model.closeList}
								accessibilityLabel={t('common.back')}
							/>
						</View>
						{model.renamingList ? (
							// Renamed in place: Done or a tap elsewhere keeps the name typed.
							<TextInput
								defaultValue={list.name}
								maxLength={LIST_NAME_LIMIT}
								autoFocus
								selectTextOnFocus
								returnKeyType="done"
								onSubmitEditing={event => model.finishRename(event.nativeEvent.text)}
								onEndEditing={event => model.finishRename(event.nativeEvent.text)}
								accessibilityLabel={t('collection.listName')}
								style={[
									s.listTitle,
									s.listTitleField,
									{ color: colors.textFirst, backgroundColor: colors.baseFifth }
								]}
							/>
						) : (
							<>
								<Text
									numberOfLines={1}
									style={[s.listTitle, { color: colors.textFirst }]}
									onPress={model.startRename}>
									{list.name}
								</Text>
								<HeaderIconButton
									name="edit"
									color={colors.textFirst}
									onPress={model.startRename}
									accessibilityLabel={t('collection.renameList')}
								/>
								<View style={s.lastButton}>
									<HeaderIconButton
										name="delete-outline"
										color={colors.textFirst}
										onPress={() => model.askDeleteList(list.id)}
										accessibilityLabel={t('collection.deleteList')}
									/>
								</View>
							</>
						)}
					</View>
				)}
				{showsLists ? (
					<FlatList
						key="lists"
						data={PhotoListsStore.lists}
						keyExtractor={listKeyExtractor}
						renderItem={renderList}
						extraData={locale}
						contentOffset={listsStart}
						// Seldom while scrolling, and exactly where it stops.
						onScroll={keepOffset}
						onScrollEndDrag={keepOffset}
						onMomentumScrollEnd={keepOffset}
						scrollEventThrottle={100}
						showsVerticalScrollIndicator={false}
						ListHeaderComponent={
							wide ? (
								<View style={s.newListWide}>{newList}</View>
							) : (
								<>
									{newList}
									<Spacer height={16} />
								</>
							)
						}
						{...look}
					/>
				) : (
					<FlatList
						key="photos"
						data={model.items}
						keyExtractor={keyExtractor}
						renderItem={renderItem}
						initialNumToRender={10}
						maxToRenderPerBatch={5}
						windowSize={5}
						showsVerticalScrollIndicator={false}
						// Rows read the selection and the language inside renderItem, which the list does not
						// track.
						extraData={`${selectedCid}:${locale}`}
						ListHeaderComponent={wide ? ListHeader : undefined}
						ListEmptyComponent={wide ? <View style={s.emptyContainer}>{empty}</View> : empty}
						{...look}
					/>
				)}
			</>
		)
	}
)

const s = StyleSheet.create({
	emptyContainer: { paddingTop: 16 },
	newListWide: { paddingVertical: 8 },
	padding: { paddingHorizontal: 16 },
	// 16 in from each side, in line with the floating tab bar under the list.
	list: { flex: 1, paddingHorizontal: 16 },
	listContent: { paddingBottom: 16 },
	listHeader: { flexDirection: 'row', alignItems: 'center' },
	// The rows' content starts 16 in from the screen narrow, 32 from the column wide (16 + the card's 16).
	listHeaderNarrow: { paddingHorizontal: 16, marginBottom: 8 },
	listHeaderWide: { paddingHorizontal: 32, marginTop: 8 },
	// The 44 pt button keeps its 24 pt glyph 10 in from its edge.
	back: { marginLeft: -10 },
	listTitle: { flex: 1, fontSize: 17, fontWeight: '800', marginLeft: 2 },
	// The name's field keeps the name's place and type, on a light plate that shows it is editable.
	listTitleField: { height: 36, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 0 },
	// The bin's glyph ends where the rows' dots do (6 in from their edge; 10 in the 44 pt button).
	lastButton: { marginRight: -4 }
})
