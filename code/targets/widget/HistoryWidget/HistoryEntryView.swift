import WidgetKit
import SwiftUI

struct HistoryListEntry: TimelineEntry {
    let date: Date
    let items: [HistoryListEntryItem]
}

struct HistoryEntryView: View {
    var entry: HistoryListProvider.Entry

    var body: some View {
        WidgetListFrame(icon: "clock.arrow.circlepath", title: WidgetText.current.historyName) {
            if entry.items.isEmpty {
                WidgetMessage(icon: "clock", text: WidgetText.current.nothingViewed)
            } else {
                WidgetPhotoList(rows: entry.items.map(Self.row))
            }
        }
    }

    /// "1965 · Serbia, Vojvodina": the app writes the history's description as the year, a space,
    /// and the regions.
    private static func row(_ item: HistoryListEntryItem) -> WidgetPhotoRow {
        let description = item.historyItem.description
        let subtitle: String
        if let space = description.firstIndex(of: " "),
           description[..<space].first?.isNumber == true {
            subtitle = "\(description[..<space]) · \(description[description.index(after: space)...])"
        } else {
            subtitle = description
        }
        return WidgetPhotoRow(
            id: item.historyItem.cid,
            title: item.historyItem.title,
            subtitle: subtitle,
            imageData: item.imageData)
    }
}
