import { View, Image, Platform, Dimensions, StyleSheet } from 'react-native'
import {
	fitContainer,
	ResumableZoom,
	useImageResolution,
	type ResumableZoomRefType
} from 'react-native-zoom-toolkit'
import Animated, { SlideInUp, Easing, SlideOutUp } from 'react-native-reanimated'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { ReactElement, useLayoutEffect, useRef, useState } from 'react'
import { useNavigation, useRoute } from 'expo-router'
import { LeaveScreen } from '../../core/navigation/LeaveScreen'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import { Spacer } from '../../core/components/ui/Spacer'
import { resolveRouteParams } from '../../core/navigation/routes'
import { saveLocalImage, savePhoto, sharePhoto } from '../../core/utils/getPhoto'
import { useSwipeToClose } from '../../core/hooks/useSwipeToClose'
import { useLightStatusBar } from '../../core/hooks/useLightStatusBar'
import {
	cameraBesideTop,
	topLevelWith,
	topOnUnfoldedCameraLine,
	UNFOLDED_STATUS_BAR_WIDTH
} from '../../core/utils/sideCamera'
import type { FullScreenParams, Resolution } from '../../core/services/photoPost'
import { useIsWide, useLayout } from '../shell/layout'

/** The header's buttons, 44 pt boxes (HeaderIconButton). */
const BUTTON_SIZE = 44
/** The room above the buttons, under the top inset. */
const BUTTON_TOP = Platform.OS === 'android' ? 15 : 10
/** Between the header's last button and a camera beside it. */
const CAMERA_GAP = 8
/** 44 pt buttons around 24 pt glyphs: 6 keeps the glyphs 16 from the edges. */
const HEADER_SIDE = 6

/** Fallback for a photo opened without its size: measure it before laying it out. */
const Measured = ({
	uri,
	children
}: {
	uri: string
	children: (resolution: Resolution) => ReactElement
}) => {
	const { isFetching, resolution } = useImageResolution({ uri })
	return isFetching || resolution === undefined ? null : children(resolution)
}

/** The narrow layout's viewer: sized by the screen (iOS) or the root view (Android). */
const NarrowViewer = () => {
	// On Android the edge-to-edge root view: like the screen it runs under the navigation bar, and
	// unlike it, it is the window's when split-screen gives the narrow layout a part of a tablet's
	// or an unfolded screen (see isWideWindow in features/shell/layout.ts). The screen's size would
	// crop the photo there.
	const frame = useSafeAreaFrame()
	const { width, height } = Platform.OS === 'android' ? frame : Dimensions.get('screen')
	const [visibleHeader, setVisibleHeader] = useState(true)
	const navigation = useNavigation()
	// The whole object the photo screen passed, kept outside the route (see core/navigation/routes).
	const params = resolveRouteParams<FullScreenParams>(useRoute().params)
	const insets = useSafeAreaInsets()
	const { top } = insets
	// On iPhone Duo's cover display the camera is in the top-right corner, below the top inset: the
	// header stands level with it, its buttons ending before it (see core/utils/sideCamera).
	const camera = cameraBesideTop([], insets, width, BUTTON_TOP + BUTTON_SIZE)
	const paddingTop = camera ? topLevelWith(camera, BUTTON_SIZE, top) : top + BUTTON_TOP
	const zoom = useRef<ResumableZoomRefType>(null)

	// A resized window refits the photo, as the wide viewer does on a turn, but ResumableZoom keeps
	// the scale and offset set against the old size: a zoomed photo panned to an edge would end up
	// off-centre, with black beside it. Back to base zoom, without animation (see WideViewer). On
	// mount the zoom is already at its base.
	useLayoutEffect(() => {
		zoom.current?.reset(false)
	}, [width, height])

	// Telegram-style: at base zoom the photo follows a vertical swipe and closes past a threshold.
	const { contentStyle, backgroundStyle, zoomCallbacks } = useSwipeToClose(
		height,
		navigation.goBack
	)

	const photo = (resolution: Resolution) => {
		const containerFit = fitContainer(resolution.width / resolution.height, {
			width,
			height
		})
		return (
			<ResumableZoom
				ref={zoom}
				maxScale={5}
				{...zoomCallbacks}
				onTap={() => setVisibleHeader(!visibleHeader)}
				style={{
					alignSelf: 'baseline',
					marginTop: height / 2 - containerFit.height / 2
				}}>
				<Image source={{ uri: params?.uri }} style={containerFit} resizeMethod="scale" />
			</ResumableZoom>
		)
	}

	// The background and the header show at once, even while the photo is measured or when that
	// fails, so the tap that opened the screen is answered and back is always there.
	return (
		<View>
			<Animated.View style={[s.background, { width, height }, backgroundStyle]} />
			<Animated.View style={[{ height }, contentStyle]}>
				{visibleHeader && (
					<Animated.View
						entering={SlideInUp.duration(600).easing(Easing.out(Easing.quad))}
						exiting={SlideOutUp.duration(600).easing(Easing.in(Easing.quad))}
						style={[
							s.header,
							{ paddingTop },
							camera && { paddingRight: width - camera.x + CAMERA_GAP }
						]}>
						<HeaderIconButton name="arrow-back" color="white" onPress={() => navigation.goBack()} />
						<View style={s.actionIcons}>
							<HeaderIconButton
								name="save-alt"
								color="white"
								onPress={() =>
									params.localFile
										? saveLocalImage(params.localFile)
										: savePhoto(params.title, params.file)
								}
							/>
							<Spacer width={4} />
							<HeaderIconButton
								name="share"
								color="white"
								onPress={() => sharePhoto(params.title, params.cid)}
							/>
						</View>
					</Animated.View>
				)}
				{params.resolution ? (
					photo(params.resolution)
				) : (
					<Measured uri={params.uri}>{photo}</Measured>
				)}
			</Animated.View>
		</View>
	)
}

/** The wide layout's viewer: sized by the root view, its header clear of the side insets. */
const WideViewer = () => {
	const [visibleHeader, setVisibleHeader] = useState(true)
	const navigation = useNavigation()
	// The whole object the photo screen passed, kept outside the route (see core/navigation/routes).
	const params = resolveRouteParams<FullScreenParams>(useRoute().params)
	const { top } = useSafeAreaInsets()
	// The root view's size, not Dimensions: see core/hooks/useRootSize.
	const { width, height, leftInset, rightInset } = useLayout()
	// iPhone Duo unfolded in portrait: the buttons stand on the camera line, in the top inset, as the
	// wide headers do (useWideHeader in features/shell/layout), with the status bar on the same line
	// to their right.
	const lineTop = topOnUnfoldedCameraLine(top, BUTTON_SIZE)
	const paddingTop = lineTop ?? top + BUTTON_TOP
	// iPhone Duo unfolded on its side has a vertical bar with the status bar at one edge: the
	// buttons keep clear of it, while the header's shade runs under it to the edge. In portrait they
	// keep left of the clock and the Wi-Fi ring.
	const headerSides = {
		paddingLeft: HEADER_SIDE + leftInset,
		paddingRight: HEADER_SIDE + rightInset + (lineTop === null ? 0 : UNFOLDED_STATUS_BAR_WIDTH)
	}
	const zoom = useRef<ResumableZoomRefType>(null)

	// A turn or a window resize refits the photo to the new frame, but ResumableZoom keeps its
	// scale and offset, which were set against the old size and would leave a zoomed photo cropped
	// and off-centre. Back to base zoom, the photo fits the new frame whole: right after the new
	// layout is committed, before the paint, and without animation. The reset itself reaches the UI
	// thread a moment later, so a frame of the old zoom at the new size can still show. On mount the
	// zoom is already at its base, so the first run changes nothing.
	useLayoutEffect(() => {
		zoom.current?.reset(false)
	}, [width, height])

	// Telegram-style: at base zoom the photo follows a vertical swipe and closes past a threshold.
	const { contentStyle, backgroundStyle, zoomCallbacks } = useSwipeToClose(
		height,
		navigation.goBack
	)

	const photo = (resolution: Resolution) => {
		const containerFit = fitContainer(resolution.width / resolution.height, {
			width,
			height
		})
		return (
			<ResumableZoom
				ref={zoom}
				onTap={() => setVisibleHeader(!visibleHeader)}
				maxScale={5}
				{...zoomCallbacks}
				style={{
					alignSelf: 'center',
					marginTop: height / 2 - containerFit.height / 2
				}}>
				<Image source={{ uri: params?.uri }} style={containerFit} resizeMethod="scale" />
			</ResumableZoom>
		)
	}

	// The background and the header show at once, even while the photo is measured or when that
	// fails, so the tap that opened the screen is answered and back is always there.
	return (
		<View>
			<Animated.View style={[s.background, s.fill, backgroundStyle]} />
			<Animated.View style={[{ height }, contentStyle]}>
				{visibleHeader && (
					<Animated.View
						entering={SlideInUp.duration(600).easing(Easing.out(Easing.quad))}
						exiting={SlideOutUp.duration(600).easing(Easing.in(Easing.quad))}
						style={[s.header, { paddingTop }, headerSides]}>
						<HeaderIconButton name="arrow-back" color="white" onPress={() => navigation.goBack()} />
						<View style={s.actionIcons}>
							<HeaderIconButton
								name="save-alt"
								color="white"
								onPress={() =>
									params.localFile
										? saveLocalImage(params.localFile)
										: savePhoto(params.title, params.file)
								}
							/>
							<Spacer width={4} />
							<HeaderIconButton
								name="share"
								color="white"
								onPress={() => sharePhoto(params.title, params.cid)}
							/>
						</View>
					</Animated.View>
				)}
				{params.resolution ? (
					photo(params.resolution)
				) : (
					<Measured uri={params.uri}>{photo}</Measured>
				)}
			</Animated.View>
		</View>
	)
}

/**
 * The full-screen photo, over everything in both layouts. Each layout keeps its own viewer, as the
 * two differ in where their size and the header's place come from. A width change keeps this
 * route in front (see reconcile), and the other form mounts in place of the one shown: the photo
 * stays open, back at its base zoom with the header showing.
 */
export const ViewerScreen = () => {
	// The photo sits on black, so the status bar goes white whatever the theme. Here rather than in
	// each form, so it does not go back to the theme's for a frame as the form changes.
	useLightStatusBar()
	const wide = useIsWide()
	// A link from outside the app (pastvu://viewer) brings no photo: there is nothing to show.
	if (!resolveRouteParams<Partial<FullScreenParams> | undefined>(useRoute().params)?.uri) {
		return <LeaveScreen />
	}
	return wide ? <WideViewer /> : <NarrowViewer />
}

const s = StyleSheet.create({
	background: {
		position: 'absolute',
		backgroundColor: 'black'
	},
	// The wide viewer's background takes its parent's size; the narrow one gets its size in numbers.
	fill: {
		width: '100%',
		height: '100%'
	},
	header: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		paddingHorizontal: HEADER_SIDE,
		paddingBottom: 10,
		position: 'absolute',
		top: 0,
		width: '100%',
		backgroundColor: 'rgba(0, 0, 0, 0.4)',
		zIndex: 1
	},
	actionIcons: {
		flexDirection: 'row'
	}
})
