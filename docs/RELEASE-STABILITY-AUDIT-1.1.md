# ShapeScraper 1.1 release stability audit

Base: current `main`, `31dee7b8d849730fd282a3e9032eac53973e0459` (verified through GitHub). No native build, distribution, merge or production-ad change is authorized by this PR.

## 1. Root cause proven — P0, must fix now

Before the fix, deterministic Chromium reproduction of Time Attack → Triangle → Circle → immediate PLAY produced:

| Boundary | shape / runShape | State | Moving block | Time left |
| --- | --- | --- | --- | --- |
| Before tap | Triangle / Triangle | menu | absent | 60 |
| Immediately after PLAY | Triangle / Triangle | playing | present | 60 |
| 700 ms later | Square / Square | playing | absent | 59.568 |

`centerOn()` scheduled `animateTo()`; completion called `settle()`, which selected from a now-hidden carousel. `selectShape()` called `renderMenu()` and `reset()` without menu ownership. `reset()` destroyed the live stack/mover while leaving `state` as `playing`; the frame loop continued Time Attack's countdown. Hidden carousel measurements explain the observed Square destination.

## 2. Fix implemented

- Tap/wheel/drag destinations commit through `chooseShape()` before their visual slide completes.
- Animation completion only recentres the chosen shape's middle copy; it never selects a shape.
- A menu generation invalidates animation/debounce callbacks. Leaving the menu, switching modes and entering tutorials cancel rAFs, scroll timers, drag/touch state and mode slides.
- Shape/mode mutations require menu ownership. Reward loading and native privacy presentation cannot accept another selection.
- An unexpected missing mover is recreated from the existing top layer on the next playable frame. Score, tower, timer, progression and rewards stay intact. Tutorial locks and terminal states are excluded. This recovery does not substitute for race prevention: ordinary regression runs assert that it never fires.

## 3. Pending selection and PLAY

Taps commit immediately, with no wait for the 260 ms visual slide. PLAY resolves a pending native scroll from its current centre, then cancels menu navigation before checking mode/shape eligibility. Only a still-held unresolved pointer gesture defers PLAY. Locked shapes still need one rewarded trial per run; all-shapes ownership and Remove Ads exceptions are unchanged.

## 4. Freeze regression results

The exact owner sequence passes ten consecutive starts. Tests verify committed run shape, base/moving geometry, continuing movement, live countdown, real placement input and absence of fallback recovery or late tower replacement. Coverage also includes Circle → Square, Square → Circle, every unlocked shape, rapid taps, several animation frames, cloned items, Reduced Motion, pending touch scrolling, mouse drag interruption, mode changes, trials, miss/results/replay/menu and selection persistence.

## 5. Additional confirmed P1 bugs — must fix now

**Interstitial rejection blocked replay for 120 seconds.** `showInterstitial()` rejection was swallowed outside `waitFor()`, leaving its dismissal watchdog as the only escape. Deterministic iOS/Android facade tests failed before the fix. The show call now uses `waitFor()`'s existing failure path, releasing replay after its normal 250 ms dismissal cushion. Reward, frequency and privacy rules are unchanged.

**Past-Daily reward could overwrite the wrong date and start after calendar dismissal.** `playDay()` read mutable `calSel` again after awaiting an ad. A controlled rewarded response proved that selecting another date and closing the calendar saved the original record under the new date. The requested date is now captured before awaiting. The earned unlock is saved only to that date; a changed selection or closed calendar suppresses the obsolete launch.

Other inspected paths: all three mode lifecycles; placement/game-over/Continue; tutorial locks, recovery and Skip; mode wrap navigation; consent boundaries and failed/dismissed rewards; purchase/restore entitlement refresh; Daily completion/streak storage; persisted mode/shape/best scores. No broader refactoring was needed.

## 6. Unresolved risks by severity

- **P0/P1:** no additional confirmed unresolved issue from this bounded code/browser audit.
- **Release gate:** native device QA remains pending owner approval. Browser/native-facade mocks cannot verify real UMP/ATT/store sheets, native scrolling momentum or OS background/resume behavior.
- **P2 / should fix later:** no separate confirmed finding requiring a change in this audit.

## 7. Verification and stopping criteria

- Web build uses test ads (`npm run build`; never `ADS_TEST=false`).
- Final results: **11/11** deterministic lifecycle browser tests, **68/68** existing onboarding/browser tests, and **28/28** ad/consent unit tests (**107 passed**, zero failed). The exact freeze is repeated ten times within the lifecycle suite.
- All inline JavaScript in source and built HTML parses; changed test/build scripts pass `node --check`; `git diff --check` passes. The repository has no configured lint command.
- No uncaught browser errors or promise rejections in the regression suites.
- Stop after these checks pass. No repeated native builds, emulators, screenshot/accessibility sweeps, profiling or distribution.

Browser suites use the existing external Playwright installation, without dependency changes:

```sh
npm run build
PLAYWRIGHT_MODULE=/path/to/playwright node --test tests/selection-lifecycle.test.cjs
PLAYWRIGHT_MODULE=/path/to/playwright node --test tests/onboarding.test.cjs
node --test tests/ad-consent.test.cjs
```

## 8. Owner QA checkpoint — after implementation approval

- On iOS and Android, repeat Triangle → Circle → immediate PLAY in Time Attack; Circle → Square and Square → Circle in Endless. Place blocks immediately and after the slide deadline.
- Rapid-tap/swipe through shapes and wraparound, change modes, then PLAY; repeat with Reduced Motion. Check selected shape, mover, countdown, miss, replay and return to menu.
- Try a locked shape with rewarded success/dismissal/unavailable; test Continue and replay with test ads, including a failed interstitial. Confirm one reward per action and buyer exceptions.
- Select a past Daily date, change date/close during loading, and confirm only the requested date unlocks without an unexpected run. Finish/replay a Daily and check calendar/streaks after relaunch.
- Check first tutorial completion/Skip, UMP/ATT, buy/restore entitlements in sandbox, and background/resume during play and native dialogs.

Leave the PR unmerged until the owner approves. Native build/distribution and store submission remain separate approval gates.

## 9. Owner-reported Daily and background fixes — November 18, 2026

Two owner reports were reproduced before correction: a canvas/edge pointer-down started a menu run, and saving yesterday kept a two-day streak at two instead of three. Menu starts now require Play (or its keyboard equivalent); App state, visibility and focus suspend moving blocks/timers and cancel pending menu gestures. Saved dates count exactly once; completing today produces the expected 2 → 3 → 4 progression, while completing the saved challenge later adds no duplicate day. Rescue eligibility stays at exactly one missed date, a previous streak of at least two, and once per seven days. The saved marker remains after completion; on-time, late, played, saved and today states use the same day-state mapping in the week and month views.

The streak badge has its own row and static colour milestones at 3/7/14/30 days. Week buttons select a quick preview; future challenges cannot start, today's challenge remains free and past-day reward/buyer rules are preserved. Calendar X returns to the originating screen; the explicit Daily menu link always returns directly to Daily. Surfaces enter/exit with short animations and respect Reduced Motion. Native HTML dialogs use an explicit 160 ms close animation after CSS-only dialog exits failed across browser engines; input is disabled immediately and native privacy presentation waits for closure.

Validation: the 10 affected Daily/UI tests passed in both Chromium and WebKit, and all 11 existing selection/lifecycle regressions passed in Chromium (31 passing checks, no uncaught game errors). This is targeted local browser/WebKit QA, not a physical iOS or Android runtime certification. A 320 × 640 layout check kept the menu in view. Preview images are in `artifacts/daily-ui-2026-11-18/`. The web build uses test ads with Analytics disabled by default. Source/built JavaScript syntax and whitespace checks passed. No store upload, push, merge, reinstall, save-data reset or replacement of the installed iPhone QA app was performed for this UI checkpoint. The new device QA installation remains pending: the native project also contains separately prepared age-capability changes whose signing approval is outstanding, and Xcode currently requests license acceptance.

Subsequent owner-authorized device update on November 18: Xcode 27.2 license/signing were already resolved by the studio age-capability work. The combined current UI/age/Analytics development package built, passed deep/strict signing/profile checks and installed in place. Both save databases and all seven preference plists compared identical against a fresh backup. Real-device startup succeeded after unlock; fresh user_engagement reached DebugView. This completes installation/startup, not physical gesture/UI certification or Sandbox purchase/restore. Evidence is recorded in `artifacts/analytics/ios-device-sandbox/ui-update-20261118/`.

Owner visual refinement after installation: completed Saved dates now use the same green fill as On time, retaining a contrasting dashed border; saved-but-incomplete dates stay unfilled. The calendar now covers the help button, fixing the overlap visible in the owner's screenshot. The affected week/month style regression and web build passed. On the owner’s subsequent installation request, the updated development package built, passed deep/strict signature and packaged-CSS checks, installed in place and launched successfully. FinderInfo added to the workspace artifact copy was removed without changing security attributes; the original Xcode signature remained valid. Both save databases and all seven preference plists matched a fresh pre-install backup exactly; Documents stayed empty. JavaScript was verified unchanged from the preceding device/DebugView-tested package, so that unchanged QA was not repeated. No uninstall, data reset or store upload occurred. Evidence: `artifacts/analytics/ios-device-sandbox/calendar-colour-20261118/`.

Owner simplification on November 18: rescued dates now use the ordinary green streak-day fill/check with no Saved border or legend category, in both the week and month views. Stored rescue and challenge-completion records remain separate. The targeted Daily checks and web build passed; the updated iPhone package built and the original Xcode output passed deep/strict signature, existing age-enabled profile and packaged-change checks. Installation is pending iPhone reconnection, so the currently installed version and saved data have not been changed. Use the original verified Xcode output for installation because the workspace artifact copy acquires FinderInfo metadata. Evidence: `artifacts/analytics/ios-device-sandbox/simple-saved-20261118/build-status.json`.
