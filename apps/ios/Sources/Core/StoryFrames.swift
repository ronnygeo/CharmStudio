import Foundation
import Compression
import UIKit

/// Reads a built story on the phone for the preview: build/story.json's chapters and one picture from each clip.
/// Clips are SPV ("SPV1", u16 w, h, fps, u32 n, then n+1 offsets and baseline JPEGs; "SPV2": see compose), packed or not (contract 2f:
/// "EQZ1", u32 length, raw deflate). Nothing here writes; a file that can't be read gives no picture.
enum StoryFrames {
    struct Day: Identifiable, Equatable {
        var id: String, title: String, date: String?, letter: String, pages: [String], found: String, after: String, clip: String
    }

    static func days(buildDir: URL) -> [Day] {
        guard let d = try? Data(contentsOf: buildDir.appendingPathComponent("story.json")),
              let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any],
              let chapters = o["chapters"] as? [[String: Any]] else { return [] }
        return chapters.compactMap { c in
            guard let id = c["id"] as? String, let dir = c["dir"] as? String else { return nil }
            return Day(id: id, title: c["title"] as? String ?? id, date: (c["when"] as? [String: Any])?["date"] as? String,
                       letter: c["letter"] as? String ?? "", pages: c["pages"] as? [String] ?? [],
                       found: c["found"] as? String ?? "", after: c["after"] as? String ?? "", clip: dir + "/scene.spv")
        }
    }

    /// The bytes of a file as the charm sees them: unpacked if it is packed.
    static func unpacked(_ data: Data) -> Data? {
        guard data.count > 8, data.prefix(4) == Data("EQZ1".utf8) else { return data }
        let n = Int(data[4]) | Int(data[5]) << 8 | Int(data[6]) << 16 | Int(data[7]) << 24
        guard n > 0, n < 64 << 20 else { return nil }
        var out = Data(count: n)
        let got = out.withUnsafeMutableBytes { dst in data.withUnsafeBytes { src in
            compression_decode_buffer(dst.bindMemory(to: UInt8.self).baseAddress!, n,
                                      src.bindMemory(to: UInt8.self).baseAddress!.advanced(by: 8), data.count - 8, nil, COMPRESSION_ZLIB) } }
        return got == n ? out : nil
    }

    /// One JPEG frame of an SPV clip (at: 0..1 of the way through), or nil.
    static func frame(_ data: Data, at: Double = 0.5) -> Data? {
        guard let b = unpacked(data), b.count > 20, b.prefix(4) == Data("SPV1".utf8) else { return nil }
        func u32(_ i: Int) -> Int { Int(b[i]) | Int(b[i + 1]) << 8 | Int(b[i + 2]) << 16 | Int(b[i + 3]) << 24 }
        let n = u32(12); guard n > 0, b.count >= 16 + 4 * (n + 1) else { return nil }
        let k = min(n - 1, max(0, Int(Double(n) * at))), a = u32(16 + 4 * k), z = u32(20 + 4 * k)
        guard a < z, z <= b.count else { return nil }
        return b.subdata(in: a..<z)
    }

    /// A whole clip held unpacked for the live mirror.
    struct Clip {
        let bytes: Data, n: Int, fps: Int
        func image(_ k: Int) -> UIImage? { StoryFrames.compose(bytes, k) }
    }
    static func clip(buildDir: URL, path: String) -> Clip? {
        guard let raw = try? Data(contentsOf: buildDir.appendingPathComponent(String(path.drop(while: { $0 == "/" })))),
              let b = unpacked(raw), isSpv(b) else { return nil }
        let n = Int(b[12]) | Int(b[13]) << 8, fps = max(1, Int(b[8]) | Int(b[9]) << 8)
        return n > 0 ? Clip(bytes: b, n: n, fps: fps) : nil
    }

    static func image(buildDir: URL, clip: String) -> UIImage? {
        let url = buildDir.appendingPathComponent(String(clip.drop(while: { $0 == "/" })))
        guard let raw = try? Data(contentsOf: url), let b = unpacked(raw), isSpv(b) else { return nil }
        return compose(b, (Int(b[12]) | Int(b[13]) << 8) / 2)
    }

    static func isSpv(_ b: Data) -> Bool { b.count > 20 && (b.prefix(4) == Data("SPV1".utf8) || b.prefix(4) == Data("SPV2".utf8)) }

    /// Frame k of an unpacked clip. SPV2 (contract v1.22): a frame is a JPEG, or frame 0 (the key) with its own
    /// 16-px tiles laid over it: "T" u8 cols u16 count, u16 tiles[count], then a JPEG atlas of those tiles.
    static func compose(_ b: Data, _ k: Int) -> UIImage? {
        func u16(_ i: Int) -> Int { Int(b[i]) | Int(b[i + 1]) << 8 }
        func span(_ j: Int) -> Data? {
            guard j >= 0, 24 + 4 * j <= b.count else { return nil }
            let a = u16(16 + 4 * j) | u16(18 + 4 * j) << 16, z = u16(20 + 4 * j) | u16(22 + 4 * j) << 16
            return a < z && z <= b.count ? b.subdata(in: a..<z) : nil
        }
        guard let f = span(k) else { return nil }
        if b[3] != UInt8(ascii: "2") || f[0] == 0xFF { return UIImage(data: f) }
        guard let key = span(0).flatMap(UIImage.init(data:)), f.count >= 4, f[0] == UInt8(ascii: "T") else { return nil }
        let cols = Int(f[1]), n = Int(f[2]) | Int(f[3]) << 8, tw = (u16(4) + 15) / 16
        if n == 0 { return key }
        guard cols > 0, f.count >= 4 + 2 * n, let atlas = UIImage(data: f.subdata(in: (4 + 2 * n)..<f.count))?.cgImage else { return nil }
        let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
        return UIGraphicsImageRenderer(size: key.size, format: fmt).image { _ in
            key.draw(at: .zero)
            for j in 0..<n {
                let t = Int(f[4 + 2 * j]) | Int(f[5 + 2 * j]) << 8
                guard let tile = atlas.cropping(to: CGRect(x: j % cols * 16, y: j / cols * 16, width: 16, height: 16)) else { continue }
                UIImage(cgImage: tile).draw(at: CGPoint(x: t % tw * 16, y: t / tw * 16))
            }
        }
    }
}
