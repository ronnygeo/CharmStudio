import SwiftUI
import UIKit

enum Theme {
    static let accent = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.62, green: 0.58, blue: 1.0, alpha: 1) : UIColor(red: 0.33, green: 0.27, blue: 0.85, alpha: 1) })
    static let gold = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 1.0, green: 0.82, blue: 0.42, alpha: 1) : UIColor(red: 0.78, green: 0.52, blue: 0.0, alpha: 1) })
    static let good = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.45, green: 0.88, blue: 0.62, alpha: 1) : UIColor(red: 0.10, green: 0.55, blue: 0.30, alpha: 1) })
    static let bad = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 1.0, green: 0.55, blue: 0.5, alpha: 1) : UIColor(red: 0.80, green: 0.18, blue: 0.16, alpha: 1) })
    static let card = Color(.secondarySystemGroupedBackground)
    static let page = Color(.systemGroupedBackground)
}

struct Card<Content: View>: View {
    var title: String?
    var icon: String?
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let title {
                Label(title, systemImage: icon ?? "circle").font(.system(.headline, design: .rounded)).foregroundStyle(.secondary)
            }
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
}

struct BigButton: ButtonStyle {
    var tint: Color = Theme.accent
    var prominent = true
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.headline, design: .rounded))
            .frame(maxWidth: .infinity, minHeight: 28)
            .padding(.vertical, 12)
            .foregroundStyle(prominent ? Color.white : tint)
            .background(prominent ? tint : tint.opacity(0.14), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .opacity(enabled ? (configuration.isPressed ? 0.8 : 1) : 0.4)
    }
}

struct ProgressBar: View {
    var value: Double
    var tint: Color = Theme.accent
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(tint.opacity(0.15))
                Capsule().fill(tint).frame(width: max(8, g.size.width * min(1, max(0, value))))
            }
        }
        .frame(height: 10)
        .animation(.easeOut(duration: 0.25), value: value)
    }
}

struct Chip: View {
    var text: String
    var icon: String?
    var tint: Color = .secondary
    var body: some View {
        HStack(spacing: 5) {
            if let icon { Image(systemName: icon) }
            Text(text)
        }
        .font(.system(.footnote, design: .rounded).weight(.medium))
        .padding(.horizontal, 10).padding(.vertical, 5)
        .foregroundStyle(tint)
        .background(tint.opacity(0.13), in: Capsule())
    }
}

func formatBytes(_ n: Int) -> String {
    ByteCountFormatter.string(fromByteCount: Int64(n), countStyle: .file)
}
