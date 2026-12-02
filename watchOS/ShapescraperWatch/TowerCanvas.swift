import SwiftUI

enum TowerPass: Equatable { case all, behind, tower, foreground }

struct TowerScene: View {
    let game: StackGame
    let active: Bool
    let reduceMotion: Bool
    let previewShape: ShapeKind
    @State private var rise = CameraRise()

    var body: some View {
        GeometryReader { geometry in
            let scale = min(geometry.size.width / 12.5, geometry.size.height / 12)
            let floor = StackGame.layerHeight * scale * 1.55
            // The world is drawn a little past the bottom edge, which covers the
            // strip that the rising view would otherwise leave empty.
            let overscan = floor * (CameraRise.maximumLag + 0.5)
            TimelineView(.animation(minimumInterval: 1.0 / 60, paused: !active)) { tick in
                let _ = tick.date
                let uptime = ProcessInfo.processInfo.systemUptime
                let time = active ? uptime : game.startedAt
                let shown = rise.advance(toward: Double(game.score), at: uptime,
                                         snap: reduceMotion || game.phase != .playing || game.score == 0)
                ZStack {
                    TowerCanvas(game: game, time: time, decorative: false, reduceMotion: reduceMotion,
                                previewShape: previewShape, pass: .behind, overscan: overscan)
                    TowerCanvas(game: game, time: game.startedAt, decorative: game.phase == .ready,
                                reduceMotion: reduceMotion, previewShape: previewShape, pass: .tower, overscan: overscan)
                        .equatable()
                    TowerCanvas(game: game, time: time, decorative: game.phase == .ready,
                                reduceMotion: reduceMotion, previewShape: previewShape, pass: .foreground, overscan: overscan)
                }
                .frame(width: geometry.size.width, height: geometry.size.height + overscan)
                // One GPU translation moves the entire world together. The settled
                // tower stays cached, and HUD/input views are outside this transform.
                .offset(y: -(Double(game.score) - shown) * floor)
                .frame(width: geometry.size.width, height: geometry.size.height, alignment: .top)
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

struct TowerCanvas: View, Equatable {
    let game: StackGame
    let time: Double
    let decorative: Bool
    let reduceMotion: Bool
    var previewShape: ShapeKind = .square
    var pass: TowerPass = .all
    var overscan: Double = 0 // drawn below the visible area
    private var drawsTower: Bool { pass == .all || pass == .tower }
    private var drawsMotion: Bool { pass != .tower }

    static func color(_ level: Int, shape: ShapeKind = .square, brightness: Double = 1) -> Color {
        Color(hue: (shape.hue + Double(level) * 0.027).truncatingRemainder(dividingBy: 1),
              saturation: 0.52, brightness: brightness)
    }

    var body: some View {
        Canvas { context, size in
            let height = size.height - overscan
            let scale = min(size.width / 12.5, height / 12)
            // The menu keeps its flatter preview tower behind the buttons.
            let rise = (decorative ? 0.24 : StackGame.layerHeight) * scale * 1.55
            let cameraLevel = Double(game.score)
            let anchor = CGPoint(x: size.width / 2, y: height * (decorative ? 0.51 : 0.57))
            let center = TowerCamera(game)
            let kind = decorative ? previewShape : game.shape

            func project(_ x: Double, _ z: Double, _ level: Double) -> CGPoint {
                CGPoint(x: anchor.x + (x - center.x - z + center.z) * scale * 0.84,
                        y: anchor.y + (x - center.x + z - center.z) * scale * 0.38
                            - (level - cameraLevel) * rise)
            }

            func path(_ points: [CGPoint]) -> Path {
                Path { p in
                    guard let first = points.first else { return }
                    p.move(to: first)
                    for point in points.dropFirst() { p.addLine(to: point) }
                    p.closeSubpath()
                }
            }

            func block(_ footprint: Footprint, cutout: Footprint? = nil, boundary: [Segment2]? = nil, level: Double,
                       colorLevel: Int, height: Double = 1, opacity: Double = 1,
                       depthPlane: Double? = nil, front: Bool = true) {
                var rings = [footprint.vertices(for: kind)]
                if let cutout { rings.append(Array(cutout.vertices(for: kind).reversed())) }
                let originalBoundary = boundary ?? rings.flatMap { Polygon.edges($0) }
                let visibleBoundary: [Segment2]
                if let depthPlane {
                    visibleBoundary = originalBoundary.compactMap { Polygon.splitAtDepth($0, plane: depthPlane, front: front) }
                    rings = rings.map { Polygon.splitAtDepth($0, plane: depthPlane, front: front) }
                } else { visibleBoundary = originalBoundary }
                var material = context
                if depthPlane != nil && front {
                    // A falling piece is below the retained top. Its inner walls
                    // must not paint over that cap and make a solid tower look hollow.
                    var exclusion = Path(CGRect(origin: .zero, size: size))
                    exclusion.addPath(path(game.top.vertices(for: kind).map { project($0.x, $0.z, Double(game.score)) }))
                    material.clip(to: exclusion, style: FillStyle(eoFill: true))
                }
                // Back-to-front side faces keep the notches of Cross, Heart and Star visible.
                var faces: [(a: Point2, b: Point2, depth: Double, brightness: Double)] = []
                var top = Path()
                for ring in rings {
                    top.addPath(path(ring.map { project($0.x, $0.z, level) }))
                }
                for segment in visibleBoundary {
                        let a = segment.a, b = segment.b, edge = b - a
                        guard edge.z - edge.x > 1e-9 else { continue }
                        let length = sqrt(edge.dot(edge))
                        let light = 0.66 + 0.16 * max(0, -edge.x / length)
                        faces.append((a, b, a.x + a.z + b.x + b.z, light))
                }
                for face in faces.sorted(by: { $0.depth < $1.depth }) {
                    let side = path([project(face.a.x, face.a.z, level),
                                     project(face.b.x, face.b.z, level),
                                     project(face.b.x, face.b.z, level - height),
                                     project(face.a.x, face.a.z, level - height)])
                    material.fill(side, with: .color(Self.color(colorLevel, shape: kind,
                                                              brightness: face.brightness).opacity(opacity)))
                }
                var surface = material
                if cutout != nil {
                    // A fitted shape may extend outside the drop by the tiny
                    // phone tolerance. Even-odd fill must never invent debris there.
                    surface.clip(to: path(rings[0].map { project($0.x, $0.z, level) }))
                }
                surface.fill(top, with: .color(Self.color(colorLevel, shape: kind).opacity(opacity)),
                             style: FillStyle(eoFill: true))
                var outline = Path()
                for segment in visibleBoundary {
                    outline.move(to: project(segment.a.x, segment.a.z, level))
                    outline.addLine(to: project(segment.b.x, segment.b.z, level))
                }
                surface.stroke(outline, with: .color(.white.opacity(0.20 * opacity)), lineWidth: 0.5)
            }

            if decorative && drawsTower {
                for level in 0..<7 {
                    let side = sqrt(kind.startingArea) - Double(level) * 0.12
                    block(Footprint(width: side, depth: side), level: Double(level) - 3,
                          colorLevel: level + 2, height: level == 0 ? 30 : 1)
                }
            } else {
                if drawsTower {
                    for (index, layer) in game.layers.enumerated() {
                        block(layer.footprint, level: Double(layer.level), colorLevel: layer.level,
                              height: index == 0 ? 35 : 1)
                    }
                }
                if drawsTower && (game.phase == .playing || game.phase == .paused) {
                    // Shadow is a fixed reference on the tower; the moving layer stays easy to read.
                    let points = game.top.vertices(for: kind).map {
                        project($0.x, $0.z, Double(game.score) + 0.02)
                    }
                    context.stroke(path(points), with: .color(.white.opacity(0.65)), lineWidth: 1)
                }
                if drawsMotion && !reduceMotion { for falling in game.debris {
                    let elapsed = max(0, time - falling.startedAt)
                    if elapsed < 0.8 {
                        let delta = Point2(falling.alongX ? elapsed * falling.direction * 2 : 0,
                                           falling.alongX ? 0 : elapsed * falling.direction * 2)
                        let p = falling.footprint.translated(elapsed * falling.direction * 2,
                                                             alongX: falling.alongX)
                        let cutout = falling.cutout?.translated(elapsed * falling.direction * 2,
                                                                alongX: falling.alongX)
                        block(p, cutout: cutout, boundary: falling.boundary.map { $0.translated(delta) },
                              level: Double(falling.level) - elapsed * elapsed * 14,
                              colorLevel: falling.level, opacity: max(0, 1 - elapsed / 0.8),
                              depthPlane: pass == .all ? nil : game.top.x + game.top.z,
                              front: pass != .behind)
                    }
                } }
                if pass != .behind && drawsMotion && (game.phase == .playing || game.phase == .paused) {
                    block(game.moving(at: time), level: Double(game.score) + 1,
                          colorLevel: game.score + 1)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

struct ShapeBadge: View {
    let kind: ShapeKind

    var body: some View {
        Canvas { context, size in
            let ring = kind.outline.map { Point2(($0.x - $0.z) / sqrt(2), ($0.x + $0.z) / sqrt(2)) }
            let minX = ring.map(\.x).min()!, maxX = ring.map(\.x).max()!
            let minZ = ring.map(\.z).min()!, maxZ = ring.map(\.z).max()!
            let scale = min(size.width / (maxX - minX), size.height / (maxZ - minZ)) * 0.82
            let points = ring.map { CGPoint(x: size.width / 2 + ($0.x - (minX + maxX) / 2) * scale,
                                           y: size.height / 2 + ($0.z - (minZ + maxZ) / 2) * scale) }
            let path = Path { path in
                path.addLines(points)
                path.closeSubpath()
            }
            context.fill(path, with: .color(TowerCanvas.color(0, shape: kind)))
            context.stroke(path, with: .color(.white.opacity(0.5)), lineWidth: 1)
        }
        .accessibilityHidden(true)
    }
}
