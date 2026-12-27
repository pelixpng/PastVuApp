import CoreLocation
import SwiftUI
import WidgetKit

/// A photo near the user: what a row of the widget shows.
struct NearbyItem: Identifiable {
  let id: String
  let title: String
  let year: Int?
  /// Metres from the user.
  let distance: Double
  let imageData: Data?
}

/// The city and the district in it: "Saint Petersburg" and "Dvortsovy".
struct WidgetPlace {
  let city: String
  let district: String?
}

struct NearbyEntry: TimelineEntry {
  enum State {
    case photos([NearbyItem])
    /// No place to search around: location not allowed, nothing shared by the app yet.
    case noLocation
    /// Nothing within reach of the server's search.
    case empty
    /// No connection, or the server failed.
    case failed
  }

  let date: Date
  /// Where the user is, as Apple's Weather shows it. Nil when unknown (no location, or the place
  /// could not be named in time).
  var place: WidgetPlace? = nil
  let state: State
}

/// The photos nearest the user (PastVu's photo.giveNearestPhotos, as the app's nearby sheet asks),
/// each with its small /h/ thumbnail, nearest first. Refreshed every half an hour, as the user
/// moves; sooner after a failure.
struct NearbyProvider: TimelineProvider {
  static let limit = 5

  func placeholder(in context: Context) -> NearbyEntry {
    NearbyEntry(date: Date(), place: WidgetText.samplePlace, state: .photos(Self.samples()))
  }

  func getSnapshot(in context: Context, completion: @escaping (NearbyEntry) -> Void) {
    if context.isPreview {
      completion(
        NearbyEntry(date: Date(), place: WidgetText.samplePlace, state: .photos(Self.samples())))
      return
    }
    Task { completion(await Self.load(count: Self.rows(for: context.family))) }
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<NearbyEntry>) -> Void) {
    Task {
      let entry = await Self.load(count: Self.rows(for: context.family))
      let minutes: Double
      if case .failed = entry.state { minutes = 15 } else { minutes = 30 }
      completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(minutes * 60))))
    }
  }

  /// How many photos a family shows (NearbyEntryView lays out at most that many).
  static func rows(for family: WidgetFamily) -> Int {
    family == .systemMedium ? 2 : limit
  }

  /// Short limits: a widget's timeline has to be done in seconds, and a slow network must not keep
  /// the old entry (or the placeholder) on screen.
  private static let session: URLSession = {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.timeoutIntervalForRequest = 10
    configuration.timeoutIntervalForResource = 15
    return URLSession(configuration: configuration)
  }()

  private static func load(count: Int) async -> NearbyEntry {
    let locator = await NearbyLocator()
    guard let location = await locator.locate() else {
      return NearbyEntry(date: Date(), state: .noLocation)
    }
    // Only the point rounded to about 100 m leaves the device, to PastVu and to Apple's geocoder
    // alike: enough to find what is near and to name the place, no more of where the user is than
    // that. The distances in the rows are measured from the exact one, here.
    let rough = Self.roughly(location)
    // The place is named while the photos load.
    async let named = placeName(for: rough)
    let found = await nearest(to: rough.coordinate)
    let place = await named
    guard let photos = found else {
      return NearbyEntry(date: Date(), place: place, state: .failed)
    }
    if photos.isEmpty { return NearbyEntry(date: Date(), place: place, state: .empty) }
    let shown = Array(photos.prefix(count))
    let images = await thumbnails(for: shown.map { $0.file })
    let items = shown.enumerated().map { index, photo in
      NearbyItem(
        id: String(photo.cid),
        title: photo.title,
        year: photo.year,
        distance: location.distance(
          from: CLLocation(latitude: photo.geo[0], longitude: photo.geo[1])),
        imageData: images[index]
      )
    }
    return NearbyEntry(date: Date(), place: place, state: .photos(items))
  }

  /// The city and its district, in the widget's language, from Apple's reverse geocoding; nil
  /// without an answer within a few seconds (the photos are shown without it then).
  private static func placeName(for location: CLLocation) async -> WidgetPlace? {
    await withTaskGroup(of: WidgetPlace?.self) { group in
      group.addTask {
        guard
          let mark = try? await CLGeocoder().reverseGeocodeLocation(
            location, preferredLocale: Locale(identifier: WidgetText.code)
          ).first,
          let city = mark.locality ?? mark.administrativeArea ?? mark.name
        else { return nil }
        let district = shortDistrict(mark.subLocality).flatMap { $0 == city ? nil : $0 }
        return WidgetPlace(city: city, district: district)
      }
      group.addTask {
        try? await Task.sleep(nanoseconds: 6_000_000_000)
        return nil
      }
      let first = await group.next() ?? nil
      group.cancelAll()
      return first
    }
  }

  /// The district's own name, without the administrative words around it ("муниципальный округ
  /// Дворцовый округ", "Munitsipal'nyy okrug Dvortsovyy okrug" → "Дворцовый", "Dvortsovyy";
  /// "Petrogradsky District" → "Petrogradsky"), as a place is called; nil when nothing is left but a
  /// number ("муниципальный округ № 78" says nothing to the user).
  static func shortDistrict(_ name: String?) -> String? {
    guard var name else { return nil }
    let words = [
      "внутригородское муниципальное образование", "муниципальное образование",
      "муниципальный округ", "поселение", "округ", "район",
      "munitsipal'nyy okrug", "munitsipal’nyy okrug", "munitsipalnyy okrug", "municipal okrug",
      "municipal district", "okrug", "rayon", "district",
    ]
    for word in words {
      name = name.replacingOccurrences(
        of: "(?<![\\p{L}'’])" + NSRegularExpression.escapedPattern(for: word) + "(?![\\p{L}'’])",
        with: " ", options: [.regularExpression, .caseInsensitive])
    }
    let short = name.split(whereSeparator: { $0 == " " || $0 == "," }).joined(separator: " ")
    guard short.contains(where: \.isLetter) else { return nil }
    return short.prefix(1).uppercased() + short.dropFirst()
  }

  private struct Response: Decodable {
    let result: Result
    struct Result: Decodable { let photos: [Photo]? }
  }

  private struct Photo: Decodable {
    let cid: Int
    let title: String
    let year: Int?
    let file: String
    let geo: [Double]
  }

  /// The location rounded to three decimals: to about 100 m.
  private static func roughly(_ location: CLLocation) -> CLLocation {
    CLLocation(
      latitude: (location.coordinate.latitude * 1000).rounded() / 1000,
      longitude: (location.coordinate.longitude * 1000).rounded() / 1000)
  }

  /// Nil when the request failed.
  private static func nearest(to point: CLLocationCoordinate2D) async -> [Photo]? {
    let latitude = point.latitude
    let longitude = point.longitude
    var components = URLComponents(string: "https://api.pastvu.com/api2")!
    components.queryItems = [
      URLQueryItem(name: "method", value: "photo.giveNearestPhotos"),
      URLQueryItem(
        name: "params",
        value: "{\"geo\":[\(latitude),\(longitude)],\"limit\":\(limit)}"),
    ]
    guard let url = components.url,
      let (data, response) = try? await session.data(from: url),
      (response as? HTTPURLResponse)?.statusCode == 200,
      let decoded = try? JSONDecoder().decode(Response.self, from: data)
    else { return nil }
    return (decoded.result.photos ?? []).filter { $0.geo.count == 2 }
  }

  /// The thumbnails in the order of the files given; nil for one that did not load.
  private static func thumbnails(for files: [String]) async -> [Data?] {
    await withTaskGroup(of: (Int, Data?).self) { group in
      for (index, file) in files.enumerated() {
        group.addTask {
          // The 246 px /h/ thumbnail covers a 90 pt cell; /d/ costs over ten times the bytes.
          guard let url = URL(string: "https://img.pastvu.com/h/\(file)"),
            let (data, _) = try? await session.data(from: url)
          else { return (index, nil) }
          return (index, data)
        }
      }
      var images = [Data?](repeating: nil, count: files.count)
      for await (index, data) in group { images[index] = data }
      return images
    }
  }

  /// The widget gallery's preview: the history widget's sample photos, as if near.
  static func samples() -> [NearbyItem] {
    let samples: [(String, String, Int, Double)] = [
      ("historyListPreviewFirst", "Площадь свободы", 1965, 120),
      ("historyListPreviewSecond", "Возможно старейшее фото Москвы", 1842, 340),
      ("historyListPreviewThird", "Die Ruine des Reichstagsgebäudes", 1947, 610),
      ("historyListPreviewFourth", "Народный дом Императора Николая II", 1905, 950),
      ("historyListPreviewFifth", "Мост через Миасс", 1910, 1400),
    ]
    return samples.enumerated().map { index, sample in
      NearbyItem(
        id: "sample-\(index)",
        title: sample.1,
        year: sample.2,
        distance: sample.3,
        imageData: UIImage(named: sample.0)?.jpegData(compressionQuality: 0.8)
      )
    }
  }
}
