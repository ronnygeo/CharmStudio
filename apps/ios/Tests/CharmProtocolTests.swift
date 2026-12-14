import XCTest
@testable import Charm_Studio

final class CharmProtocolTests: XCTestCase {
    func testStatusParsing() throws {
        let j = #"{"fw":"2.0.1","story":"The Dinosaur Egg","ch":"c05","mode":"hunt","bat":82,"usb":1,"used":4096000,"total":27900000,"ip":"192.168.1.40","pin":"048213"}"#
        let s = try XCTUnwrap(CharmStatus(json: Data(j.utf8)))
        XCTAssertEqual(s.story, "The Dinosaur Egg"); XCTAssertEqual(s.ch, "c05"); XCTAssertEqual(s.mode, "hunt")
        XCTAssertEqual(s.bat, 82); XCTAssertTrue(s.usb); XCTAssertEqual(s.free, 27_900_000 - 4_096_000)
        XCTAssertEqual(s.ip, "192.168.1.40"); XCTAssertEqual(s.pin, "048213")
        XCTAssertEqual(UpdatePower(status: s), .usb)
    }

    func testStatusLeniency() throws {
        let s = try XCTUnwrap(CharmStatus(json: Data(#"{"mode":"home","bat":5,"usb":0,"pin":48213,"ip":""}"#.utf8)))
        XCTAssertFalse(s.usb); XCTAssertNil(s.ip); XCTAssertEqual(s.pin, "048213")
        XCTAssertEqual(UpdatePower(status: s), .battery)
        XCTAssertEqual(UpdatePower(status: nil), .unknown)
        XCTAssertNil(CharmStatus(json: Data("nope".utf8)))
        XCTAssertTrue(try XCTUnwrap(CharmStatus(json: Data(#"{"usb":true}"#.utf8))).usb)
    }

    func testCommandEncoding() {
        XCTAssertEqual(CharmCommand.fx("dragon").line, "fx dragon")
        XCTAssertEqual(CharmCommand.place("fossil-room").line, "place fossil-room")
        XCTAssertEqual(CharmCommand.chapter("c03").line, "chapter c03")
        XCTAssertEqual(CharmCommand.unlock("letter").line, "unlock letter")
        XCTAssertEqual(CharmCommand.sound("bark").line, "sound bark")
        XCTAssertEqual(CharmCommand.update(true).line, "update on")
        XCTAssertEqual(CharmCommand.update(false).line, "update off")
        XCTAssertEqual(CharmCommand.time(utc: 1_800_000_000, offset: -18000).line, "time 1800000000,-18000")
        XCTAssertEqual(CharmCommand.volume(150).line, "volume 100")
        XCTAssertEqual(CharmCommand.volume(-3).line, "volume 0")
        XCTAssertEqual(CharmCommand.wake.data, Data("wake".utf8))
        XCTAssertEqual(CharmCommand.ping.line, "ping")
        XCTAssertEqual(CharmCommand.now(Date(timeIntervalSince1970: 100), zone: TimeZone(secondsFromGMT: 3600)!).line, "time 100,3600")
    }

    func testRepliesAndUUIDs() {
        XCTAssertEqual(CharmReply("ok fx"), .ok("fx", payload: ""))
        XCTAssertEqual(CharmReply("err place no such place"), .err("place", "no such place"))
        XCTAssertNil(CharmReply("hmm"))
        XCTAssertEqual(CharmBLE.service.uuidString.lowercased(), "deb240e4-5429-4c07-a4e2-4fbbbcaaac39")
        XCTAssertEqual(CharmBLE.statusUUID.uuidString.lowercased(), "deb240e4-5429-4c07-0001-4fbbbcaaac39")
        XCTAssertEqual(CharmBLE.commandUUID.uuidString.lowercased(), "deb240e4-5429-4c07-0002-4fbbbcaaac39")
        XCTAssertEqual(CharmBLE.replyUUID.uuidString.lowercased(), "deb240e4-5429-4c07-0003-4fbbbcaaac39")
    }

    func testLiveEventsFromStoryJSON() {
        let j = #"{"charm":1,"chapters":[{"id":"c01","title":"Star","when":{"date":"2026-12-01"}},{"id":"c02","title":"Letter","when":{"event":"letter"}}],"places":[{"id":"home"},{"id":"den","walk":"/pl/to_den.spv","sound":"/pl/friend.wav"}],"fx":{"dragon":{},"shooting-star":{}}}"#
        let e = LiveEvents(storyJSON: Data(j.utf8))
        XCTAssertEqual(e.fx.map(\.command.line), ["fx dragon", "fx shooting-star"])
        XCTAssertEqual(e.places.map(\.command.line), ["place home", "place den"])
        XCTAssertEqual(e.chapters.map(\.command.line), ["chapter c01", "chapter c02"])
        XCTAssertEqual(e.unlocks.map(\.command.line), ["unlock letter"])
        XCTAssertEqual(e.sounds.map(\.command.line), ["sound /pl/friend.wav"])
        XCTAssertTrue(LiveEvents(storyJSON: Data()).isEmpty)
    }

    func testFirmwareChecks() throws {
        // An app image: 0xE9 first and the app marker at byte 32. A whole-chip image has only the 0xE9.
        let app = [0xE9] + [UInt8](repeating: 0, count: 31) + Firmware.appMark
        XCTAssertNil(Firmware.check(size: 1_200_000, head: app))
        XCTAssertEqual(Firmware.check(size: 1_700_000, head: [0xE9] + [UInt8](repeating: 0, count: 35)), .wholeChip)
        XCTAssertEqual(Firmware.check(size: 0, head: []), .empty)
        XCTAssertEqual(Firmware.check(size: 2 * 1024 * 1024, head: app), .tooLarge(2 * 1024 * 1024))
        XCTAssertEqual(Firmware.check(size: 100, head: [0x7F]), .badMagic(0x7F))
        let d = T.temp("fw")
        try Data(app).write(to: d.appendingPathComponent("ok.bin"))
        try Data([0x00, 0, 0]).write(to: d.appendingPathComponent("bad.bin"))
        try Data().write(to: d.appendingPathComponent("empty.bin"))
        XCTAssertNil(Firmware.check(file: d.appendingPathComponent("ok.bin")))
        XCTAssertEqual(Firmware.check(file: d.appendingPathComponent("bad.bin")), .badMagic(0))
        XCTAssertEqual(Firmware.check(file: d.appendingPathComponent("empty.bin")), .empty)
        XCTAssertEqual(Firmware.check(file: d.appendingPathComponent("missing.bin")), .unreadable)
    }
}

final class LinkAndPathTests: XCTestCase {
    func testLinkReplyJSONParses() throws {
        let line = #"ok link {"ssid":"StoryCharm-A1B2","pass":"aB3dE5gH7jK9mN2p","ip":"192.168.4.1","pin":"123456"}"#
        let info = try XCTUnwrap(LinkInfo(reply: try XCTUnwrap(CharmReply(line))))
        XCTAssertEqual(info, LinkInfo(reply: CharmReply(line)!))
        XCTAssertEqual(info.ssid, "StoryCharm-A1B2"); XCTAssertEqual(info.pass, "aB3dE5gH7jK9mN2p")
        XCTAssertEqual(info.ip, "192.168.4.1"); XCTAssertEqual(info.pin, "123456")
        // ip defaults, pin may be a number, bad payloads and err replies give nothing
        XCTAssertEqual(LinkInfo(reply: CharmReply(#"ok link {"ssid":"S","pass":"p","pin":4821}"#)!)?.pin, "004821")
        XCTAssertEqual(LinkInfo(reply: CharmReply(#"ok link {"ssid":"S","pass":"p"}"#)!)?.ip, "192.168.4.1")
        XCTAssertNil(LinkInfo(reply: CharmReply("ok link nonsense")!))
        XCTAssertNil(LinkInfo(reply: CharmReply("err link busy")!))
        XCTAssertNil(LinkInfo(reply: CharmReply("ok wifi")!))
    }

    func testLinkAndWifiCommandEncoding() {
        XCTAssertEqual(CharmCommand.link(true).line, "link on")
        XCTAssertEqual(CharmCommand.link(false).line, "link off")
        XCTAssertEqual(CharmCommand.wifiSet(ssid: "Home Net", password: "p@ss word").line, "wifi set Home Net\tp@ss word")
        XCTAssertEqual(CharmCommand.wifiSet(ssid: "a\tb", password: "x\ny").line, "wifi set a b\tx y", "tabs and newlines would break the line")
        XCTAssertEqual(CharmCommand.wifiForget.line, "wifi forget")
        XCTAssertEqual(CharmCommand.wifiSet(ssid: "s", password: "p").name, "wifi")
        XCTAssertEqual(CharmReply("err update no-wifi"), .err("update", "no-wifi"))
        XCTAssertEqual(CharmReply("err update no-wifi")?.command, "update")
    }

    func testStatusCarriesWifiState() throws {
        XCTAssertTrue(try XCTUnwrap(CharmStatus(json: Data(#"{"wifi":"set"}"#.utf8))).hasHomeWifi)
        XCTAssertFalse(try XCTUnwrap(CharmStatus(json: Data(#"{"wifi":"none"}"#.utf8))).hasHomeWifi)
        XCTAssertFalse(try XCTUnwrap(CharmStatus(json: Data("{}".utf8))).hasHomeWifi)
    }

    func testPathChoice() throws {
        var home = CharmStatus(); home.wifi = "set"
        var none = CharmStatus(); none.wifi = "none"
        XCTAssertEqual(TransferPath.choose(advanced: true, bluetoothConnected: false, status: nil), .manual)
        XCTAssertEqual(TransferPath.choose(advanced: false, bluetoothConnected: false, status: nil), .needsBluetooth)
        XCTAssertEqual(TransferPath.choose(advanced: false, bluetoothConnected: true, status: home), .home)
        XCTAssertEqual(TransferPath.choose(advanced: false, bluetoothConnected: true, status: none), .direct)
        XCTAssertEqual(TransferPath.choose(advanced: false, bluetoothConnected: true, status: nil), .direct)
        // `update on` failing, or silent, falls back to the direct link; success does not
        XCTAssertEqual(TransferPath.fallback(after: CharmReply("err update no-wifi")), .direct)
        XCTAssertEqual(TransferPath.fallback(after: nil), .direct)
        XCTAssertNil(TransferPath.fallback(after: CharmReply("ok update")))
    }

    func testNearbyBarsAndOrderingHelpers() {
        func c(_ r: Int) -> NearbyCharm { NearbyCharm(id: UUID(), name: "StoryCharm", rssi: r, bonded: false, seen: Date()) }
        XCTAssertEqual([c(-40), c(-60), c(-72), c(-90)].map(\.bars), [4, 3, 2, 1])
    }

    func testAlwaysOnAndLowBattery() throws {
        XCTAssertEqual(CharmCommand.aod(true).line, "aod on")
        XCTAssertEqual(CharmCommand.aod(false).line, "aod off")
        XCTAssertEqual(CharmCommand.aodQuery.line, "aod ?")
        let old = try XCTUnwrap(CharmStatus(json: Data(#"{"bat":80,"usb":0}"#.utf8)))
        XCTAssertNil(old.aod); XCTAssertFalse(old.isLow)
        let on = try XCTUnwrap(CharmStatus(json: Data(#"{"bat":18,"usb":0,"aod":1,"low":1}"#.utf8)))
        XCTAssertEqual(on.aod, true); XCTAssertTrue(on.isLow)
        let charging = try XCTUnwrap(CharmStatus(json: Data(#"{"bat":12,"usb":1,"aod":0}"#.utf8)))
        XCTAssertEqual(charging.aod, false); XCTAssertFalse(charging.isLow)

        func st(_ bat: Int, usb: Bool = false) -> CharmStatus { var s = CharmStatus(); s.bat = bat; s.usb = usb; return s }
        var rule = LowBatteryRule()
        XCTAssertFalse(rule.shouldWarn(st(40)))
        XCTAssertTrue(rule.shouldWarn(st(19)))
        XCTAssertFalse(rule.shouldWarn(st(17)), "once per discharge")
        XCTAssertFalse(rule.shouldWarn(st(22)), "not re-armed under 25%")
        XCTAssertFalse(rule.shouldWarn(st(18)))
        XCTAssertFalse(rule.shouldWarn(st(18, usb: true)), "plugged in: re-armed, no warning")
        XCTAssertTrue(rule.shouldWarn(st(15)))
    }
}
