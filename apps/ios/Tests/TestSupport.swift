import Foundation
import XCTest
@testable import Charm_Studio

enum T {
    /// Env from `TEST_RUNNER_<name>` on the xcodebuild command line.
    static func env(_ k: String) -> String? { ProcessInfo.processInfo.environment[k] }

    static func temp(_ name: String = "t") -> URL {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("charmtest-\(name)-\(UUID().uuidString)", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    static func fixture(_ name: String) -> URL {
        let b = Bundle(for: Marker.self)
        return b.url(forResource: name, withExtension: nil, subdirectory: "Fixtures") ?? b.url(forResource: name, withExtension: nil)!
    }

    static var story: String {
        try! String(contentsOf: Bundle.main.url(forResource: "demo-story", withExtension: "md")!, encoding: .utf8)
    }

    static let mock = env("CHARM_TEST_MOCK") ?? "127.0.0.1:8081"
    static let mockStore = env("CHARM_TEST_STORE")
    static func charm(pin: String = "123456") -> CharmClient { CharmClient(host: mock, pin: pin) }

    /// A build folder with the given files.
    static func buildDir(_ files: [String: String]) -> URL {
        let d = temp("build")
        for (p, c) in files {
            let u = d.appendingPathComponent(p)
            try? FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? c.data(using: .utf8)!.write(to: u)
        }
        return d
    }
}
final class Marker {}
