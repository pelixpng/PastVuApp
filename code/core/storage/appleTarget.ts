import { ExtensionStorage } from '@bacons/apple-targets'

export const IosTargetStorage = new ExtensionStorage('group.com.pelixpng.PastVuApp')

/** How far the user has to have moved for the nearby widget to look again, in degrees (~1 km). */
const WIDGET_MOVE = 0.01
let widgetLocation: { latitude: number; longitude: number } | null = null

/**
 * The place the app last located the user at, and when (`at`, ms), for the iOS nearby widget: it
 * uses it when it may not locate the user itself, for up to a week. Its photos are looked for again
 * only after a move of about a kilometre.
 */
export const shareLocationWithWidget = (latitude: number, longitude: number, at: number) => {
  if (
    widgetLocation &&
    Math.abs(widgetLocation.latitude - latitude) < WIDGET_MOVE &&
    Math.abs(widgetLocation.longitude - longitude) < WIDGET_MOVE
  )
    return
  widgetLocation = { latitude, longitude }
  IosTargetStorage.set('LastLocation', JSON.stringify({ latitude, longitude, at }))
  ExtensionStorage.reloadWidget('NearbyWidget')
}

/** Location not allowed (any more): the widget keeps no place of the user's from before. */
export const forgetWidgetLocation = () => {
  widgetLocation = null
  IosTargetStorage.remove('LastLocation')
  ExtensionStorage.reloadWidget('NearbyWidget')
}
