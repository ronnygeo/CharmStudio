import SwiftUI

@main
struct CharmStudioApp: App {
    @StateObject private var model = AppModel.shared
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .environmentObject(model.store)
                .environmentObject(model.models)
                .environmentObject(model.builder)
                .environmentObject(model.sender)
                .environmentObject(model.ble)
                .environmentObject(model.transfer)
                .tint(Theme.accent)
                .onOpenURL { url in   // "Open in", the share sheet's Copy to, or a file tapped in Files
                    if url.isFileURL { model.importFile(url) }
                }
                .task { Demo.applyLaunchArguments(model); CharmShortcuts.updateAppShortcutParameters() }
                .onChange(of: phase) { _, p in   // Siri's phrases name the story's surprises and places: refresh them
                    if p == .background { CharmShortcuts.updateAppShortcutParameters() }
                }
        }
    }
}
