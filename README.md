# Shapescraper

One-tap 3D stacking game for iOS and Android, built with Three.js + Capacitor, monetized with AdMob.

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
- **iOS release (TestFlight)**: builds on a cloud Mac and uploads to TestFlight

The launch kit doc lists the secrets each one needs.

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
Store builds (Android release, iOS TestFlight) show **real ads**; local builds and the test APK show **test ads**.
For a local build with real ads: `ADS_TEST=false npm run sync`. Never tap your own real ads.

After editing `src/game.html`, run `npm run sync`.
