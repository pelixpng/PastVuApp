package expo.modules.placesui

import android.content.Context
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.google.android.gms.common.api.ApiException
import com.google.android.libraries.places.api.Places
import com.google.android.libraries.places.api.model.Place
import com.google.android.libraries.places.widget.model.CornerPlaceAction
import com.google.android.libraries.places.widget.model.PlaceAction
import com.google.android.libraries.places.widget.model.PlaceActionProvider
import java.util.Locale

/**
 * The key, Places' setup, and what the list and the card share.
 *
 * Google Maps Platform allows only Places UI Kit beside a map that is not Google's (Maps Service
 * Specific Terms 16.1): the results are Google's own components with their attribution untouched,
 * never the plain Places API, whose content must not be used with a non-Google map (15.2). Nothing
 * is stored.
 */
internal object PlacesSetup {
  private var startedWith: Pair<String, Locale>? = null

  /** The key the build carries (`PLACES_UI_API_KEY`, see plugins/withApiKeys.js), or null. */
  fun key(context: Context): String? {
    val info = try {
      context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
    } catch (_: PackageManager.NameNotFoundException) {
      return null
    }
    return info.metaData?.getString("PLACES_UI_API_KEY")?.takeIf {
      it.isNotBlank() && !it.startsWith("\${")
    }
  }

  /**
   * Places set up with the key, answering in the app's language (it may differ from the system's);
   * set up again once that changes. False without a key.
   */
  fun start(context: Context): Boolean {
    val key = key(context) ?: return false
    val locale = context.resources.configuration.locales[0]
    if (startedWith != key to locale || !Places.isInitialized()) {
      Places.initializeWithNewPlacesApiEnabled(context.applicationContext, key, locale)
      startedWith = key to locale
    }
    return true
  }

  /** Google's light or dark colours by the app's theme, which may differ from the system's. */
  fun theme(dark: Boolean): Int = if (dark) R.style.PastVuPlacesDark else R.style.PastVuPlacesLight

  /** The same for the search list, without the empty gaps in its rows (see styles.xml). */
  fun searchTheme(dark: Boolean): Int =
    if (dark) R.style.PastVuPlacesSearchDark else R.style.PastVuPlacesSearchLight

  /** Whether the device has a connection, to tell a used-up quota from a lost connection. */
  fun isOnline(context: Context): Boolean {
    val connectivity = context.getSystemService(ConnectivityManager::class.java) ?: return true
    val capabilities = connectivity.getNetworkCapabilities(connectivity.activeNetwork) ?: return false
    return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
  }

  /** The error as text, with its status code when it carries one. */
  fun describe(error: Exception): String {
    val status = (error as? ApiException)?.statusCode
    return listOfNotNull(error.javaClass.simpleName, status?.toString(), error.message)
      .joinToString(": ")
  }

  /**
   * Refused for the project's daily quota used up (Places UI Kit Pro, the same quota as iOS's), while
   * online. As measured (SDK 5.3.0, December 2026, the cap set to 0 in the Cloud project): an
   * ApiException with the general status 13 and "Google Maps Places UI Kit Error: The number of
   * requests has exceeded the usage limits for the API. (limit:
   * PlacesUiKitAdvancedQueryRequestsPerDayPerProject)". Its daily limit only, not a per-minute one,
   * which passes; and PlacesStatusCodes.OVER_QUERY_LIMIT, should a later version report that.
   */
  fun isQuotaUsedUp(context: Context, error: Exception): Boolean {
    val status = (error as? ApiException)?.statusCode
    val text = error.message.orEmpty()
    val quota = status == OVER_QUERY_LIMIT ||
      (text.contains("exceeded the usage limits") && text.contains("PerDay"))
    return quota && isOnline(context)
  }

  /** PlacesStatusCodes.OVER_QUERY_LIMIT. */
  private const val OVER_QUERY_LIMIT = 9010
}

/**
 * No buttons on the places: Google's own (open in Google Maps, directions, call) take the user out
 * of the app, and a tap on the place already shows it on the map. Only the Advanced (Pro)
 * components let them go.
 */
internal object NoPlaceActions : PlaceActionProvider {
  override fun getMainPlaceActions(place: Place): List<PlaceAction> = emptyList()

  override fun getCornerPlaceActions(place: Place): List<CornerPlaceAction> = emptyList()

  override fun addPlaceActionsChangedListener(listener: PlaceActionProvider.OnChangedListener) = Unit

  override fun removePlaceActionsChangedListener(listener: PlaceActionProvider.OnChangedListener) =
    Unit
}
