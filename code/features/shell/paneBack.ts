import { useCallback, useRef } from 'react'
import { BackHandler, Platform } from 'react-native'
import { useFocusEffect } from 'expo-router'
import type { PhotoPostModel } from '../photo/photoPostModel'
import { type PaneHost, selection } from './selection'

/**
 * Android's back button while this screen is in front: `step` takes one step back and says whether
 * it took one. When it did not, back goes on as it would without it: a tab goes back to the map, a
 * profile leaves the stack, the map leaves the app. Registered as the screen comes into focus, not
 * again on every change, so what registers later still comes first (BackHandler calls the last one
 * first); the latest `step` is read at the press. A screen over this one takes the focus, and with
 * it the button. iOS has no back button: nothing there.
 */
export const useBackStep = (step: () => boolean, enabled = true) => {
	const latest = useRef(step)
	latest.current = step
	useFocusEffect(
		useCallback(() => {
			if (Platform.OS !== 'android' || !enabled) return
			const subscription = BackHandler.addEventListener('hardwareBackPress', () => latest.current())
			return () => subscription.remove()
		}, [enabled])
	)
}

/**
 * One step back in a wide window's photo pane, the one the narrow window's stack would take: out of
 * then-and-now (a screen of its own there), back along the photos opened in place (as
 * usePhotoTrail), then the photo closes, leaving the post it was opened over if the pane keeps one.
 * False when the pane shows no photo: the host's own steps come next.
 */
export const photoPaneStep = (
	host: PaneHost,
	photo: Pick<PhotoPostModel, 'compareMode' | 'closeCompare'>
): boolean => {
	if (photo.compareMode !== null) {
		photo.closeCompare()
		return true
	}
	if (selection.backPhoto(host)) return true
	if (selection.of(host).photo === null) return false
	selection.closePhoto(host)
	return true
}
