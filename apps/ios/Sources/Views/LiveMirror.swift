import SwiftUI

/// The charm's screen mirrored: it says which clip it is playing (and how far in), and the phone plays the same clip
/// from its own copy of the build, with the caption underneath. Nothing but that one line crosses Bluetooth.
struct LiveMirror: View {
    @EnvironmentObject var ble: CharmBLE
    @EnvironmentObject var store: StoryStore
    @State private var frame: UIImage?

    /// The phone's build of the story the charm is playing (matched by title), the most recently built.
    private var buildDir: URL? {
        guard let title = ble.status?.story, !title.isEmpty else { return nil }
        return store.stories.filter { store.hasBuild($0) }
            .filter { m in (try? Data(contentsOf: store.buildDir(m).appendingPathComponent("story.json")))
                .flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] }?["title"] as? String == title }
            .max { ($0.lastBuilt ?? .distantPast) < ($1.lastBuilt ?? .distantPast) }.map(store.buildDir)
    }

    var body: some View {
        Card(title: "On the charm now", icon: "play.tv") {
            if let n = ble.now {
                ZStack {
                    Color.black
                    if let f = frame { Image(uiImage: f).resizable().scaledToFill() }
                    else if buildDir == nil { Text("Build this story on the phone to see the picture.").foregroundStyle(.white).padding() }
                }
                .aspectRatio(466.0 / 284.0, contentMode: .fit)
                .clipShape(UnevenRoundedRectangle(topLeadingRadius: 200, bottomLeadingRadius: 12, bottomTrailingRadius: 12, topTrailingRadius: 200))
                .accessibilityLabel("What the charm is showing")
                if !n.words.isEmpty {
                    Text(n.words).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(12)
                        .foregroundStyle(Color(red: 0.98, green: 0.91, blue: 0.76))
                        .background(Color(red: 0.23, green: 0.06, blue: 0.18), in: RoundedRectangle(cornerRadius: 12))
                }
                if n.pages > 1 { Text("Page \(n.page + 1) of \(n.pages)").font(.footnote).foregroundStyle(.secondary) }
                if n.door { Label("The morning door is listening for the magic word.", systemImage: "door.left.hand.closed").font(.footnote).foregroundStyle(.secondary) }
            } else {
                Text(ble.status == nil ? "Connect to the charm to see what it is showing." : "This charm's firmware doesn't report its screen yet.").foregroundStyle(.secondary)
            }
        }
        .task(id: ble.now) { await play() }
    }

    /// Plays the clip from where the charm is in it, frame by frame at the clip's own rate.
    private func play() async {
        frame = nil
        guard let n = ble.now, let dir = buildDir, let clip = await Task.detached(operation: { StoryFrames.clip(buildDir: dir, path: n.clip) }).value else { return }
        let sign = n.sign.flatMap { try? Data(contentsOf: dir.appendingPathComponent(String($0.drop(while: { $0 == "/" })))) }.flatMap(UIImage.init(data:))
        while !Task.isCancelled {
            let ms = Double(n.t) + Date().timeIntervalSince(n.at) * 1000
            var k = Int(ms * Double(clip.fps) / 1000); k = n.loop ? k % clip.n : min(k, clip.n - 1)
            if var img = clip.image(k) {
                if let sign { img = Self.withSign(img, sign) }
                frame = img
            }
            if !n.loop && k >= clip.n - 1 { break }
            try? await Task.sleep(nanoseconds: UInt64(1_000_000_000 / clip.fps))
        }
    }

    /// The countdown's day sign drawn where the charm puts it (466-wide screen px: 290, 206).
    private static func withSign(_ base: UIImage, _ sign: UIImage) -> UIImage {
        let s = base.size.width / 466
        return UIGraphicsImageRenderer(size: base.size).image { _ in
            base.draw(at: .zero); sign.draw(in: CGRect(x: 290 * s, y: 206 * s, width: sign.size.width * s, height: sign.size.height * s))
        }
    }
}
