import { memo, useCallback } from 'react'
import { StyleSheet } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useBottomTabBarHeight } from 'expo-router/js-tabs'
import CollectionStore from '../../core/store/Collection.store'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import { PanePhotoActions } from '../photo/PanePhotoActions'
import { PhotoPane } from '../photo/PhotoPane'
import { useCompareHandOver, usePhotoPost } from '../photo/photoPostModel'
import { useBeforeWidthChange, useIsWide } from '../shell/layout'
import { photoPaneStep, useBackStep } from '../shell/paneBack'
import { usePane } from '../shell/selection'
import { SplitView } from '../shell/SplitView'
import { type TabHeaderButtons, useTabHeader } from '../shell/useTabHeader'
import { CollectionList } from './CollectionList'
import { useCollectionModel } from './collectionModel'
import { DeleteConfirm } from './DeleteConfirm'
import { useCollectionOpen } from './open'

/**
 * The collection tab: favourites and the viewing history. Narrow: the list, a photo opening over
 * the tabs as a screen of the root stack. Wide: the list in the left column and the picked photo's
 * post beside it, its buttons in the tab's header. One screen for both, so the tab picked and the
 * list's scroll position outlive a fold.
 */
export const CollectionScreen = memo(() => {
	const wide = useIsWide()
	const model = useCollectionModel()
	useStore(model)
	useStore(LocaleStore)
	// Read whatever the width, as a photo moves in as the device unfolds; only a wide window opens
	// it. Without reload: a row tapped again keeps the post it shows. Then-and-now moves with the
	// photo as the width changes.
	const pane = usePane('collection')
	const selectedCid = wide ? (pane.photo?.cid ?? null) : null
	const post = usePhotoPost(selectedCid, { nonce: pane.photoNonce, compare: pane.compare })
	useCompareHandOver('collection', post)
	const picked = useStore(post, current => current.cid !== null)
	const postInfo = useStore(post, current => current.postInfo)
	const open = useCollectionOpen()
	// Android's back button in a wide window: then-and-now, the photos opened in place, the photo;
	// then the tabs' own back, to the map.
	useBackStep(() => photoPaneStep('collection', post), wide)
	// The column ends where the floating tab bar begins, so the rows scroll out of sight above it
	// rather than showing around it.
	const tabBarHeight = useBottomTabBarHeight()
	useFocusEffect(
		useCallback(() => {
			CollectionStore.reload()
		}, [])
	)
	// The screen stays mounted through a width change: an open question must not reappear in the
	// other form.
	useBeforeWidthChange(model.cancelDelete)

	// The pane's buttons, once its first post is in. While the next photo loads they stay as they
	// were, the previous photo's ('keep'); none in a narrow window, nor with no photo picked.
	let header: TabHeaderButtons | null | 'keep' = null
	if (wide && picked) {
		if (postInfo) {
			// Taken now: the post is cleared when another photo is picked, and the header may draw
			// meanwhile.
			const { cid, title, desc } = postInfo
			const shown = { cid, title, desc }
			header = {
				// The header stays while then-and-now covers the post, so in compare mode the buttons
				// that belong to the post drop out. The row subscribes to the model itself; only
				// another post has to set it again.
				headerRight: () => (
					<PanePhotoActions model={post} post={shown} sharedWithCompare style={s.header} />
				)
			}
		} else {
			header = 'keep'
		}
	}
	useTabHeader(header, [wide, picked, postInfo, post])

	return (
		<>
			<SplitView
				listBottom={tabBarHeight}
				list={
					<CollectionList
						model={model}
						wide={wide}
						selectedCid={selectedCid}
						onOpen={open.photo}
					/>
				}
				pane={<PhotoPane model={post} onLinkPress={open.link} onOpenPhoto={open.nearby} />}
			/>
			<DeleteConfirm
				wide={wide}
				visible={model.isDeleteVisible}
				title={model.deleteTitle}
				onConfirm={model.confirmDelete}
				onCancel={model.cancelDelete}
			/>
		</>
	)
})

const s = StyleSheet.create({
	// 44 pt buttons around 24 pt glyphs: 6 keeps the glyphs 16 from the edge.
	header: { flexDirection: 'row', marginRight: 6 }
})
