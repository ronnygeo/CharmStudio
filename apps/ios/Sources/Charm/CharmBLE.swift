import CoreBluetooth
import Foundation

/// One charm seen in range.
struct NearbyCharm: Identifiable, Equatable {
    var id: UUID
    var name: String
    var rssi: Int
    var bonded: Bool
    var seen: Date
    /// 1...4 bars from the signal strength.
    var bars: Int { rssi > -55 ? 4 : rssi > -67 ? 3 : rssi > -80 ? 2 : 1 }
}

enum BLEError: LocalizedError {
    case notConnected, timeout
    var errorDescription: String? {
        switch self {
        case .notConnected: return "Not connected to the charm."
        case .timeout: return "The charm did not answer."
        }
    }
}

/// CoreBluetooth central for the `StoryCharm` service (CONTRACTS sections 3 and 3a). Needs a real phone and the charm.
@MainActor
final class CharmBLE: NSObject, ObservableObject {
    static let service = CBUUID(string: "deb240e4-5429-4c07-a4e2-4fbbbcaaac39")
    static let statusUUID = CBUUID(string: "deb240e4-5429-4c07-0001-4fbbbcaaac39")
    static let commandUUID = CBUUID(string: "deb240e4-5429-4c07-0002-4fbbbcaaac39")
    static let replyUUID = CBUUID(string: "deb240e4-5429-4c07-0003-4fbbbcaaac39")
    static let nowUUID = CBUUID(string: "deb240e4-5429-4c07-0004-4fbbbcaaac39")   // what is on screen (live mirror)
    private static let knownKey = "charm.ble.peripheral"

    enum Link: Equatable {
        case unavailable(String)      // Bluetooth off, denied, or unsupported
        case idle
        case scanning
        case connecting
        case pairing                  // waiting for the passkey from the charm
        case connected
    }

    @Published private(set) var link: Link = .idle
    @Published private(set) var status: CharmStatus?
    @Published private(set) var lastReply: CharmReply?
    /// What the charm shows right now (nil on firmware without the `now` characteristic).
    @Published private(set) var now: NowPlaying?
    @Published private(set) var message: String?
    /// Charms in range, nearest first, live.
    @Published private(set) var nearby: [NearbyCharm] = []
    @Published private(set) var connectedName: String?

    private var central: CBCentralManager?
    private var peripheral: CBPeripheral?
    private var command: CBCharacteristic?
    private var seen: [UUID: CBPeripheral] = [:]
    private var wantsScan = false
    private var pruner: Timer?
    private var waiters: [UUID: (cmd: String, cont: CheckedContinuation<CharmReply, Error>)] = [:]

    var isConnected: Bool { link == .connected }
    /// This phone has bonded with a charm before, so it can connect without the parent picking one (App Intents).
    var hasKnownCharm: Bool { knownID != nil }
    private var knownID: UUID? { UserDefaults.standard.string(forKey: Self.knownKey).flatMap(UUID.init) }

    /// Creating the manager is what asks for Bluetooth permission, so it waits for the first use.
    func start() {
        wantsScan = true
        if central == nil { central = CBCentralManager(delegate: self, queue: .main) } else { beginScan() }
    }

    /// The sheet's tap: connect to this charm (the first time, the charm shows a passkey).
    func connect(_ id: UUID) {
        guard let p = seen[id] else { return }
        connect(p)
    }

    func disconnect() {
        wantsScan = false
        central?.stopScan(); pruner?.invalidate(); pruner = nil
        if let p = peripheral { central?.cancelPeripheralConnection(p) }
        peripheral = nil; command = nil; status = nil; connectedName = nil
        failWaiters(BLEError.notConnected)
        if case .unavailable = link {} else { link = .idle }
    }

    func forget() { UserDefaults.standard.removeObject(forKey: Self.knownKey); disconnect() }

    @discardableResult
    func send(_ cmd: CharmCommand) -> Bool {
        guard let p = peripheral, let c = command, link == .connected else { message = "Not connected to the charm."; return false }
        p.writeValue(cmd.data, for: c, type: .withResponse)
        return true
    }

    /// Writes a command and waits for its `ok`/`err` reply.
    func request(_ cmd: CharmCommand, timeout: TimeInterval = 12) async throws -> CharmReply {
        guard send(cmd) else { throw BLEError.notConnected }
        let key = UUID()
        return try await withCheckedThrowingContinuation { cont in
            waiters[key] = (cmd.name, cont)
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(timeout * 1e9))
                if let w = self?.waiters.removeValue(forKey: key) { w.cont.resume(throwing: BLEError.timeout) }
            }
        }
    }

    /// Waits until the status carries an address and PIN (after `update on`).
    func waitForAddress(timeout: TimeInterval = 25) async -> CharmStatus? {
        let end = Date().addingTimeInterval(timeout)
        while Date() < end {
            if let s = status, s.ip != nil, s.pin != nil { return s }
            try? await Task.sleep(nanoseconds: 300_000_000)
        }
        return nil
    }

    private func failWaiters(_ e: Error) {
        let w = waiters; waiters = [:]
        w.values.forEach { $0.cont.resume(throwing: e) }
    }

    private func beginScan() {
        guard let central, central.state == .poweredOn, wantsScan, peripheral == nil else { return }
        link = .scanning
        central.scanForPeripherals(withServices: [Self.service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
        pruner?.invalidate()
        pruner = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.prune() }
        }
    }

    private func prune() {
        let cutoff = Date().addingTimeInterval(-6)
        let kept = nearby.filter { $0.seen > cutoff }
        if kept.count != nearby.count { nearby = kept }
    }

    private func connect(_ p: CBPeripheral) {
        central?.stopScan(); pruner?.invalidate(); pruner = nil
        peripheral = p; p.delegate = self; link = .connecting; connectedName = p.name ?? "StoryCharm"; timeSent = false
        central?.connect(p, options: nil)
    }

    /// Set the charm's clock from this phone once per connection, on the first status the encrypted link
    /// delivers: a charm that restarted or lost its date is right again the moment a phone connects.
    private var timeSent = false

    private func handleStatus(_ data: Data?) {
        guard let data, let s = CharmStatus(json: data) else { return }
        status = s
        BatteryLog.shared.record(s)
        LowBatteryAlert.shared.seen(s)
        if !timeSent { timeSent = send(.now()) }
        if link == .pairing { link = .connected }
    }

    #if DEBUG
    /// Screenshots only: fake a nearby list and a status.
    func loadDemo() {
        let now = Date()
        nearby = [NearbyCharm(id: UUID(), name: "StoryCharm", rssi: -48, bonded: true, seen: now),
                  NearbyCharm(id: UUID(), name: "StoryCharm", rssi: -74, bonded: false, seen: now)]
        var s = CharmStatus(); s.story = "The Christmas Kitchen"; s.ch = "c04"; s.mode = "home"; s.bat = 82; s.usb = false
        s.used = 11_300_000; s.total = 27_900_000; s.fw = "2.0.0"; s.wifi = "none"
        status = s; link = .connected; connectedName = "StoryCharm"
    }
    #endif
}

extension CharmBLE: @MainActor CBCentralManagerDelegate {
    func centralManagerDidUpdateState(_ c: CBCentralManager) {
        switch c.state {
        case .poweredOn: if case .unavailable = link { link = .idle }; beginScan()
        case .poweredOff: link = .unavailable("Bluetooth is off. Turn it on in Settings or Control Centre.")
        case .unauthorized: link = .unavailable("Charm Studio is not allowed to use Bluetooth. Allow it in Settings > Charm Studio.")
        case .unsupported: link = .unavailable("This device has no Bluetooth LE.")
        default: break
        }
    }

    func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any], rssi: NSNumber) {
        seen[p.identifier] = p
        let r = rssi.intValue
        guard r < 0, r > -110 else { return }                      // 127 means "unknown"
        let bonded = p.identifier == knownID
        let name = (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? p.name ?? "StoryCharm"
        if let i = nearby.firstIndex(where: { $0.id == p.identifier }) {
            nearby[i].rssi = (nearby[i].rssi * 2 + r) / 3; nearby[i].seen = Date(); nearby[i].name = name   // smooth the jitter
        } else {
            nearby.append(NearbyCharm(id: p.identifier, name: name, rssi: r, bonded: bonded, seen: Date()))
        }
        nearby.sort { $0.rssi > $1.rssi }
        if bonded, peripheral == nil { connect(p) }                // the one this phone knows connects by itself
    }

    func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
        link = .pairing
        p.discoverServices([Self.service])
    }

    func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) {
        peripheral = nil; link = .idle; message = "Could not connect to the charm."; beginScan()
    }

    func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
        peripheral = nil; command = nil; status = nil; connectedName = nil
        failWaiters(BLEError.notConnected)
        link = .idle
        if wantsScan { beginScan() }
    }
}

extension CharmBLE: @MainActor CBPeripheralDelegate {
    func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        guard let s = p.services?.first(where: { $0.uuid == Self.service }) else { message = "That device is not a story charm."; return }
        p.discoverCharacteristics([Self.statusUUID, Self.commandUUID, Self.replyUUID, Self.nowUUID], for: s)
    }

    func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
        for c in s.characteristics ?? [] {
            switch c.uuid {
            case Self.statusUUID: p.setNotifyValue(true, for: c); p.readValue(for: c)   // encrypted: this is what starts pairing
            case Self.replyUUID: p.setNotifyValue(true, for: c)
            case Self.nowUUID: p.setNotifyValue(true, for: c); p.readValue(for: c)
            case Self.commandUUID: command = c
            default: break
            }
        }
    }

    func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
        if let e = error as? CBATTError, e.code == .insufficientEncryption || e.code == .insufficientAuthentication {
            message = "Pairing is needed. Type the 6-digit code shown on the charm."
            return
        }
        if let e = error { message = e.localizedDescription; return }
        switch c.uuid {
        case Self.statusUUID:
            UserDefaults.standard.set(p.identifier.uuidString, forKey: Self.knownKey)
            message = nil
            handleStatus(c.value)
        case Self.replyUUID:
            guard let d = c.value, let s = String(data: d, encoding: .utf8), let r = CharmReply(s) else { return }
            lastReply = r
            if let k = waiters.first(where: { $0.value.cmd == r.command })?.key, let w = waiters.removeValue(forKey: k) { w.cont.resume(returning: r) }
        case Self.nowUUID:
            if let d = c.value { now = NowPlaying(json: d) }
        default: break
        }
    }

    func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) {
        if let e = error { message = "The charm did not take that: \(e.localizedDescription)" }
    }
}
