import SwiftUI

/// The grown-up's card for the morning door (§2j): today's magic word (hidden until tapped), "gave it" with a
/// star, "Open the door" over Bluetooth, and every day with a star where the word was given.
struct MagicWordsCard: View {
    let days: [StoryDay]
    @StateObject private var log: MagicLog
    @EnvironmentObject var ble: CharmBLE
    @State private var revealed = false
    @State private var showAll = false

    init(storyID: String, days: [StoryDay]) {
        self.days = days.filter { !$0.word.isEmpty }
        _log = StateObject(wrappedValue: MagicLog(storyID: storyID))
    }

    private var today: String { MagicLog.today() }
    private var todays: StoryDay? { days.first { $0.date == today } }
    private var next: StoryDay? { days.first { $0.date >= today } }

    var body: some View {
        Card(title: "Magic words", icon: "sparkles") {
            if let d = todays ?? next {
                VStack(alignment: .leading, spacing: 12) {
                    Text(d.date == today ? "Today: \(d.title)" : "Next: \(d.title), \(pretty(d.date))")
                        .font(.system(.subheadline, design: .rounded)).foregroundStyle(.secondary)
                    Button { withAnimation(.spring) { revealed.toggle() } } label: {
                        Text(revealed ? d.word : "Tap to see the word")
                            .font(.system(size: revealed ? 30 : 18, weight: .bold, design: .serif))
                            .foregroundStyle(revealed ? Theme.gold : Theme.accent)
                            .frame(maxWidth: .infinity).padding(.vertical, 14)
                            .background(Theme.page, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(revealed ? "The magic word is \(d.word)" : "Reveal the magic word")
                    Text("Share it when the moment is right. The charm opens on any whisper, so the word is your ritual.")
                        .font(.footnote).foregroundStyle(.secondary)
                    HStack {
                        Button { log.toggle(d.date) } label: {
                            Label(log.isGiven(d.date) ? "Given" : "Gave it", systemImage: log.isGiven(d.date) ? "star.fill" : "star")
                        }.buttonStyle(BigButton(tint: Theme.gold, prominent: log.isGiven(d.date)))
                        if d.date == today {
                            Button { ble.send(.doorOpen) } label: { Label("Open the door", systemImage: "door.left.hand.open") }
                                .buttonStyle(BigButton(prominent: false)).disabled(!ble.isConnected)
                        }
                    }
                    if let r = ble.lastReply, r.text.hasPrefix("ok door=") || r.text.contains("door") {
                        Text(r.text).font(.footnote).foregroundStyle(.secondary)
                    }
                }
            } else {
                Text("Every day has been opened.").foregroundStyle(.secondary)
            }
            DisclosureGroup(isExpanded: $showAll) {
                VStack(spacing: 6) {
                    ForEach(days) { d in
                        HStack {
                            Image(systemName: log.isGiven(d.date) ? "star.fill" : (d.date < today ? "star.slash" : "circle.dotted"))
                                .foregroundStyle(log.isGiven(d.date) ? Theme.gold : .secondary)
                            Text(pretty(d.date)).font(.footnote.monospacedDigit()).frame(width: 64, alignment: .leading)
                            Text(d.title).font(.footnote).lineLimit(1)
                            Spacer()
                            Text(d.date <= today ? d.word : "...").font(.footnote.weight(.semibold)).foregroundStyle(.secondary)
                        }
                    }
                }.padding(.top, 6)
            } label: { Text("\(log.given.count) of \(days.count) words given").foregroundStyle(Theme.accent) }
        }
    }

    private func pretty(_ ymd: String) -> String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        guard let d = f.date(from: ymd) else { return ymd }
        return d.formatted(.dateTime.month(.abbreviated).day())
    }
}
