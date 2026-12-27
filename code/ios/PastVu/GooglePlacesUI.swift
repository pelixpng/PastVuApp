import CoreLocation
import GooglePlacesSwift
import Network
// Internal, as ExpoModulesProvider.swift in this target imports it: the two must agree.
internal import PlacesUIBridge
import SwiftUI
import UIKit

/// Google's place search results and place card (Places UI Kit, GooglePlacesSwift 11.2.0: the
/// last version for iOS 16), for `modules/places-ui`.
///
/// Google Maps Platform allows only Places UI Kit beside a map that is not Google's (Maps Service
/// Specific Terms 16.1): the results are Google's own Advanced Place Search list under the app's field, and
/// where the chosen place is comes from that list, or from Google's card for it, shown with its
/// attribution untouched (16.3(d), 16.4). Never through the plain Places API (no `fetchPlace` or
/// `searchByText`), whose content must not be used with a non-Google map (15.2). Nothing is stored:
/// coordinates from UI Kit may be cached for 30 days at most (16.2).
@MainActor
final class GooglePlacesUI: PlacesUIProvider {

  /// Gives Google the key and the module its provider. Without a key in the build there is no
  /// provider, and the app keeps its own search.
  static func register() {
    let key = Bundle.main.object(forInfoDictionaryKey: "PLACES_UI_API_KEY") as? String ?? ""
    guard !key.isEmpty, !key.hasPrefix("$(") else { return }
    guard PlacesClient.provideAPIKey(key) else { return }
    NetworkPath.start()
    PlacesUI.provider = GooglePlacesUI()
  }

  var licenses: String { PlacesClient.openSourceLicenseInfo }

  func makeSearchResults(
    onChoice: @escaping (PlacesUIChoice) -> Void,
    onError: @escaping (PlacesUISearchFailure) -> Void,
    onHeight: @escaping (CGFloat) -> Void
  ) -> PlacesUISearchResults {
    GoogleSearchResults(onChoice: onChoice, onError: onError, onHeight: onHeight)
  }

  func makePlaceCard(
    placeID: String,
    onLoad: @escaping (PlacesUILocation) -> Void,
    onError: @escaping (String) -> Void,
    onHeight: @escaping (CGFloat) -> Void
  ) -> UIViewController {
    let card = PlaceCard(
      query: PlaceDetailsQuery(identifier: .placeID(placeID)),
      onLoad: onLoad,
      onError: onError,
      onHeight: onHeight
    )
    let hosting = UIHostingController(rootView: card)
    // The React Native view gives the place; no insets of the window's own inside the card.
    hosting.safeAreaRegions = []
    return hosting
  }
}

/// The text being searched, for Google's list to follow: each new request is a new search.
private final class SearchResultsModel: ObservableObject {
  @Published var request: PlaceSearchViewRequest?
}

/// Google's list of results under the app's own search field: Places UI Kit's Advanced Place Search,
/// the version that lets the buttons on the places go (billed as Places UI Kit Pro, its daily quota
/// in the Cloud project kept within the free monthly usage).
@MainActor
private final class GoogleSearchResults: PlacesUISearchResults {
  let controller: UIViewController
  private let model = SearchResultsModel()

  init(
    onChoice: @escaping (PlacesUIChoice) -> Void,
    onError: @escaping (PlacesUISearchFailure) -> Void,
    onHeight: @escaping (CGFloat) -> Void
  ) {
    let hosting = UIHostingController(
      rootView: SearchResultsList(
        model: model, onChoice: onChoice, onError: onError, onHeight: onHeight)
    )
    hosting.safeAreaRegions = []
    controller = hosting
  }

  func search(_ text: String, nearLatitude latitude: Double?, longitude: Double?) {
    guard !text.isEmpty, let latitude, let longitude else {
      model.request = nil
      return
    }
    // Places near the map's centre first, then anywhere: a town's name finds the town.
    // isOpenNow is true by default, which would leave out every place that is not a business open
    // right now (towns, streets); distance ranking would put the nearest namesake first. Ten places:
    // the price is per search, not per place, and the list scrolls.
    model.request = .searchByText(
      SearchByTextRequest(
        textQuery: text,
        placeProperties: [.displayName, .coordinate],
        locationBias: CircularCoordinateRegion(
          center: CLLocationCoordinate2D(latitude: latitude, longitude: longitude),
          radius: 50_000
        ),
        maxResultCount: 10,
        isOpenNow: false,
        rankPreference: .relevance
      )
    )
  }
}

/// Whether the device has a connection, to tell a used-up quota from a lost connection.
@MainActor
enum NetworkPath {
  private static let monitor = NWPathMonitor()
  /// At launch, so that the path is known by the first search.
  static func start() { monitor.start(queue: .main) }
  static var isOnline: Bool { monitor.currentPath.status == .satisfied }
}

extension PlacesError {
  /// Refused for the project's daily quota used up. As measured (SDK 11.2.0, December 2026, the
  /// cap set in the Cloud project to 0 and then to 1, below the day's use): Places UI Kit deducts
  /// the quota before each search, Google answers that with HTTP 429, and the SDK reports
  /// `.server("There was an issue authenticating the request. Please try again.")`, its words for
  /// any refusal of that step. So that counts only while the device is online. The SDK's own quota
  /// codes count as well, should a later version report them; a burst from one device
  /// (deviceRateLimitExceeded) passes in a moment and does not.
  @MainActor
  fileprivate var isQuotaUsedUp: Bool {
    switch self {
    case .usageLimitExceeded, .rateLimitExceeded:
      return true
    case .server(let message):
      return message.contains("authenticating the request") && NetworkPath.isOnline
    default:
      return false
    }
  }
}

/// Google's list, attribution at its top. The app sizes the view by the height reported, up to the
/// room above the keyboard; a longer list scrolls inside it from its top, so the attribution is
/// where the list starts, never cut off above it.
private struct SearchResultsList: View {
  @ObservedObject var model: SearchResultsModel
  let onChoice: (PlacesUIChoice) -> Void
  let onError: (PlacesUISearchFailure) -> Void
  let onHeight: (CGFloat) -> Void

  var body: some View {
    ScrollView(.vertical) {
      Group {
        if let request = model.request {
          AdvancedPlaceSearchView(
            orientation: .vertical,
            request: Binding(get: { request }, set: { model.request = $0 }),
            configuration: AdvancedPlaceSearchConfiguration(
              // The name and address only: Google keeps a line for the place's type on every row,
              // left empty for a city or a street, whose type it doesn't show.
              content: [.address()],
              preferTruncation: true,
              theme: PlacesMaterialTheme(),
              attributionPosition: .top,
              selectable: true
            )
          )
          // No buttons on the places: Google's own (open in Google Maps, directions) take the user
          // out of the app, and a tap on the place already shows it on the map.
          .cornerActions { _ in [] }
          .mainActions { _ in [] }
          .onPlaceSelected { place in choose(place) }
          .onRequestError { error in
            onError(
              PlacesUISearchFailure(
                message: String(describing: error), quotaUsedUp: error.isQuotaUsedUp))
          }
        } else {
          Color.clear.frame(height: 0)
        }
      }
      // All of the list's own height, measured: the view around it follows.
      .fixedSize(horizontal: false, vertical: true)
      .background(
        GeometryReader { geometry in
          Color.clear
            .onAppear { onHeight(geometry.size.height) }
            .onChange(of: geometry.size.height) { onHeight($0) }
        }
      )
    }
    // Scrolls only when the list is taller than its view; dragging it puts the keyboard away, which
    // leaves more room for it. No scroll bar: it would stand over Google's card, inside its border.
    .scrollIndicators(.hidden)
    .scrollBounceBehavior(.basedOnSize)
    .scrollDismissesKeyboard(.immediately)
  }

  private func choose(_ place: Place) {
    guard let placeID = place.placeID else { return }
    let location = place.location
    // Where the place is, when the list gave it; else the card for the place gives it.
    let known =
      CLLocationCoordinate2DIsValid(location) && (location.latitude != 0 || location.longitude != 0)
    let viewport = place.viewportInfo
    onChoice(
      PlacesUIChoice(
        placeID: placeID,
        location: known
          ? PlacesUILocation(
            latitude: location.latitude,
            longitude: location.longitude,
            north: viewport?.northEast.latitude,
            south: viewport?.southWest.latitude,
            east: viewport?.northEast.longitude,
            west: viewport?.southWest.longitude
          )
          : nil
      )
    )
  }
}

/// Google's compact card for the chosen place, for when the list did not say where it is: its name,
/// address, rating and type, no photos (the photo quota is 0). The Advanced version (Places UI Kit
/// Pro), which lets its buttons go. Reports where the place is once the card has loaded it, and the
/// height the card needs at its width.
private struct PlaceCard: View {
  @State var query: PlaceDetailsQuery
  let onLoad: (PlacesUILocation) -> Void
  let onError: (String) -> Void
  let onHeight: (CGFloat) -> Void

  var body: some View {
    AdvancedPlaceDetailsCompactView(
      orientation: .horizontal,
      query: $query,
      configuration: AdvancedPlaceDetailsCompactConfiguration(
        content: [.name(), .address(), .rating(), .type()],
        preferTruncation: false,
        theme: PlacesMaterialTheme()
      ),
      placeDetailsCallback: { result in
        DispatchQueue.main.async { report(result) }
      }
    )
    // No buttons, as on the list: the place is shown on the app's map, not in Google Maps.
    .cornerActions { _ in [] }
    .mainActions { _ in [] }
    // Its own full height whatever it is given, measured: the view around it follows, so the
    // attribution at the bottom is never cut off.
    .fixedSize(horizontal: false, vertical: true)
    .background(
      GeometryReader { geometry in
        Color.clear
          .onAppear { onHeight(geometry.size.height) }
          .onChange(of: geometry.size.height) { onHeight($0) }
      }
    )
    .frame(maxHeight: .infinity, alignment: .top)
  }

  private func report(_ result: PlaceDetailsResult) {
    guard let place = result.place else {
      onError(result.error.map { String(describing: $0) } ?? "The card loaded no place")
      return
    }
    let location = place.location
    guard CLLocationCoordinate2DIsValid(location), location.latitude != 0 || location.longitude != 0
    else {
      onError("The card gave no location")
      return
    }
    let viewport = place.viewportInfo
    onLoad(
      PlacesUILocation(
        latitude: location.latitude,
        longitude: location.longitude,
        north: viewport?.northEast.latitude,
        south: viewport?.southWest.latitude,
        east: viewport?.northEast.longitude,
        west: viewport?.southWest.longitude
      )
    )
  }
}
