package expo.modules.placesui

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Google's place search and place card (Places UI Kit) for JavaScript, as on iOS: the results list
 * under the app's own search field, and the card for a place the list gave no location for.
 * Without the key in the build `isAvailable` is false and the app keeps its own search.
 */
class PlacesUIModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlacesUI")

    Function("isAvailable") {
      appContext.reactContext?.let { PlacesSetup.key(it) } != null
    }

    // The SDK's open-source licences, for the About screen: taken from its AAR at build time (see
    // build.gradle), as Android's SDK has no call for them the way iOS's has.
    AsyncFunction("licenses") {
      appContext.reactContext?.assets?.open("places_licenses.txt")?.use {
        it.readBytes().toString(Charsets.UTF_8)
      } ?: ""
    }

    View(PlaceCardView::class) {
      Prop("placeId") { view: PlaceCardView, placeId: String ->
        view.placeId = placeId
      }
      Prop("dark") { view: PlaceCardView, dark: Boolean ->
        view.dark = dark
      }
      OnViewDidUpdateProps { view: PlaceCardView ->
        view.showIfChanged()
      }
      OnViewDestroys { view: PlaceCardView ->
        view.removeFragment()
      }
      Events("onPlaceLoad", "onPlaceError", "onContentSize")
    }

    View(PlaceSearchResultsView::class) {
      Prop("query") { view: PlaceSearchResultsView, query: String ->
        view.query = query
      }
      Prop("biasLatitude") { view: PlaceSearchResultsView, latitude: Double? ->
        view.biasLatitude = latitude
      }
      Prop("biasLongitude") { view: PlaceSearchResultsView, longitude: Double? ->
        view.biasLongitude = longitude
      }
      Prop("dark") { view: PlaceSearchResultsView, dark: Boolean ->
        view.dark = dark
      }
      // Once all of a render's props are in: a new text searches near the point given with it.
      OnViewDidUpdateProps { view: PlaceSearchResultsView ->
        view.searchIfChanged()
      }
      OnViewDestroys { view: PlaceSearchResultsView ->
        view.removeFragment()
      }
      Events("onChoice", "onSearchError", "onContentSize")
    }
  }
}
