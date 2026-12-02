# Shapescraper for Apple Watch

Native **watchOS 10+ companion**, packaged with the iPhone app as **1.2.1 (52)**.
The last device-tested graphics build was 0.2.1 (3), with unchanged game code.
For a combined TestFlight archive, open `../ios/App/App.xcodeproj` and select
the shared `App` scheme. It builds and embeds this watch subproject, sharing
the existing source files. The watch target has no third-party dependencies.
For watch-only development runs, `ShapescraperWatch.xcodeproj` and its shared
`ShapescraperWatch` scheme remain available.

Endless supports all nine phone silhouettes: Square, Circle, Triangle, Pentagon,
Hexagon, Octagon, Cross, Heart and Star. Tap the shape button under the menu title
to choose one; each has its own best score and color palette. Square slices
overhangs; other shapes retain their silhouette and shrink to fit the overlap.
All shapes are available in the watch game. It includes alternating axes,
one-tap placement, perfect streaks, 20% area recovery starting at
three consecutive perfects, increasing speed, local best scores and saved run,
optional native haptics, pause/resume and replay. Wrist-down, inactive and background
states pause play; returning requires an explicit Resume. A restored run is always
paused. The moving layer targets 60 fps only during active play; the completed
tower is drawn separately and updates only on state changes. The tower retains
only its last 14 layers. Placement triggers on finger-down, rather than button
release. Debug builds use Swift optimization too, to avoid unoptimized geometry
work on the watch (source stepping may therefore differ from unoptimized Debug).
Reduce Motion removes falling-piece animation while preserving essential motion.
As on the phone, the camera only rises. `CameraRise` computes its height on every
timeline frame (a critically damped spring, settled in about half a second) and
moves the whole world with one composited translation; the HUD stays fixed and the
cached tower does not need per-frame geometry updates. Pause, the end of a run and
Reduce Motion show the final height at once. Build 65 relied on a SwiftUI implicit
animation that did not run on the watch, so the tower jumped; do not return to it
without measuring a recording. Cut pieces retain their actual exposed boundaries, split into
front/back depth passes and masked beneath the retained top. Up to eight live
pieces can finish falling, so another drop does not erase an existing fragment.

The first-launch intro uses the existing studio logo. Settings contains the
installed version/build, instructions, haptics preference and the existing game
privacy-policy link. The watch build includes **no ads, purchases, analytics,
network client, account, or phone/cloud score sync**. Daily and Time Attack remain
on iPhone. The original square record and resumable v1 square saves
migrate without clearing existing data.

## Run locally

1. In Xcode Settings → Components, install a watchOS Simulator runtime if needed.
2. Open this project, choose an Apple Watch simulator and press Run.
3. For a physical watch, select the owner's existing development team under
   Signing & Capabilities and choose the connected watch.

The preserved bundle ID is `com.beno74.shapescraper.watchkitapp`. The owner set
up signing and registered the watch in Xcode, and the existing development profile
is reused. `WKCompanionAppBundleIdentifier` points to `com.beno74.shapescraper`,
and `WKRunsIndependentlyOfCompanionApp` keeps the watch independently playable.
`SKIP_INSTALL=YES` ensures the watch is embedded inside the phone archive rather
than appearing as a second archive application. Both targets share the same
marketing/build numbers; the archive validator enforces the relationship.
This packaging does not add score sync or purchases to the watch.

## Combined TestFlight preparation — November 24, 2026

The shared iOS `App` scheme now builds this watch subproject and embeds it at
`App.app/Watch/ShapescraperWatch.app`. Both components use 1.2.1 (51); identities
remain `com.beno74.shapescraper` and `com.beno74.shapescraper.watchkitapp`.
The existing iPhone game code and the device-accepted watch game code are reused.

`scripts/verify-ios-watch-archive.py` checks actual device archive contents,
companion association, version/build alignment, privacy declarations, beta ad
mode and private-QA exclusion. `--signed` additionally requires the iPhone's
existing declared-age-range entitlement in its real signature. CI runs this
before an authorized upload. Each app now has its own required-reason manifest
for its direct native API use; the phone's SDK disclosures remain in SDK manifests.

The verified distribution IPA, zipped signed archive, source/package hashes and
tester notes are in `artifacts/testflight-watch-2026-11-24/`. Deep/strict signature,
team/profile/bundle identity and beta entitlement checks pass for both components;
the iPhone age entitlement is preserved. Existing distribution certificates were
reused; Xcode prepared the watch's App Store provisioning profile. Phone beta ads
use Google demo units and gameplay Analytics is disabled; the watch remains free
of ads, purchases and Analytics. This beta package must not be promoted unchanged
to a public real-ad release.

Signing was staged under `/private/tmp/shapescraper-shared-testflight` because
Finder metadata on synced working-tree framework folders prevented stable signing.
Only the needed archive was staged, not another project/dependency copy. The
verified archive is retained as a ZIP to keep its bundle contents intact; the
earlier task-generated unsigned intermediate is under ignored `watchOS/.build`.
The build manifest records upload/public-release status separately. TestFlight
upload is a separate project approval gate from local preparation.

## Production submission — November 25, 2026

The combined production package **1.2.1 (52)** was uploaded and submitted to Apple;
App Store Connect confirms **Waiting for Review**. The existing manual-release
setting remains selected. The iPhone uses its production ad configuration and
consent-controlled Analytics; the watch remains free of ads, purchases and Analytics.
Both final IPA signatures/profiles, version alignment and the iPhone age entitlement
passed verification. Unchanged phone integration scripts match signed production49,
and the native executable text matches the accepted Release51 archive.

The store version includes watch-specific description/reviewer notes and three
actual 416 × 496 watch simulator screenshots. A watchOS27.2 simulator build passed
from a small local source copy outside iCloud coordination. No personal watch data
was touched. The source-accepted watch game code and prior owner graphics check are
unchanged. Full package provenance, 82 focused phone integration test results,
nonblocking vendor-symbol warnings and the pending website-policy clarification
approval are recorded in `../artifacts/production-watch-2026-11-25/README.md`.
This current submission status supersedes preparation-only statements in the
historical November24 checkpoint below. No public release has been performed.

## Focused verification

From the repository root:

```sh
mkdir -p watchOS/.build
node watchOS/Tests/phone-geometry.cjs > /private/tmp/shapescraper-phone-geometry.json
swiftc -O -module-cache-path watchOS/.build/TestModuleCache \
  watchOS/ShapescraperWatch/StackGame.swift watchOS/Tests/StackGameTests.swift \
  -o watchOS/.build/stack-game-tests
watchOS/.build/stack-game-tests /private/tmp/shapescraper-phone-geometry.json

# Native graphics samples on macOS, using the same Canvas as the watch.
swiftc -O -module-cache-path watchOS/.build/RenderModuleCache \
  watchOS/ShapescraperWatch/StackGame.swift watchOS/ShapescraperWatch/TowerCanvas.swift \
  watchOS/Tests/RenderChecks.swift -o watchOS/.build/render-checks
watchOS/.build/render-checks /private/tmp/shapescraper-render-checks
watchOS/.build/render-checks /private/tmp/shapescraper-render-checks-behind behind

xcodebuild -project watchOS/ShapescraperWatch.xcodeproj \
  -scheme ShapescraperWatch -configuration Debug -sdk watchsimulator \
  -destination 'generic/platform=watchOS Simulator' \
  -derivedDataPath watchOS/.build CODE_SIGNING_ALLOWED=NO build
```

November 24, 2026: the owner confirmed the initial square build working on the
physical Apple Watch Series 11 / watchOS 26.6. The nine-shape update passes 2,550
assertions: phone outline/overlap comparisons, concave geometry, fits within the
phone's small area tolerance, growth, per-shape records, legacy migration, pause,
and 2,000 consecutive placements with bounded memory. Concave fits use native
triangulation and reject anchors that cannot improve the existing fit; convex
fits use direct clipping. Focused optimized Mac timings for the same six test
offsets improved Circle from about 27 to 1 ms and Heart from 64 to 24 ms per fit;
these are CPU checks on the Mac, not watch frame-time measurements.

Xcode 27.2 / watchOS SDK 27.2 built and signed 0.2.0 (2) with the existing
development profile. The update was installed and its launch command succeeded
on the same watch. A scoped preferences recovery copy is in
`artifacts/watch-recovery-2026-11-24/`; comparison after installation confirmed all
original preference values, including the square record of 22, remained intact.
The final bundle signature passed deep/strict verification after removing a
FinderInfo attribute from the regenerable build bundle. The post-launch screen
capture showed the watch face while idle, so it does not establish gameplay or
selector UI acceptance for this update. The Mac still has no watchOS Simulator
runtime. Build output remains in the existing `watchOS/.build` directory.

The owner subsequently confirmed the input delay was resolved in 0.2.0 and
reported a viewport jump after placement. The focused 0.2.1 fix passes 4,962
assertions, including camera continuity in height and both horizontal axes,
exposed cut-wall geometry, depth partitions, retained/expired fragments, and the
unchanged nine-shape/save checks. Native graphics samples cover five moments for
each of nine shapes with cuts toward and away from the camera (90 frames). Review
found and corrected cutout side walls painting over the retained cap, producing
a false hollow appearance. These are actual native Canvas renders on macOS,
separate from watch-device evidence.

0.2.1 (3) builds with the existing development profile and passes deep/strict
signature verification. After a temporary network-tunnel timeout, the connection
recovered, a current scoped recovery copy was saved, and 0.2.1 was installed and
launched on the owner's watch. Comparing preferences immediately after launch
confirmed every existing value was preserved, including Square 22 and Pentagon
30. Recovery: `artifacts/watch-recovery-2026-11-24/preferences-before-stability.plist`.
The owner agreed to a short watch-screen gameplay recording. CoreDevice rejected
video capture because this device does not support its Screen Recording feature;
the bounded screenshot fallback then timed out before its first frame. No device
gameplay footage was produced, and no further automatic capture retries were made.
The owner then confirmed on the physical watch that transitions after placement
are much smoother and cutting looks correct. This passes the focused owner
camera/cutting checkpoint for 0.2.1 (3); it does not certify unrelated scenarios.
No device recording was produced; evidence is the owner's manual confirmation
alongside the native samples and automated checks.
Small/large layout, VoiceOver and other untested device scenarios are not certified.
Public distribution additionally
requires the existing studio release checks, watch-specific regional/age support
assessment and policy/store disclosures for the actual package. The existing
phone privacy page does not by itself verify a watch release. No upload or release
was performed.
