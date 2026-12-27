package expo.modules.placesui

import android.content.Context
import android.view.View
import android.view.ViewGroup
import com.google.android.gms.maps.model.LatLng
import com.google.android.libraries.places.api.model.CircularBounds
import com.google.android.libraries.places.api.model.Place
import com.google.android.libraries.places.api.net.SearchByTextRequest
import com.google.android.libraries.places.widget.AdvancedPlaceSearchFragment
import com.google.android.libraries.places.widget.PlaceSearchFragmentListener
import com.google.android.libraries.places.widget.model.AttributionPosition
import com.google.android.libraries.places.widget.model.Orientation
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher

/**
 * Google's list of places for the text in the app's own search field: Places UI Kit's Advanced
 * Place Search (billed as Places UI Kit Pro, its daily quota in the Cloud project kept within the
 * free monthly usage; the version that lets the buttons on the places go), attribution at its top.
 * The text comes already debounced: every new one is a billed request.
 */
class PlaceSearchResultsView(context: Context, appContext: AppContext) :
  FragmentHostView(context, appContext, R.id.places_ui_search_container, naturalHeight = false) {

  internal val onChoice by EventDispatcher()
  internal val onSearchError by EventDispatcher()

  var query = ""
  var biasLatitude: Double? = null
  var biasLongitude: Double? = null
  var dark = false

  private var searched: String? = null
  private var shownDark: Boolean? = null

  override fun onAttachedAndSettled() = searchIfChanged()

  fun searchIfChanged() {
    val text = query.trim()
    val latitude = biasLatitude
    val longitude = biasLongitude
    if (text.isEmpty() || latitude == null || longitude == null) {
      // No list for an empty text; one already there goes.
      if (fragment != null) removeFragment()
      searched = null
      return
    }
    val list = fragment as? AdvancedPlaceSearchFragment
    if (text == searched && list != null && dark == shownDark) return
    if (!isAttachedToWindow || !PlacesSetup.start(languageContext)) return
    val search = list?.takeIf { dark == shownDark } ?: makeList() ?: return
    searched = text
    // Places near the map's centre first, then anywhere: a town's name finds the town. Open now
    // would leave out every place that is not a business open right now (towns, streets). Ten
    // places: the price is per search, not per place, and the list scrolls. The fields are the
    // content's, whatever is asked here.
    val request =
      SearchByTextRequest.builder(text, listOf(Place.Field.ID, Place.Field.LOCATION))
        .setLocationBias(CircularBounds.newInstance(LatLng(latitude, longitude), 50_000.0))
        .setMaxResultCount(10)
        .setOpenNow(false)
        .setRankPreference(SearchByTextRequest.RankPreference.RELEVANCE)
        .build()
    // Configured once its view is there: before, the fragment has nothing to show it in.
    if (search.view != null) {
      search.configureFromSearchByTextRequest(request)
    } else {
      post { if (fragment === search) search.configureFromSearchByTextRequest(request) }
    }
  }

  private fun makeList(): AdvancedPlaceSearchFragment? {
    val theme = dark
    val list =
      AdvancedPlaceSearchFragment.newInstance(
        // The name and the address only (the name is always there): a line for the type stays
        // empty for a town or a street.
        listOf(AdvancedPlaceSearchFragment.Content.ADDRESS),
        Orientation.VERTICAL,
        PlacesSetup.searchTheme(theme),
      )
    list.selectable = true
    list.preferTruncation = true
    list.attributionPosition = AttributionPosition.TOP
    list.setPlaceActionProvider(NoPlaceActions)
    list.registerListener(
      object : PlaceSearchFragmentListener {
        override fun onLoad(places: List<Place>) {
          // No scroll bar, as on iOS: it would stand over Google's card, inside its border.
          list.view?.let(::hideScrollBars)
          scheduleContentHeight()
        }

        override fun onPlaceSelected(place: Place) {
          choose(place)
        }

        override fun onRequestError(e: Exception) {
          onSearchError(
            mapOf(
              "message" to PlacesSetup.describe(e),
              "quotaUsedUp" to PlacesSetup.isQuotaUsedUp(context, e),
            )
          )
        }
      }
    )
    if (!showFragment { list }) return null
    shownDark = theme
    return list
  }

  /** Every scroll bar in Google's views: its list is a RecyclerView of its own. */
  private fun hideScrollBars(view: View) {
    view.isVerticalScrollBarEnabled = false
    view.isHorizontalScrollBarEnabled = false
    if (view is ViewGroup) for (i in 0 until view.childCount) hideScrollBars(view.getChildAt(i))
  }

  private fun choose(place: Place) {
    val id = place.id ?: return
    val body = mutableMapOf<String, Any>("placeId" to id)
    // Where the place is, when the list gave it; else the card for the place gives it.
    place.location?.let {
      body["latitude"] = it.latitude
      body["longitude"] = it.longitude
    }
    onChoice(body)
  }
}
