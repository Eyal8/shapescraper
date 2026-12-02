import SwiftUI
import ImageIO
import UniformTypeIdentifiers

// Exports actual native Canvas frames on macOS; no game saves or device UI are touched.
@main
@MainActor
enum RenderChecks {
    static func main() throws {
        let folder = CommandLine.arguments.dropFirst().first ?? "/private/tmp/shapescraper-render-checks"
        let offset = CommandLine.arguments.dropFirst(2).first == "behind" ? -0.65 : 0.65
        try FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
        for kind in ShapeKind.allCases {
            var game = StackGame()
            game.start(at: 0, shape: kind)
            for _ in 0..<6 { _ = game.drop(at: game.startedAt + StackGame.range / game.speed) }
            let direction: Double = game.score % 4 < 2 ? 1 : -1
            let dropTime = game.startedAt + (StackGame.range + direction * offset) / game.speed
            let before = game
            _ = game.drop(at: dropTime)
            // The height the app's camera shows at each moment after the touch.
            func shown(after delay: Double) -> Double {
                let camera = CameraRise()
                var level = camera.advance(toward: Double(before.score), at: 0, snap: true)
                for frame in 0..<Int((delay * 60).rounded()) {
                    level = camera.advance(toward: Double(game.score), at: Double(frame + 1) / 60, snap: false)
                }
                return level
            }
            let frames = [(before, dropTime, Double(before.score), "Before"),
                          (game, dropTime, shown(after: 0), "Touch"),
                          (game, dropTime + 0.1, shown(after: 0.1), "0.1 sec"),
                          (game, dropTime + 0.2, shown(after: 0.2), "0.2 sec"),
                          (game, dropTime + 0.45, shown(after: 0.45), "0.45 sec")]
            let floor = StackGame.layerHeight * min(208.0 / 12.5, 248.0 / 12) * 1.55
            let overscan = floor * (CameraRise.maximumLag + 0.5)
            let row = HStack(spacing: 2) {
                ForEach(frames.indices, id: \.self) { index in
                    let (snapshot, time, level, label) = frames[index]
                    ZStack(alignment: .topLeading) {
                        LinearGradient(colors: [Color(red: 0.48, green: 0.68, blue: 0.91),
                                                Color(red: 0.86, green: 0.80, blue: 0.88)],
                                       startPoint: .topLeading, endPoint: .bottomTrailing)
                        ZStack {
                            ForEach([TowerPass.behind, .tower, .foreground], id: \.self) { pass in
                                TowerCanvas(game: snapshot, time: time, decorative: false, reduceMotion: false,
                                            pass: pass, overscan: overscan)
                            }
                        }
                        .frame(width: 208, height: 248 + overscan)
                        .offset(y: -(Double(snapshot.score) - level) * floor)
                        .frame(width: 208, height: 248, alignment: .top)
                        Text("\(kind.name) · \(label)").font(.system(size: 12, weight: .bold))
                            .foregroundStyle(.black).padding(8)
                    }
                    .frame(width: 208, height: 248).clipped()
                }
            }
            let renderer = ImageRenderer(content: row)
            renderer.scale = 2
            guard let image = renderer.cgImage else { fatalError("Failed to render \(kind.name)") }
            let url = URL(fileURLWithPath: folder).appendingPathComponent("\(kind.rawValue).png")
            guard let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
                fatalError("Cannot write render")
            }
            CGImageDestinationAddImage(destination, image, nil)
            precondition(CGImageDestinationFinalize(destination))
            print("Rendered \(kind.name): five placement/camera/debris frames")
        }
    }
}
