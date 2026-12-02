# Release 1.3.0 (build 62)

Status (December 2, 2026): iOS 69 and Android 65 store candidates prepared; builds 62 to 68 went to TestFlight internal testing only. Nothing submitted or published.

## What's New (store text)

New blocks in every mode!
- Time Attack is now a fast 30-second challenge. Land an hourglass block perfectly for 3 extra seconds.
- Endless: land the arrows block perfectly to widen your tower.
- Daily: defuse the bombs with a perfect drop.
- Cleaner result screens.
Time Attack records start fresh for the new rules. Your unlocked shapes stay yours.

## What's New (Hebrew)

בלוקים חדשים בכל המצבים!
- Time Attack הוא עכשיו אתגר מהיר של 30 שניות. הנחה מושלמת של בלוק שעון החול מוסיפה 3 שניות.
- Endless: הניחו במדויק את בלוק החיצים כדי להרחיב את המגדל.
- Daily: נטרלו את הפצצות בהנחה מושלמת.
- מסכי סיכום נקיים יותר.
שיאי Time Attack מתחילים מחדש לפי החוקים החדשים. הצורות שפתחתם נשארות פתוחות.

## QA record (December 1, 2026, local web build of the final source)

- 201 automated tests pass (store and Lab variants).
- Screen audit of menus, calendar, tutorial, popups, offers, results and all
  special blocks on nine shapes at 320x568, 375x667, 393x852, 440x956 and
  820x1180 in Chromium, plus 393x852 in WebKit; automatic overlap/overflow/text
  checks and visual review.
- Random play: about 5,400 actions across the three modes, no errors.
- Fixed in this pass: hourglass icon drawn as a figure eight; menu tip icon
  detached on narrow phones; Skip button over the score; sound/vibration buttons
  over the menu, title and long messages on small phones; tutorial popup over the
  coach card on large screens; engraved marks lost after Continue.
- Not covered: physical-device play, the European ATT refusal and relaunch test,
  iOS Simulator run (access not granted), real ad and purchase sessions.

## Build 62 record (December 1, 2026): test ads, internal testing

- Built from a local copy at `~/Developer/shapescraper-1.3.0` with Xcode 27.2
  (27B52): `ADS_TEST` default, Analytics disabled, Lab off,
  `OTHER_LDFLAGS='$(inherited) -ObjC'`, team C46AXBT6CZ, automatic signing.
- Base commit `b976c3890b646377531cd52a19d4ed2500210512` plus uncommitted work;
  exact build inputs are in `source-1.3.0-62.zip`
  (SHA-256 `7a404a1de52f11d63c39fadde04fb4e270cf9b3f90d333bca9c6d3bd63c85dc3`).
- Signed IPA SHA-256
  `2672cd3bf18ecaf0bb2d73d5bcec78c9ff78910e1b6d95122471bf937cba7bda`, internal
  TestFlight only. Archive, IPA and source zip: `artifacts/release-1.3.0-build62/`.
- `verify-ios-watch-archive.py` passed (watch embedded, signed, test ads); strict
  signature, get-task-allow=false and both privacy manifests checked in the IPA.
- Android: `assembleDebug` succeeded. No signed AAB yet.
- Open: not uploaded; private Drive copy not made; no git commit or push; device
  play and European ATT refusal/relaunch not tested. Store build needs real ads
  and a new build number (63 or later).

## Backup and upload (December 1, 2026)

The "not uploaded" and "private Drive copy not made" lines above are superseded.

- Private Drive (owner only), downloaded again and SHA-256 verified before upload:
  `projects/shapescraper/backups/releases/ios-watch/1.3.0-build62/` (IPA, archive
  in two parts, checksums, release record, restore note) and
  `backups/source/2026-12-01/source-build-inputs-1.3.0-62.zip`
  (SHA-256 `5dea85ea4e38803806ac241d5be14b533506446162dee4ee30075ea8283d3061`;
  IPA `2672cd3bf18ecaf0bb2d73d5bcec78c9ff78910e1b6d95122471bf937cba7bda`; archive zip
  `a8581b38b56bcc82eb29220e74dda170080785d7ae7921e05056aa7ced7ef56d`).
- Uploaded to App Store Connect at 01:53 Israel time, **TestFlight internal testing
  only**; "Upload succeeded", processing. The upload was re-exported from the backed-up
  archive, so its signature differs from the saved IPA. Apple reported missing dSYMs
  for FirebaseAnalytics, GoogleAppMeasurement, GoogleMobileAds and
  UserMessagingPlatform (non-blocking, as in earlier releases).
- Still open: git commit, tag and push (tag pending), offline copy, no restore build,
  recovery index row in the studio standards repo, device QA, European ATT test,
  signed Android build, store build (63 or later, real ads) and submission.

## Build 63 (December 1, 2026): owner feedback from device play of build 62

Owner reply on build 62: overall great, with three questions; they approved these
changes and a new TestFlight upload:

- Each special block shows its explanation only the first 3 times, per kind.
- Daily bombs on floors 3, 7, 11 and every 4th floor after (was 3 and 6 only).
- An explosion no longer widens the tower; a bomb that misses the tower ends the run.

Square-only model (goal 10, new-player timing): finishing the day 36% before, 32% with
the new rules; stronger players still finish almost always. 203 tests pass; random
play of Daily and Endless found no errors; square, heart and octagon explosions
reviewed. The build 62 statements above about bomb floors are superseded.
Store build must now be 64 or later.

Backup and upload of build 63: private Drive (owner only)
`backups/releases/ios-watch/1.3.0-build63/` and
`backups/source/2026-12-01-build63/`, downloaded again and SHA-256 verified
(source `4886bf4e70eee07e4d656339a8dc0820c0e7815080fc7b0fd7581c0ac274e064`, IPA
`9cbb846bb2abf40e7788a205b826abbff03fa7b5b38098da2e961f66f8cc50fc`, archive zip
`d73c0da5a7570e83e956b1caf42b814d7cfda6558c4f6a65f356038949e35ac3`). Uploaded
09:42 Israel time, TestFlight internal testing only, processing. Open items are the
same as for build 62.

## Build 64: store packages (December 1, 2026)

Owner reported build 63 on device: all good. Build 64 is the same game code with real
ads and UMP-controlled Analytics (`ADS_TEST=false`). Not uploaded or submitted.

- iOS: signed archive and App Store IPA (build 64) exported with team C46AXBT6CZ;
  watch verifier passed with real ads; store export is not internal-only.
- Android: `bundleRelease` (versionCode 64) built **unsigned**; the owner signs it
  with `sign-android.command` (jarsigner, typed alias and passwords). Merged
  manifest keeps Analytics collection and advertising-ID collection off by default.
- Open before submission: Android signature, European ATT refusal/relaunch on
  device (or explicit owner deferral), upload and submission approval, git commit.

Build 64 backup (private Drive, owner only), downloaded again and SHA-256 verified:
`backups/releases/ios-watch/1.3.0-build64/` (IPA, archive parts, unsigned Android
bundle parts, checksums) and `backups/source/2026-12-01-build64/` (source
`2ec4ffcf12c0dbe12c6e46c0d719dadd678bd1770d1e3a21e4603862d067d698`). IPA
`d5e2ef3d74687d5e9c477e0c0b3c9e90408cd239b49d860d8826edba466aa27a`, unsigned AAB
`c29fafb6222e1e052f572d6f662ddb23569cca2b7eec03018c6830867a152eb4`. The signed AAB
still needs its own backup copy. Store listing descriptions checked (public pages):
no mention of the old 60-second rule.

## Build 65 (iPhone and Watch, test ads): watch camera

Owner report: on the watch the tower seemed pushed down instead of the view rising.
Changes (watch only, drawing code): floors about as thick relative to their width as
on the phone (`layerHeight` 0.52, menu preview unchanged); the camera only rises (no
sideways follow) with a softer 0.55 s critically damped spring; the moving block
travels one level above the tower, so it no longer snaps down on a tap; slower
falling pieces. 4,962 watch checks pass; before/after recorded on the watchOS 27.2
simulator (Series 12 46 mm). Android stays at 64. Store iOS build must be 66 or later.

Build 65 backup verified by SHA-256 readback from the private Drive, then uploaded to TestFlight internal testing only on December 1, 2026. Awaiting owner watch check.

Owner watch check of build 65: thicker floors confirmed as an important fix, but the
tower still jumped down on every placement. The recording agrees: 26 to 28 pixels in a
single frame, because the implicit animation never ran. The earlier statement that
build 65 moved continuously was wrong.

## Watch camera correction (December 1, 2026, local source, not yet built for TestFlight)

- `CameraRise` (in `StackGame.swift`) now computes the shown height every frame; the
  world is drawn slightly past the bottom edge so the rise leaves no gap. The old
  `TowerCameraTracking` modifier was removed. Results line: removed a double space.
- Watch checks: 4,883 pass, including new ones for gradual rise, no overshoot, a
  half-second settle at 30 and 60 fps, stalled frames, new runs and Reduce Motion.
- watchOS 27.2 simulator recording (Heart, ten placements, pause, resume, end of
  run): at placements the lower tower moves at most 2 to 3 pixels per frame, 26 pixels
  over about 0.45 s; no frame between 4 s and 14 s shows a gap under the tower.
  Simulator evidence only; the owner's watch check is still open.


## Build 66 (iPhone and Watch, test ads): watch camera correction

The owner approved uploading the correction above to TestFlight internal testing.
Version 1.3.0 (66); phone game source unchanged from build 65. Signed archive passed
the watch/archive verifier (test ads), the packaged page matches the synced web build,
and the watch symbols contain `CameraRise` and no `TowerCameraTracking`. Android stays
at 64. Store iOS build must be 67 or later. Source is not yet committed to git.

Build 66 backup (private Drive, owner only), downloaded again and SHA-256 verified:
`backups/releases/ios-watch/1.3.0-build66/` (IPA
`2242ba0a47d6f00188e4f13da58060017fb14616307aad44ce0a23ef5feceafc`, archive parts,
checksums, restore note) and `backups/source/2026-12-01-build66/` (source
`68adef621e6b467a72e661bebdf9dbe4b2709b935dedcd5de778cd0badaa1b19`). Uploaded to
TestFlight internal testing only on December 1, 2026 at 11:28 Israel time. As in
build 65, vendor symbols for four Google/Firebase frameworks were not included.
Awaiting owner watch check.

Owner watch check of build 66 (December 1, 2026): the rise is smooth; continue.

## Build 67: iOS store package with real ads (December 1, 2026)

Same source as build 66 with `ADS_TEST=false` and build number 67. Replaces build 64
as the iOS store candidate, because 64 lacks the watch camera correction. Android
store candidate stays 64 (watch changes do not affect it). Not uploaded or submitted.

Checks: signed archive and App Store IPA (team C46AXBT6CZ, store export, not
internal-only); watch verifier passed with real ads; phone and watch are 1.3.0 (67);
app-owned privacy manifests present in both bundles of the archive and the IPA;
signature verifies; packaged page matches the synced build and contains no app-side
ATT request.

Build 67 backup (private Drive, owner only), downloaded again and SHA-256 verified:
`backups/releases/ios-watch/1.3.0-build67/` (IPA
`bf65fa311cbd6b53e0ba8ab74828c308256c01fed1aec9e465dd86c14c6da67f`, archive parts,
checksums, restore note) and `backups/source/2026-12-01-build67/` (source
`15167864e34a0c17a03346d70849c10e28dee9c8af4cbcc51540083c148b7cd1`).
Open before submission: Android signature, European ATT refusal/relaunch on device
(or explicit owner deferral), git commit, upload and submission approval.

## European tracking-refusal check on iPhone (December 1, 2026): passed

Isolated development copy (`com.beno74.shapescraper.attqa`, "ATT QA") on the owner's
iPhone 16 Pro, built from the build 67 web source and native project plus a QA-only
patch: consent and permission logging, debug geography EEA for this device's own
UMP test ID, test ads, UMP-controlled Analytics, no watch app, Debug configuration.
It is not the store artifact. The existing app and its data were not touched.

| Step | UMP | Consent modes | Tracking permission | Analytics collection |
| --- | --- | --- | --- | --- |
| First launch, before the form | REQUIRED | 0000 | notDetermined | off |
| After "Do not consent" | OBTAINED | 2222 | notDetermined | off |
| Cold relaunch, no consent reset | OBTAINED | 2222 | notDetermined | off, no legacy pause |

The form appeared only after the tutorial and a first game. The owner reports no
tracking prompt, including after fully closing and reopening the app. The native
status log never changed from notDetermined. The acceptance path (consent, then the
system prompt) was not exercised. Evidence (private, not in git):
`artifacts/release-1.3.0-build67/att-qa/`.

Preparation note: the first two preparation installs contained the previous real-ads
web bundle because the copy script skipped build tooling. Both were removed within
minutes without being launched from the computer, and strict content checks were
added before the next install. Release packages were not affected.

## Special-block hitch fix (December 1, 2026, local source, not yet built)

Owner report: the moving block froze briefly when an expand block first appeared.
Cause: the engraved block textures and GPU programs were prepared on the frame where
each special block first appeared, and Three.js discarded the programs when a run was
reset, so it recurred in later runs and app launches; the Perfect flash program was
also rebuilt during play. Fix: `warmEffects()` draws the three special blocks and the
flash once at launch and keeps their materials.

Local measurement (desktop Chrome on Metal): worst frame at the first Time Block
115 ms before, 17 to 18 ms after; no shader link or canvas readback during play in
Endless, Time Attack and Daily, first and repeat runs; WebKit 17 to 18 ms. New
regression test fails on the previous source; 204 tests pass. Not yet checked on an
iPhone or Android device. Builds 64 (Android) and 67 (iOS) do not contain the fix.

## Build 68 (iPhone and Watch, test ads): special-block hitch fix

The owner approved uploading the fix to TestFlight internal testing. Version 1.3.0
(68): build 67 source plus `warmEffects()` and its regression test. Store builds
must be rebuilt afterwards (iOS 69 or later, Android 65 or later).

Checks: signed archive passed the watch/archive verifier (test ads); packaged page
matches the synced build; internal-testing-only export.

Build 68 backup (private Drive, owner only), downloaded again and SHA-256 verified:
`backups/releases/ios-watch/1.3.0-build68/` (IPA
`ebfbba1914f1edbace44ce21b27114604fe16375127deac8a4cfe60fda9d6f62`, archive parts,
checksums, restore note) and `backups/source/2026-12-01-build68/` (source
`b323b12aca348c091aa588dff584ea8a425987474731ebab2714530a5b3fac3d`). The first
upload attempt waited on App Store Connect until a local 8-minute limit stopped it at
0%; the second succeeded on December 1, 2026 at 21:06 Israel time, TestFlight
internal testing only, with the same four vendor symbol limitations. Awaiting the
owner's device check of the hitch fix.

Owner device check of build 68 (December 2, 2026): the special-block hitch is fixed,
and the owner asked to continue to the store release.

## Store packages with the hitch fix (December 2, 2026)

Same source as build 68 with `ADS_TEST=false` (real ads, UMP-controlled Analytics).
iOS 1.3.0 (69) and Android 1.3.0 (versionCode 65) replace the earlier candidates
(iOS 67, Android 64), which lack the fix. European tracking-refusal evidence and the
other unchanged checks are reused; consent code is unchanged since build 67.


- iOS: signed archive and App Store IPA (build 69) exported with team C46AXBT6CZ;
  watch verifier passed with real ads; store export is not internal-only; app-owned
  privacy manifests present in both bundles of the archive and the IPA; signature
  verifies; the packaged page matches the synced build and has no app-side ATT request.
- Android: `bundleRelease` (versionCode 65) built **unsigned**; the owner signs it with
  `sign-android.command`. Page matches the store build (real ads, warm-up included);
  merged manifest keeps Analytics collection, advertising-ID collection and every
  default consent signal off until UMP allows them. No R8 mapping (minify is off).
- Open before submission: Android signature, git commit, upload and submission approval.

Store candidates backup (private Drive, owner only), downloaded again and SHA-256
verified: `backups/releases/ios-watch/1.3.0-build69/` (IPA
`905f8627e690a55ebdd611119d199ac4f269a0257908d27aae62bff968d8f713`, archive parts,
unsigned Android bundle parts
`73efe60be72584d5d6abb0f69f4c9bd2f343a92762b0ab902f736a90c276a776`, checksums,
restore note) and `backups/source/2026-12-02-build69/` (source
`2f6f8218561efa3cc4b2974c6d1a45679581bd5d8f66b3ada283cb78dff9f564`). The signed
Android bundle still needs its own backup copy. Nothing uploaded or submitted.
