import SwiftUI
import UniformTypeIdentifiers

struct StoriesView: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var store: StoryStore
    @State private var pasting = false
    @State private var linking = false
    @State private var prompting = false
    @State private var picking = false

    static let storyTypes: [UTType] = [UTType("net.daringfireball.markdown"), .plainText, UTType(filenameExtension: "md")].compactMap { $0 }

    var body: some View {
        NavigationStack(path: $model.path) {
            ScrollView {
                VStack(spacing: 16) {
                    if store.stories.isEmpty { empty } else { ForEach(store.stories) { row($0) } }
                    Button { prompting = true } label: { Label("Copy story prompt", systemImage: "doc.on.clipboard") }
                        .buttonStyle(BigButton(prominent: false))
                        .padding(.top, 8)
                }
                .padding(16)
            }
            .background(Theme.page)
            .navigationTitle("Stories")
            .navigationDestination(for: StoryMeta.self) { StoryDetailView(storyID: $0.id) }
            .toolbar {
                Menu {
                    Button { picking = true } label: { Label("From Files", systemImage: "folder") }
                    Button { linking = true } label: { Label("From a link", systemImage: "link") }
                    Button { pasting = true } label: { Label("Paste text", systemImage: "doc.on.clipboard") }
                } label: { Image(systemName: "plus.circle.fill").font(.title2) }
                .accessibilityLabel("Add a story")
            }
        }
        .fileImporter(isPresented: $picking, allowedContentTypes: Self.storyTypes) { r in
            if case .success(let u) = r { model.importFile(u) }
        }
        .sheet(isPresented: $pasting) { PasteSheet() }
        .sheet(isPresented: $linking) { LinkSheet() }
        .sheet(isPresented: $prompting) { PromptView() }
    }

    private var empty: some View {
        VStack(spacing: 18) {
            Image(systemName: "sparkles").font(.system(size: 54)).foregroundStyle(Theme.gold)
            Text("Bring in a story").font(.system(.title, design: .rounded).bold())
            Text("Ask Claude or Gemini to write one with the story prompt, then open the file, paste it, or give the link.")
                .multilineTextAlignment(.center).foregroundStyle(.secondary)
            VStack(spacing: 10) {
                Button { picking = true } label: { Label("From Files", systemImage: "folder") }.buttonStyle(BigButton())
                Button { linking = true } label: { Label("From a link", systemImage: "link") }.buttonStyle(BigButton(prominent: false))
                Button { pasting = true } label: { Label("Paste text", systemImage: "doc.on.clipboard") }.buttonStyle(BigButton(prominent: false))
            }
        }
        .padding(.vertical, 40)
    }

    private func row(_ s: StoryMeta) -> some View {
        NavigationLink(value: s) {
            VStack(alignment: .leading, spacing: 10) {
                Text(s.title).font(.system(.title2, design: .rounded).bold()).foregroundStyle(.primary).multilineTextAlignment(.leading)
                HStack(spacing: 8) {
                    if let src = s.source { Chip(text: src, icon: src.contains(".") ? "globe" : "tray.and.arrow.down") }
                    if store.hasBuild(s) { Chip(text: "Built", icon: "checkmark.circle.fill", tint: Theme.good) }
                    if s.lastSent != nil { Chip(text: "On the charm", icon: "wifi", tint: Theme.accent) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(20)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

struct PasteSheet: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    var body: some View {
        NavigationStack {
            TextEditor(text: $text)
                .font(.system(.body, design: .monospaced))
                .padding(12)
                .navigationTitle("Paste a story")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Add") {
                            let m = model.importText(text.replacingOccurrences(of: "\r\n", with: "\n"), source: "Pasted")
                            dismiss(); model.path.append(m)
                        }.disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    ToolbarItem(placement: .bottomBar) {
                        Button { text = UIPasteboard.general.string ?? text } label: { Label("Paste", systemImage: "doc.on.clipboard") }
                    }
                }
        }
    }
}

struct LinkSheet: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var link = ""
    @State private var busy = false
    @State private var error: String?
    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Text("Any link that gives back the story as Markdown or plain text: a shared artifact, a gist, a raw file.")
                    .foregroundStyle(.secondary)
                TextField("https://", text: $link)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                    .padding(14).background(Theme.card, in: RoundedRectangle(cornerRadius: 14))
                if let host = StoryImporter.normalize(link)?.host { Label("Will fetch from \(host)", systemImage: "globe").font(.footnote).foregroundStyle(.secondary) }
                if let error { Text(error).foregroundStyle(Theme.bad) }
                Button {
                    busy = true; error = nil
                    Task {
                        do { try await model.importLink(link); dismiss() }
                        catch { self.error = error.localizedDescription }
                        busy = false
                    }
                } label: { busy ? AnyView(ProgressView()) : AnyView(Text("Fetch story")) }
                    .buttonStyle(BigButton()).disabled(busy || StoryImporter.normalize(link) == nil)
                Spacer()
            }
            .padding(20)
            .background(Theme.page)
            .navigationTitle("From a link").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

struct PromptView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false
    private var prompt: String {
        Bundle.main.url(forResource: "STORY-PROMPT", withExtension: "md").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? "The story prompt is missing from this build."
    }
    var body: some View {
        NavigationStack {
            ScrollView {
                Text(prompt).font(.system(.callout, design: .monospaced)).textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(20)
            }
            .safeAreaInset(edge: .bottom) {
                Button { UIPasteboard.general.string = prompt; copied = true } label: {
                    Label(copied ? "Copied" : "Copy to the clipboard", systemImage: copied ? "checkmark" : "doc.on.doc")
                }.buttonStyle(BigButton()).padding(16).background(.bar)
            }
            .navigationTitle("Story prompt").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
