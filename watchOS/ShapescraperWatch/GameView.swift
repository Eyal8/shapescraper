import SwiftUI
import WatchKit

private enum WatchSave {
    static let run = "watch.run.v1"
    static let best = "watch.best.v1"
    static let shapeBests = "watch.bestByShape.v1"
    static let intro = "beno74_intro_done"

    static func load() -> StackGame {
        guard let data = UserDefaults.standard.data(forKey: run),
              let game = StackGame.restored(from: data) else { return StackGame() }
        return game
    }

    static func scores() -> ShapeScores {
        ShapeScores(values: UserDefaults.standard.dictionary(forKey: shapeBests) as? [String: Int] ?? [:],
                    legacySquareBest: UserDefaults.standard.integer(forKey: best))
    }
}

struct GameView: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.isLuminanceReduced) private var dimmed
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("watch.selectedShape") private var selectedShapeRaw = ShapeKind.square.rawValue
    @AppStorage("watch.haptics") private var haptics = true
    @AppStorage(WatchSave.intro) private var introSeen = false
    @State private var game = WatchSave.load()
    @State private var scores = WatchSave.scores()
    @State private var introVisible = !UserDefaults.standard.bool(forKey: WatchSave.intro)
    @State private var showSettings = false
    @State private var showShapes = false
    @State private var feedback = ""
    @State private var feedbackAt: Double = 0
    @State private var previousBest = 0

    private var now: Double { ProcessInfo.processInfo.systemUptime }
    private var isRunning: Bool { game.phase == .playing && scenePhase == .active && !dimmed }
    private var selectedShape: ShapeKind { ShapeKind(rawValue: selectedShapeRaw) ?? .square }
    private var best: Int { scores.best(for: game.phase == .ready ? selectedShape : game.shape) }

    var body: some View {
        GeometryReader { geometry in
            ZStack {
                LinearGradient(colors: [Color(red: 0.48, green: 0.68, blue: 0.91),
                                        Color(red: 0.86, green: 0.80, blue: 0.88)],
                               startPoint: .topLeading, endPoint: .bottomTrailing)
                    .ignoresSafeArea()

                TowerScene(game: game, active: isRunning, reduceMotion: reduceMotion, previewShape: selectedShape)
                    .ignoresSafeArea()
                    .overlay(alignment: .center) {
                            if game.phase == .playing, !feedback.isEmpty {
                                Text(feedback)
                                    .font(.system(size: 16, weight: .heavy, design: .rounded))
                                    .foregroundStyle(.white)
                                    .shadow(color: .black.opacity(0.3), radius: 4, y: 2)
                                    .offset(y: -geometry.size.height * 0.18)
                                    .accessibilityHidden(true)
                            }
                    }

                if game.phase == .playing {
                    gameplay
                } else if game.phase == .paused {
                    ViewThatFits(in: .vertical) {
                        pauseMenu
                        ScrollView { pauseMenu }.scrollIndicators(.hidden)
                    }
                } else if game.phase == .ended {
                    ViewThatFits(in: .vertical) {
                        results
                        ScrollView { results }.scrollIndicators(.hidden)
                    }
                } else {
                    ViewThatFits(in: .vertical) {
                        menu
                        ScrollView { menu }.scrollIndicators(.hidden)
                    }
                }

                if introVisible {
                    Color(red: 0.12, green: 0.17, blue: 0.28).ignoresSafeArea()
                        .overlay {
                            Image("StudioLogo")
                                .resizable().scaledToFit()
                                .frame(width: geometry.size.width * 0.62)
                                .accessibilityLabel("BENO74 Studios")
                        }
                        .contentShape(Rectangle())
                        .onTapGesture { finishIntro() }
                        .accessibilityAddTraits(.isButton)
                        .accessibilityHint("Tap to skip")
                        .task {
                            do { try await Task.sleep(for: .seconds(1.5)) }
                            catch { return }
                            finishIntro()
                        }
                }
            }
            .foregroundStyle(.white)
        }
        .sheet(isPresented: $showSettings) { settings }
        .sheet(isPresented: $showShapes) { shapes }
        .task(id: feedbackAt) {
            guard !feedback.isEmpty else { return }
            do { try await Task.sleep(for: .milliseconds(750)) }
            catch { return }
            feedback = ""
        }
        .onChange(of: scenePhase) { _, phase in
            if phase != .active { pause() }
        }
        .onChange(of: dimmed) { _, value in
            if value { pause() }
        }
        .onAppear {
            if game.phase == .paused { selectedShapeRaw = game.shape.rawValue }
            previousBest = best
            if scenePhase != .active || dimmed { pause() }
        }
    }

    private var gameplay: some View {
        ZStack {
            Color.clear.contentShape(Rectangle())
                // Trigger on finger-down, rather than waiting for button release.
                .onLongPressGesture(minimumDuration: 0, perform: {}, onPressingChanged: { pressed in
                    if pressed { drop() }
                })
                .accessibilityAddTraits(.isButton)
                .accessibilityAction { drop() }
                .accessibilityLabel("Drop block")
                .accessibilityValue("\(game.shape.name). Score \(game.score). Best \(best).")
                .accessibilityHint("Tap when the moving block lines up with the tower")

            VStack(spacing: 0) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("\(game.score)")
                            .font(.system(size: 36, weight: .black, design: .rounded))
                            .monospacedDigit().minimumScaleFactor(0.5)
                        Text("BEST \(best)")
                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                    }
                    .accessibilityElement(children: .combine)
                    Spacer(minLength: 4)
                    Button(action: pause) {
                        Image(systemName: "pause.fill")
                            .font(.system(size: 14, weight: .bold))
                            .frame(width: 44, height: 44)
                            .background(.black.opacity(0.2), in: Circle())
                    }
                    .buttonStyle(.plain).accessibilityLabel("Pause game")
                }
                Spacer()
                Text(game.score < 3 ? "Tap to stack" : game.combo > 1 ? "PERFECT ×\(game.combo)" : "")
                    .font(.system(size: 11, weight: .bold, design: .rounded))
                    .padding(.bottom, 4)
                    .allowsHitTesting(false)
            }
            .padding(.horizontal, 6)
        }
    }

    private var menu: some View {
        VStack(spacing: 3) {
            Text("SHAPESCRAPER")
                .font(.system(size: 17, weight: .black, design: .rounded))
                .minimumScaleFactor(0.6).lineLimit(1)
                .shadow(color: .black.opacity(0.15), radius: 3, y: 2)
            Button { showShapes = true } label: {
                HStack(spacing: 6) {
                    ShapeBadge(kind: selectedShape).frame(width: 24, height: 24)
                    Text(selectedShape.name).font(.system(size: 12, weight: .bold, design: .rounded))
                    Image(systemName: "chevron.down").font(.system(size: 9, weight: .bold))
                }
                .padding(.horizontal, 12).frame(minHeight: 44)
                .background(.black.opacity(0.18), in: Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Choose shape. \(selectedShape.name) selected")
            Spacer(minLength: 0)
            Text("BEST \(best)")
                .font(.system(size: 11, weight: .bold, design: .monospaced))
            primary("Play", systemImage: "play.fill", action: start)
            HStack(spacing: 4) {
                Text("by BENO74 Studios").font(.system(size: 9, weight: .medium))
                Spacer(minLength: 0)
                Button { showSettings = true } label: {
                    Image(systemName: "gearshape.fill").frame(width: 44, height: 30)
                }
                .buttonStyle(.plain).accessibilityLabel("Settings and app information")
            }
        }
        .padding(.horizontal, 4)
    }

    private var pauseMenu: some View {
        VStack(spacing: 8) {
            Text("Paused").font(.system(size: 24, weight: .heavy, design: .rounded))
            Text("Your tower is safe.").font(.system(size: 12))
            Text("\(game.shape.name)  \(game.score)").font(.system(size: 13, weight: .bold, design: .monospaced))
            primary("Resume", systemImage: "play.fill") {
                guard scenePhase == .active, !dimmed else { return }
                game.resume(at: now)
                feedback = ""
            }
            Button("End run") { endRun() }
                .font(.system(size: 12, weight: .semibold))
                .frame(minHeight: 32).buttonStyle(.plain)
        }
        .padding(12)
        .frame(maxWidth: .infinity)
        .background(.black.opacity(0.56), in: RoundedRectangle(cornerRadius: 24))
    }

    private var results: some View {
        VStack(spacing: 5) {
            Text(game.score > previousBest ? "New best!" : "Nice stack")
                .font(.system(size: 21, weight: .heavy, design: .rounded))
            Text("\(game.score)")
                .font(.system(size: 40, weight: .black, design: .rounded)).monospacedDigit()
                .minimumScaleFactor(0.5).lineLimit(1)
            Text("BEST \(best), \(game.perfects) PERFECT")
                .font(.system(size: 9, weight: .bold, design: .monospaced))
                .minimumScaleFactor(0.7).lineLimit(1)
            primary("Play again", systemImage: "arrow.clockwise", action: start)
            Button("Menu") { game = StackGame(shape: game.shape) }
                .font(.system(size: 12, weight: .semibold))
                .frame(minHeight: 30).buttonStyle(.plain)
        }
        .padding(10)
        .frame(maxWidth: .infinity)
        .background(.black.opacity(0.56), in: RoundedRectangle(cornerRadius: 24))
    }

    private var shapes: some View {
        NavigationStack {
            List(ShapeKind.allCases) { kind in
                Button {
                    selectedShapeRaw = kind.rawValue
                    showShapes = false
                } label: {
                    HStack(spacing: 8) {
                        ShapeBadge(kind: kind).frame(width: 32, height: 32)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(kind.name).font(.system(size: 14, weight: .semibold))
                            Text("Best \(scores.best(for: kind))").font(.system(size: 10, design: .monospaced))
                                .foregroundStyle(.secondary)
                        }
                        Spacer(minLength: 0)
                        if kind == selectedShape { Image(systemName: "checkmark").foregroundStyle(.mint) }
                    }
                    .frame(minHeight: 44)
                }
                .accessibilityLabel("\(kind.name). Best \(scores.best(for: kind))")
                .accessibilityAddTraits(kind == selectedShape ? .isSelected : [])
            }
            .navigationTitle("Shapes")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { showShapes = false } } }
        }
    }

    private var settings: some View {
        NavigationStack {
            Form {
                Toggle("Haptics", isOn: $haptics)
                Section("How to play") {
                    Text("Choose a shape from the menu. Tap below the score when the moving block lines up with the tower. Square slices; the other shapes shrink to fit. Three perfect drops in a row start growing your tower back.")
                        .font(.footnote)
                    Text("Lower your wrist to pause. Tap Resume when you’re ready.")
                        .font(.footnote)
                }
                Section("About") {
                    Text("Shapescraper\nby BENO74 Studios")
                    Text("Version \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "—") (\(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "—"))")
                        .font(.footnote)
                    Text("This watch build stores your score and current run on this watch. No ads, purchases, or analytics.")
                        .font(.footnote)
                    Link("Privacy policy", destination: URL(string: "https://beno74.com/privacy/shapescraper")!)
                }
            }
            .navigationTitle("Settings")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { showSettings = false } } }
        }
    }

    private func primary(_ title: String, systemImage: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(title, systemImage: systemImage)
                .font(.system(size: 15, weight: .bold, design: .rounded))
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(.white, in: Capsule())
                .foregroundStyle(Color(red: 0.16, green: 0.22, blue: 0.38))
        }
        .buttonStyle(.plain)
    }

    private func finishIntro() {
        introSeen = true
        introVisible = false
    }

    private func start() {
        guard scenePhase == .active, !dimmed else { return }
        let kind = game.phase == .ended ? game.shape : selectedShape
        selectedShapeRaw = kind.rawValue
        previousBest = best
        game.start(at: now, shape: kind)
        feedback = ""
        persist()
        buzz(.start)
    }

    private func drop() {
        guard isRunning else { return }
        let time = now
        let result = game.drop(at: time)
        switch result {
        case .ignored: return
        case .sliced: feedback = ""; buzz(.click)
        case .perfect: feedback = game.combo > 1 ? "Perfect ×\(game.combo)" : "Perfect!"; buzz(.click)
        case .grown: feedback = "Perfect! Grow!"; buzz(.success)
        case .missed: feedback = ""; buzz(.failure)
        }
        feedbackAt = time
        recordBest()
        persist()
    }

    private func pause() {
        guard game.phase == .playing else { return }
        game.pause(at: now)
        feedback = ""
        persist()
    }

    private func endRun() {
        recordBest()
        game = StackGame(shape: game.shape)
        UserDefaults.standard.removeObject(forKey: WatchSave.run)
    }

    private func recordBest() {
        guard scores.record(game.score, for: game.shape) else { return }
        UserDefaults.standard.set(scores.values, forKey: WatchSave.shapeBests)
        if game.shape == .square {
            UserDefaults.standard.set(scores.best(for: .square), forKey: WatchSave.best)
        }
    }

    private func persist() {
        if game.phase == .ended || game.phase == .ready {
            UserDefaults.standard.removeObject(forKey: WatchSave.run)
        } else if let data = try? game.saved(at: now) {
            UserDefaults.standard.set(data, forKey: WatchSave.run)
        }
    }

    private func buzz(_ type: WKHapticType) {
        guard haptics, scenePhase == .active else { return }
        WKInterfaceDevice.current().play(type)
    }
}

#Preview { GameView() }
