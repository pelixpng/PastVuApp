import ExpoModulesCore
import UIKit

/// Google's place search and place card (Places UI Kit) for JavaScript, through the app target's
/// `PlacesUI.provider`. Without it (no key in the build) `isAvailable` is false.
public class PlacesUIModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PlacesUI")

    Function("isAvailable") { () -> Bool in
      PlacesUI.provider != nil
    }

    // The SDK's open-source licences, for the About screen.
    AsyncFunction("licenses") { () -> String in
      MainActor.assumeIsolated { PlacesUI.provider?.licenses ?? "" }
    }
    .runOnQueue(.main)

    View(PlaceCardView.self) {
      Prop("placeId") { (view: PlaceCardView, placeID: String) in
        view.show(placeID: placeID)
      }
      Prop("dark") { (view: PlaceCardView, dark: Bool) in
        view.setDark(dark)
      }
      Events("onPlaceLoad", "onPlaceError", "onContentSize")
    }

    View(PlaceSearchResultsView.self) {
      Prop("query") { (view: PlaceSearchResultsView, query: String) in
        view.query = query
      }
      Prop("biasLatitude") { (view: PlaceSearchResultsView, latitude: Double?) in
        view.biasLatitude = latitude
      }
      Prop("biasLongitude") { (view: PlaceSearchResultsView, longitude: Double?) in
        view.biasLongitude = longitude
      }
      Prop("dark") { (view: PlaceSearchResultsView, dark: Bool) in
        view.setDark(dark)
      }
      // Once all of a render's props are in: a new text searches near the point given with it.
      OnViewDidUpdateProps { (view: PlaceSearchResultsView) in
        view.searchIfChanged()
      }
      Events("onChoice", "onSearchError", "onContentSize")
    }
  }
}

/// Google's compact card for a place: `onPlaceLoad` once per place with where it is,
/// `onContentSize` with the height the card needs at the view's width. Nothing of the card is
/// clipped: its attribution has to stay whole.
final class PlaceCardView: ExpoView {
  let onPlaceLoad = EventDispatcher()
  let onPlaceError = EventDispatcher()
  let onContentSize = EventDispatcher()
  private var card: UIViewController?
  private var placeID: String?
  private var dark = false

  func show(placeID: String) {
    guard placeID != self.placeID else { return }
    self.placeID = placeID
    card?.view.removeFromSuperview()
    card = nil
    guard let provider = PlacesUI.provider, !placeID.isEmpty else { return }
    var loaded = false
    let card = provider.makePlaceCard(
      placeID: placeID,
      onLoad: { [weak self] location in
        // Once per place: the card may load again as it reappears, and the map must not jump back
        // to it after the user has moved on.
        guard !loaded, self?.placeID == placeID else { return }
        loaded = true
        var body: [String: Any] = ["latitude": location.latitude, "longitude": location.longitude]
        if let north = location.north, let south = location.south, let east = location.east,
          let west = location.west
        {
          body["north"] = north
          body["south"] = south
          body["east"] = east
          body["west"] = west
        }
        self?.onPlaceLoad(body)
      },
      onError: { [weak self] message in
        // A card that has its place stays: loading it again as it reappears may fail offline.
        guard !loaded, self?.placeID == placeID else { return }
        self?.onPlaceError(["message": message])
      },
      onHeight: { [weak self] height in
        guard height > 0 else { return }
        self?.onContentSize(["height": ceil(height)])
      }
    )
    card.view.backgroundColor = .clear
    card.overrideUserInterfaceStyle = dark ? .dark : .light
    addSubview(card.view)
    self.card = card
    attachHosted(card, to: self)
    setNeedsLayout()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if let card { attachHosted(card, to: self) }
  }

  /// The app's own theme, which can differ from the system's: Google's text and attribution stay
  /// readable on the card's background.
  func setDark(_ dark: Bool) {
    self.dark = dark
    card?.overrideUserInterfaceStyle = dark ? .dark : .light
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    card?.view.frame = bounds
  }
}

/// Google's list of results for the text in the app's own search field (Places UI Kit Place
/// Search). The text comes already debounced: every new one is a billed request.
final class PlaceSearchResultsView: ExpoView {
  let onChoice = EventDispatcher()
  let onSearchError = EventDispatcher()
  let onContentSize = EventDispatcher()
  var query = ""
  var biasLatitude: Double?
  var biasLongitude: Double?
  private var searched: String?
  private var dark = false
  private var results: PlacesUISearchResults?

  /// Google's list, made with the first search: nothing of Google's until there is text.
  private func makeResults() -> PlacesUISearchResults? {
    if let results { return results }
    guard let provider = PlacesUI.provider else { return nil }
    let results = provider.makeSearchResults(
      onChoice: { [weak self] choice in
        var body: [String: Any] = ["placeId": choice.placeID]
        if let location = choice.location {
          body["latitude"] = location.latitude
          body["longitude"] = location.longitude
        }
        self?.onChoice(body)
      },
      onError: { [weak self] failure in
        self?.onSearchError(["message": failure.message, "quotaUsedUp": failure.quotaUsedUp])
      },
      onHeight: { [weak self] height in
        self?.onContentSize(["height": ceil(max(height, 0))])
      }
    )
    results.controller.view.backgroundColor = .clear
    results.controller.overrideUserInterfaceStyle = dark ? .dark : .light
    addSubview(results.controller.view)
    attachHosted(results.controller, to: self)
    self.results = results
    return results
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if let results { attachHosted(results.controller, to: self) }
  }

  func searchIfChanged() {
    let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
    guard text != searched else { return }
    searched = text
    // No list made for an empty text; one already there is emptied.
    (text.isEmpty ? results : makeResults())?.search(
      text, nearLatitude: biasLatitude, longitude: biasLongitude)
    setNeedsLayout()
  }

  func setDark(_ dark: Bool) {
    self.dark = dark
    results?.controller.overrideUserInterfaceStyle = dark ? .dark : .light
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    results?.controller.view.frame = bounds
  }
}

/// Makes a hosted SwiftUI controller a child of the view controller showing the React view, as
/// expo-modules-core does for its own SwiftUI views, and lets it go once the view leaves the window.
/// Google's attribution opens its legal notice full screen, which UIKit presents only from a
/// controller in the hierarchy.
@MainActor
private func attachHosted(_ controller: UIViewController, to view: UIView) {
  guard view.window != nil else {
    if controller.parent != nil {
      controller.willMove(toParent: nil)
      controller.removeFromParent()
    }
    return
  }
  var responder: UIResponder? = view.next
  while let next = responder, !(next is UIViewController) { responder = next.next }
  guard let parent = responder as? UIViewController, controller.parent !== parent,
    !(parent is UINavigationController), !(parent is UITabBarController),
    parent.viewIfLoaded.map(view.isDescendant(of:)) ?? false
  else { return }
  if controller.parent != nil {
    controller.willMove(toParent: nil)
    controller.removeFromParent()
  }
  parent.addChild(controller)
  controller.didMove(toParent: parent)
}
