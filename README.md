# Shapescraper

One-tap 3D stacking game for iOS and Android, built with Three.js + Capacitor, monetized with AdMob.

## Store rules from 1.3.0 (November 30, 2026)

The special blocks are now part of the ordinary store build (the Lab sections below
are history; their "ordinary builds retain the existing rules" statements end here).

- **Time Attack:** 30 seconds. Only a Perfect on an hourglass Time Block adds 3
  seconds; blocks arrive every 4-7 floors with at most two low-time rescues. A
  rewarded Continue gives 10 seconds once, then blocks arrive every 7-10 floors
  (first after 6-9) with at most one rescue at 3 seconds or less.
- Time Attack records use new `ss_best_time30_*` keys. The 60-second records stay
  on the device, and shapes earned with them stay unlocked. Unlock targets:
  15, 20, 24, 27, 30, 33, 37, 40.
- **Endless:** Restore blocks. **Daily:** bombs at floors 3, 7, 11 and every 4th
  floor after (each floor once per run). Perfect defuses and counts. An imperfect hit
  removes two floors without widening the tower; missing the tower ends the run.
- Each special block shows its explanation the first 3 times (`ss_cue_<kind>`).
- The app never requests ATT itself; the UMP form flow owns it.
- `TIME_ATTACK_LAB=true` now only adds the tuning controls and isolated saves.

Checks: `tests/release-mechanics.test.cjs` plus the existing suites. Release notes
and QA record: [`docs/release-1.3.0.md`](docs/release-1.3.0.md).

## Separate gameplay Lab (November 29, 2026)

**Always package/install the Lab as `com.beno74.shapescraper.lab`.** The App Store
app remains `com.beno74.shapescraper`. Use `scripts/package-ios-lab.py`, which rejects
the original app's profile, restricts keychain access to the Lab and excludes shared
data groups/deep links. Build 54 supersedes the old build-53 trial, which used the
production identifier and could replace the App Store installation. Do not use the
historical build-53 packaging recipe for future trials.

`TIME_ATTACK_LAB=true npm run build` enables the private gameplay trial with demo ads,
Analytics off and no purchase buttons. It opens directly in Time Attack. Default:
**30 seconds, +3-second Time Blocks**. Menu-only experiment controls retain all five
starting times and +2/+3/+4-second or mixed 2–4-second bonuses. Normal Perfects add
no time. A Time Block pays only on Perfect. Its only distinguishing mark is a
large engraved hourglass, tinted with a dark version of the block colour. There
are no stripes, shimmer, circle or on-block amount. The engraving follows the
block's local X/Z axes at its true physical proportions, so the camera supplies
the natural skew and foreshortening. Marks fit the actual outline with clear
margins; the heart is optically centred below its cleft and uses a sideways
hourglass. Arrival translates the block without turning the mark towards the
camera. No floating badge or persistent gameplay hint. All nine shapes are available. Ordinary builds retain the existing rules.

Time Blocks normally arrive 4–7 floors apart. At 4 seconds or less, a limited extra
chance may appear, including immediately after a scheduled block. At most two
rescue blocks are offered per run, whether landed Perfect or missed; the budget
resets on replay. Extra assistance has a six-floor cooldown; there are never three consecutive Time Blocks. An offer
is fixed when its moving block spawns and cannot be rerolled by mover recovery.
Trial bests are separate by shape/start/bonus under v2 keys; the last 20 results stay
locally in the independent Lab app. No Continue/interstitials, normal score/unlock
writes or gameplay Analytics.

Endless Lab adds a rare Restore block: eligible from floor 8 when the top is at
most 65% of starting area, with a randomized 12–18-floor offer cooldown. A single
Perfect adds up to 25% of starting area, capped at full size, without requiring a
Perfect chain. A miss slices normally and gives no repair. Its engraved symbol
is four separated outward corner arrows. Mover recovery preserves the original offer/cooldown.

Daily Lab has bomb blocks at floors 3 and 6, once per slot per run. Perfect defuses
and places the block. Any non-Perfect detonates it, removes the two top floors
while preserving the base, resets the combo and removes the deleted floors’
Perfect progress. The wider layer underneath becomes the new top. Removed bombs
do not chain-react; rolling back past a bomb slot never re-arms that slot. Replay
resets both slots. The goal counts Perfect floors still standing. The same date
keeps its original deterministic shape and goal for everyone.

The existing private build flag now enables all three Lab modes, with all shapes
available, no ad/review/intro gates and separate Endless bests and Daily calendar
under ss_blocks_lab_* keys. Ordinary bests, unlocks, preferences and date records
are write-protected in Lab. Ordinary builds retain the original mechanics.

Local phone-only package: **Shapescraper Lab 1.2.1 (61)**, reusing the retained native
build-52 shell with a new Lab-only development profile and required age capability.
No native recompilation, Watch update or store upload. Package, source hashes,
installation/coexistence evidence and private backup receipt:
`artifacts/special-icons-lab61-2026-11-29/`. Reuse build59’s eight Lab gameplay/menu checks covering the
new blocks, isolation, replay, recovery and unchanged Time Attack rules. Five
ordinary-build lifecycle/progress checks pass (two retried sequentially after
page-load timeouts), and 27 special-block renders cover all nine shapes plus both
Daily arrivals. Reuse build-58 Time Attack balance and build-54 native packaging
isolation coverage. Owner iPhone play remains the balancing acceptance step.
No store update is authorized before further owner testing.
On November 29, the owner
explicitly approved private source and signed binary backups for Lab58 and future
Lab updates in the same existing private Drive folder (2026-11-25), excluding
device game data/scores. This does not authorize store upload or publication.
Per-build destination verification is recorded in the artifact backup receipt.

Lab60 passes six targeted gameplay/icon tests and 36 actual-render containment
cases (both new symbols, nine shapes, two arrival axes).
Lab60 applies the owner's selected larger four-arrow Restore symbol and A1 bomb
(round filled body, centred cap, short fuse, spark and crescent highlight). Both
are dark hue-tinted engravings fitted to the actual shape at natural camera
perspective. All gameplay, including Time Attack's scheduler, bonuses, rescue cap
and hourglass rendering, remains unchanged. The earlier uninstalled icon reviews
are historical proposals, not the installed design. No store upload is authorized.

Lab61 includes the approved sizing and positioning refinements. Only Heart,
Star and Triangle get larger special icons: A1 grows up to 50% per dimension,
Restore arrows up to 16%. The visible alpha outline, including antialiasing,
keeps a 4% margin inside the actual footprint; transparent canvas corners may
extend beyond it. The bomb is raised towards Triangle's upper vertex and up
Heart's centreline, with the approved size retained. Star placement is unchanged.
Twelve sizing renders and four final-position renders check every opaque pixel
corner in both arrival directions, with zero points outside. Time Attack and
all gameplay functions are byte-identical to Lab60; reuse its passing gameplay
and native-isolation checks. The earlier preview folders retain design history;
the selected refinements now belong to Lab61's approved source/binary backup.

The native Apple Watch companion is in [`watchOS/`](watchOS/README.md).
It supports all nine shapes with local saves and no ads. The iOS `App` scheme
builds both targets and embeds the watch app in the shared TestFlight archive.

## Monetization (already wired in)
- **Rewarded "Continue"**: at game over (score 5+), watch an ad to keep your tower and play on. Once per run.
- **Interstitial**: every 3rd game over, at most once per 60 seconds, shown when the player taps "Play again".
- Consent (GDPR/UMP) form and iOS tracking prompt run on launch.
- Ships with **Google's test ad IDs** so nothing can get your account flagged while testing.

## Run it
```
npm install
npm run android   # opens Android Studio
npm run ios       # opens Xcode (Mac only)
```
Or push this folder to a private GitHub repo and use the cloud builds (no Mac needed):
- **android-test-apk**: runs on every push, gives an installable test APK
- **Android release (Play Store bundle)**: signed .aab for Google Play
- **iOS release preparation (optional TestFlight)**: builds an unsigned archive by default; signing and TestFlight upload require explicitly enabling `upload_testflight` after owner approval.

The launch kit doc lists the secrets each one needs. Release workflows accept an explicit unused build number. The combined **iPhone + Apple Watch production update 1.2.1 (52)** was submitted to Apple on November 25, 2026 and is **Waiting for Review**, with manual release retained. Its signed package, verification and submission proof are in [`artifacts/production-watch-2026-11-25/`](artifacts/production-watch-2026-11-25/README.md). The separate test-ad beta **1.2.1 (51)** remains in [`artifacts/testflight-watch-2026-11-24/`](artifacts/testflight-watch-2026-11-24/build-manifest.json).

## Regenerate art and screenshots
`python3 design/render.py` (icon and splash) then `npx @capacitor/assets generate`;
`python3 design/screens.py` (store screenshots, needs `npm run build` first).

The Google Play feature graphic is `store/android/feature-graphic.png` (1024×500, RGB PNG, no alpha).
On December 2, 2026, the owner selected the peach/coral design with the main square tower,
small green cylinder and gold star. The approved full-resolution source is
`design/feature-graphic-green-source.png` (built-in image generation; green cylinder from mint
through emerald to deep teal). The second owner-approved edit translates all three towers left
without reducing their sizes, preserving the text position and colors.
On macOS, re-export with `sips -c 866 1774 design/feature-graphic-green-source.png --out /private/tmp/shapescraper-feature-cropped.png`
then `sips -z 500 1024 /private/tmp/shapescraper-feature-cropped.png --out store/android/feature-graphic.png`.
The center 888×500 crop was checked at 832×468 to match the owner's 16:9 web search card;
all three text lines and the full gold star remain inside the crop. In the revised export,
the star has 69px of clearance from the right crop edge (about 65px in the 832px-wide preview).
This is a local preview check; `artifacts/feature-graphic-2026-12-02/web-preview-16x9-v2.png`
shows the revised crop.
The art renderer intentionally leaves this approved feature graphic untouched.
On December 2, 2026, the owner authorized upload and publication. The new graphic was uploaded
to the default en-US listing for `com.beno74.shapescraper`, labeled as AI-generated/edited,
and sent for review as the only pending change ("Change Feature graphic"). The owner subsequently
confirmed the first green-cylinder graphic was live. The owner then authorized the revised
tower positions, upload and publication in the same chat. Revised export SHA-256:
`a585d4eef0bc8b16119680bd98a6bee29eccb1e3a7378107fc6f0e0805d2cb16`.
The revised export was uploaded to the same default en-US listing, labeled as AI-generated/edited,
and sent for review as the only pending change. Google approved it; the owner-authorized
**Publish 1 change → Publish changes** action completed on December 2, 2026.
Submission **11** is confirmed **Published** in [Play Console submission activity](https://play.google.com/console/u/0/developers/7033422243844267908/app/4973948027811776225/publishing/submission-activity/11/details).
The live [Google Play web search card](https://play.google.com/store/search?q=shapescraper&c=apps)
was visually verified after publication: the revised tower positions are visible and the full
star and all text have clearance from the crop edges. Managed publishing remains on;
no binary, other listing assets, countries, or declarations were changed (apart from the
new image's AI asset label). Source checkpoint: `ab034b5`.
The source and publication record are on [`codex/feature-graphic-green-20261202`](https://github.com/Eyal8/shapescraper/tree/codex/feature-graphic-green-20261202),
with the published asset in checkpoint `ab034b5` and live verification in `8acef98`.

## Ads
Shapescraper's real AdMob IDs are in place (`src/game.html` → `CONFIG`, the Android manifest and the iOS Info.plist).
Public store builds use **real ads**; local builds and beta builds, including the prepared combined iOS TestFlight package, use **test ads** by default.
For a local build with real ads: `ADS_TEST=false npm run sync`. Never tap your own real ads.

After editing `src/game.html`, run `npm run sync`.

## Gameplay analytics

Native Firebase Analytics follows the existing Google UMP message; there is no separate consent prompt. Default tester/preview builds do not collect. Private device QA uses `ANALYTICS_TEST=true UMP_TEST=true npm run build` and test ads, followed by Capacitor sync. Main menu → Gameplay analytics shows status, a device pause and an Analytics ID for privacy requests. See [implementation and release gates](docs/analytics-release.md) and [prepared store declarations](docs/privacy-analytics-update.md). The analytics QA workflow builds without signing cleanup or store uploads. No app release is authorized yet.
