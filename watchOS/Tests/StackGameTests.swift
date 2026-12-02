import Foundation

@main
enum StackGameTests {
    static var checks = 0

    static func check(_ condition: @autoclosure () -> Bool, _ message: String) {
        checks += 1
        if !condition() {
            FileHandle.standardError.write(Data("FAILED: \(message)\n".utf8))
            exit(1)
        }
    }

    static func close(_ a: Double, _ b: Double) -> Bool { abs(a - b) < 0.000_001 }

    // Pick a precise position on the first sweep, independently of the frame rate.
    static func time(for offset: Double, in game: StackGame) -> Double {
        let direction: Double = game.score % 4 < 2 ? 1 : -1
        return game.startedAt + (StackGame.range + direction * offset) / game.speed
    }

    static func main() throws {
        var game = StackGame()
        check(game.drop(at: 0) == .ignored, "Menu taps must not place blocks")
        game.start(at: 100)
        check(close(game.offset(at: 100), -StackGame.range), "First block starts outside tower")
        check(close(game.offset(at: 100 + 2 * StackGame.range / game.speed), StackGame.range), "Block reaches far edge")
        check(close(game.offset(at: 100 + 4 * StackGame.range / game.speed), -StackGame.range), "Movement reflects without frame integration")

        let firstDrop = time(for: 0, in: game)
        check(game.drop(at: firstDrop) == .perfect, "Aligned drop is perfect")
        check(game.score == 1 && game.combo == 1 && game.perfects == 1, "Perfect advances score and streak")
        check(game.top == Footprint(), "Perfect preserves entire footprint")
        check(!game.alongX, "Movement alternates to the z axis")
        check(game.drop(at: firstDrop + 0.01) == .ignored, "Accidental double taps are ignored")

        check(game.drop(at: time(for: 0.8, in: game)) == .sliced, "Overhang is sliced")
        check(close(game.top.width, 3.2) && close(game.top.depth, 2.4), "Only active dimension is trimmed")
        check(close(game.top.z, 0.4), "Retained footprint is centered on actual overlap")
        check(game.combo == 0, "Slice ends perfect streak")
        check(close(game.falling!.footprint.depth, 0.8), "Offcut equals missing width")
        check(close(game.falling!.footprint.z, 2), "Offcut sits beyond the old edge")

        check(game.drop(at: time(for: -0.6, in: game)) == .sliced, "Opposite-side cut succeeds")
        check(close(game.top.width, 2.6) && close(game.top.x, -0.3), "Negative x cut keeps correct half")
        let narrowArea = game.top.area
        for _ in 0..<2 { check(game.drop(at: time(for: 0, in: game)) == .perfect, "Build perfect streak") }
        check(game.drop(at: time(for: 0, in: game)) == .grown, "Third perfect restores area")
        check(close(game.top.area, narrowArea * 1.2), "Growth restores twenty percent of area")

        let pauseTime = game.startedAt + 0.47
        let pausedOffset = game.offset(at: pauseTime)
        game.pause(at: pauseTime)
        check(close(game.offset(at: pauseTime + 10_000), pausedOffset), "Wrist-down pause freezes position")
        check(game.drop(at: pauseTime + 1) == .ignored, "Pause cannot place blocks")
        game.resume(at: 20_000)
        check(close(game.offset(at: 20_000), pausedOffset), "Resume never jumps across elapsed background time")
        let newPause = 20_000.2
        let beforeSave = game.offset(at: newPause)
        let saved = try game.saved(at: newPause)
        var restored = StackGame.restored(from: saved)!
        check(restored.phase == .paused && restored.score == game.score, "Relaunch restores paused run")
        check(restored.layers == game.layers, "Saved tower geometry survives restart")
        check(close(restored.offset(at: 0), beforeSave), "Saved travel is independent of machine uptime")
        restored.resume(at: 5)
        check(close(restored.offset(at: 5), beforeSave), "Resume after reboot keeps exact position")
        check(StackGame.restored(from: Data("broken".utf8)) == nil, "Invalid save fails safely")
        var invalid = try JSONSerialization.jsonObject(with: saved) as! [String: Any]
        invalid["layers"] = []
        let invalidData = try JSONSerialization.data(withJSONObject: invalid)
        check(StackGame.restored(from: invalidData) == nil, "Empty tower is rejected")

        var miss = StackGame()
        miss.start(at: 1)
        check(miss.drop(at: time(for: 3.3, in: miss)) == .missed, "Non-overlapping drop ends run")
        check(miss.phase == .ended && miss.score == 0, "Miss adds no score")
        check(miss.drop(at: 99) == .ignored, "Ended run ignores taps")
        let endedSave = try miss.saved(at: 100)
        check(StackGame.restored(from: endedSave) == nil, "Ended run is not resumable")

        // Long games must keep bounded geometry and movement speed.
        var longRun = StackGame()
        longRun.start(at: 0)
        for _ in 0..<2_000 {
            check(longRun.drop(at: time(for: 0, in: longRun)) == .perfect, "Repeated aligned drops remain stable")
        }
        check(longRun.score == 2_000 && longRun.layers.count == StackGame.retainedLayers, "Visible tower memory stays bounded")
        check(longRun.top == Footprint() && longRun.speed == 8.5, "Perfect growth and difficulty are capped")
        let longSave = try longRun.saved(at: longRun.startedAt)
        check(StackGame.restored(from: longSave)?.score == 2_000, "Long run restores correctly")
        longRun.start(at: 5)
        check(longRun.score == 0 && longRun.combo == 0 && longRun.layers.count == 1, "Replay starts cleanly")

        // A real v1 save has no shape field. It must remain a resumable square run.
        var legacyObject = try JSONSerialization.jsonObject(with: saved) as! [String: Any]
        legacyObject.removeValue(forKey: "shape")
        let legacyData = try JSONSerialization.data(withJSONObject: legacyObject)
        let legacy = StackGame.restored(from: legacyData)
        check(legacy?.shape == .square && legacy?.layers == game.layers, "Original installed saves migrate without losing progress")

        var scores = ShapeScores(values: ["circle": 12, "square": 3], legacySquareBest: 17)
        check(scores.best(for: .square) == 17, "Original square best is preserved")
        check(scores.best(for: .circle) == 12 && scores.best(for: .heart) == 0, "Shape records stay independent")
        check(scores.record(7, for: .heart), "First heart record is saved")
        check(!scores.record(4, for: .heart) && scores.best(for: .heart) == 7, "Lower score cannot overwrite a record")
        check(scores.best(for: .square) == 17, "Other shapes never overwrite square record")
        check(ShapeScores(values: scores.values, legacySquareBest: 8).best(for: .square) == 17, "Migration never lowers a newer record")

        // Vertices alone would accept this bridge across the open notch of a U.
        let concave = [Point2(0, 0), Point2(4, 0), Point2(4, 4), Point2(3, 4),
                       Point2(3, 1), Point2(1, 1), Point2(1, 4), Point2(0, 4)]
        let bridge = [Point2(0.5, 2), Point2(3.5, 2), Point2(0.5, 0.5)]
        check(bridge.allSatisfy { Polygon.contains($0, in: concave) }, "Concave regression has all vertices inside")
        check(!Polygon.contains(bridge, in: concave, convex: false), "Edges may not cross a concave notch")
        check(Polygon.contains(concave, in: concave, convex: false), "Identical concave outlines and boundary vertices are accepted")
        check(!Polygon.contains(Point2(2, 3), in: concave), "Open notch is outside the shape")
        check(Polygon.boundaryDifference(outer: concave, cutout: concave).isEmpty,
              "Identical cutouts leave no phantom side walls")

        let counts = [4, 48, 3, 5, 6, 8, 12, 48, 10]
        for (index, shape) in ShapeKind.allCases.enumerated() {
            let outline = shape.outline
            check(outline.count == counts[index], "\(shape.name): matches phone vertex count")
            check(close(Polygon.signedArea(outline), 1), "\(shape.name): normalized to unit area and counterclockwise")
            let center = Polygon.center(outline)
            check(close(center.x, 0) && close(center.z, 0), "\(shape.name): centered on centroid")
            check(Polygon.contains(Point2(0, 0), in: outline), "\(shape.name): center is inside")
            let front = Polygon.splitAtDepth(outline, plane: 0.1, front: true)
            let behind = Polygon.splitAtDepth(outline, plane: 0.1, front: false)
            check(close(Polygon.signedArea(front) + Polygon.signedArea(behind), 1),
                  "\(shape.name): front/back draw passes partition the outline without extra material")
            check(front.allSatisfy { $0.x + $0.z >= 0.1 - 1e-9 } && behind.allSatisfy { $0.x + $0.z <= 0.1 + 1e-9 },
                  "\(shape.name): debris depth masks stay on their own side of the tower")
            let triangulatedArea = shape.triangles.reduce(0) { $0 + Polygon.signedArea($1.points) }
            check(close(triangulatedArea, 1), "\(shape.name): triangles cover unit silhouette exactly")
            check(close(Polygon.intersection(shape.triangles, shape.triangles).area, 1), "\(shape.name): self-intersection has full area")
            var shaped = StackGame()
            shaped.start(at: 10, shape: shape)
            check(shaped.shape == shape && close(shaped.top.area, shape.startingArea), "\(shape.name): correct initial footprint")
            check(shaped.drop(at: time(for: 0, in: shaped)) == .perfect, "\(shape.name): alignment preserves shape")
            for offset in [0.35, -0.3, 0.25, -0.2] {
                let previous = shaped.top
                let oldCamera = TowerCamera(shaped)
                let alongX = shaped.alongX
                let dropped = previous.translated(offset, alongX: alongX)
                check(shaped.drop(at: time(for: offset, in: shaped)) == .sliced, "\(shape.name): partial overlap remains playable")
                check(shaped.top.area < previous.area, "\(shape.name): imperfect drop reduces area")
                check(TowerCamera(shaped) == TowerCamera(x: oldCamera.x, z: oldCamera.z, level: oldCamera.level + 1),
                      "\(shape.name): a cut lifts the view by one floor and never slides it sideways")
                let a = previous.triangles(for: shape), b = dropped.triangles(for: shape)
                let overlap = Polygon.intersection(a, b).area
                let tolerance = shape == .square ? 1e-8 : 0.0015 * max(overlap, 0.5) + 1e-8
                let retained = shaped.top.triangles(for: shape)
                let outside = [a, b].reduce(0.0) { $0 + max(0, shaped.top.area - Polygon.intersection(retained, $1).area) }
                check(outside <= tolerance, "\(shape.name): unsupported area stays within phone tolerance")
                if shape != .square {
                    check(shaped.top.area > previous.area * 0.45, "\(shape.name): ordinary drops do not collapse the silhouette")
                }
                if shape != .square {
                    check(close(shaped.top.width, shaped.top.depth), "\(shape.name): shape scales uniformly")
                    check(shaped.falling?.cutout == shaped.top, "\(shape.name): falling overhang excludes kept shape")
                }
                let piece = shaped.falling!
                let outer = piece.footprint.vertices(for: shape)
                let hole = piece.cutout?.vertices(for: shape)
                check(!piece.boundary.isEmpty, "\(shape.name): cut produces visible side boundaries")
                for segment in piece.boundary {
                    let edge = segment.b - segment.a
                    let length = sqrt(edge.dot(edge))
                    let middle = (segment.a + segment.b) * 0.5
                    let inside = middle + Point2(-edge.z, edge.x) * (0.00001 / length)
                    check(Polygon.contains(inside, in: outer) && (hole == nil || !Polygon.contains(inside, in: hole!)),
                          "\(shape.name): every debris wall borders real cut material")
                    let plane = shaped.top.x + shaped.top.z
                    let visible = [true, false].compactMap { Polygon.splitAtDepth(segment, plane: plane, front: $0) }
                    let totalLength = visible.reduce(0.0) {
                        let direction = $1.b - $1.a
                        return $0 + sqrt(direction.dot(direction))
                    }
                    check(close(totalLength, length), "\(shape.name): split debris walls keep their exact length")
                }
            }
            let areaBefore = shaped.top.area
            for _ in 0..<2 { check(shaped.drop(at: time(for: 0, in: shaped)) == .perfect, "\(shape.name): rebuild streak") }
            check(shaped.drop(at: time(for: 0, in: shaped)) == .grown, "\(shape.name): third perfect grows")
            check(close(shaped.top.area, min(shape.startingArea, areaBefore * 1.2)), "\(shape.name): growth restores correct area")
            let shapeSave = try shaped.saved(at: shaped.startedAt + 0.1)
            let restoredShape = StackGame.restored(from: shapeSave)
            check(restoredShape?.shape == shape && restoredShape?.layers == shaped.layers, "\(shape.name): shape and tower survive restart")
            check(shaped.drop(at: time(for: StackGame.range, in: shaped)) == .missed, "\(shape.name): full miss ends run")
        }

        var rapid = StackGame()
        rapid.start(at: 0)
        for _ in 0..<60 { _ = rapid.drop(at: time(for: 0, in: rapid)) }
        _ = rapid.drop(at: time(for: 0.3, in: rapid))
        let firstDebris = rapid.falling!
        _ = rapid.drop(at: time(for: -0.3, in: rapid))
        check(rapid.debris.contains(firstDebris) && rapid.debris.count == 2,
              "A new placement does not erase a still-falling piece")
        _ = rapid.drop(at: time(for: 0, in: rapid))
        check(!rapid.debris.contains(firstDebris), "Expired debris is removed rather than accumulated")
        rapid.pause(at: rapid.startedAt)
        check(rapid.debris.isEmpty, "Paused games stop all debris animation")

        // The camera must travel to a new floor over many frames, never in one step.
        for rate in [30.0, 60.0] {
            let camera = CameraRise()
            check(camera.advance(toward: 5, at: 0, snap: true) == 5, "A resumed game starts at its own height")
            var previous = 5.0, biggest = 0.0, halfway = 0.0
            for frame in 1...Int(rate) {
                let level = camera.advance(toward: 6, at: Double(frame) / rate, snap: false)
                check(level >= previous && level <= 6, "The camera only rises and never overshoots")
                biggest = max(biggest, level - previous); previous = level
                if frame == Int(rate / 2) { halfway = level }
            }
            check(biggest < 0.12, "No single frame moves more than a small part of a floor")
            check(halfway > 5.9 && previous > 5.99, "The rise settles in about half a second")
        }
        let camera = CameraRise()
        _ = camera.advance(toward: 0, at: 0, snap: true)
        let first = camera.advance(toward: 1, at: 1.0 / 60, snap: false)
        check(first > 0 && first < 0.03, "A placement starts gently")
        check(camera.advance(toward: 1, at: 30, snap: false) < 0.5, "A stalled frame does not turn into a jump")
        check(camera.advance(toward: 9, at: 30.02, snap: false) >= 9 - CameraRise.maximumLag,
              "The view never trails the tower by more than the drawn margin")
        check(camera.advance(toward: 0, at: 30.04, snap: false) == 0, "A new run returns to the ground at once")
        check(camera.advance(toward: 4, at: 30.06, snap: true) == 4, "Reduced motion and menus skip the animation")

        if let fixturePath = CommandLine.arguments.dropFirst().first {
            let data = try Data(contentsOf: URL(fileURLWithPath: fixturePath))
            let fixtures = try JSONSerialization.jsonObject(with: data) as! [[String: Any]]
            for fixture in fixtures {
                let shape = ShapeKind(rawValue: fixture["shape"] as! String)!
                for point in fixture["outline"] as! [[Double]] {
                    check(shape.outline.contains { close($0.x, point[0]) && close($0.z, point[1]) }, "\(shape.name): exact iPhone outline vertices")
                }
                for sample in fixture["overlaps"] as! [[String: Any]] {
                    let offset = sample["offset"] as! Double, alongX = sample["alongX"] as! Bool
                    let initial = shape.initial
                    let actual = Polygon.intersection(initial.triangles(for: shape), initial.translated(offset, alongX: alongX).triangles(for: shape))
                    let expected = sample["area"] as! Double
                    check(close(actual.area, expected), "\(shape.name): overlap area agrees with iPhone polygon-clipping")
                }
            }
        }
        print("Passed \(checks) checks: nine shapes, concave containment, per-shape scores, legacy saves, slicing, growth, pause and bounded long runs.")
    }
}
