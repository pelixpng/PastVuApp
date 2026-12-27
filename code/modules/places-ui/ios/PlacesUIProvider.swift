import UIKit

/// Where a place Google's card loaded is, for moving whichever map the app shows to it.
public struct PlacesUILocation {
  public let latitude: Double
  public let longitude: Double
  /// Google's recommended viewport, when it knows the place's size.
  public let north: Double?
  public let south: Double?
  public let east: Double?
  public let west: Double?

  public init(
    latitude: Double, longitude: Double,
    north: Double? = nil, south: Double? = nil, east: Double? = nil, west: Double? = nil
  ) {
    self.latitude = latitude
    self.longitude = longitude
    self.north = north
    self.south = south
    self.east = east
    self.west = west
  }
}

/// A place chosen in Google's list of results: its ID, and where it is when the list gave it.
public struct PlacesUIChoice {
  public let placeID: String
  public let location: PlacesUILocation?

  public init(placeID: String, location: PlacesUILocation?) {
    self.placeID = placeID
    self.location = location
  }
}

/// Why Google's list could not search.
public struct PlacesUISearchFailure {
  public let message: String
  /// Google refused the search for the project's quota being used up: the daily cap set in the
  /// Cloud project, which keeps the searches within the free monthly usage. Not a lost connection
  /// or any other failure, which the next search may not meet.
  public let quotaUsedUp: Bool

  public init(message: String, quotaUsedUp: Bool) {
    self.message = message
    self.quotaUsedUp = quotaUsedUp
  }
}

/// Google's list of results for a text (Places UI Kit Place Search), placed under the app's own
/// search field.
@MainActor
public protocol PlacesUISearchResults: AnyObject {
  var controller: UIViewController { get }
  /// Searches for the text, favouring places near the point; an empty text clears the list. Each
  /// search is a billed request: the caller sends a text only once typing has paused.
  func search(_ text: String, nearLatitude latitude: Double?, longitude: Double?)
}

/// Google's own list of search results and place card (Places UI Kit), as the app target provides
/// them.
///
/// Google Maps Platform lets only Places UI Kit be used with a map that is not Google's (Maps
/// Service Specific Terms 16.1): its results come through its own components, never through the
/// plain Places API. So this module holds no Google code. The app target links the SDK as a Swift
/// package, implements this protocol and sets `PlacesUI.provider` at launch, when it has a key.
@MainActor
public protocol PlacesUIProvider: AnyObject {
  /// Google's list of results, empty until the first `search`. `onChoice` as a place is tapped,
  /// `onError` when a search failed, `onHeight` whenever the height the list needs changes.
  func makeSearchResults(
    onChoice: @escaping (PlacesUIChoice) -> Void,
    onError: @escaping (PlacesUISearchFailure) -> Void,
    onHeight: @escaping (CGFloat) -> Void
  ) -> PlacesUISearchResults

  /// Google's compact card for the place, with its attribution. `onLoad` once it has the place,
  /// with where it is, which only the card may give; `onError` otherwise; `onHeight` whenever the
  /// height the card needs at its width changes.
  func makePlaceCard(
    placeID: String,
    onLoad: @escaping (PlacesUILocation) -> Void,
    onError: @escaping (String) -> Void,
    onHeight: @escaping (CGFloat) -> Void
  ) -> UIViewController

  /// The SDK's open-source licences, which its terms want shown in the app.
  var licenses: String { get }
}

public enum PlacesUI {
  /// Set by the app target at launch, before any JavaScript runs, and never again; nil without a
  /// key, and search falls back to the app's own. Read from any thread to tell whether there is
  /// one; its methods run on the main thread.
  nonisolated(unsafe) public static var provider: PlacesUIProvider?
}
