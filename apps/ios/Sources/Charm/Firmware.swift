import Foundation

enum FirmwareProblem: LocalizedError, Equatable {
    case empty, tooLarge(Int), badMagic(UInt8), wholeChip, unreadable
    var errorDescription: String? {
        switch self {
        case .empty: return "That file is empty."
        case .tooLarge(let n): return "That file is \(n / 1024) KB; the charm's firmware slot is under 2 MB."
        case .badMagic(let b): return String(format: "That is not a charm firmware image (starts with 0x%02X, not 0xE9).", b)
        case .wholeChip: return "That is the whole-chip image for flashing over USB. Over Wi-Fi, send charm-update.bin instead."
        case .unreadable: return "That file could not be read."
        }
    }
}

/// What the app checks before it sends firmware (CHARM-STUDIO: magic 0xE9, under 2 MB, USB power).
enum Firmware {
    static let magic: UInt8 = 0xE9
    /// An app image carries this at byte 32; the whole-chip image for USB flashing starts with 0xE9 too, without it.
    static let appMark: [UInt8] = [0x32, 0x54, 0xCD, 0xAB]
    static let maxBytes = 2 * 1024 * 1024

    static func check(size: Int, head: [UInt8]) -> FirmwareProblem? {
        if size == 0 { return .empty }
        if size >= maxBytes { return .tooLarge(size) }
        guard let b = head.first else { return .unreadable }
        if b != magic { return .badMagic(b) }
        return head.count >= 36 && Array(head[32..<36]) == appMark ? nil : .wholeChip
    }

    static func check(file url: URL) -> FirmwareProblem? {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize,
              let h = try? FileHandle(forReadingFrom: url) else { return .unreadable }
        defer { try? h.close() }
        return check(size: size, head: [UInt8]((try? h.read(upToCount: 36)) ?? Data()))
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
