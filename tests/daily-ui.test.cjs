// Local web milestone QA; no native builds, store connections or real ads.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
let browser;
const errors = [];
before(async () => {
  browser = await (process.env.QA_ENGINE === 'webkit' ? webkit : chromium).launch({
    executablePath: process.env.QA_BROWSER_EXECUTABLE,
    args: process.env.QA_ENGINE === 'webkit' ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });
});
after(async () => { await browser?.close(); assert.deepEqual(errors, [], 'no uncaught game errors'); });
const today = '2026-11-18', yesterday = '2026-11-17';
const completed = { done: true, onTime: true, played: true };
async function fixture(seed = {}, options = {}) {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Jerusalem', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: '2026-11-18T10:00:00Z' });
  await page.addInitScript(seed => {
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
  }, { ss_tut_done: 1, ss_games: 6, ss_allshapes: 1, ss_noads: 1,
    ss_modes_unlocked: ['time', 'daily'], ss_intro_daily: 1, ts_muted: 1, ss_haptics: 0,
    ss_days: { '2026-11-15': completed, '2026-11-16': completed }, ...seed });
  await page.goto(pathToFileURL(resolve('www/index.html')).href + '#shots');
  await page.waitForFunction(() => window.__ts && !document.querySelector('.hud').inert);
  await page.clock.pauseAt('2026-11-18T10:01:00Z');
  await page.evaluate(() => __ts.menu('daily', 'square'));
  await page.clock.runFor(400);
  return { page, context };
}
async function finishDaily(page, date) {
  await page.evaluate(date => {
    __ts.playDate(date);
    for (let n = 0; n < 50 && __ts.state === 'playing'; n++) { __ts.setOff(0); __ts.place(); }
  }, date);
  await page.clock.runFor(2100);
}

test('background/system swipe cannot start any menu mode; explicit Play still works', async () => {
  const { page, context } = await fixture();
  for (const mode of ['endless', 'time', 'daily']) {
    await page.evaluate(mode => __ts.menu(mode, 'square'), mode);
    await page.locator('#c').dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 190, clientY: 850 });
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.clock.runFor(600);
    assert.equal(await page.evaluate(() => __ts.state), 'menu', 'system gesture leaves the menu intact');
    await page.locator(`[data-page="${mode}"] [data-play]`).dispatchEvent('click');
    assert.equal(await page.evaluate(() => __ts.state), 'menu', 'inactive app ignores Play');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.locator(`[data-page="${mode}"] [data-play]`).dispatchEvent('click');
    assert.equal(await page.evaluate(() => __ts.state), 'playing');
  }
  await context.close();
});

test('saving yesterday adds one streak day, today adds another, and a late replay never double-counts', async () => {
  const { page, context } = await fixture();
  await page.locator('#menu [data-save-streak]').dispatchEvent('click');
  await page.clock.runFor(0);
  assert.equal(await page.locator('#dailyStreak').textContent(), 'Streak 3');
  await page.locator('#calBtn').dispatchEvent('click');
  assert.equal(await page.locator('#calStreak').textContent(), '3');
  assert.equal(await page.locator('#calDone').textContent(), '2', 'saved does not claim a completed challenge');
  const saved = page.locator(`#calGrid [data-day="${yesterday}"]`);
  assert.match(await saved.getAttribute('class'), /done/, 'rescued date is visually credited');
  assert.doesNotMatch(await saved.getAttribute('class'), /saved|late/);
  assert.deepEqual(await page.evaluate(() => {
    const r = JSON.parse(localStorage.ss_days)['2026-11-17'];
    return [r.saved, r.done, r.onTime];
  }), [true, false, false], 'visual credit does not fabricate a completed challenge');
  assert.equal(await page.locator('[data-week-day="2026-11-17"] i').textContent(), '✓');
  await page.locator('#calClose').dispatchEvent('click');
  await finishDaily(page, today);
  await page.locator('#menuBtn').dispatchEvent('click');
  assert.equal(await page.locator('#dailyStreak').textContent(), 'Streak 4');
  await finishDaily(page, yesterday);
  await page.locator('#menuBtn').dispatchEvent('click');
  assert.equal(await page.locator('#dailyStreak').textContent(), 'Streak 4');
  await page.locator('#calBtn').dispatchEvent('click');
  assert.match(await saved.getAttribute('class'), /done/);
  assert.doesNotMatch(await saved.getAttribute('class'), /saved|late/, 'late play does not break the rescued day’s continuous appearance');
  assert.equal(await page.locator('#calDone').textContent(), '4');
  await context.close();
});

test('streak rescue allows exactly one missed date, requires two earlier days and respects the seven-day limit', async () => {
  for (const [seed, eligible] of [
    [{}, true],
    [{ ss_days: { '2026-11-14': completed, '2026-11-15': completed } }, false],
    [{ ss_days: { '2026-11-16': completed } }, false],
    [{ ss_streak_save: '2026-11-12' }, false],
    [{ ss_streak_save: '2026-11-11' }, true],
    [{ ss_days: { '2026-11-15': completed, '2026-11-16': completed, [yesterday]: { saved: true } } }, false]
  ]) {
    const { page, context } = await fixture(seed);
    assert.equal(await page.locator('#menu [data-save-streak]').isVisible(), eligible);
    await context.close();
  }
});

test('cancelled rescue grants nothing; a delayed reward cannot rescue a different date after midnight', async () => {
  const { page, context } = await fixture({ ss_noads: 0 });
  await page.evaluate(() => { Ads.showRewarded = async () => false; });
  await page.locator('#menu [data-save-streak]').dispatchEvent('click');
  await page.clock.runFor(0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.ss_days)['2026-11-17']), undefined);
  await page.evaluate(() => { Ads.showRewarded = () => new Promise(resolve => window.__reward = resolve); });
  await page.locator('#menu [data-save-streak]').dispatchEvent('click');
  await page.clock.setSystemTime('2026-11-19T10:00:00Z');
  await page.evaluate(() => __reward(true));
  assert.equal(await page.evaluate(() => !!JSON.parse(localStorage.ss_days)['2026-11-18']?.saved), false);
  await context.close();
});

test('week quick view and monthly calendar share every date marker, including saved and late completions', async () => {
  const seed = { ss_days: {
    '2026-11-15': completed, '2026-11-16': { played: true },
    [yesterday]: { saved: true, done: true, played: true, onTime: false },
    [today]: { played: true }
  } };
  const { page, context } = await fixture(seed);
  await page.locator('#calBtn').dispatchEvent('click');
  for (const key of ['2026-11-15', '2026-11-16', yesterday, today]) {
    const week = await page.locator(`[data-week-day="${key}"]`).getAttribute('class');
    const month = await page.locator(`#calGrid [data-day="${key}"]`).getAttribute('class');
    for (const cls of ['done', 'played', 'saved', 'late', 'today'])
      assert.equal(week.split(' ').includes(cls), month.split(' ').includes(cls), `${key} ${cls}`);
  }
  const styles = await page.evaluate(() => {
    const onTime = getComputedStyle(document.querySelector('#calGrid [data-day="2026-11-15"]'));
    const saved = getComputedStyle(document.querySelector('#calGrid [data-day="2026-11-17"]'));
    const weekSaved = getComputedStyle(document.querySelector('[data-week-day="2026-11-17"] i'));
    return { onTime: onTime.backgroundColor, saved: saved.backgroundColor, savedBorder: saved.borderTopStyle,
      weekSaved: weekSaved.backgroundColor, weekBorder: weekSaved.borderTopStyle,
      calendarLayer: Number(getComputedStyle(document.getElementById('calendar')).zIndex),
      helpLayer: Number(getComputedStyle(document.getElementById('corner')).zIndex) };
  });
  assert.equal(styles.saved, styles.onTime, 'completed saved date uses the same green as on-time completion');
  assert.equal(styles.savedBorder, 'solid', 'rescued date has an ordinary solid border');
  assert.equal(styles.weekSaved, styles.saved);
  assert.equal(styles.weekBorder, 'solid');
  assert.doesNotMatch(await page.locator('.cal-legend.week-legend').textContent(), /Saved/);
  assert.doesNotMatch(await page.locator('#calendar .cal-legend').textContent(), /Saved/);
  assert.ok(styles.calendarLayer > styles.helpLayer, 'calendar covers the help button instead of overlapping its title');
  await context.close();
});

test('week dates select a quick preview; future days cannot start, past days keep their reward requirement', async () => {
  const { page, context } = await fixture({ ss_noads: 0 });
  await page.locator(`[data-week-day="${yesterday}"]`).dispatchEvent('click');
  assert.equal(await page.locator('#calendar').getAttribute('hidden'), '');
  assert.match(await page.locator('#dailyKicker').textContent(), /Past/);
  assert.match(await page.locator('[data-page="daily"] [data-play]').textContent(), /Unlock/);
  await page.evaluate(() => { window.__rewards = 0; Ads.showRewarded = async () => { __rewards++; return false; }; });
  await page.locator('[data-page="daily"] [data-play]').dispatchEvent('click');
  assert.equal(await page.evaluate(() => __rewards), 1);
  assert.equal(await page.evaluate(() => __ts.state), 'menu');
  await page.locator('[data-week-day="2026-11-19"]').dispatchEvent('click');
  assert.equal(await page.locator('[data-page="daily"] [data-play]').isDisabled(), true);
  assert.match(await page.locator('#dailyKicker').textContent(), /Upcoming/);
  await page.locator('[data-page="daily"] [data-play]').dispatchEvent('click');
  assert.equal(await page.evaluate(() => __ts.state), 'menu');
  await page.locator(`[data-week-day="${today}"]`).dispatchEvent('click');
  assert.equal(await page.locator('[data-page="daily"] [data-play]').isDisabled(), false);
  await page.locator('[data-page="daily"] [data-play]').dispatchEvent('click');
  assert.equal(await page.evaluate(() => __ts.state), 'playing', 'today stays free');
  await context.close();
});

test('inactive Time Attack freezes both block and timer, resumes without a jump, and hidden input cannot place', async () => {
  const { page, context } = await fixture();
  await page.evaluate(() => __ts.start('time', 'square'));
  await page.clock.runFor(100);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const before = await page.evaluate(() => [__ts.moving.off, __ts.remainingTime, __ts.score]);
  await page.locator('#c').dispatchEvent('pointerdown');
  await page.clock.runFor(5000);
  assert.deepEqual(await page.evaluate(() => [__ts.moving.off, __ts.remainingTime, __ts.score]), before);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.clock.runFor(100);
  const after = await page.evaluate(() => [__ts.moving.off, __ts.remainingTime]);
  assert.notEqual(after[0], before[0]);
  assert.ok(after[1] < before[1] && after[1] > before[1] - .2);
  await context.close();
});

test('calendar X returns to its origin; Daily menu is always a direct route and returning surfaces animate', async () => {
  const { page, context } = await fixture();
  await page.locator('#calBtn').dispatchEvent('click');
  assert.equal(await page.locator('#calendar .cal-card').evaluate(el => getComputedStyle(el).animationName), 'surfaceIn');
  await page.locator('#calClose').dispatchEvent('click');
  assert.equal(await page.evaluate(() => __ts.state), 'menu');
  assert.ok(await page.locator('#menu').evaluate(el => el.getAnimations().length > 0));
  await page.evaluate(() => { __ts.playDate('2026-11-18'); __ts.setOff(6.9); __ts.place(); });
  await page.clock.runFor(700);
  await page.locator('#overCalBtn').dispatchEvent('click');
  await page.locator('#calClose').dispatchEvent('click');
  assert.equal(await page.evaluate(() => __ts.state), 'over');
  assert.equal(await page.locator('#over').getAttribute('hidden'), null);
  await page.locator('#overCalBtn').dispatchEvent('click');
  await page.locator('#calDailyMenu').dispatchEvent('click');
  assert.deepEqual(await page.evaluate(() => [__ts.state, __ts.mode]), ['menu', 'daily']);
  assert.equal(await page.locator('#calendar').getAttribute('hidden'), '');
  await context.close();
});

test('streak tiers never overlap the shape preview at narrow and short phone sizes; reduced motion stays quiet', async () => {
  const { page, context } = await fixture({ ss_days: { [yesterday]: completed } });
  for (const viewport of [{ width: 320, height: 640 }, { width: 393, height: 852 }]) {
    await page.setViewportSize(viewport);
    await page.clock.runFor(400);
    const [badge, text] = await Promise.all([page.locator('#dailyStreak').boundingBox(), page.locator('#dailyShape').boundingBox()]);
    assert.ok(badge && text);
    assert.ok(badge.y + badge.height <= text.y || text.y + text.height <= badge.y, 'badge has its own layout row');
    assert.ok(badge.x >= 0 && badge.x + badge.width <= viewport.width);
  }
  const tiers = [];
  for (const count of [1, 3, 7, 14, 30]) {
    await page.evaluate(count => {
      const days = {};
      for (let n = 1; n <= count; n++) {
        const d = new Date(2026, 10, 18 - n, 12);
        const k = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
        days[k] = { onTime: true, done: true };
      }
      __ts.seedDays(days); __ts.menu('daily');
    }, count);
    tiers.push(await page.locator('#dailyStreak').evaluate(el => getComputedStyle(el).color));
  }
  assert.equal(new Set(tiers).size, 5);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100); await page.clock.runFor(100); // let the game receive the preference change
  await page.locator('#calBtn').dispatchEvent('click');
  assert.equal(await page.locator('#calendar .cal-card').evaluate(el => getComputedStyle(el).animationName), 'none');
  await page.locator('#calClose').dispatchEvent('click');
  assert.equal(await page.locator('#menu').evaluate(el => el.getAnimations().length), 0);
  await context.close();
});

test('window surfaces animate their exits while immediately disabling hidden input', async () => {
  const { page, context } = await fixture();
  for (const [open, close, selector] of [
    ['#calBtn', '#calClose', '#calendar']
  ]) {
    await page.locator(open).dispatchEvent('click');
    await page.clock.runFor(300);
    // CSS timelines use the browser compositor, not Playwright's mocked JS clock.
    await page.locator(selector).evaluate(el => {
      el.getAnimations({ subtree: true }).forEach(a => { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); });
      return getComputedStyle(el).opacity;
    });
    await page.locator(close).dispatchEvent('click');
    const style = await page.locator(selector).evaluate(el => {
      getComputedStyle(el).opacity;
      el.getAnimations().forEach(a => { a.pause(); a.currentTime = 64; });
      return { opacity: Number(getComputedStyle(el).opacity), display: getComputedStyle(el).display,
        hidden: el.inert || el.hidden || (el.tagName === 'DIALOG' && !el.open) };
    });
    assert.equal(style.hidden, true, 'logical input state closes immediately');
    assert.ok(style.opacity > 0 && style.opacity < 1, selector + ' fades through an intermediate opacity: ' + JSON.stringify(style));
    assert.notEqual(style.display, 'none', 'exit remains rendered until the transition finishes');
    await page.locator(selector).evaluate(el => el.getAnimations().forEach(a => a.finish()));
    assert.equal(await page.locator(selector).evaluate(el => getComputedStyle(el).display), 'none');
  }
  await context.close();
});
