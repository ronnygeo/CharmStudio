import CryptoKit
import Foundation

/// What a send will do: pure, so it can be tested without a charm.
struct SendPlan: Equatable {
    var send: [String]       // paths to upload
    var gone: [String]       // paths to delete (full pack only)
    var same: Int
    var bytes: Int           // sum of sizes of `send`
    var newBytes: Int        // 4 KB-rounded size of files the charm does not hold yet
}

enum PackSender {
    static func localFiles(_ dir: URL) -> [String: (url: URL, sha1: String, size: Int)] {
        var out: [String: (URL, String, Int)] = [:]
        let base = dir.resolvingSymlinksInPath()
        guard let e = FileManager.default.enumerator(at: base, includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey]) else { return [:] }
        for case let u as URL in e {
            let v = try? u.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
            guard v?.isRegularFile == true, !u.lastPathComponent.hasPrefix("."), u.lastPathComponent != "manifest.txt" else { continue }
            let rel = "/" + String(String(u.path.dropFirst(base.path.count)).drop(while: { $0 == "/" }))
            guard let d = try? Data(contentsOf: u, options: .mappedIfSafe) else { continue }
            out[rel] = (u, Insecure.SHA1.hash(data: d).map { String(format: "%02x", $0) }.joined(), v?.fileSize ?? d.count)
        }
        return out
    }

    static func plan(local: [String: (url: URL, sha1: String, size: Int)], there: [String: String], full: Bool) -> SendPlan {
        let send = local.keys.filter { there[$0] != local[$0]!.sha1 }.sorted()
        let gone = full ? there.keys.filter { local[$0] == nil && $0 != "/manifest.txt" }.sorted() : []
        let round = { (n: Int) in (n + 4095) / 4096 * 4096 }
        return SendPlan(send: send, gone: gone, same: local.count - send.count,
                        bytes: send.reduce(0) { $0 + local[$1]!.size },
                        newBytes: send.filter { there[$0] == nil }.reduce(0) { $0 + round(local[$1]!.size) })
    }

    /// Files the charm does not hold yet must fit in its free space, with a margin.
    static func ensureSpace(_ plan: SendPlan, free: Int, margin: Int = SendRunner.margin) throws {
        if plan.newBytes + margin > free { throw CharmError.noSpace(need: plan.newBytes + margin, free: free) }
    }

    /// The manifest the charm should keep: exactly the build for a full pack; the old plus the new for a partial one.
    static func manifestText(local: [String: (url: URL, sha1: String, size: Int)], there: [String: String], full: Bool) -> String {
        var m = full ? [:] : there
        for (p, v) in local { m[p] = v.sha1 }
        m["/manifest.txt"] = nil
        return m.keys.sorted().map { "\($0) \(m[$0]!)\n" }.joined()
    }
}

/// Sends a build folder to the charm exactly like push.py: manifest diff, deletions (full pack), files, manifest last, clock.
@MainActor
final class SendRunner: ObservableObject {
    enum State: Equatable {
        case idle
        case checking
        case sending(done: Int, total: Int, path: String)
        case sent(files: Int, same: Int, removed: Int)
        case failed(String)
    }
    @Published private(set) var state: State = .idle
    private var task: Task<Void, Never>?
    /// Free-space margin kept on the charm.
    nonisolated static let margin = 64 * 1024

    var isBusy: Bool { switch state { case .checking, .sending: return true; default: return false } }

    func send(buildDir: URL, full: Bool, client: CharmClient, onSent: (() -> Void)? = nil, onFinish: (() -> Void)? = nil) {
        guard !isBusy else { return }
        state = .checking
        task = Task {
            do {
                let r = try await Self.run(buildDir: buildDir, full: full, client: client) { done, total, path in
                    self.state = .sending(done: done, total: total, path: path)
                }
                state = .sent(files: r.send.count, same: r.same, removed: r.gone.count)
                onSent?()
            } catch let e as CharmError where e == .cancelled { state = .idle }
            catch is CancellationError { state = .idle }
            catch { state = .failed((error as? LocalizedError)?.errorDescription ?? error.localizedDescription) }
            task = nil
            onFinish?()
        }
    }

    func cancel() { task?.cancel() }
    func reset() { if !isBusy { state = .idle } }

    @discardableResult
    static func run(buildDir: URL, full: Bool, client: CharmClient,
                    progress: @MainActor @escaping (Int, Int, String) -> Void = { _, _, _ in }) async throws -> SendPlan {
        let info = try await client.info()
        let local = PackSender.localFiles(buildDir)
        guard !local.isEmpty else { throw CharmError.rejected("the build folder is empty") }
        let there = try await client.manifest()
        let plan = PackSender.plan(local: local, there: there, full: full)
        try PackSender.ensureSpace(plan, free: info.free)
        for p in plan.gone { try Task.checkCancellation(); try await client.delete(p) }
        for (i, p) in plan.send.enumerated() {
            try Task.checkCancellation()
            progress(i + 1, plan.send.count, p)
            try await client.upload("/file", file: local[p]!.url, query: ["path": p])
        }
        // The manifest goes last, so a broken send is redone in full next time.
        let m = FileManager.default.temporaryDirectory.appendingPathComponent("manifest.txt")
        try PackSender.manifestText(local: local, there: there, full: full).write(to: m, atomically: true, encoding: .utf8)
        defer { try? FileManager.default.removeItem(at: m) }
        try await client.upload("/file", file: m, query: ["path": "/manifest.txt"])
        try await client.clock()
        return plan
    }
}
