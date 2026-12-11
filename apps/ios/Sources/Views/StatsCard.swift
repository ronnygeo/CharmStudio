import SwiftUI
import Charts

/// Battery and health: live while connected, the last known values otherwise, and the battery over the last day.
struct StatsCard: View {
    @EnvironmentObject var ble: CharmBLE
    @ObservedObject private var log = BatteryLog.shared

    var body: some View {
        Card(title: "Battery and health", icon: "heart.text.square") {
            if let s = ble.status ?? log.last {
                HStack(alignment: .center, spacing: 18) {
                    ring(s)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(chargeText(s)).font(.system(.headline, design: .rounded))
                        if let mv = s.mv { stat("bolt", String(format: "%.2f V", Double(mv) / 1000)) }
                        if let tc = s.tc { stat("thermometer.medium", "\(tc) °C" + (tc >= 45 ? ", warm: charging slows" : "")) }
                        if let r = runtime(s) { stat("hourglass", r) }
                    }
                }
                if s.isLow {
                    Label("Battery low: plug the charm in tonight.", systemImage: "battery.25").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.bad)
                }
                Divider()
                Grid(alignment: .leading, horizontalSpacing: 14, verticalSpacing: 8) {
                    if s.total > 0 { GridRow { label("Story space"); Text("\(mb(s.used)) of \(mb(s.total))  ·  \(s.used * 100 / max(1, s.total))%") } }
                    if let f = s.found { GridRow { label("Shards found"); Text("\(f)") } }
                    if !s.ch.isEmpty { GridRow { label("Today"); Text(s.ch + " · " + s.modeTitle) } }
                    if let up = s.up { GridRow { label("Awake"); Text(up < 60 ? "\(up) min" : "\(up / 60) h \(up % 60) min") } }
                    if !s.fw.isEmpty { GridRow { label("Firmware"); Text(s.fw).font(.footnote.monospaced()) } }
                }.font(.subheadline)
                if !ble.isConnected, let seen = log.lastSeen {
                    Text("Last seen \(seen.formatted(.relative(presentation: .named))). Wake the charm to refresh.").font(.footnote).foregroundStyle(.secondary)
                }
                chart
            } else {
                Text("Connect to the charm to see its battery, charging and storage. The phone keeps a battery history from then on.")
                    .foregroundStyle(.secondary)
            }
        }
    }

    private func ring(_ s: CharmStatus) -> some View {
        ZStack {
            Circle().stroke(Theme.page, lineWidth: 10)
            Circle().trim(from: 0, to: CGFloat(max(0, min(100, s.bat))) / 100)
                .stroke(s.bat <= 15 ? Theme.bad : (s.chg == 1 ? Theme.gold : Theme.good), style: StrokeStyle(lineWidth: 10, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text("\(s.bat)%").font(.system(.title2, design: .rounded).bold())
                if s.chg == 1 || s.usb { Image(systemName: "bolt.fill").foregroundStyle(Theme.gold).font(.caption) }
            }
        }.frame(width: 84, height: 84).accessibilityElement(children: .combine).accessibilityLabel("Battery \(s.bat) percent")
    }

    private var chart: some View {
        let day = log.samples.filter { Date().timeIntervalSince($0.t) <= 86400 }
        return Group {
            if day.count >= 2 {
                Chart(day, id: \.t) { p in
                    LineMark(x: .value("Time", p.t), y: .value("Battery", p.bat)).interpolationMethod(.monotone).foregroundStyle(Theme.accent)
                    if p.usb { PointMark(x: .value("Time", p.t), y: .value("Battery", p.bat)).symbolSize(12).foregroundStyle(Theme.gold) }
                }
                .chartYScale(domain: 0...100).chartYAxis { AxisMarks(values: [0, 50, 100]) }.frame(height: 110)
                Text("The last 24 hours. Gold dots: charging.").font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private func chargeText(_ s: CharmStatus) -> String {
        switch s.chg { case 1: return "Charging"; case 2: return "Full"; default: return s.usb ? "On USB power" : "On battery" }
    }
    private func runtime(_ s: CharmStatus) -> String? {
        guard !s.usb, let rate = log.drainPerHour(), rate < -0.5 else { return nil }
        let h = Double(s.bat) / -rate
        return "About \(h < 1 ? "\(Int(h * 60)) min" : String(format: "%.1f h", h)) of play left"
    }
    private func stat(_ icon: String, _ text: String) -> some View { Label(text, systemImage: icon).font(.subheadline).foregroundStyle(.secondary) }
    private func label(_ t: String) -> some View { Text(t).foregroundStyle(.secondary) }
    private func mb(_ b: Int) -> String { String(format: "%.1f MB", Double(b) / 1_048_576) }
}
