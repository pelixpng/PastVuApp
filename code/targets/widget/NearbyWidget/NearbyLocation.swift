import CoreLocation
import Foundation

/// Where the user is, for the nearby widget: the widget's own fix when iOS lets widgets use
/// location (the app is allowed it, and the extension asks for it with NSWidgetWantsLocation), else
/// the newest place known — the widget's last fix, or the last place the app located the user at,
/// which it shares through the App Group (see core/storage/appleTarget.ts) — if under a week old.
/// Nil without location allowed to the app now, or with nothing known.
@MainActor
final class NearbyLocator: NSObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()
  private var continuation: CheckedContinuation<CLLocation?, Never>?

  /// A fix less than this old is used as it is: no new request, which costs battery and time.
  private static let freshEnough: TimeInterval = 15 * 60
  /// An older place is not "near" any more: the widget asks for location instead.
  private static let usableFor: TimeInterval = 7 * 24 * 60 * 60

  func locate() async -> CLLocation? {
    // Location not allowed to the app now (denied, restricted, or back to "ask" after "Allow Once"
    // or with "Ask Next Time"): nothing is sent anywhere, not even a place kept from before.
    let status = manager.authorizationStatus
    guard status == .authorizedWhenInUse || status == .authorizedAlways else { return nil }
    if manager.isAuthorizedForWidgetUpdates {
      if let last = manager.location, Self.age(of: last) < Self.freshEnough { return last }
      if let fix = await requestFix() { return fix }
    }
    return [manager.location, Self.sharedByApp()]
      .compactMap { $0 }
      .filter { Self.age(of: $0) < Self.usableFor }
      .max { $0.timestamp < $1.timestamp }
  }

  private static func age(of location: CLLocation) -> TimeInterval {
    -location.timestamp.timeIntervalSinceNow
  }

  /// A new fix, or nil when none came within a few seconds (a widget has little time for its
  /// timeline) or the request failed.
  private func requestFix() async -> CLLocation? {
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    return await withCheckedContinuation { continuation in
      self.continuation = continuation
      manager.requestLocation()
      Task { @MainActor in
        try? await Task.sleep(nanoseconds: 8_000_000_000)
        self.finish(nil)
      }
    }
  }

  /// Once: whichever comes first of the fix, the failure and the timeout.
  private func finish(_ location: CLLocation?) {
    continuation?.resume(returning: location)
    continuation = nil
  }

  nonisolated func locationManager(
    _ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]
  ) {
    let location = locations.last
    Task { @MainActor in self.finish(location) }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    Task { @MainActor in self.finish(nil) }
  }

  /// The last place the app located the user at: {"latitude": …, "longitude": …, "at": ms}, `at`
  /// being when the fix was taken.
  private static func sharedByApp() -> CLLocation? {
    guard let defaults = UserDefaults(suiteName: "group.com.pelixpng.PastVuApp"),
      let json = defaults.string(forKey: "LastLocation"),
      let data = json.data(using: .utf8),
      let point = try? JSONDecoder().decode(SharedPoint.self, from: data),
      let at = point.at
    else { return nil }
    return CLLocation(
      coordinate: CLLocationCoordinate2D(latitude: point.latitude, longitude: point.longitude),
      altitude: 0, horizontalAccuracy: 100, verticalAccuracy: -1,
      timestamp: Date(timeIntervalSince1970: at / 1000))
  }

  private struct SharedPoint: Decodable {
    let latitude: Double
    let longitude: Double
    let at: Double?
  }
}
