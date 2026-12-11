import Foundation

enum FirmwareProblem: LocalizedError, Equatable {
    case empty, tooLarge(Int), badMagic(UInt8), unreadable
    var errorDescription: String? {
        switch self {
        case .empty: return "That file is empty."
        case .tooLarge(let n): return "That file is \(n / 1024) KB; the charm's firmware slot is under 2 MB."
        case .badMagic(let b): return String(format: "That is not a charm firmware image (starts with 0x%02X, not 0xE9).", b)
        case .unreadable: return "That file could not be read."
        }
    }
}

/// What the app checks before it sends firmware (CHARM-STUDIO: magic 0xE9, under 2 MB, USB power).
enum Firmware {
    static let magic: UInt8 = 0xE9
    static let maxBytes = 2 * 1024 * 1024

    static func check(size: Int, firstByte: UInt8?) -> FirmwareProblem? {
        if size == 0 { return .empty }
        if size >= maxBytes { return .tooLarge(size) }
        guard let b = firstByte else { return .unreadable }
        return b == magic ? nil : .badMagic(b)
    }

    static func check(file url: URL) -> FirmwareProblem? {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize,
              let h = try? FileHandle(forReadingFrom: url) else { return .unreadable }
        defer { try? h.close() }
        return check(size: size, firstByte: (try? h.read(upToCount: 1))?.first)
    }

    /// Copies a picked file into the app's temp folder so it can be uploaded after the picker's access ends.
    static func stage(_ url: URL) throws -> URL {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let dest = FileManager.default.temporaryDirectory.appendingPathComponent("firmware-" + url.lastPathComponent)
        try? FileManager.default.removeItem(at: dest)
        try FileManager.default.copyItem(at: url, to: dest)
        return dest
    }
}

/// Whether the charm may take firmware now.
enum UpdatePower: Equatable {
    case usb, battery, unknown
    init(status: CharmStatus?) {
        guard let s = status else { self = .unknown; return }
        self = s.usb ? .usb : .battery
    }
}
