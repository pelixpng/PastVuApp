package expo.modules.placesui

import android.content.Context
import com.google.android.libraries.places.api.model.Place
import com.google.android.libraries.places.widget.AdvancedPlaceDetailsCompactFragment
import com.google.android.libraries.places.widget.PlaceLoadListener
import com.google.android.libraries.places.widget.model.Orientation
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher

/**
 * Google's compact card for a place the list gave no location for (Places UI Kit's Advanced Place
 * Details Compact, without buttons): `onPlaceLoad` once per place with where it is, which only the
 * card may give; `onContentSize` with the height it needs. Nothing of it is clipped: its
 * attribution has to stay whole.
 */
class PlaceCardView(context: Context, appContext: AppContext) :
  FragmentHostView(context, appContext, R.id.places_ui_card_container, naturalHeight = true) {

  internal val onPlaceLoad by EventDispatcher()
  internal val onPlaceError by EventDispatcher()

  var placeId = ""
  var dark = false

  private var shown: Pair<String, Boolean>? = null
  /** The place a card has loaded: a card shown again for the theme must not move the map back. */
  private var loadedPlace: String? = null

  override fun onAttachedAndSettled() = showIfChanged()

  fun showIfChanged() {
    val id = placeId
    if (shown == id to dark || id.isEmpty()) return
    if (!isAttachedToWindow || !PlacesSetup.start(languageContext)) return
    var loaded = loadedPlace == id
    val card =
      AdvancedPlaceDetailsCompactFragment.newInstance(
        listOf(
          AdvancedPlaceDetailsCompactFragment.Content.ADDRESS,
          AdvancedPlaceDetailsCompactFragment.Content.RATING,
          AdvancedPlaceDetailsCompactFragment.Content.TYPE,
        ),
        Orientation.HORIZONTAL,
        PlacesSetup.theme(dark),
      )
    card.preferTruncation = false
    card.setPlaceActionProvider(NoPlaceActions)
    card.setPlaceLoadListener(
      object : PlaceLoadListener {
        override fun onSuccess(place: Place) {
          scheduleContentHeight()
          if (loaded || placeId != id) return
          loaded = true
          loadedPlace = id
          val location = place.location
          if (location == null) {
            onPlaceError(mapOf("message" to "The card gave no location"))
            return
          }
          val body =
            mutableMapOf<String, Any>(
              "latitude" to location.latitude,
              "longitude" to location.longitude,
            )
          place.viewport?.let {
            body["north"] = it.northeast.latitude
            body["south"] = it.southwest.latitude
            body["east"] = it.northeast.longitude
            body["west"] = it.southwest.longitude
          }
          onPlaceLoad(body)
        }

        override fun onFailure(e: Exception) {
          // A card that has its place stays: loading it again may fail offline.
          if (loaded || placeId != id) return
          onPlaceError(mapOf("message" to PlacesSetup.describe(e)))
        }
      }
    )
    if (!showFragment { card }) return
    shown = id to dark
    post { if (fragment === card) card.loadWithPlaceId(id) }
  }
}
