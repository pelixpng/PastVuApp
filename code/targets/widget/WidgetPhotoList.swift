import SwiftUI
import WidgetKit

/// The two list widgets (the history and nearby photos) share one look: a header with an icon in
/// the app's blue, then rows of a thumbnail in the photo's own 4:3, a title on up to two lines and
/// a grey line under it. The slideshow widget has its own.

extension Color {
  /// The app's blue (basePrimary in core/components/theme/Theme.ts).
  static let pastvuBlue = Color(red: 0x42 / 255, green: 0x8B / 255, blue: 0xF9 / 255)
}

/// A photo as a row of a list widget.
struct WidgetPhotoRow: Identifiable {
  /// The photo's cid. A sample's (the gallery, the placeholder) is not a number and opens nothing.
  let id: String
  let title: String
  /// Under the title, in grey: "1965 · 350 m", "1965 · Serbia, Vojvodina".
  let subtitle: String
  let imageData: Data?
}

/// The gap between rows.
private let rowSpacing: CGFloat = 8

/// How many rows a family shows in the height it has for them: two in the medium one; five in the
/// larger ones, or four where five would be too low for a two-line title (the large widget of the
/// smaller iPhones: about 47 pt a row on the SE, 55 on the iPhone 17).
func widgetRows(for family: WidgetFamily, height: CGFloat) -> Int {
  if family == .systemMedium { return 2 }
  return (height - rowSpacing * 4) / 5 >= 48 ? 5 : 4
}

/// The widget's frame: the header over what it shows, on the system's background.
struct WidgetListFrame<Content: View>: View {
  let icon: String
  let title: String
  var detail: String? = nil
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      WidgetListHeader(icon: icon, title: title, detail: detail)
      content
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .containerBackground(for: .widget) { Color(.systemBackground) }
  }
}

/// The icon in the app's blue, the title, and a grey detail after it on the same line: "Saint
/// Petersburg · Dvortsovy", as Apple's Weather heads its widget with the place.
struct WidgetListHeader: View {
  let icon: String
  let title: String
  var detail: String? = nil

  var body: some View {
    HStack(spacing: 5) {
      Image(systemName: icon)
        .font(.system(size: 12, weight: .semibold))
        .foregroundStyle(Color.pastvuBlue)
      headline.lineLimit(1)
    }
  }

  private var headline: Text {
    let main = Text(verbatim: title).font(.system(size: 13, weight: .semibold))
      .foregroundColor(.primary)
    guard let detail, !detail.isEmpty else { return main }
    let rest = Text(verbatim: " · \(detail)").font(.system(size: 13)).foregroundColor(.secondary)
    return Text("\(main)\(rest)")
  }
}

/// The rows, as many as the family takes, each opening its photo in the app.
struct WidgetPhotoList: View {
  let rows: [WidgetPhotoRow]
  @Environment(\.widgetFamily) private var family

  var body: some View {
    GeometryReader { geo in
      let shown = Array(rows.prefix(widgetRows(for: family, height: geo.size.height)))
      let height = min(
        (geo.size.height - rowSpacing * CGFloat(max(shown.count - 1, 0)))
          / CGFloat(max(shown.count, 1)), 64)
      VStack(alignment: .leading, spacing: rowSpacing) {
        ForEach(shown) { row in
          if Int(row.id) != nil, let url = URL(string: "pastvu://photo/\(row.id)") {
            Link(destination: url) { cell(row, height: height) }
          } else {
            cell(row, height: height)
          }
        }
      }
      .frame(width: geo.size.width, height: geo.size.height, alignment: .top)
    }
  }

  private func cell(_ row: WidgetPhotoRow, height: CGFloat) -> some View {
    HStack(spacing: 10) {
      thumbnail(row, height: height)
      VStack(alignment: .leading, spacing: 2) {
        // A smaller title where a row is low (the medium widget), so that two lines still fit.
        Text(row.title)
          .font(.system(size: height < 52 ? 12 : 13, weight: .semibold))
          .foregroundStyle(.primary)
          .lineLimit(2)
        Text(row.subtitle)
          .font(.system(size: 11))
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
      Spacer(minLength: 0)
    }
    .frame(height: height)
  }

  @ViewBuilder
  private func thumbnail(_ row: WidgetPhotoRow, height: CGFloat) -> some View {
    let shape = RoundedRectangle(cornerRadius: 8, style: .continuous)
    let width = height * 4 / 3
    if let data = row.imageData, let image = UIImage(data: data) {
      Image(uiImage: image)
        .resizable()
        .scaledToFill()
        .frame(width: width, height: height)
        .clipShape(shape)
    } else {
      shape
        .fill(Color(.tertiarySystemFill))
        .frame(width: width, height: height)
        .overlay(
          Image(systemName: "photo")
            .font(.system(size: 14))
            .foregroundStyle(.secondary))
    }
  }
}

/// A state without photos: an icon over a line of text, in the middle.
struct WidgetMessage: View {
  let icon: String
  let text: String

  var body: some View {
    VStack(spacing: 6) {
      Image(systemName: icon)
        .font(.system(size: 22))
        .foregroundStyle(.secondary)
      Text(text)
        .font(.system(size: 12))
        .foregroundStyle(.secondary)
        .multilineTextAlignment(.center)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}
