import { FC, memo, useCallback } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { PhotoRow } from '../../core/components/photo/PhotoRow'
import { MenuButton } from '../../core/components/ui/buttons/menuButton/MenuButton'
import { SegmentedControl } from '../../core/components/ui/segmentedControl/SegmentedControl'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import type { CollectionItem } from '../../core/services/photoPost'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import type { PanePhoto } from '../shell/selection'
import type { CollectionModel, CollectionTab } from './collectionModel'

const Separator = () => <Spacer height={16} />
const ListHeader = () => <Spacer height={8} />
const ListFooter = () => <Spacer height={80} />

const keyExtractor = (item: CollectionItem) => item.cid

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
 * One list in both, only its props told apart, so a width change keeps its scroll position.
 */
export const CollectionList: FC<CollectionListProps> = memo(
	({ model, wide, selectedCid, onOpen }) => {
		useStore(model)
		useStore(LocaleStore)
		const renderItem = useCallback(
			({ item }: { item: CollectionItem }) => {
				const open = () => onOpen({ cid: item.cid, title: item.title })
				const remove = () => model.askDelete(item.cid)
				return wide ? (
					<PhotoRow
						variant="card"
						title={item.title}
						description={item.description}
						file={item.file}
						isSelected={selectedCid === item.cid}
						onPress={open}
						onRemove={remove}
					/>
				) : (
					<PhotoRow
						variant="plain"
						title={item.title}
						description={item.description}
						file={item.file}
						onPress={open}
						onRemove={remove}
					/>
				)
			},
			[model, wide, selectedCid, onOpen]
		)
		const empty = (
			<MenuButton
				title={model.tab === 'viewed' ? t('collection.historyTitle') : t('collection.favorites')}
				description={
					model.tab === 'viewed' ? t('collection.historyHint') : t('collection.favoritesHint')
				}
				icon={'history'}
			/>
		)
		const look = wide
			? {
					// Rows read the selection inside renderItem, which the list does not track.
					extraData: selectedCid,
					style: s.list,
					contentContainerStyle: s.listContent,
					ListHeaderComponent: ListHeader,
					ListFooterComponent: ListFooter,
					ListEmptyComponent: <View style={s.emptyContainer}>{empty}</View>
				}
			: {
					contentContainerStyle: s.padding,
					ItemSeparatorComponent: Separator,
					ListEmptyComponent: empty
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
				<FlatList
					data={model.items}
					keyExtractor={keyExtractor}
					renderItem={renderItem}
					initialNumToRender={10}
					maxToRenderPerBatch={5}
					windowSize={5}
					showsVerticalScrollIndicator={false}
					{...look}
				/>
			</>
		)
	}
)

const s = StyleSheet.create({
	emptyContainer: { paddingTop: 16 },
	padding: { paddingHorizontal: 16 },
	// 16 in from each side, in line with the floating tab bar under the list.
	list: { flex: 1, paddingHorizontal: 16 },
	listContent: { paddingBottom: 16 }
})
