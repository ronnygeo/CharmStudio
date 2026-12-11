import SwiftUI

/// The interactive guide: tap the charm's buttons to learn them, read short sections, and try things on the charm.
struct GuideView: View {
    @EnvironmentObject var ble: CharmBLE
    @AppStorage("guide.read") private var readRaw = ""
    @State private var open: String? = "meet"
    @State private var pressed: String?

    private var read: Set<String> { Set(readRaw.split(separator: ",").map(String.init)) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    diagram
                    ProgressView(value: Double(read.count), total: Double(Guide.sections.count)) {
                        Text("\(read.count) of \(Guide.sections.count) read").font(.footnote).foregroundStyle(.secondary)
                    }.tint(Theme.gold)
                    ForEach(Guide.sections) { section($0) }
                }.padding(16)
            }
            .background(Theme.page)
            .navigationTitle("Guide")
        }
    }

    /// A drawing of the charm: tap a side button to see what it does.
    private var diagram: some View {
        Card(title: "Tap a button", icon: "hand.tap") {
            HStack(alignment: .center, spacing: 0) {
                Spacer()
                ZStack {
                    Circle().fill(LinearGradient(colors: [Color(red: 0.09, green: 0.06, blue: 0.2), Color(red: 0.2, green: 0.12, blue: 0.35)], startPoint: .top, endPoint: .bottom))
                        .overlay(Circle().stroke(Theme.gold.opacity(0.6), lineWidth: 3)).frame(width: 150, height: 150)
                    Image(systemName: "star.fill").font(.system(size: 34)).foregroundStyle(Theme.gold)
                    sideButton("small", label: "Small", y: -26, size: CGSize(width: 10, height: 26))
                    sideButton("big", label: "Big", y: 26, size: CGSize(width: 12, height: 36))
                }.frame(width: 200, height: 160)
                Spacer()
            }
            Text(pressed == "big" ? "The magic button. A short press does the picture's main action. Held 3 s it puts the charm to sleep."
                 : pressed == "small" ? "Short press: back. Hold 3 s: sleep. Both buttons 3 s: Settings."
                 : "The charm has two buttons on its right edge. Tap one in the picture.")
                .font(.subheadline).foregroundStyle(.secondary).animation(.default, value: pressed)
        }
    }

    private func sideButton(_ id: String, label: String, y: CGFloat, size: CGSize) -> some View {
        Button { withAnimation(.spring) { pressed = id } } label: {
            RoundedRectangle(cornerRadius: 4).fill(pressed == id ? Theme.gold : Color.gray).frame(width: size.width, height: size.height)
        }
        .buttonStyle(.plain).offset(x: 80, y: y)
        .overlay(Text(label).font(.caption2.bold()).foregroundStyle(.secondary).offset(x: 108, y: y))
        .accessibilityLabel("\(label) button")
    }

    private func section(_ s: GuideSection) -> some View {
        Card {
            Button { withAnimation(.spring) { open = open == s.id ? nil : s.id } } label: {
                HStack {
                    Label(s.title, systemImage: s.icon).font(.system(.headline, design: .rounded))
                    Spacer()
                    if read.contains(s.id) { Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.good) }
                    Image(systemName: open == s.id ? "chevron.up" : "chevron.down").foregroundStyle(.secondary)
                }
            }.buttonStyle(.plain)
            if open == s.id {
                Text(s.intro).foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(Array(s.steps.enumerated()), id: \.offset) { i, step in
                        HStack(alignment: .top, spacing: 10) {
                            Text("\(i + 1)").font(.caption.bold()).frame(width: 22, height: 22).background(Theme.accent.opacity(0.15), in: Circle())
                            Text(step).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                if !s.tries.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(ble.isConnected ? "Try it on the charm" : "Connect the charm (Charm tab) to try these").font(.footnote).foregroundStyle(.secondary)
                        ForEach(Array(s.tries.enumerated()), id: \.offset) { _, t in
                            Button { ble.send(t.command) } label: { Label(t.title, systemImage: "wand.and.stars") }
                                .buttonStyle(BigButton(prominent: false)).disabled(!ble.isConnected)
                        }
                    }
                }
                Button { markRead(s.id) } label: { Label(read.contains(s.id) ? "Read" : "Got it", systemImage: "checkmark") }
                    .buttonStyle(BigButton(tint: Theme.good, prominent: !read.contains(s.id))).disabled(read.contains(s.id))
            }
        }
    }

    private func markRead(_ id: String) {
        var r = read; r.insert(id); readRaw = r.sorted().joined(separator: ",")
        if let next = Guide.sections.drop(while: { $0.id != id }).dropFirst().first { withAnimation(.spring) { open = next.id } }
    }
}
