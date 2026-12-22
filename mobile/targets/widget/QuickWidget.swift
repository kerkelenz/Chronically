import SwiftUI
import WidgetKit

// Two doors into the app: check in, and log a dose. It deliberately shows no
// data. A home screen is seen by other people, so no medication names; and
// nothing here can go stale, count a streak, or say something is overdue.
// Links are handled by app/+native-intent.js.

private let plum = Color(red: 52 / 255, green: 38 / 255, blue: 86 / 255)
private let lavender = Color(red: 124 / 255, green: 107 / 255, blue: 174 / 255)
private let checkInURL = URL(string: "chronically://quick/checkin")!
private let doseURL = URL(string: "chronically://quick/dose")!

struct QuickEntry: TimelineEntry {
  let date: Date
}

struct QuickProvider: TimelineProvider {
  func placeholder(in context: Context) -> QuickEntry { QuickEntry(date: Date()) }

  func getSnapshot(in context: Context, completion: @escaping (QuickEntry) -> Void) {
    completion(QuickEntry(date: Date()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<QuickEntry>) -> Void) {
    completion(Timeline(entries: [QuickEntry(date: Date())], policy: .never))
  }
}

private struct Pill: View {
  let title: String
  let symbol: String

  @Environment(\.widgetRenderingMode) private var mode
  // Tinted and clear Home Screens flatten every opaque shape to one colour,
  // which would swallow the label. Let the capsule go faint there instead.
  private var fullColor: Bool { mode == .fullColor }

  var body: some View {
    Label(title, systemImage: symbol)
      .font(.subheadline.weight(.bold))
      .lineLimit(2)
      .minimumScaleFactor(0.8)
      .foregroundColor(fullColor ? lavender : .white)
      .frame(maxWidth: .infinity, minHeight: 44)
      .padding(.horizontal, 8)
      .background(Capsule().fill(Color.white.opacity(fullColor ? 1 : 0.2)))
  }
}

struct QuickWidgetView: View {
  @Environment(\.widgetFamily) private var family

  var body: some View {
    switch family {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "heart").font(.title2)
      }
      .accessibilityLabel("Check in with Chronically")
      .widgetURL(checkInURL)
      .panel(padded: false)
    case .systemMedium:
      VStack(alignment: .leading, spacing: 12) {
        heading
        Spacer(minLength: 0)
        HStack(spacing: 10) {
          Link(destination: checkInURL) { Pill(title: "Check in", symbol: "heart") }
          Link(destination: doseURL) { Pill(title: "Log a dose", symbol: "pills") }
        }
      }
      .panel(padded: true)
    default:
      // a small widget is a single tap target, so it does a single thing
      VStack(alignment: .leading, spacing: 10) {
        heading
        Spacer(minLength: 0)
        Pill(title: "Check in", symbol: "heart")
      }
      .widgetURL(checkInURL)
      .panel(padded: true)
    }
  }

  private var heading: some View {
    Text("Chronically")
      .font(.system(.headline, design: .serif))
      .foregroundColor(.white)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
  }
}

private extension View {
  /// iOS 17 supplies the margins and wants the background declared; 16 does neither.
  @ViewBuilder
  func panel(padded: Bool) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(for: .widget) { plum }
    } else if padded {
      padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(plum)
    } else {
      self
    }
  }
}

@main
struct QuickWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ChronicallyQuick", provider: QuickProvider()) { _ in
      QuickWidgetView()
    }
    .configurationDisplayName("Quick open")
    .description("Go straight to a check-in or your medications.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
  }
}
