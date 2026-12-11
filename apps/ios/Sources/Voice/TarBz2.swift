import Foundation

enum ExtractError: LocalizedError {
    case bz2(Int32), truncated, unsafePath(String)
    var errorDescription: String? {
        switch self {
        case .bz2(let c): return "The voice download is damaged (bzip2 error \(c))."
        case .truncated: return "The voice download ended early."
        case .unsafePath(let p): return "The voice download holds an unsafe path (\(p))."
        }
    }
}

/// Streams a .tar.bz2 into a folder with libbz2 and a small ustar/GNU/pax reader. No temp copy of the tar.
enum TarBz2 {
    /// `strip` leading path components are dropped (the model tarball has one top folder).
    static func extract(_ archive: URL, to dest: URL, strip: Int = 1) throws {
        let fm = FileManager.default
        try fm.createDirectory(at: dest, withIntermediateDirectories: true)
        let input = try FileHandle(forReadingFrom: archive)
        defer { try? input.close() }

        var strm = bz_stream()
        guard BZ2_bzDecompressInit(&strm, 0, 0) == BZ_OK else { throw ExtractError.bz2(-1) }
        defer { BZ2_bzDecompressEnd(&strm) }

        var tar = TarReader(dest: dest, strip: strip)
        let outCap = 256 * 1024
        var out = [CChar](repeating: 0, count: outCap)
        var finished = false
        while !finished {
            guard let chunk = try input.read(upToCount: 256 * 1024), !chunk.isEmpty else { throw ExtractError.truncated }
            try chunk.withUnsafeBytes { (raw: UnsafeRawBufferPointer) in
                strm.next_in = UnsafeMutablePointer(mutating: raw.bindMemory(to: CChar.self).baseAddress)
                strm.avail_in = UInt32(chunk.count)
                while strm.avail_in > 0 {
                    let rc: Int32 = out.withUnsafeMutableBufferPointer { buf in
                        strm.next_out = buf.baseAddress
                        strm.avail_out = UInt32(outCap)
                        return BZ2_bzDecompress(&strm)
                    }
                    guard rc == BZ_OK || rc == BZ_STREAM_END else { throw ExtractError.bz2(rc) }
                    let produced = outCap - Int(strm.avail_out)
                    if produced > 0 {
                        try out.withUnsafeBytes { try tar.feed(UnsafeRawBufferPointer(rebasing: $0[0..<produced])) }
                    }
                    if rc == BZ_STREAM_END { finished = true; break }
                }
            }
        }
        tar.close()
    }
}

/// Push parser: feed decompressed bytes, files appear under `dest`.
struct TarReader {
    private let dest: URL
    private let strip: Int
    private var header = [UInt8]()
    private var remaining = 0, padding = 0
    private var handle: FileHandle?
    private var pendingName: String?        // GNU 'L' or pax path for the next entry
    private var special: UInt8 = 0          // 'L' / 'x' / 'g' body being collected
    private var specialBody = [UInt8]()
    private var currentIsFile = false

    init(dest: URL, strip: Int) { self.dest = dest; self.strip = strip }

    mutating func close() { try? handle?.close(); handle = nil }

    mutating func feed(_ bytes: UnsafeRawBufferPointer) throws {
        var i = 0
        let n = bytes.count
        while i < n {
            if remaining > 0 {
                let take = min(remaining, n - i)
                let slice = UnsafeRawBufferPointer(rebasing: bytes[i..<(i + take)])
                if special != 0 { specialBody.append(contentsOf: slice) }
                else if currentIsFile { try handle?.write(contentsOf: Data(slice)) }
                remaining -= take; i += take
                if remaining == 0 { try finishBody() }
            } else if padding > 0 {
                let take = min(padding, n - i); padding -= take; i += take
            } else {
                let take = min(512 - header.count, n - i)
                header.append(contentsOf: bytes[i..<(i + take)]); i += take
                if header.count == 512 { try startEntry(); header.removeAll(keepingCapacity: true) }
            }
        }
    }

    private func field(_ off: Int, _ len: Int) -> String {
        let b = header[off..<(off + len)].prefix { $0 != 0 }
        return String(decoding: b, as: UTF8.self)
    }

    private func octal(_ off: Int, _ len: Int) -> Int {
        if header[off] & 0x80 != 0 {   // base-256
            var v = 0
            for b in header[(off + 1)..<(off + len)] { v = (v << 8) | Int(b) }
            return v
        }
        return Int(field(off, len).trimmingCharacters(in: .whitespaces), radix: 8) ?? 0
    }

    private mutating func startEntry() throws {
        if header.allSatisfy({ $0 == 0 }) { return }   // end-of-archive block
        let type = header[156]
        let size = octal(124, 12)
        var name = field(0, 100)
        let prefix = field(345, 155)
        if !prefix.isEmpty && field(257, 5) == "ustar" { name = prefix + "/" + name }
        if let p = pendingName { name = p; pendingName = nil }
        padding = (512 - size % 512) % 512
        switch type {
        case UInt8(ascii: "L"), UInt8(ascii: "x"), UInt8(ascii: "g"):
            special = type; specialBody = []; remaining = size
            if size == 0 { try finishBody() }
        case UInt8(ascii: "5"):
            if let u = try target(name) { try FileManager.default.createDirectory(at: u, withIntermediateDirectories: true) }
            currentIsFile = false; remaining = 0; padding = 0
        case 0, UInt8(ascii: "0"):
            currentIsFile = true; remaining = size
            if let u = try target(name) {
                try FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
                FileManager.default.createFile(atPath: u.path, contents: nil)
                handle = try FileHandle(forWritingTo: u)
            } else { currentIsFile = false }
            if size == 0 { try finishBody() }
        default:
            currentIsFile = false; remaining = size   // links and the like: skip the body
        }
    }

    private mutating func finishBody() throws {
        if special == UInt8(ascii: "L") {
            pendingName = String(decoding: specialBody.prefix { $0 != 0 }, as: UTF8.self)
        } else if special == UInt8(ascii: "x") {
            let text = String(decoding: specialBody, as: UTF8.self)
            for line in text.split(separator: "\n") {
                if let r = line.range(of: " path=") { pendingName = String(line[r.upperBound...]) }
            }
        }
        special = 0; specialBody = []
        try? handle?.close(); handle = nil; currentIsFile = false
    }

    /// Maps an archive name to a destination, refusing anything that escapes it.
    private func target(_ name: String) throws -> URL? {
        let parts = name.split(separator: "/").map(String.init).filter { $0 != "." }
        if parts.contains("..") { throw ExtractError.unsafePath(name) }
        let kept = parts.dropFirst(strip)
        if kept.isEmpty { return nil }
        return kept.reduce(dest) { $0.appendingPathComponent($1) }
    }
}
