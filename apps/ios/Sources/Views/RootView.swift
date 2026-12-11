import SwiftUI

struct RootView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        TabView(selection: $model.tab) {
            StoriesView().tabItem { Label("Stories", systemImage: "books.vertical") }.tag(AppModel.Tab.stories)
            CharmView().tabItem { Label("Charm", systemImage: "wifi") }.tag(AppModel.Tab.charm)
            LiveView().tabItem { Label("Live", systemImage: "dot.radiowaves.left.and.right") }.tag(AppModel.Tab.live)
            GuideView().tabItem { Label("Guide", systemImage: "book") }.tag(AppModel.Tab.guide)
        }
        .alert("Could not open that", isPresented: Binding(get: { model.importError != nil }, set: { if !$0 { model.importError = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(model.importError ?? "") }
    }
}
