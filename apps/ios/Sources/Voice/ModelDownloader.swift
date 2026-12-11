import CryptoKit
import Foundation

enum DownloadError: LocalizedError, Equatable {
    case http(Int), checksum, noSpace, cellular, cancelled
    var errorDescription: String? {
        switch self {
        case .http(let c): return "The voice server answered with error \(c)."
        case .checksum: return "The voice download did not match its checksum. It was discarded."
        case .noSpace: return "There is not enough free space for the voice."
        case .cellular: return "The voice downloads on Wi-Fi only."
        case .cancelled: return "Cancelled."
        }
    }
}

/// Resumable single-file download (Range), streamed to `<dest>.part`, then SHA-256 checked and moved into place.
final class ModelDownloader: NSObject, URLSessionDataDelegate {
    private var session: URLSession!
    private var cont: CheckedContinuation<Void, Error>?
    private var handle: FileHandle?
    private var progress: ((Int64, Int64) -> Void)?
    private var written: Int64 = 0
    private var total: Int64 = 0
    private var task: URLSessionDataTask?
    private var failure: Error?

    override init() {
        super.init()
        let cfg = URLSessionConfiguration.default
        cfg.allowsCellularAccess = false          // Wi-Fi only, always
        cfg.allowsExpensiveNetworkAccess = false
        cfg.timeoutIntervalForRequest = 60
        session = URLSession(configuration: cfg, delegate: self, delegateQueue: nil)
    }

    /// Returns when `dest` holds a file whose SHA-256 equals `sha256`. A part file left by an earlier try is resumed.
    func download(from url: URL, to dest: URL, sha256: String, expectedBytes: Int64,
                  progress: @escaping (Int64, Int64) -> Void) async throws {
        let part = dest.appendingPathExtension("part")
        let fm = FileManager.default
        try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
        var have = (try? fm.attributesOfItem(atPath: part.path)[.size] as? Int64) ?? 0
        if have > expectedBytes { try? fm.removeItem(at: part); have = 0 }
        if have < expectedBytes {
            var req = URLRequest(url: url)
            if have > 0 { req.setValue("bytes=\(have)-", forHTTPHeaderField: "Range") }
            if !fm.fileExists(atPath: part.path) { fm.createFile(atPath: part.path, contents: nil) }
            handle = try FileHandle(forWritingTo: part)
            try handle?.seekToEnd()
            written = have; total = expectedBytes; self.progress = progress; failure = nil
            task = session.dataTask(with: req)
            try await withTaskCancellationHandler {
                try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
                    cont = c; task?.resume()
                }
            } onCancel: { [weak self] in self?.task?.cancel() }
            try? handle?.close(); handle = nil
        }
        progress(expectedBytes, expectedBytes)
        guard try Self.sha256(of: part) == sha256.lowercased() else {
            try? fm.removeItem(at: part); throw DownloadError.checksum
        }
        try? fm.removeItem(at: dest)
        try fm.moveItem(at: part, to: dest)
    }

    static func sha256(of url: URL) throws -> String {
        let h = try FileHandle(forReadingFrom: url); defer { try? h.close() }
        var hasher = SHA256()
        while let d = try h.read(upToCount: 1 << 20), !d.isEmpty { hasher.update(data: d) }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }

    // MARK: delegate

    func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive r: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        let code = (r as? HTTPURLResponse)?.statusCode ?? 0
        if code == 200 && written > 0 {          // server ignored Range: start the part file over
            try? handle?.truncate(atOffset: 0); try? handle?.seek(toOffset: 0); written = 0
        }
        if code == 200 || code == 206 { completionHandler(.allow) } else { failure = DownloadError.http(code); completionHandler(.cancel) }
    }

    func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        do { try handle?.write(contentsOf: data) } catch { failure = error; dataTask.cancel(); return }
        written += Int64(data.count); progress?(written, total)
    }

    func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        let c = cont; cont = nil
        if let f = failure { c?.resume(throwing: f) }
        else if let e = error as NSError?, e.code == NSURLErrorCancelled { c?.resume(throwing: DownloadError.cancelled) }
        else if let e = error { c?.resume(throwing: e) }
        else { c?.resume() }
    }
}
