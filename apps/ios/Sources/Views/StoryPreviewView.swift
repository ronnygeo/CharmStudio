import SwiftUI

/// Swipe through every day of a built story, as the charm shows it. Show one on the charm now (a preview), make one
/// today's story (pin, until "Back to the calendar"), and see whether the charm is pinned.
struct StoryPreviewView: View {
    let buildDir: URL
    @EnvironmentObject var ble: CharmBLE
    @State private var days: [StoryFrames.Day] = []
    @State private var index = 0
    @State private var pinned: String?        // the charm's answer to "pin ?" (nil: not asked yet, "off": calendar)

    var body: some View {
        VStack(spacing: 12) {
            pinBanner
            if days.isEmpty { ContentUnavailableView("Build the story first", systemImage: "hammer", description: Text("The preview reads the finished build.")) }
            else {
                dayStrip
                TabView(selection: $index) {
                    ForEach(Array(days.enumerated()), id: \.element.id) { i, d in page(d, number: i + 1).tag(i) }
                }.tabViewStyle(.page(indexDisplayMode: .never))
                Text("\(index + 1) of \(days.count)  ·  swipe for the next day").font(.footnote).foregroundStyle(.secondary)
            }
        }
        .padding(.bottom, 8).background(Theme.page)
        .navigationTitle("Preview the days").navigationBarTitleDisplayMode(.inline)
        .task { days = StoryFrames.days(buildDir: buildDir); jumpToToday(); if ble.isConnected { ble.send(.pinQuery) } }
        .onChange(of: ble.lastReply) { _, r in if case .ok("pin", let p)? = r { pinned = p.isEmpty ? "off" : p } }
    }

    private var pinBanner: some View {
        Group {
            if let p = pinned, p != "off" {
                HStack {
                    Label("The charm is showing \(days.first { $0.id == p }?.title ?? p) instead of the calendar.", systemImage: "pin.fill")
                        .font(.subheadline)
                    Spacer()
                    Button("Back to the calendar") { ble.send(.pinOff) }.buttonStyle(BigButton(prominent: false)).fixedSize()
                }.padding(12).background(Theme.gold.opacity(0.18), in: RoundedRectangle(cornerRadius: 14)).padding(.horizontal, 16)
            }
        }
    }

    /// Every day as a numbered chip: tap one to jump straight to it (quick when it's urgent).
    private var dayStrip: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(Array(days.enumerated()), id: \.element.id) { i, d in
                        Button { withAnimation { index = i } } label: {
                            VStack(spacing: 0) {
                                Text("\(i + 1)").font(.system(.headline, design: .rounded))
                                Text(short(d.date)).font(.caption2)
                            }
                            .frame(width: 46, height: 44)
                            .background(i == index ? Theme.gold : (pinned == d.id ? Theme.gold.opacity(0.35) : Theme.card), in: RoundedRectangle(cornerRadius: 10))
                            .foregroundStyle(i == index ? Color.black : Color.primary)
                        }.buttonStyle(.plain).id(i).accessibilityLabel("Day \(i + 1), \(d.title)")
                    }
                }.padding(.horizontal, 16)
            }
            .onChange(of: index) { _, i in withAnimation { proxy.scrollTo(i, anchor: .center) } }
            .onAppear { proxy.scrollTo(index, anchor: .center) }
        }
    }

    private func page(_ d: StoryFrames.Day, number: Int) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(pretty(d.date)).font(.system(.subheadline, design: .rounded).weight(.semibold)).foregroundStyle(Theme.gold)
                Group {
                    if let img = StoryFrames.image(buildDir: buildDir, clip: d.clip) {
                        Image(uiImage: img).resizable().aspectRatio(466.0 / 284.0, contentMode: .fit)
                            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 200, bottomLeadingRadius: 12, bottomTrailingRadius: 12, topTrailingRadius: 200))
                    } else { RoundedRectangle(cornerRadius: 16).fill(Theme.card).aspectRatio(466.0 / 284.0, contentMode: .fit) }
                }.accessibilityLabel("The picture for \(d.title)")
                Text(d.title).font(.system(.title2, design: .rounded).bold())
                if !d.letter.isEmpty { Text(d.letter).foregroundStyle(Theme.gold).fontWeight(.semibold) }
                ForEach(Array(d.pages.enumerated()), id: \.offset) { _, p in Text(p) }
                if !d.found.isEmpty { Text(d.found).italic() }
                if !d.after.isEmpty { Text(d.after).font(.footnote).foregroundStyle(.secondary) }
                VStack(spacing: 8) {
                    Button { ble.send(.chapter(d.id)) } label: { Label("Show Day \(number) · \(short(d.date)) now", systemImage: "play.circle") }.buttonStyle(BigButton(prominent: false))
                    Button { ble.send(.pin(d.id)) } label: { Label(pinned == d.id ? "Day \(number) is today's story" : "Make Day \(number) · \(short(d.date)) today's story", systemImage: "pin") }
                        .buttonStyle(BigButton(tint: Theme.gold, prominent: pinned != d.id)).disabled(pinned == d.id)
                }.disabled(!ble.isConnected)
                if !ble.isConnected { Text("Connect the charm (Charm tab) to show or pin a day.").font(.footnote).foregroundStyle(.secondary) }
            }.padding(16)
        }
    }

    private func jumpToToday() {
        let today = MagicLog.today()
        if let i = days.firstIndex(where: { ($0.date ?? "") >= today }) { index = i }
    }
    private func short(_ ymd: String?) -> String {
        guard let ymd else { return "any" }
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        return f.date(from: ymd)?.formatted(.dateTime.month(.abbreviated).day()) ?? ymd
    }
    private func pretty(_ ymd: String?) -> String {
        guard let ymd else { return "Any day" }
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        return f.date(from: ymd)?.formatted(.dateTime.weekday(.wide).month(.wide).day()) ?? ymd
    }
}
