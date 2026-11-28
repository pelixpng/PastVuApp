import MapView, { BoundingBox, Camera, Marker, MapType, Region } from 'react-native-maps'
import { findNodeHandle, LayoutChangeEvent, Platform, StyleSheet, View } from 'react-native'
import { RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useIsFocused, useTheme } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MapMarker } from '../../types/apiPhotoList'
import { markerKey } from '../../services/mapMarkers'
import { wrapLongitude } from '../../utils/getMapData'
import { ClusterMarker } from './ClusterMarker'
import { AttributionCorner } from './attribution'
import { YEARS_SLIDER_HEIGHT } from './YearsSlider'
import { placeGoogleAttribution } from '../../../modules/window-region'

// MapKit draws the logo about 10 pt inside the margin; this puts it 16 pt from the edge, like the
// Yandex logo.
const APPLE_LOGO_LEFT = 6
// In a wide window the logo sits over the map panel's rounded corner. In line with the panel's
// straight edge the apple looked like it stuck out past the corner, so it goes a little further in.
const WIDE_LOGO_INSET = 4
/**
 * How long after a new width the map's view is read again (see onLayout): the layout reaches JS
 * before the native map has taken its new size, and the visible region read sooner would be the
 * old one.
 */
const RESIZE_SETTLE_MS = 250
/** Google's logo, in the corner, goes above its copyright line, as high as this. */
const COPYRIGHT_ROOM = 18
/** The copyright, at the left above the panel's card, goes above the logo, as high as this. */
const LOGO_ROOM = 30

/**
 * The region as react-native-maps reports it on Android after a move (OnRegionChangeEvent
 * payLoadFor): the centre of Google's LatLngBounds, its longitude wrapped as LatLng wraps it, and
 * the bounds' spans as they are.
 */
const regionFromBounds = ({ northEast, southWest }: BoundingBox): Region => ({
  latitude: (northEast.latitude + southWest.latitude) / 2,
  longitude: wrapLongitude(
    southWest.longitude <= northEast.longitude
      ? (northEast.longitude + southWest.longitude) / 2
      : (northEast.longitude + 360 + southWest.longitude) / 2,
  ),
  latitudeDelta: northEast.latitude - southWest.latitude,
  longitudeDelta: northEast.longitude - southWest.longitude,
})

type Props = {
  mapRef: RefObject<MapView | null>
  markers: MapMarker[]
  mapType: MapType
  mapMarkerType: string
  initialRegion: Region
  /**
   * Where a map built again in this session starts instead of `initialRegion` (see
   * PhotoMap.camera): a region is a box fitted into the view, which need not give back the zoom the
   * last map was left at.
   */
  initialCamera?: Camera
  onRegionChangeComplete: (region: Region) => void
  /** The camera after each move, for the next map to start from. */
  onCameraChange?: (camera: Camera) => void
  onShowPhoto: (cid: string, title: string) => void
  onGoToLocation: (lat: number, lng: number) => void
  /** The wide layout's map, with the panel in the left column. */
  wide?: boolean
  /** The map runs down to the bottom of the screen, behind its panel. */
  toScreenBottom?: boolean
  /**
   * The bottom-right corner, when it is clear: Google's logo goes there instead of above the panel.
   */
  attributionCorner?: AttributionCorner
  /**
   * How far up from the map's bottom edge something covers it, in points: its panel, or the
   * nearby-photos sheet. Without it, the years slider does (iPhone Duo's cover display). The
   * attribution goes just above it.
   */
  bottomInset?: number
}

export const GoogleAppleMaps = ({
  mapRef,
  markers,
  mapType,
  mapMarkerType,
  initialRegion,
  initialCamera,
  onRegionChangeComplete,
  onCameraChange,
  onShowPhoto,
  onGoToLocation,
  wide,
  toScreenBottom,
  attributionCorner,
  bottomInset,
}: Props) => {
  const { colors, names } = useTheme()
  const { bottom: safeBottom } = useSafeAreaInsets()
  // The map stays in the window under the other tabs and under the screens pushed over them, and
  // while the blue dot is on, the location keeps updating (on Android at high accuracy every 5 s).
  // So the dot is shown only while the map is in front.
  const isFocused = useIsFocused()
  // The camera to start from, taken once and passed only until the map is ready: AIRMap applies an
  // initialCamera it has not used yet whenever one comes, so one arriving with a later render (the
  // first camera reported this session) would move the map back under the user's finger.
  const [startCamera] = useState(initialCamera)
  const [ready, setReady] = useState(false)
  // On Android the map is built only once its place has a size. react-native-maps applies the start
  // as the Google map comes up, and a view with no size yet cannot take it: it leaves the camera at
  // zoom 10 over the region's centre (or where Google starts, for a camera) and would apply the
  // start after the first layout, through a shadow node the New Architecture never uses (MapView
  // updateExtraData). A map built behind another tab came up so, as one is when the provider is
  // changed in the settings: on the whole city after OpenStreetMap close in on a street.
  const [placed, setPlaced] = useState(Platform.OS !== 'android')
  const onPlaceLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout
    if (width > 0 && height > 0) setPlaced(true)
  }
  // A fold, a turn or a resized window changes the map's size without moving its camera, and Google
  // Maps on Android reports no move then: the markers for the new view would wait for the user to
  // move the map, as the map screen keeps the same map through a fold rather than building a new
  // one. So the view is read again and sent on, as a move would send it (the store ignores an
  // unchanged region). Only for a new width: the keyboard changes the height alone, as the narrow
  // window's tab bar hides under it, and must not fetch again. The first layout is the map's start,
  // which reports its region by itself.
  const mapWidth = useRef<number | undefined>(undefined)
  const resizeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Until the map is up, react-native-maps' Android view has no Google map to read the view from:
  // getMapBoundaries would throw on the UI thread and take the app down. Nothing is lost by
  // waiting, as the map reports its first region by itself once up, already at the new size.
  const mapReady = useRef(false)
  useEffect(() => () => clearTimeout(resizeTimer.current), [])
  const onLayout = (e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout
    const previous = mapWidth.current
    mapWidth.current = width
    if (previous === undefined || previous === width) return
    clearTimeout(resizeTimer.current)
    resizeTimer.current = setTimeout(() => {
      if (!mapReady.current) return
      // Its place from the right edge is counted from the map's width. The latest one: the layout
      // came with the one from before the fold or the turn.
      latestMove.current()
      mapRef.current
        ?.getMapBoundaries()
        .then(bounds => onRegionChangeComplete(regionFromBounds(bounds)))
        .catch(() => undefined)
    }, RESIZE_SETTLE_MS)
  }
  // Apple's terms require the Apple Maps logo and its legal link to stay visible. MapKit draws
  // them in the bottom-left corner, inside the map's layout margins, which is where the map's panel
  // covers them. The margins lift them just above it, where the Yandex logo sits too. Where the map
  // runs down to the bottom of the screen, MapKit already keeps the home indicator's safe area clear
  // on its own.
  const attributionPadding =
    Platform.OS === 'ios'
      ? {
          top: 0,
          right: 0,
          left: wide ? APPLE_LOGO_LEFT + WIDE_LOGO_INSET : APPLE_LOGO_LEFT,
          bottom: (bottomInset ?? YEARS_SLIDER_HEIGHT) - (toScreenBottom ? safeBottom : 0),
        }
      : undefined

  // Google's terms require its logo and copyright in sight too. On Android they stand at the map's
  // bottom, behind the panel: lifted above it, as Apple's are by the margins on iOS. In a wide window
  // both stand in the free right corner; a photo's panel covers it, and they go above the card at
  // the left.
  const inset = bottomInset ?? 0
  const cornerRight = attributionCorner?.right
  const cornerBottom = attributionCorner?.bottom ?? 0
  const moveAttribution = useCallback(() => {
    const tag = Platform.OS === 'android' && mapReady.current ? findNodeHandle(mapRef.current) : null
    if (tag == null) return
    if (cornerRight !== undefined) {
      placeGoogleAttribution(tag, cornerBottom + COPYRIGHT_ROOM, cornerBottom, cornerRight, null)
    } else if (wide) {
      placeGoogleAttribution(tag, inset, inset + LOGO_ROOM, null, 16)
    } else {
      placeGoogleAttribution(tag, inset, inset, null, null)
    }
  }, [mapRef, inset, wide, cornerRight, cornerBottom])
  const latestMove = useRef(moveAttribution)
  useLayoutEffect(() => {
    latestMove.current = moveAttribution
  }, [moveAttribution])
  useEffect(moveAttribution, [moveAttribution, ready])

  const mapView = (
    <MapView
      ref={mapRef}
      style={s.flexOne}
      // Android only, where the missed markers were seen; Apple's map on iOS does without it.
      onLayout={Platform.OS === 'android' ? onLayout : undefined}
      mapPadding={attributionPadding}
      userInterfaceStyle={names.themeName}
      customMapStyle={colors.MapTheme}
      onRegionChangeComplete={region => {
        onRegionChangeComplete(region)
        if (onCameraChange) {
          mapRef.current
            ?.getCamera()
            .then(onCameraChange)
            .catch(() => undefined)
        }
      }}
      showsUserLocation={isFocused}
      showsMyLocationButton={false}
      // With a camera to start from, the region goes on Android: the map there applies a region
      // after the camera it was built with (MapView applyBridgedProps), and the region, fitted into
      // the view, would replace the camera (see PhotoMap.camera).
      initialRegion={Platform.OS === 'android' && startCamera ? undefined : initialRegion}
      // On iOS applied after the region, which it then overrides (AIRMap beginLoading).
      initialCamera={ready ? undefined : startCamera}
      onMapReady={() => {
        mapReady.current = true
        setReady(true)
      }}
      // The logo may come with the first picture only.
      onMapLoaded={Platform.OS === 'android' ? moveAttribution : undefined}
      showsPointsOfInterests={false}
      loadingBackgroundColor={colors.backgroundApp}
      moveOnMarkerPress={false}
      rotateEnabled={false}
      cameraZoomRange={{
        minCenterCoordinateDistance: 100,
        maxCenterCoordinateDistance: 10000000,
        animated: false,
      }}
      mapType={mapType}>
      {markers.map(marker => {
        if (marker._type === 'photo') {
          return (
            <Marker
              // Keyed by identity, not by array index: the list mixes photos and clusters, so an
              // index key made React reuse a photo's marker for a cluster and vice versa.
              key={markerKey(marker)}
              coordinate={marker.location}
              tracksViewChanges={false}
              rotation={marker.dir}
              pinColor={marker.color}
              onPress={() => onShowPhoto(marker.cid, marker.title)}
              style={
                Platform.OS === 'ios' && {
                  transform: [{ rotate: `${marker.dir}deg` }],
                }
              }
              image={
                mapMarkerType === 'new'
                  ? { uri: names.themeName === 'light' ? marker.marker[0] : marker.marker[1] }
                  : undefined
              }
            />
          )
        } else {
          return (
            <Marker
              key={markerKey(marker)}
              coordinate={marker.location}
              tracksViewChanges={false}
              image={
                Platform.OS === 'android'
                  ? { uri: names.themeName === 'light' ? marker.marker[0] : marker.marker[1] }
                  : undefined
              }
              onPress={() => onGoToLocation(marker.location.latitude, marker.location.longitude)}>
              {Platform.OS === 'ios' && (
                <ClusterMarker count={marker.count} borderColor={colors.markerBorder} />
              )}
            </Marker>
          )
        }
      })}
    </MapView>
  )
  if (Platform.OS !== 'android') return mapView
  return (
    <View style={s.flexOne} onLayout={placed ? undefined : onPlaceLayout}>
      {placed && mapView}
    </View>
  )
}

const s = StyleSheet.create({
  flexOne: { flex: 1 },
})
