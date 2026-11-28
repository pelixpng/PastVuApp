import { memo, useCallback, useLayoutEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation, useRoute, useTheme } from 'expo-router'
import { LeaveScreen } from '../../core/navigation/LeaveScreen'
import type { NavigationProp, ParamListBase } from 'expo-router/react-navigation'
import {
	type CompareRouteParams,
	forgetRouteParams,
	resolveRouteParams,
	routeParams
} from '../../core/navigation/routes'
import { type CompareMode, CompareView } from '../../core/components/compare/CompareView'
import { HeaderIconButton } from '../../core/components/ui/buttons/HeaderIconButton'
import ColorizeStore from '../../core/store/Colorize.store'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'

/**
 * Then-and-now as a screen of its own over the photo, the narrow layout's; a wide one shows it in
 * the photo's pane, on the live post rather than a snapshot.
 */
export const CompareScreen = memo(() => {
	// The photo and the place, as the photo screen passed them (see core/navigation/routes). A link
	// from outside the app (pastvu://compare/N) brings only the cid, and the photo screen passed
	// nothing: its photo shows instead, then-and-now one tap away.
	const rawParams = useRoute().params
	const params = resolveRouteParams<Partial<CompareRouteParams> | undefined>(rawParams)
	if (!params?.photo?.uri || !params.cid) {
		const cid = params?.cid ?? (rawParams as { cid?: string } | undefined)?.cid
		return <LeaveScreen photo={cid} />
	}
	return <CompareContent params={params as CompareRouteParams} rawParams={rawParams} />
})

const CompareContent = ({ params, rawParams }: { params: CompareRouteParams; rawParams: object | undefined }) => {
	useStore(ColorizeStore)
	useStore(LocaleStore)
	const navigation = useNavigation<NavigationProp<ParamListBase>>()
	const { colors } = useTheme()
	const colorized = ColorizeStore.isColorized(params.cid)
	const colorizing = ColorizeStore.isColorizing(params.cid)
	const canColorize = ColorizeStore.canColorize(params.cid)

	// The same palette button as in the post, also only on black-and-white photos: the colour
	// version shows here and there alike. Greyed out while colouring, as the photo shows the progress.
	useLayoutEffect(() => {
		navigation.setOptions({
			headerRight: () =>
				colorizing ? (
					<View style={s.header}>
						<HeaderIconButton
							name="palette"
							color={colors.textThird}
							disabled
							accessibilityLabel={t('colorize.processing')}
						/>
					</View>
				) : canColorize ? (
					<View style={s.header}>
						<HeaderIconButton
							name="palette"
							color={colorized ? colors.basePrimary : colors.textFirst}
							onPress={() => ColorizeStore.toggle(params.cid, params.photo.uri)}
							accessibilityLabel={colorized ? t('colorize.original') : t('colorize.start')}
						/>
					</View>
				) : null
		})
	}, [colorized, colorizing, canColorize, colors, navigation, params.cid, params.photo.uri])

	// The mode switched to goes into the route, which the width switch reads (reconcile.toWide), so
	// then-and-now opens in it again in the wide window's pane.
	const onModeChange = useCallback(
		(mode: CompareMode) => navigation.setParams(routeParams('Compare', { ...params, mode })),
		[navigation, params]
	)
	// Each switch keeps the params under a new key, and only this route carried the old one: let it
	// go once the route has moved on, not before, or the render still on the old params would find
	// nothing for them (as usePhotoTrail does).
	const key = (rawParams as { p?: unknown } | undefined)?.p
	const previousKey = useRef(key)
	useLayoutEffect(() => {
		const previous = previousKey.current
		if (typeof previous === 'string' && previous !== key) forgetRouteParams(previous)
		previousKey.current = key
	}, [key])

	return (
		<View style={s.container}>
			<CompareView
				// The colour version as the post shows it, marked as there, so the collage is too.
				photo={{ ...params.photo, uri: ColorizeStore.displayUriFor(params.cid, params.photo.uri) }}
				initialMode={params.mode}
				onModeChange={onModeChange}
				target={params.target}
				panoramaYear={params.year}
				colorizing={colorizing}
			/>
		</View>
	)
}

const s = StyleSheet.create({
	container: { flex: 1, backgroundColor: 'black' },
	// 44 pt boxes around 24 pt glyphs: 6 keeps the glyph 16 from the edge, as on the post.
	header: { marginRight: 6 }
})
