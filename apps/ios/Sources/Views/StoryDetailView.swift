import SwiftUI

struct StoryDetailView: View {
    let storyID: String
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var store: StoryStore
    @State private var result: ValidationResult?
    @State private var coreError: String?
    @State private var showText = false
    @State private var confirmDelete = false
    @Environment(\.dismiss) private var dismiss

    private var story: StoryMeta? { store.stories.first { $0.id == storyID } }

    var body: some View {
        ScrollView {
            if let story {
                VStack(spacing: 16) {
                    header(story)
                    ValidationCard(result: result, coreError: coreError, text: store.text(story))
                    if let r = result, r.door, r.days.contains(where: { !$0.word.isEmpty }) { MagicWordsCard(storyID: story.id, days: r.days) }
                    if let plan = result?.plan { PlanCard(plan: plan) }
                    if result?.ok == true {
                        NavigationLink { StoryExploreView(text: store.text(story)) } label: {
                            Label("Explore the story", systemImage: "hand.tap").frame(maxWidth: .infinity)
                        }.buttonStyle(BigButton(prominent: false))
                    }
                    BuildCard(story: story, canBuild: result?.ok == true)
                    if store.hasBuild(story) {
                        NavigationLink { StoryPreviewView(buildDir: store.buildDir(story)) } label: {
                            Label("Preview the days", systemImage: "rectangle.stack").frame(maxWidth: .infinity)
                        }.buttonStyle(BigButton(prominent: false))
                    }
                    Card(title: "Story text", icon: "text.alignleft") {
                        DisclosureGroup(isExpanded: $showText) {
                            NumberedText(text: store.text(story), errorLines: Set((result?.errors ?? []).compactMap(\.line)))
                        } label: { Text(showText ? "Hide" : "Show the story with line numbers").foregroundStyle(Theme.accent) }
                    }
                    Button(role: .destructive) { confirmDelete = true } label: { Label("Delete this story", systemImage: "trash") }
                        .buttonStyle(BigButton(tint: Theme.bad, prominent: false))
                }
                .padding(16)
            }
        }
        .background(Theme.page)
        .navigationTitle(story?.title ?? "Story")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: story.map { store.text($0) }) { await validate() }
        .onAppear { model.selected = storyID }
        .confirmationDialog("Delete this story and its build from the phone?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) { if let s = story { dismiss(); store.delete(s) } }
        }
    }

    private func header(_ s: StoryMeta) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(s.title).font(.system(size: 34, weight: .bold, design: .rounded))
            HStack {
                if let src = s.source { Chip(text: "From \(src)", icon: src.contains(".") ? "globe" : "tray.and.arrow.down") }
                if let b = s.lastBuilt { Chip(text: "Built \(b.formatted(.relative(presentation: .named)))", icon: "hammer", tint: Theme.good) }
            }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4)
    }

    private func validate() async {
        guard let s = story else { return }
        do { result = try await model.core.validate(store.text(s)); coreError = nil }
        catch { result = nil; coreError = error.localizedDescription }
    }
}

struct ValidationCard: View {
    let result: ValidationResult?
    let coreError: String?
    let text: String

    var body: some View {
        Card(title: "Check", icon: "checkmark.seal") {
            if let coreError {
                Label(coreError, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.bad)
            } else if let r = result {
                if r.ok {
                    Label("The story reads well.", systemImage: "checkmark.circle.fill")
                        .font(.system(.title3, design: .rounded).weight(.semibold)).foregroundStyle(Theme.good)
                } else {
                    Label("\(r.errors.count) thing\(r.errors.count == 1 ? "" : "s") to fix", systemImage: "xmark.octagon.fill")
                        .font(.system(.title3, design: .rounded).weight(.semibold)).foregroundStyle(Theme.bad)
                }
                ForEach(r.errors) { issue(Theme.bad, $0) }
                ForEach(r.warnings) { issue(Theme.gold, $0) }
                if !r.ok { Text("Ask Claude or Gemini to fix these lines, then bring the story in again.").font(.footnote).foregroundStyle(.secondary) }
            } else {
                HStack { ProgressView(); Text("Checking the story…").foregroundStyle(.secondary) }
            }
        }
    }

    private func issue(_ tint: Color, _ i: StoryIssue) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                if let l = i.line { Chip(text: "Line \(l)", tint: tint) }
                Text(i.msg).font(.system(.body, design: .rounded))
            }
            if let l = i.line, l >= 1 {
                let lines = text.split(separator: "\n", omittingEmptySubsequences: false)
                if l <= lines.count {
                    Text(lines[l - 1].trimmingCharacters(in: .whitespaces)).font(.system(.caption, design: .monospaced)).foregroundStyle(.secondary).lineLimit(2)
                }
            }
        }
    }
}

struct PlanCard: View {
    let plan: BuildPlan
    static let budget = 27_900_000
    var body: some View {
        Card(title: "What gets built", icon: "square.stack.3d.up") {
            HStack(spacing: 10) {
                stat(plan.chapters, "chapters"); stat(plan.places, "places"); stat(plan.fx, "surprises"); stat(plan.lines, "spoken lines")
            }
            VStack(alignment: .leading, spacing: 6) {
                ProgressBar(value: Double(plan.bytes) / Double(Self.budget), tint: plan.bytes > Self.budget ? Theme.bad : Theme.accent)
                Text("\(formatBytes(plan.bytes)) of the charm's 27.9 MB").font(.footnote).foregroundStyle(plan.bytes > Self.budget ? Theme.bad : .secondary)
            }
        }
    }
    private func stat(_ n: Int, _ label: String) -> some View {
        VStack { Text("\(n)").font(.system(.title, design: .rounded).bold()); Text(label).font(.caption).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7) }
            .frame(maxWidth: .infinity)
    }
}

struct NumberedText: View {
    let text: String
    let errorLines: Set<Int>
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            ForEach(Array(text.split(separator: "\n", omittingEmptySubsequences: false).enumerated()), id: \.offset) { i, line in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("\(i + 1)").frame(width: 28, alignment: .trailing).foregroundStyle(.tertiary)
                    Text(line.isEmpty ? " " : String(line)).foregroundStyle(errorLines.contains(i + 1) ? Theme.bad : .primary)
                }
                .font(.system(.caption, design: .monospaced))
                .background(errorLines.contains(i + 1) ? Theme.bad.opacity(0.1) : .clear)
            }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
    }
}
