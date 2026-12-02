import Foundation

enum ShapeKind: String, CaseIterable, Codable, Identifiable {
    case square, circle, triangle, pentagon, hexagon, octagon, cross, heart, star

    var id: String { rawValue }
    var name: String { rawValue.capitalized }
    var startingArea: Double { 3.2 * 3.2 * (self == .square ? 1 : 0.86) }
    var hue: Double {
        switch self {
        case .square: return 200.0 / 360
        case .circle: return 330.0 / 360
        case .triangle: return 28.0 / 360
        case .pentagon: return 145.0 / 360
        case .hexagon: return 265.0 / 360
        case .octagon: return 185.0 / 360
        case .cross: return 8.0 / 360
        case .heart: return 345.0 / 360
        case .star: return 48.0 / 360
        }
    }
    var convex: Bool { self != .cross && self != .heart && self != .star }
    var initial: Footprint { Footprint(width: sqrt(startingArea), depth: sqrt(startingArea)) }
    var outline: [Point2] { Self.outlines[self]! }
    var triangles: [Triangle2] { Self.triangulations[self]! }

    private static let triangulations = Dictionary(uniqueKeysWithValues: allCases.map {
        ($0, Polygon.triangulate(outlines[$0]!))
    })

    // Same vertices, rotations, centroid normalization and camera orientation as game.html.
    private static let outlines: [ShapeKind: [Point2]] = {
        var result: [ShapeKind: [Point2]] = [:]
        for kind in allCases {
            var ring: [Point2]
            switch kind {
            case .cross:
                let w = 0.19
                ring = [Point2(-w, -0.5), Point2(w, -0.5), Point2(w, -w), Point2(0.5, -w),
                        Point2(0.5, w), Point2(w, w), Point2(w, 0.5), Point2(-w, 0.5),
                        Point2(-w, w), Point2(-0.5, w), Point2(-0.5, -w), Point2(-w, -w)]
            case .heart:
                ring = (0..<48).map { index in
                    let t = Double(index) * .pi * 2 / 48
                    return Point2(16 * pow(sin(t), 3),
                                  13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))
                }
            case .star:
                ring = (0..<10).map { index in
                    let r = index.isMultiple(of: 2) ? 1.0 : 0.46
                    let t = .pi / 2 + Double(index) * .pi / 5
                    return Point2(r * cos(t), r * sin(t))
                }
            default:
                let sides: Int
                let rotation: Double
                switch kind {
                case .square: sides = 4; rotation = .pi / 4
                case .circle: sides = 48; rotation = 0
                case .triangle: sides = 3; rotation = -.pi / 2
                case .pentagon: sides = 5; rotation = -.pi / 2
                case .hexagon: sides = 6; rotation = 0
                default: sides = 8; rotation = .pi / 8
                }
                ring = (0..<sides).map { index in
                    let t = rotation + Double(index) * .pi * 2 / Double(sides)
                    return Point2(cos(t), sin(t))
                }
            }
            let center = Polygon.center(ring)
            let scale = 1 / sqrt(abs(Polygon.signedArea(ring)))
            ring = ring.map { ($0 - center) * scale }
            if !kind.convex {
                ring = ring.map { Point2(($0.x - $0.z) / sqrt(2), (-$0.x - $0.z) / sqrt(2)) }
            }
            if Polygon.signedArea(ring) < 0 { ring.reverse() }
            result[kind] = ring
        }
        return result
    }()
}

struct Point2: Equatable {
    var x: Double
    var z: Double
    init(_ x: Double, _ z: Double) { self.x = x; self.z = z }
    static func + (a: Self, b: Self) -> Self { Self(a.x + b.x, a.z + b.z) }
    static func - (a: Self, b: Self) -> Self { Self(a.x - b.x, a.z - b.z) }
    static func * (a: Self, b: Double) -> Self { Self(a.x * b, a.z * b) }
    func cross(_ b: Self) -> Double { x * b.z - z * b.x }
    func dot(_ b: Self) -> Double { x * b.x + z * b.z }
}

struct Segment2: Equatable {
    var a: Point2
    var b: Point2
    func translated(_ delta: Point2) -> Segment2 { Segment2(a: a + delta, b: b + delta) }
}

struct TowerCamera: Equatable {
    var x: Double
    var z: Double
    var level: Double

    init(x: Double, z: Double, level: Double) { self.x = x; self.z = z; self.level = level }
    // Like the phone: the view only rises with the tower and never slides after a cut.
    init(_ game: StackGame) { self.init(x: 0, z: 0, level: Double(game.score)) }
}

/// The height the view is showing. It chases the tower every frame, so a placement
/// never jumps: the camera starts gently, rises and settles in about half a second.
/// (SwiftUI's implicit animation did not run for this offset, which snapped instead.)
final class CameraRise {
    static let stiffness = 9.0
    static let maximumLag = 2.0
    private(set) var level = 0.0
    private var velocity = 0.0
    private var last: Double?

    func advance(toward target: Double, at time: Double, snap: Bool) -> Double {
        let elapsed = min(max(time - (last ?? time), 0), 0.05)
        last = time
        if snap || level > target {
            level = target; velocity = 0
        } else {
            // Critically damped spring, solved exactly for this frame: no overshoot.
            let distance = max(level, target - Self.maximumLag) - target
            let decay = exp(-Self.stiffness * elapsed)
            let carry = (velocity + Self.stiffness * distance) * elapsed
            velocity = (velocity - Self.stiffness * carry) * decay
            level = target + (distance + carry) * decay
        }
        return level
    }
}

struct Triangle2 {
    let points: [Point2]
    let minX: Double, maxX: Double, minZ: Double, maxZ: Double

    init(_ points: [Point2]) {
        self.points = points
        minX = points.map(\.x).min()!; maxX = points.map(\.x).max()!
        minZ = points.map(\.z).min()!; maxZ = points.map(\.z).max()!
    }
}

enum Polygon {
    static func splitAtDepth(_ ring: [Point2], plane: Double, front: Bool) -> [Point2] {
        guard let last = ring.last else { return [] }
        func distance(_ p: Point2) -> Double { (p.x + p.z - plane) * (front ? 1 : -1) }
        var result: [Point2] = []
        var previous = last, previousDistance = distance(last)
        for current in ring {
            let currentDistance = distance(current)
            if (currentDistance >= 0) != (previousDistance >= 0) {
                result.append(previous + (current - previous) * (previousDistance / (previousDistance - currentDistance)))
            }
            if currentDistance >= 0 { result.append(current) }
            previous = current
            previousDistance = currentDistance
        }
        return result
    }

    static func splitAtDepth(_ segment: Segment2, plane: Double, front: Bool) -> Segment2? {
        let sign = front ? 1.0 : -1.0
        let a = (segment.a.x + segment.a.z - plane) * sign
        let b = (segment.b.x + segment.b.z - plane) * sign
        if a < 0 && b < 0 { return nil }
        if a >= 0 && b >= 0 { return segment }
        let crossing = segment.a + (segment.b - segment.a) * (a / (a - b))
        return a >= 0 ? Segment2(a: segment.a, b: crossing) : Segment2(a: crossing, b: segment.b)
    }

    static func edges(_ ring: [Point2]) -> [Segment2] {
        ring.indices.map { Segment2(a: ring[$0], b: ring[($0 + 1) % ring.count]) }
    }

    static func boundaryDifference(outer: [Point2], cutout: [Point2]) -> [Segment2] {
        func fragments(_ segment: Segment2, in ring: [Point2], keepInside: Bool) -> [Segment2] {
            let delta = segment.b - segment.a
            let length2 = delta.dot(delta)
            guard length2 > 1e-18 else { return [] }
            var cuts = [0.0, 1.0]
            for edge in edges(ring) {
                let direction = edge.b - edge.a
                let denominator = delta.cross(direction)
                if abs(denominator) > 1e-12 {
                    let t = (edge.a - segment.a).cross(direction) / denominator
                    let u = (edge.a - segment.a).cross(delta) / denominator
                    if t > 0, t < 1, u >= -1e-9, u <= 1 + 1e-9 { cuts.append(t) }
                } else if abs((edge.a - segment.a).cross(delta)) < 1e-9 {
                    for p in [edge.a, edge.b] {
                        let t = (p - segment.a).dot(delta) / length2
                        if t > 0, t < 1 { cuts.append(t) }
                    }
                }
            }
            cuts.sort()
            return (1..<cuts.count).compactMap { index in
                let low = cuts[index - 1], high = cuts[index]
                let middle = segment.a + delta * ((low + high) / 2)
                guard high - low > 1e-9,
                      contains(middle, in: ring) == keepInside else { return nil }
                if keepInside && edges(ring).contains(where: {
                    abs(($0.b - $0.a).cross(middle - $0.a)) < 1e-9 && (middle - $0.a).dot(middle - $0.b) <= 1e-9
                }) { return nil }
                return Segment2(a: segment.a + delta * low, b: segment.a + delta * high)
            }
        }
        // Only real exposed boundaries get side walls; no walls across the
        // retained shape or outside the dropped outline (including its notches).
        return edges(outer).flatMap { fragments($0, in: cutout, keepInside: false) }
            + edges(Array(cutout.reversed())).flatMap { fragments($0, in: outer, keepInside: true) }
    }

    static func signedArea(_ ring: [Point2]) -> Double {
        ring.indices.reduce(0) { $0 + ring[$1].cross(ring[($1 + 1) % ring.count]) } / 2
    }

    static func center(_ ring: [Point2]) -> Point2 {
        var sum = Point2(0, 0)
        for index in ring.indices {
            let a = ring[index], b = ring[(index + 1) % ring.count]
            sum = sum + (a + b) * a.cross(b)
        }
        return sum * (1 / (6 * signedArea(ring)))
    }

    static func contains(_ p: Point2, in ring: [Point2]) -> Bool {
        var inside = false
        for index in ring.indices {
            let a = ring[index], b = ring[(index + 1) % ring.count]
            let edge = b - a, relative = p - a
            if abs(edge.cross(relative)) <= 1e-9 && relative.dot(p - b) <= 1e-9 { return true }
            if (a.z > p.z) != (b.z > p.z),
               p.x < a.x + (p.z - a.z) * (b.x - a.x) / (b.z - a.z) { inside.toggle() }
        }
        return inside
    }

    static func contains(_ candidate: [Point2], in region: [Point2], convex: Bool) -> Bool {
        if convex {
            // All vertices in every inward half-plane imply full containment.
            for index in region.indices {
                let a = region[index], edge = region[(index + 1) % region.count] - a
                if candidate.contains(where: { edge.cross($0 - a) < -1e-9 }) { return false }
            }
            return true
        }
        guard candidate.allSatisfy({ contains($0, in: region) }) else { return false }
        // Concave notches need edge checks too. Split at every boundary crossing,
        // including vertex touches and collinear edges, then test each open interval.
        for index in candidate.indices {
            let a = candidate[index], delta = candidate[(index + 1) % candidate.count] - a
            let length2 = delta.dot(delta)
            guard length2 > 1e-18 else { continue }
            var cuts = [0.0, 1.0]
            for j in region.indices {
                let c = region[j], d = region[(j + 1) % region.count], edge = d - c
                let denominator = delta.cross(edge)
                if abs(denominator) > 1e-12 {
                    let t = (c - a).cross(edge) / denominator
                    let u = (c - a).cross(delta) / denominator
                    if t > 0, t < 1, u >= -1e-9, u <= 1 + 1e-9 { cuts.append(t) }
                } else if abs((c - a).cross(delta)) <= 1e-9 {
                    for p in [c, d] {
                        let t = (p - a).dot(delta) / length2
                        if t > 0, t < 1 { cuts.append(t) }
                    }
                }
            }
            cuts.sort()
            for k in 1..<cuts.count where cuts[k] - cuts[k - 1] > 1e-9 {
                if !contains(a + delta * ((cuts[k] + cuts[k - 1]) / 2), in: region) { return false }
            }
        }
        return true
    }

    // Ear clipping runs once per template. Triangle intersections then provide
    // actual overlap areas, including concave notches, without a geometry SDK.
    static func triangulate(_ ring: [Point2]) -> [Triangle2] {
        var remaining = Array(ring.indices), result: [Triangle2] = []
        while remaining.count > 3 {
            var removed = false
            for i in remaining.indices {
                let ia = remaining[(i + remaining.count - 1) % remaining.count]
                let ib = remaining[i], ic = remaining[(i + 1) % remaining.count]
                let a = ring[ia], b = ring[ib], c = ring[ic]
                guard (b - a).cross(c - b) > 1e-12 else { continue }
                let enclosesVertex = remaining.contains { j in
                    j != ia && j != ib && j != ic &&
                        (b - a).cross(ring[j] - a) >= -1e-12 &&
                        (c - b).cross(ring[j] - b) >= -1e-12 &&
                        (a - c).cross(ring[j] - c) >= -1e-12
                }
                if !enclosesVertex {
                    result.append(Triangle2([a, b, c]))
                    remaining.remove(at: i)
                    removed = true
                    break
                }
            }
            guard removed else { return [] }
        }
        if remaining.count == 3 { result.append(Triangle2(remaining.map { ring[$0] })) }
        return result
    }

    static func intersection(_ a: [Triangle2], _ b: [Triangle2]) -> (area: Double, center: Point2) {
        var area = 0.0, weightedCenter = Point2(0, 0)
        for first in a {
            for second in b {
                if first.maxX <= second.minX || second.maxX <= first.minX ||
                   first.maxZ <= second.minZ || second.maxZ <= first.minZ { continue }
                var clipped = first.points
                for i in 0..<3 {
                    guard !clipped.isEmpty else { break }
                    let c = second.points[i], edge = second.points[(i + 1) % 3] - c
                    let input = clipped
                    clipped = []
                    var previous = input.last!
                    var previousDistance = edge.cross(previous - c)
                    for current in input {
                        let distance = edge.cross(current - c)
                        if (distance >= 0) != (previousDistance >= 0) {
                            let t = previousDistance / (previousDistance - distance)
                            clipped.append(previous + (current - previous) * t)
                        }
                        if distance >= 0 { clipped.append(current) }
                        previous = current
                        previousDistance = distance
                    }
                }
                guard clipped.count >= 3 else { continue }
                let pieceArea = abs(signedArea(clipped))
                if pieceArea > 1e-12 {
                    weightedCenter = weightedCenter + center(clipped) * pieceArea
                    area += pieceArea
                }
            }
        }
        return (area, area > 1e-12 ? weightedCenter * (1 / area) : Point2(0, 0))
    }

    static func convexIntersection(_ subject: [Point2], _ region: [Point2]) -> [Point2] {
        var clipped = subject
        for i in region.indices {
            guard !clipped.isEmpty else { break }
            let c = region[i], edge = region[(i + 1) % region.count] - c
            let input = clipped
            clipped = []
            var previous = input.last!
            var previousDistance = edge.cross(previous - c)
            for current in input {
                let distance = edge.cross(current - c)
                if (distance >= 0) != (previousDistance >= 0) {
                    clipped.append(previous + (current - previous) * (previousDistance / (previousDistance - distance)))
                }
                if distance >= 0 { clipped.append(current) }
                previous = current
                previousDistance = distance
            }
        }
        return clipped
    }

    static func fit(_ shape: ShapeKind, previous: Footprint, offset: Double, alongX: Bool) -> Footprint? {
        let dropped = previous.translated(offset, alongX: alongX)
        let regions = [previous.vertices(for: shape), dropped.vertices(for: shape)]
        let triangles = shape.convex ? [] : [previous.triangles(for: shape), dropped.triangles(for: shape)]
        let overlap: (area: Double, center: Point2)
        if shape.convex {
            let ring = convexIntersection(regions[0], regions[1])
            guard ring.count >= 3, abs(signedArea(ring)) >= 0.05 else { return nil }
            overlap = (abs(signedArea(ring)), center(ring))
        } else { overlap = intersection(triangles[0], triangles[1]) }
        guard overlap.area >= 0.05 else { return nil }
        // Matches the phone's area tolerance; a zero-tolerance fit makes Heart
        // collapse around tiny numerical/notch slivers after ordinary drops.
        let tolerance = 0.0015 * max(overlap.area, 0.5)
        let slide = Point2(alongX ? offset : 0, alongX ? 0 : offset)
        var centers = [0.5, 0.25, 0.75].map { Point2(previous.x, previous.z) + slide * $0 }
        if !shape.convex {
            let perpendicular = Point2(-slide.z, slide.x) * 0.35
            centers += centers.flatMap { [$0 + perpendicular, $0 - perpendicular] }
        }
        centers.insert(overlap.center, at: 0)
        var best: Footprint?
        var bestScale = 0.0
        func fits(_ scale: Double, at center: Point2) -> Bool {
            let side = sqrt(previous.area) * scale
            let candidate = Footprint(x: center.x, z: center.z, width: side, depth: side)
            let vertices = candidate.vertices(for: shape)
            if regions.allSatisfy({ contains(vertices, in: $0, convex: shape.convex) }) { return true }
            var outside = 0.0
            if shape.convex {
                for region in regions {
                    outside += max(0, candidate.area - abs(signedArea(convexIntersection(vertices, region))))
                    if outside > tolerance { return false }
                }
            } else {
                let candidateTriangles = candidate.triangles(for: shape)
                // The sum bounds the area outside their intersection, so
                // numerical forgiveness never exceeds the phone's budget.
                for region in triangles {
                    outside += max(0, candidate.area - intersection(candidateTriangles, region).area)
                    if outside > tolerance { return false }
                }
            }
            return true
        }
        for center in centers {
            guard regions.allSatisfy({ contains(center, in: $0) }) else { continue }
            // Only search a new anchor if it can improve the best existing fit.
            if bestScale > 0 && !fits(bestScale, at: center) { continue }
            var low = bestScale, high = 1.0
            for _ in 0..<14 {
                let scale = (low + high) / 2
                if fits(scale, at: center) { low = scale } else { high = scale }
            }
            if low > bestScale {
                bestScale = low
                let side = sqrt(previous.area) * low
                best = Footprint(x: center.x, z: center.z, width: side, depth: side)
            }
        }
        guard let best, best.area >= 0.05 else { return nil }
        return best
    }
}

struct ShapeScores {
    private(set) var values: [String: Int]

    init(values: [String: Int] = [:], legacySquareBest: Int = 0) {
        self.values = values.filter { ShapeKind(rawValue: $0.key) != nil && $0.value >= 0 }
        self.values[ShapeKind.square.rawValue] = max(legacySquareBest, self.values[ShapeKind.square.rawValue] ?? 0)
    }
    func best(for shape: ShapeKind) -> Int { values[shape.rawValue] ?? 0 }
    @discardableResult mutating func record(_ score: Int, for shape: ShapeKind) -> Bool {
        guard score > best(for: shape) else { return false }
        values[shape.rawValue] = score
        return true
    }
}

// Pure game rules: no UI, SDKs, network, or wall-clock dependencies.
struct Footprint: Codable, Equatable {
    var x: Double = 0
    var z: Double = 0
    var width: Double = 3.2
    var depth: Double = 3.2

    var area: Double { width * depth }

    func vertices(for shape: ShapeKind) -> [Point2] {
        if shape == .square {
            return [Point2(x - width / 2, z - depth / 2), Point2(x + width / 2, z - depth / 2),
                    Point2(x + width / 2, z + depth / 2), Point2(x - width / 2, z + depth / 2)]
        }
        let scale = sqrt(area)
        return shape.outline.map { Point2(x + $0.x * scale, z + $0.z * scale) }
    }

    func triangles(for shape: ShapeKind) -> [Triangle2] {
        if shape == .square { return Polygon.triangulate(vertices(for: shape)) }
        let scale = sqrt(area)
        return shape.triangles.map { triangle in
            Triangle2(triangle.points.map { Point2(x + $0.x * scale, z + $0.z * scale) })
        }
    }

    func translated(_ offset: Double, alongX: Bool) -> Footprint {
        var result = self
        if alongX { result.x += offset } else { result.z += offset }
        return result
    }
}

struct TowerLayer: Codable, Equatable {
    var footprint: Footprint
    var level: Int
}

struct FallingPiece: Equatable {
    var footprint: Footprint
    var cutout: Footprint? = nil
    var level: Int
    var alongX: Bool
    var direction: Double
    var startedAt: Double
    var boundary: [Segment2]

    init(footprint: Footprint, cutout: Footprint? = nil, level: Int, alongX: Bool,
         direction: Double, startedAt: Double, shape: ShapeKind = .square) {
        self.footprint = footprint; self.cutout = cutout; self.level = level
        self.alongX = alongX; self.direction = direction; self.startedAt = startedAt
        let outline = footprint.vertices(for: shape)
        boundary = cutout.map { Polygon.boundaryDifference(outer: outline, cutout: $0.vertices(for: shape)) }
            ?? Polygon.edges(outline)
    }
}

struct StackGame: Codable, Equatable {
    enum Phase: String, Codable { case ready, playing, paused, ended }
    enum Drop: Equatable { case ignored, sliced, perfect, grown, missed }

    static let range = 4.2
    static let layerHeight = 0.52 // floors as thick, relative to their width, as on the phone
    static let retainedLayers = 14
    private(set) var shape: ShapeKind = .square
    private(set) var phase: Phase = .ready
    private(set) var layers = [TowerLayer(footprint: Footprint(), level: 0)]
    private(set) var score = 0
    private(set) var combo = 0
    private(set) var perfects = 0
    private(set) var travel: Double = 0
    // Uptime values are deliberately excluded from saved games.
    private(set) var startedAt: Double = 0
    private(set) var lastDropAt: Double = -.infinity
    var falling: FallingPiece?
    private(set) var debris: [FallingPiece] = []

    enum CodingKeys: String, CodingKey { case shape, phase, layers, score, combo, perfects, travel }

    init(shape: ShapeKind = .square) {
        self.shape = shape
        layers = [TowerLayer(footprint: shape.initial, level: 0)]
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        shape = try container.decodeIfPresent(ShapeKind.self, forKey: .shape) ?? .square
        phase = try container.decode(Phase.self, forKey: .phase)
        layers = try container.decode([TowerLayer].self, forKey: .layers)
        score = try container.decode(Int.self, forKey: .score)
        combo = try container.decode(Int.self, forKey: .combo)
        perfects = try container.decode(Int.self, forKey: .perfects)
        travel = try container.decode(Double.self, forKey: .travel)
    }

    var alongX: Bool { score.isMultiple(of: 2) }
    var speed: Double { min(3.2 + Double(score) * 0.14, 8.5) }
    var top: Footprint { layers[layers.count - 1].footprint }

    mutating func start(at time: Double, shape: ShapeKind = .square) {
        self = StackGame(shape: shape)
        phase = .playing
        startedAt = time
    }

    func offset(at time: Double) -> Double {
        let elapsed = phase == .playing ? max(0, time - startedAt) : 0
        let distance = (travel + elapsed * speed).truncatingRemainder(dividingBy: 4 * Self.range)
        let bounce = distance <= 2 * Self.range ? distance : 4 * Self.range - distance
        return (bounce - Self.range) * (score % 4 < 2 ? 1 : -1)
    }

    func moving(at time: Double) -> Footprint { top.translated(offset(at: time), alongX: alongX) }

    mutating func pause(at time: Double) {
        guard phase == .playing else { return }
        travel = (travel + max(0, time - startedAt) * speed)
            .truncatingRemainder(dividingBy: 4 * Self.range)
        phase = .paused
        falling = nil
        debris = []
    }

    mutating func resume(at time: Double) {
        guard phase == .paused else { return }
        phase = .playing
        startedAt = time
        lastDropAt = time - 0.12
    }

    mutating func drop(at time: Double) -> Drop {
        guard phase == .playing, time - lastDropAt >= 0.12 else { return .ignored }
        lastDropAt = time
        let offset = offset(at: time)
        let previous = top
        var placed = previous
        var result: Drop = .sliced
        debris.removeAll { time - $0.startedAt >= 0.8 }
        falling = nil

        if abs(offset) <= 0.14 {
            combo += 1
            perfects += 1
            result = .perfect
            if combo >= 3 && previous.area < shape.startingArea - 1e-6 {
                if shape == .square {
                    placed.width = min(3.2, previous.width * sqrt(1.2))
                    placed.depth = min(3.2, previous.depth * sqrt(1.2))
                } else {
                    placed.width = sqrt(min(shape.startingArea, previous.area * 1.2))
                    placed.depth = placed.width
                }
                result = .grown
            }
        } else {
            combo = 0
            if shape != .square {
                let dropped = moving(at: time)
                guard let fitted = Polygon.fit(shape, previous: previous, offset: offset, alongX: alongX) else {
                    falling = FallingPiece(footprint: dropped, level: score + 1,
                        alongX: alongX, direction: offset < 0 ? -1 : 1, startedAt: time, shape: shape)
                    retainFalling()
                    phase = .ended
                    return .missed
                }
                placed = fitted
                falling = FallingPiece(footprint: dropped, cutout: fitted, level: score + 1,
                    alongX: alongX, direction: offset < 0 ? -1 : 1, startedAt: time, shape: shape)
            } else {
            let extent = alongX ? previous.width : previous.depth
            let overlap = extent - abs(offset)
            if overlap <= 0 || overlap * (alongX ? previous.depth : previous.width) < 0.03 {
                falling = FallingPiece(footprint: moving(at: time), level: score + 1,
                    alongX: alongX, direction: offset < 0 ? -1 : 1, startedAt: time)
                retainFalling()
                phase = .ended
                return .missed
            }
            if alongX {
                placed.x += offset / 2
                placed.width = overlap
            } else {
                placed.z += offset / 2
                placed.depth = overlap
            }
            var offcut = previous.translated(offset, alongX: alongX)
            let sign: Double = offset < 0 ? -1 : 1
            if alongX {
                offcut.width = abs(offset)
                offcut.x = previous.x + sign * (previous.width / 2 + abs(offset) / 2)
            } else {
                offcut.depth = abs(offset)
                offcut.z = previous.z + sign * (previous.depth / 2 + abs(offset) / 2)
            }
            falling = FallingPiece(footprint: offcut, level: score + 1,
                alongX: alongX, direction: sign, startedAt: time)
            }
        }

        score += 1
        layers.append(TowerLayer(footprint: placed, level: score))
        if layers.count > Self.retainedLayers { layers.removeFirst() }
        travel = 0
        startedAt = time
        retainFalling()
        return result
    }

    private mutating func retainFalling() {
        if let falling { debris.append(falling) }
        if debris.count > 8 { debris.removeFirst(debris.count - 8) }
    }

    func saved(at time: Double) throws -> Data {
        var snapshot = self
        snapshot.pause(at: time)
        return try JSONEncoder().encode(snapshot)
    }

    static func restored(from data: Data) -> StackGame? {
        guard var game = try? JSONDecoder().decode(StackGame.self, from: data),
              game.phase == .paused || game.phase == .playing,
              game.score >= 0, game.score < 1_000_000,
              game.combo >= 0, game.combo <= game.perfects, game.perfects <= game.score,
              game.travel.isFinite, game.travel >= 0, game.travel < 4 * range,
              !game.layers.isEmpty, game.layers.count <= retainedLayers,
              game.layers.last?.level == game.score else { return nil }
        for (index, layer) in game.layers.enumerated() {
            let p = layer.footprint
            guard layer.level == game.score - game.layers.count + 1 + index,
                  p.x.isFinite, p.z.isFinite, abs(p.x) < 1_000_000, abs(p.z) < 1_000_000,
                  p.width.isFinite, p.depth.isFinite,
                  layer.level >= 0,
                  p.width > 0, p.width <= 3.2, p.depth > 0, p.depth <= 3.2,
                  p.area <= game.shape.startingArea + 1e-6,
                  game.shape == .square || abs(p.width - p.depth) < 1e-9 else { return nil }
        }
        game.phase = .paused
        game.startedAt = 0
        game.lastDropAt = -.infinity
        game.falling = nil
        return game
    }
}
