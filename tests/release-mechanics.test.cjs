// Store-build rules for the special blocks, Time Attack and results.
// npm run build, then PLAYWRIGHT_MODULE=/path/to/playwright node --test tests/release-mechanics.test.cjs
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
let browser;
const errors = [];
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.QA_BROWSER_EXECUTABLE,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); assert.deepEqual(errors, [], 'no uncaught game errors'); });

async function fixture(seed = {}, viewport = { width: 393, height: 852 }) {
  const context = await browser.newContext({ viewport, timezoneId: 'Asia/Jerusalem' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: '2026-11-30T09:00:00Z' });
  await page.addInitScript((s) => {
    if (localStorage.getItem('_qa_seed')) return;
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('_qa_seed', '1');
  }, { ss_tut_done: 1, ss_games: 6, ts_muted: 1, ss_haptics: 0, ss_noads: 1, ss_intro_daily: 1, ss_modes_unlocked: ['time', 'daily'], ...seed });
  await page.goto(pathToFileURL(resolve('www/index.html')).href + '#shots');
  await page.waitForFunction(() => window.__ts && !document.querySelector('.hud').inert);
  await page.clock.runFor(600);
  return { page, context };
}
const start = (page, mode, shape = 'square') => page.evaluate(([m, s]) => __ts.start(m, s), [mode, shape]);
const drop = (page, off = 0) => page.evaluate((o) => { __ts.setOff(o); __ts.place(); }, off);
const run = (page, ms) => page.clock.runFor(ms);
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
async function timeUp(page) { await page.evaluate(() => __ts.timeLeft(0.01)); await run(page, 800); }

test('Time Attack starts at 30s; only a Perfect on a Time Block adds 3s, with a cue before it lands', async () => {
  // No unlock or record milestone, so every drop shows its own popup.
  const { page, context } = await fixture({ ss_unlocked: ['square', 'circle'], ss_best_time30_square: 999 });
  await start(page, 'time');
  assert.equal(await page.evaluate(() => __ts.remainingTime), 30);
  let blocks = 0, plain = 0, explained = 0;
  for (let i = 0; i < 30; i++) {
    const [bonus, before, cue] = await page.evaluate(() => [__ts.moving.timeBonus, __ts.remainingTime,
      document.getElementById('cue').classList.contains('show') ? document.getElementById('cue').dataset.kind : null]);
    assert.equal(cue, bonus && explained < 3 ? 'time' : null, 'the first three Time Blocks explain themselves');
    if (cue) explained++;
    await drop(page, 0);
    const gained = (await page.evaluate(() => __ts.remainingTime)) - before;
    assert.ok(Math.abs(gained - bonus) < 0.5, // the live clock keeps ticking between calls
      `floor ${i + 1}: gained ${gained}, block ${bonus}`);
    if (bonus) { blocks++; assert.equal(bonus, 3); assert.equal(await page.locator('#popup small').textContent(), '+3 seconds'); } else plain++;
  }
  assert.ok(blocks >= 4 && plain > blocks);
  // A missed Time Block pays nothing.
  while (!(await page.evaluate(() => __ts.moving.timeBonus))) await drop(page, 0);
  const before = await page.evaluate(() => __ts.remainingTime);
  await drop(page, 0.4);
  assert.ok((await page.evaluate(() => __ts.remainingTime)) <= before);
  await context.close();
});

test('Time Attack always ends: even a never-missing player runs out of time', async () => {
  const { page, context } = await fixture({ ss_noads: 1 });
  const runs = await page.evaluate(() => {
    const out = [];
    for (let n = 0; n < 12; n++) {
      __ts.start('time', 'square');
      let floors = 0;
      // Tap the instant the block enters the Perfect window: the fastest possible play.
      while (__ts.state === 'playing' && floors < 1500) {
        const left = __ts.remainingTime - (7 - 0.133) / __ts.speed;
        if (left <= 0) break;
        __ts.timeLeft(left); __ts.setOff(0); __ts.place(); floors++;
      }
      out.push(floors);
    }
    return out;
  });
  assert.ok(runs.every((floors) => floors > 40 && floors < 700), 'floors per perfect run: ' + runs.join(', '));
  await context.close();
});

test('a time-up Continue gives 10s once, with rarer Time Blocks and a single late rescue', async () => {
  const { page, context } = await fixture();
  await start(page, 'time');
  for (let i = 0; i < 14; i++) await drop(page, 0);
  await timeUp(page);
  assert.equal(await page.locator('#offer').isVisible(), true);
  assert.match(await page.locator('#offerYes').textContent(), /^\+10 seconds/);
  await page.locator('#offerYes').dispatchEvent('click');
  await run(page, 100);
  const first = await page.evaluate(() => ({ state: __ts.state, left: __ts.remainingTime, bonus: __ts.moving.timeBonus, lvl: __ts.moving.lvl, plan: __ts.timeLab }));
  assert.equal(first.state, 'playing');
  assert.ok(first.left > 9.5 && first.left <= 10);
  assert.equal(first.bonus, 0, 'no instant Time Block after a Continue');
  assert.equal(first.plan.continued, true);
  assert.ok(first.plan.nextTimeFloor - first.lvl >= 6 && first.plan.nextTimeFloor - first.lvl <= 9);
  const offered = await page.evaluate(() => {
    const scheduled = [], rescue = [];
    for (let i = 0; i < 60; i++) {
      __ts.timeLeft(20);
      const m = __ts.moving; if (m.timeBonus) scheduled.push(m.lvl);
      __ts.setOff(0); __ts.place();
    }
    // Keep the clock low and miss every special block: only one rescue may appear.
    for (let i = 0; i < 40; i++) {
      __ts.timeLeft(2);
      if (__ts.moving.timeBonus && __ts.timeLab.pending.assisted) rescue.push(__ts.moving.lvl);
      __ts.setOff(__ts.moving.timeBonus ? 0.2 : 0); __ts.place();
    }
    return { scheduled, rescue };
  });
  const gaps = offered.scheduled.slice(1).map((f, i) => f - offered.scheduled[i]);
  assert.ok(gaps.length >= 4 && gaps.every((g) => g >= 7 && g <= 10), 'gaps after Continue: ' + gaps.join(', '));
  assert.ok(offered.rescue.length <= 1, 'rescues after Continue: ' + offered.rescue.join(', '));
  await timeUp(page);
  assert.equal(await page.locator('#offer').isVisible(), false, 'one Continue per run');
  assert.equal(await page.locator('#over').isVisible(), true);
  await context.close();
});

test('30-second records start fresh; shapes earned with 60-second records stay unlocked', async () => {
  const { page, context } = await fixture({ ss_best_time_square: 80, ss_best_time_circle: 22 });
  assert.equal(await stored(page, 'ss_time30_migrated'), 1);
  assert.deepEqual((await stored(page, 'ss_unlocked')).sort(), ['circle', 'square', 'triangle']);
  await page.evaluate(() => __ts.menu('time', 'square'));
  assert.equal(await page.locator('[data-page="time"] [data-best]').textContent(), '0');
  assert.equal(await page.locator('[data-page="time"] [data-best-label]').textContent(), 'Best in 30 seconds');
  await start(page, 'time');
  for (let i = 0; i < 6; i++) await drop(page, 0);
  await drop(page, 9); await run(page, 800);
  assert.equal(await stored(page, 'ss_best_time30_square'), 6);
  assert.equal(await stored(page, 'ss_best_time_square'), 80, 'the 60-second record is left as it was');
  await context.close();
});

test('new Time Attack targets unlock the next shape', async () => {
  const { page, context } = await fixture({ ss_unlocked: ['square', 'circle', 'triangle'] });
  await start(page, 'time', 'triangle');
  for (let i = 0; i < 23; i++) await drop(page, 0);
  assert.ok(!(await stored(page, 'ss_unlocked')).includes('pentagon'));
  await drop(page, 0);
  assert.ok((await stored(page, 'ss_unlocked')).includes('pentagon'));
  await context.close();
});

test('Endless offers a Restore block on a narrow tower; a Perfect widens it and says so', async () => {
  const { page, context } = await fixture();
  await start(page, 'endless');
  await drop(page, 1.2); await drop(page, 1.1);
  for (let i = 0; i < 12 && (await page.evaluate(() => __ts.moving.labKind)) !== 'repair'; i++) await drop(page, i % 2 ? 0.05 : 0.2);
  assert.equal(await page.evaluate(() => __ts.moving.labKind), 'repair');
  assert.equal(await page.locator('#cue b').textContent(), 'Wider tower');
  const area = await page.evaluate(() => __ts.topArea);
  await drop(page, 0);
  assert.ok((await page.evaluate(() => __ts.topArea)) > area);
  assert.equal(await page.locator('#popup small').textContent(), 'Restored!');
  await context.close();
});

test('Daily bombs return every fourth floor; a Perfect defuses and an imperfect hit removes two floors without widening', async () => {
  const { page, context } = await fixture();
  await start(page, 'daily');
  await drop(page); await drop(page);
  assert.equal(await page.evaluate(() => __ts.moving.labKind), 'bomb');
  assert.equal(await page.locator('#cue span').textContent(), 'Perfect or lose 2 floors');
  await drop(page, 0);
  assert.equal(await page.locator('#popup small').textContent(), 'Defused!');
  assert.equal(await page.evaluate(() => __ts.perfects), 3);
  await drop(page, 0.5); await drop(page, 0.4); await drop(page, 0.3); // a narrower tower
  assert.deepEqual(await page.evaluate(() => [__ts.moving.lvl, __ts.moving.labKind]), [7, 'bomb']);
  const narrow = await page.evaluate(() => __ts.topArea);
  await drop(page, 0.5);
  assert.deepEqual(await page.evaluate(() => [__ts.score, __ts.state, __ts.moving.lvl]), [4, 'playing', 5]);
  assert.ok(Math.abs((await page.evaluate(() => __ts.topArea)) - narrow) < 1e-6, 'the blast does not widen the tower');
  assert.equal(await page.locator('#popup').evaluate((e) => e.textContent), 'Boom!-2 floors');
  const kinds = [];
  while ((await page.evaluate(() => __ts.moving.lvl)) < 11) { kinds.push(await page.evaluate(() => __ts.moving.labKind)); await drop(page, 0.01); if (await page.evaluate(() => __ts.state !== 'playing')) break; }
  assert.ok(kinds.every((k) => k === null), 'a used bomb floor does not re-arm');
  await context.close();
});

test('a Daily bomb that misses the tower ends the run', async () => {
  const { page, context } = await fixture();
  await start(page, 'daily');
  await drop(page); await drop(page);
  assert.equal(await page.evaluate(() => __ts.moving.labKind), 'bomb');
  await drop(page, 9); await run(page, 800);
  assert.deepEqual(await page.evaluate(() => [__ts.state, __ts.blockLab.explosions, __ts.score]), ['over', 0, 2]);
  assert.equal(await page.locator('#over').isVisible(), true);
  assert.equal(await page.locator('#cue').evaluate((e) => e.classList.contains('show')), false);
  assert.equal(await page.locator('#dailyPips i.on').count(), 2);
  await context.close();
});

test('a block explains itself three times per kind, remembered across launches', async () => {
  const { page, context } = await fixture();
  const seen = [];
  for (let n = 0; n < 5; n++) {
    await start(page, 'daily'); await drop(page); await drop(page);
    seen.push(await page.evaluate(() => document.getElementById('cue').classList.contains('show')));
  }
  assert.deepEqual(seen, [true, true, true, false, false]);
  await page.reload(); await page.waitForFunction(() => window.__ts && !document.querySelector('.hud').inert);
  await start(page, 'daily'); await drop(page); await drop(page);
  assert.equal(await page.evaluate(() => document.getElementById('cue').classList.contains('show')), false);
  await start(page, 'time');
  while (!(await page.evaluate(() => __ts.moving.timeBonus))) await drop(page);
  assert.equal(await page.locator('#cue').evaluate((e) => e.classList.contains('show')), true, 'other kinds still introduce themselves');
  await context.close();
});

test('the tutorial has no special blocks; the run it hands over does', async () => {
  const { page, context } = await fixture({ ss_tut_done: 0, ss_games: 0 });
  await page.evaluate(() => __ts.tutorial(false));
  assert.equal(await page.evaluate(() => __ts.blockLab), null);
  await drop(page, 0.8); await drop(page); await drop(page); await drop(page);
  await run(page, 1500);
  assert.equal(await page.evaluate(() => __ts.tutorialPhase), null);
  assert.equal(await page.evaluate(() => __ts.blockLab?.mode), 'endless');
  await context.close();
});

test('a Continue keeps the engraved marks on the layers it rebuilds', async () => {
  const { page, context } = await fixture();
  await start(page, 'endless');
  await drop(page, 1.2); await drop(page, 1.1);
  for (let i = 0; i < 12 && (await page.evaluate(() => __ts.moving.labKind)) !== 'repair'; i++) await drop(page, i % 2 ? 0.05 : 0.2);
  await drop(page, 0.5); // a missed Restore block is sliced onto a thin tower
  for (let i = 0; i < 8; i++) await drop(page, i % 2 ? 0.02 : 0.2);
  await drop(page, 9); await run(page, 800);
  const marked = () => page.evaluate(() => __ts.marks);
  const before = await marked();
  assert.ok(before.length >= 1);
  await page.locator('#offerYes').dispatchEvent('click'); await run(page, 600);
  assert.equal(await page.evaluate(() => __ts.state), 'playing');
  assert.deepEqual(await marked(), before);
  await context.close();
});

test('results: one score, a record replaces the Best line, and only relevant extras', async () => {
  const { page, context } = await fixture({ ss_best_time30_square: 3, ss_best_endless_square: 40 });
  await start(page, 'time');
  for (let i = 0; i < 12; i++) await drop(page, 0);
  await timeUp(page); await page.locator('#offerNo').dispatchEvent('click'); await run(page, 400);
  assert.equal(await page.locator('#overTitle').textContent(), "Time's up");
  assert.equal(await page.locator('#newBest').isVisible(), true);
  assert.equal(await page.locator('#bestLine, .best-line').isVisible(), false);
  assert.match(await page.locator('#timeEarned').textContent(), /^\+\d+ seconds earned$/);
  assert.equal(await page.locator('#timeLabResult').isVisible(), false);
  await start(page, 'endless');
  for (let i = 0; i < 4; i++) await drop(page, 0);
  await drop(page, 9); await run(page, 800);
  assert.equal(await page.locator('#overTitle').textContent(), 'Endless');
  assert.equal(await page.locator('.best-line').isVisible(), true);
  assert.equal(await page.locator('#newBest').isVisible(), false);
  assert.equal(await page.locator('#timeEarned').isVisible(), false);
  await context.close();
});

test('special blocks and Perfect flashes prepare no graphics during play, in any run', async () => {
  const { page, context } = await fixture({});
  // A GPU program link or canvas readback in mid-run freezes the moving block on a phone.
  await page.evaluate(() => {
    window.__heavy = [];
    for (const [C, name] of [[WebGLRenderingContext, 'linkProgram'], [WebGL2RenderingContext, 'linkProgram'], [CanvasRenderingContext2D, 'getImageData']]) {
      const original = C.prototype[name];
      C.prototype[name] = function (...args) { window.__heavy.push(name); return original.apply(this, args); };
    }
  });
  for (const mode of ['endless', 'time', 'daily', 'endless', 'time', 'daily']) {
    await start(page, mode); await run(page, 300);
    let special = 0;
    for (let i = 0; i < 30 && !special; i++) {
      await drop(page, mode === 'endless' && (await page.evaluate(() => __ts.topArea > 5.6)) ? 0.4 : 0);
      await run(page, 120);
      special = await page.evaluate(() => __ts.moving && (__ts.moving.timeBonus || __ts.moving.labKind) ? 1 : 0);
    }
    assert.equal(special, 1, mode + ': reached a special block');
    await run(page, 400);
    await drop(page, 0); await run(page, 700); // land it and let its flash fade
    assert.deepEqual(await page.evaluate(() => window.__heavy), [], mode + ': no graphics prepared mid-run');
  }
  await context.close();
});

test('no middle dot in any menu, calendar or results text', async () => {
  const { page, context } = await fixture({ ss_noads: 0 });
  const seen = [];
  const read = async () => seen.push(await page.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ')));
  for (const [m, s] of [['endless', 'star'], ['time', 'square'], ['daily', 'square']]) { await page.evaluate(([m, s]) => __ts.menu(m, s), [m, s]); await run(page, 500); await read(); }
  await page.locator('#calBtn').dispatchEvent('click'); await run(page, 300); await read();
  await page.locator('#calClose').dispatchEvent('click');
  await start(page, 'daily'); await drop(page, 9); await run(page, 800); await read();
  assert.ok(!seen.join(' ').includes('·'), 'found a middle dot');
  await context.close();
});

for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 640 }]) {
  test(`small phone ${viewport.width}x${viewport.height}: results and cue fit on screen`, async () => {
    const { page, context } = await fixture({}, viewport);
    await start(page, 'time');
    while (!(await page.evaluate(() => __ts.moving.timeBonus))) await drop(page, 0);
    await run(page, 400);
    const fits = async (selector) => { const b = await page.locator(selector).boundingBox(); assert.ok(b && b.x >= 0 && b.y >= 0 && b.x + b.width <= viewport.width && b.y + b.height <= viewport.height, selector + ' ' + JSON.stringify(b)); };
    await fits('#cue');
    for (let i = 0; i < 12; i++) await drop(page, 0);
    await timeUp(page); await page.locator('#offerNo').dispatchEvent('click'); await page.locator('#offer').waitFor({ state: 'hidden' });
    await page.locator('#over .card').evaluate((e) => e.getAnimations().forEach((a) => a.finish()));
    await fits('#over .card');
    await context.close();
  });
}
