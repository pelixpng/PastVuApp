import SwiftUI
import WidgetKit

/// Old photos near the user, laid out as the history widget's list: thumbnail, title, and the year
/// with how far away it was taken. A row opens its photo in the app.
struct NearbyList: Widget {
  let kind: String = "NearbyWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: NearbyProvider()) { entry in
      NearbyEntryView(entry: entry)
    }
    .configurationDisplayName(WidgetText.current.nearbyName)
    .description(WidgetText.current.nearbyDescription)
    .supportedFamilies([.systemMedium, .systemLarge, .systemExtraLarge])
  }
}

struct NearbyEntryView: View {
  var entry: NearbyEntry

  var body: some View {
    WidgetListFrame(
      icon: "location.fill",
      title: entry.place?.city ?? WidgetText.current.nearbyName,
      detail: entry.place?.district
    ) {
      switch entry.state {
      case .photos(let items): WidgetPhotoList(rows: items.map(Self.row))
      // The app asks for location (and offers widgets it) from its map.
      case .noLocation:
        WidgetMessage(icon: "location.slash", text: WidgetText.current.noLocation)
          .widgetURL(URL(string: "pastvu://"))
      case .empty: WidgetMessage(icon: "photo.on.rectangle", text: WidgetText.current.empty)
      case .failed: WidgetMessage(icon: "wifi.exclamationmark", text: WidgetText.current.failed)
      }
    }
  }

  /// "1965 · 350 m": the year, and how far away (WidgetText.distance, as the app shows it).
  private static func row(_ item: NearbyItem) -> WidgetPhotoRow {
    let distance = WidgetText.distance(item.distance)
    return WidgetPhotoRow(
      id: item.id,
      title: item.title,
      subtitle: item.year.map { "\($0) · \(distance)" } ?? distance,
      imageData: item.imageData)
  }
}

#Preview(as: .systemLarge) {
  NearbyList()
} timeline: {
  NearbyEntry(date: .now, state: .photos(NearbyProvider.samples()))
}
