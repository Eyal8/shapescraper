// TIME_ATTACK_LAB=true npm run build, then use the existing Playwright QA runtime.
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
after(async () => { await browser?.close(); assert.deepEqual(errors, []); });
async function fixture(seed = {}, viewport = { width: 393, height: 852 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: '2026-11-29T14:00:00Z' });
  await page.addInitScript(seed => Object.entries(seed).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), {
    ss_tut_done: 1, ts_muted: 1, ss_haptics: 0, ...seed
  });
  await page.goto(pathToFileURL(resolve('www/index.html')).href + '#shots');
  await page.waitForFunction(() => window.__ts && !document.querySelector('.hud').inert);
  await page.clock.pauseAt('2026-11-29T14:01:00Z');
  await page.evaluate(() => __ts.menu('time', 'square'));
  await page.clock.runFor(400);
  return { page, context };
}
async function drop(page, off = 0) { await page.evaluate(off => { __ts.setOff(off); __ts.place(); }, off); }
async function choose(page, seconds, bonus) {
  await page.locator(`[data-lab-time="${seconds}"]`).click();
  await page.locator(`[data-lab-bonus="${bonus}"]`).click();
}
async function startDeterministic(page, shape = 'square') {
  await page.evaluate(shape => { Math.random = () => 0; __ts.start('time', shape); }, shape);
}

test('default is 30s with +3s Time Blocks; all timers/bonuses persist and have separate records', async () => {
  const { page, context } = await fixture({ ss_time_lab_best_v2_30_3_square: 12 });
  assert.equal(await page.locator('[data-lab-time="30"]').getAttribute('aria-checked'), 'true');
  assert.equal(await page.locator('[data-lab-bonus="3"]').getAttribute('aria-checked'), 'true');
  assert.equal(await page.locator('[data-page="time"] [data-best]').textContent(), '12');
  for (const seconds of [10, 15, 20, 25, 30]) {
    await choose(page, seconds, '4');
    await page.locator('[data-page="time"] [data-play]').click();
    assert.deepEqual(await page.evaluate(() => [__ts.remainingTime, __ts.timeLab.seconds, __ts.timeLab.bonus]), [seconds, seconds, '4']);
    await page.evaluate(() => __ts.menu('time', 'square'));
  }
  await choose(page, 30, 'mixed');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.ss_time_lab_settings_v2)), { seconds: 30, bonus: 'mixed' });
  assert.equal(await page.locator('[data-page="time"] [data-best]').textContent(), '0');
  await page.reload(); await page.waitForFunction(() => window.__ts);
  assert.equal(await page.locator('[data-lab-bonus="mixed"]').getAttribute('aria-checked'), 'true');
  await context.close();
});

test('normal Perfects give no time; Time Block pays its configured amount only on Perfect', async () => {
  const { page, context } = await fixture();
  for (const bonus of ['2', '3', '4']) {
    await choose(page, 30, bonus); await startDeterministic(page);
    for (let n = 0; n < 3; n++) await drop(page);
    assert.equal(await page.evaluate(() => __ts.remainingTime), 30);
    assert.deepEqual(await page.evaluate(() => {
      const m = __ts.moving;
      return [m.timeBonus, m.mesh.userData.timeSurface.isMesh, m.mesh.children.some(c => c.isSprite), m.mesh.userData.timeSurface.position.y];
    }), [Number(bonus), true, false, 0.509]);
    await drop(page);
    assert.deepEqual(await page.evaluate(() => [__ts.remainingTime, __ts.timeLab.timeHits]), [30 + Number(bonus), 1]);
    for (let n = 0; n < 3; n++) await drop(page);
    await drop(page, 0.5);
    assert.deepEqual(await page.evaluate(() => [__ts.remainingTime, __ts.timeLab.timeMisses]), [30 + Number(bonus), 1]);
    await page.evaluate(() => __ts.menu('time', 'square'));
  }
  assert.equal(await page.locator('#timeLabHint').count(), 0);
  await context.close();
});

test('normal spacing varies from 4 to 7 floors; mixed rewards stay between 2 and 4 seconds', async () => {
  const { page, context } = await fixture();
  await choose(page, 30, 'mixed');
  const seen = await page.evaluate(() => {
    let seed = 7; Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    __ts.start('time', 'square');
    const blocks = [];
    for (let n = 0; n < 65; n++) {
      if (__ts.moving.timeBonus) blocks.push({ floor: __ts.moving.lvl, bonus: __ts.moving.timeBonus });
      __ts.setOff(0); __ts.place();
    }
    return blocks;
  });
  assert.ok(seen[0].floor >= 4 && seen[0].floor <= 7);
  const gaps = seen.slice(1).map((b, i) => b.floor - seen[i].floor);
  assert.ok(gaps.every(g => g >= 4 && g <= 7));
  assert.ok(new Set(gaps).size > 1);
  assert.ok(seen.every(b => b.bonus >= 2 && b.bonus <= 4));
  assert.ok(new Set(seen.map(b => b.bonus)).size > 1);
  await context.close();
});

test('low time can offer an immediate second chance, with a six-floor assistance cooldown and no three-special chain', async () => {
  const { page, context } = await fixture();
  await startDeterministic(page);
  for (let n = 0; n < 3; n++) await drop(page);
  await page.evaluate(() => __ts.timeLeft(3));
  await drop(page, 0.4);
  assert.deepEqual(await page.evaluate(() => [__ts.moving.lvl, __ts.moving.timeBonus, __ts.timeLab.assists]), [5, 3, 1]);
  await drop(page, 0.4);
  assert.equal(await page.evaluate(() => __ts.moving.timeBonus), 0, 'a third Time Block cannot follow immediately');
  for (let n = 0; n < 3; n++) await drop(page);
  assert.equal(await page.evaluate(() => __ts.moving.lvl), 9);
  assert.equal(await page.evaluate(() => __ts.timeLab.assists), 1, 'ordinary scheduled blocks do not consume an extra assist');
  await page.evaluate(() => __ts.start('time', 'square'));
  for (let n = 0; n < 3; n++) await drop(page);
  await page.evaluate(() => __ts.timeLeft(3)); await drop(page);
  assert.equal(await page.evaluate(() => __ts.moving.timeBonus), 0, 'earning time removes the low-time assist trigger');
  await context.close();
});

test('rescue offers are capped at two per run, including missed offers; scheduled blocks and replay still work', async () => {
  const { page, context } = await fixture();
  await startDeterministic(page);
  const evidence = await page.evaluate(() => {
    const rescues = [], scheduled = [], counts = [];
    for (let n = 0; n < 45; n++) {
      const run = __ts.timeLab, mover = __ts.moving;
      if (run.pending.assisted) rescues.push(mover.lvl);
      else if (mover.timeBonus) scheduled.push({ floor: mover.lvl, bonus: mover.timeBonus });
      counts.push(run.assists);
      // Keep the next spawn below the rescue threshold, even after a +3 Perfect.
      if (mover.lvl >= 4) __ts.timeLeft(.5);
      __ts.setOff(run.pending.assisted ? .4 : 0);
      __ts.place();
    }
    return { rescues, scheduled, counts, final: __ts.timeLab };
  });
  assert.deepEqual(evidence.rescues, [5, 11], 'only two rescue offers, six floors apart');
  assert.equal(evidence.final.assists, 2);
  assert.equal(evidence.final.timeMisses, 2, 'missed rescue blocks still consume their offer');
  assert.ok(evidence.counts.every(n => n <= 2), 'low time never replenishes the rescue budget');
  const regular = evidence.scheduled.filter(b => b.floor > 11);
  assert.ok(regular.length >= 7, 'scheduled Time Blocks continue after both rescues');
  assert.ok(regular.every(b => b.bonus === 3));
  assert.ok(regular.slice(1).every((b, i) => b.floor - regular[i].floor === 4), 'normal spacing remains intact after the cap');
  await page.evaluate(() => __ts.start('time', 'square'));
  assert.deepEqual(await page.evaluate(() => [__ts.remainingTime, __ts.timeLab.bonus, __ts.timeLab.assists]), [30, '3', 0]);
  for (let n = 0; n < 3; n++) await drop(page);
  await page.evaluate(() => __ts.timeLeft(.5)); await drop(page);
  const before = await page.evaluate(() => [__ts.moving.lvl, __ts.timeLab.assists, __ts.timeLab.pending.assisted]);
  assert.deepEqual(before, [5, 1, true], 'new run has a fresh rescue budget');
  await page.evaluate(() => __ts.loseMoving()); await page.clock.runFor(20);
  assert.deepEqual(await page.evaluate(() => [__ts.moving.lvl, __ts.timeLab.assists, __ts.timeLab.pending.assisted]), before,
    'recreating the same rescue block does not consume another offer');
  await context.close();
});

test('recovering a missing mover preserves its reward and does not reroll the next Time Block', async () => {
  const { page, context } = await fixture();
  await choose(page, 30, 'mixed'); await startDeterministic(page);
  for (let n = 0; n < 3; n++) await drop(page);
  const before = await page.evaluate(() => [__ts.moving.timeBonus, __ts.timeLab.nextTimeFloor, __ts.timeLab.assists]);
  await page.evaluate(() => { Math.random = () => 0.999; __ts.loseMoving(); });
  await page.clock.runFor(20);
  assert.deepEqual(await page.evaluate(() => [__ts.moving.timeBonus, __ts.timeLab.nextTimeFloor, __ts.timeLab.assists]), before);
  await context.close();
});

test('trial failures/results never change regular progress or open Continue/ads; replay keeps settings', async () => {
  const { page, context } = await fixture({ ss_games: 7, ss_best_time_square: 80, ss_best_endless_square: 25 });
  await page.evaluate(() => { window.__adCalls = 0; Ads.maybeInterstitial = async () => { __adCalls++; }; });
  await startDeterministic(page);
  for (let n = 0; n < 22; n++) await drop(page);
  assert.doesNotMatch(await page.locator('#bestTag').textContent(), /Lab/);
  await drop(page, 7); await page.clock.runFor(700);
  assert.equal(await page.locator('#offer').isVisible(), false);
  assert.match(await page.locator('#timeLabResult').textContent(), /Ended: missed tower/);
  assert.deepEqual(await page.evaluate(() => [JSON.parse(localStorage.ss_games), JSON.parse(localStorage.ss_best_time_square), localStorage.getItem('ss_unlocked')]), [7, 80, null]);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.ss_time_lab_runs_v2).at(-1).score), 22);
  await page.locator('#againBtn').click();
  assert.deepEqual(await page.evaluate(() => [__ts.state, __ts.remainingTime, __ts.timeLab.bonus, __adCalls]), ['playing', 30, '3', 0]);
  await context.close();
});

test('active duration and timer freeze in background; timeout is recorded without debug HUD labels', async () => {
  const { page, context } = await fixture();
  await choose(page, 10, '3'); await startDeterministic(page);
  await page.clock.runFor(1000); await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const frozen = await page.evaluate(() => [__ts.remainingTime, __ts.timeLab.elapsed]);
  await page.clock.runFor(5000);
  assert.deepEqual(await page.evaluate(() => [__ts.remainingTime, __ts.timeLab.elapsed]), frozen);
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.clock.runFor(11000);
  assert.match(await page.locator('#timeLabResult').textContent(), /Ended: time's up/);
  const r = await page.evaluate(() => JSON.parse(localStorage.ss_time_lab_runs_v2).at(-1));
  assert.equal(r.remaining, 0); assert.ok(Math.abs(r.elapsed - 10) < 0.01); assert.equal(r.earned, 0);
  await context.close();
});

test('all nine shapes retain Time Block behaviour; other Lab modes have no Time Blocks', async () => {
  const { page, context } = await fixture();
  for (const shape of ['square', 'circle', 'triangle', 'pentagon', 'hexagon', 'octagon', 'cross', 'heart', 'star']) {
    await startDeterministic(page, shape);
    for (let n = 0; n < 3; n++) await drop(page);
    assert.equal(await page.evaluate(() => !!__ts.moving.mesh.userData.timeSurface), true);
    await drop(page);
    assert.deepEqual(await page.evaluate(() => [__ts.remainingTime, __ts.score]), [33, 4]);
  }
  assert.equal(await page.evaluate(() => localStorage.getItem('ss_unlocked')), null);
  await page.evaluate(() => __ts.start('endless', 'square')); await drop(page);
  assert.deepEqual(await page.evaluate(() => [__ts.timeLab, __ts.remainingTime]), [null, 30]);
  await page.evaluate(() => __ts.start('daily', 'square')); await drop(page);
  assert.equal(await page.evaluate(() => __ts.timeLab), null);
  await context.close();
});

test('short-phone controls and keyboard bonus selection remain reachable', async () => {
  const { page, context } = await fixture({}, { width: 375, height: 667 });
  await choose(page, 30, '2'); await page.locator('[data-lab-bonus="2"]').press('ArrowRight');
  assert.equal(await page.locator('[data-lab-bonus="3"]').getAttribute('aria-checked'), 'true');
  await page.locator('[data-page="time"] [data-play]').click();
  assert.equal(await page.evaluate(() => __ts.remainingTime), 30);
  await context.close();
});


test('surface engraving stays centred, unclipped and naturally foreshortened on every shape and both axes', async () => {
  const { page, context } = await fixture();
  const evidence = [];
  for (const sliced of [false, true]) {
    for (const shape of ['square', 'circle', 'triangle', 'pentagon', 'hexagon', 'octagon', 'cross', 'heart', 'star']) {
      await startDeterministic(page, shape);
      for (let n = 0; n < 3; n++) await drop(page, sliced ? 0.18 : 0);
      for (const axis of ['z', 'x']) {
        const proof = await page.evaluate(() => {
          const m = __ts.moving, mark = m.mesh.userData.timeSurface, band = m.mesh.userData.timeBand;
          if (!mark) return { error: 'No Time Block', state: __ts.state, score: __ts.score };
          const position = mark.geometry.attributes.position, corners = [];
          for (let i = 0; i < position.count; i++) {
            const v = new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i)).applyQuaternion(mark.quaternion).add(mark.position);
            corners.push([v.x, v.z]);
          }
          // PlaneGeometry's vertex order is TL, TR, BL, BR.
          const rectangle = [[corners[0], corners[1], corners[3], corners[2], corners[0]]];
          const intersection = polygonClipping.intersection(m.local, rectangle);
          const ringArea = r => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
          const covered = intersection.reduce((a, p) => a + ringArea(p[0]) - p.slice(1).reduce((s, r) => s + ringArea(r), 0), 0);
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(mark.quaternion);
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(mark.quaternion);
          const camera = __ts.viewCamera;
          const origin = new THREE.Vector3().project(camera);
          const projectedRight = right.clone().project(camera).sub(origin);
          const projectedUp = up.clone().project(camera).sub(origin);
          // NDC axes have different scales on a portrait viewport; compare in pixels.
          for (const vector of [projectedRight, projectedUp]) {
            vector.x *= innerWidth; vector.y *= innerHeight; vector.z = 0;
          }
          return { projectedAngle: Math.abs(projectedRight.normalize().dot(projectedUp.normalize())),
            axis: m.axis, covered, expected: mark.geometry.parameters.width * mark.geometry.parameters.height,
            centre: [mark.position.x, mark.position.z], right: right.toArray(), up: up.toArray(),
            bodyEmissive: m.mesh.material.emissive.getHex(), bodyTexture: !!m.mesh.material.map,
            transparent: mark.material.transparent, band: !!band, mark: m.mesh.userData.timeMark,
            base: m.mesh.material.color.toArray(), ink: m.mesh.userData.timeInk.toArray(),
            engraving: !!mark.material.bumpMap && mark.material.bumpScale > 0,
            topStripes: !!m.mesh.userData.timeTopStripes, stripes: m.mesh.userData.timeStripes,
            inkHue: m.mesh.userData.timeInk.getHSL({}).h, baseHue: m.mesh.material.color.getHSL({}).h };
        });
        assert.equal(proof.error, undefined, `${shape} ${sliced} ${axis}: ${JSON.stringify(proof)}`);
        assert.equal(proof.axis, axis);
        assert.ok(Math.abs(proof.covered - proof.expected) < 1e-6, `${shape}: entire symbol plane fits inside its shape`);
        if (shape !== 'heart') assert.ok(Math.hypot(...proof.centre) < 1e-6, `${shape}: symbol uses the area centroid`);
        else {
          assert.ok(Math.abs(proof.centre[0] - proof.centre[1]) < 1e-6, 'heart mark stays on its symmetry axis');
          assert.ok(proof.centre[0] > 0 && proof.mark.radius > 0.1, 'heart mark sits below the cleft with readable clearance');
        }
        assert.equal(proof.mark.landscape, shape === 'heart');
        const close = (actual, expected) => actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-7));
        close(proof.right, shape === 'heart' ? [0, 0, -1] : [1, 0, 0]);
        close(proof.up, shape === 'heart' ? [-1, 0, 0] : [0, 0, -1]);
        assert.ok(Math.abs(proof.mark.width / proof.mark.height - 0.8) < 1e-7, 'physical glyph proportions are preserved without camera compensation');
        assert.ok(Math.abs(proof.projectedAngle - 0.5) < 1e-6, 'engraving receives the top face’s natural isometric skew');
        assert.ok(Math.max(...proof.ink) > 0 && Math.max(...proof.ink) < 0.3, 'engraving is dark without pure black');
        assert.ok(Math.abs(proof.inkHue - proof.baseHue) < 1e-6, 'engraving follows the block hue');
        assert.equal(proof.bodyEmissive, 0, 'ordinary matte block material is preserved');
        assert.equal(proof.bodyTexture, false, 'ordinary pastel material has no holographic map');
        assert.equal(proof.transparent, true); assert.equal(proof.band, false);
        assert.equal(proof.engraving, true); assert.equal(proof.topStripes, false);
        assert.equal(proof.stripes, undefined, 'no decorative stripes remain');
        evidence.push({ shape, sliced, ...proof });
        if (axis === 'z') { await page.evaluate(() => __ts.timeLeft(0.5)); await drop(page); }
      }
    }
  }
  assert.equal(evidence.length, 36);
  await context.close();
});


test('Endless restore needs a narrow tower, rewards one Perfect without a chain and respects its offer cooldown', async () => {
  const { page, context } = await fixture({ ss_best_endless_square: 70, ss_games: 8 });
  await page.evaluate(() => { Math.random = () => 0; __ts.start('endless', 'square'); });
  for (let n = 0; n < 7; n++) await drop(page);
  assert.equal(await page.evaluate(() => __ts.moving.labKind), null, 'full tower never receives a repair');
  await page.evaluate(() => __ts.start('endless', 'square'));
  for (let n = 0; n < 7; n++) await drop(page, .3);
  const before = await page.evaluate(() => ({ area: __ts.topArea, ready: __ts.blockLab.repairReadyAt, offer: __ts.moving.labKind }));
  assert.equal(before.offer, 'repair');
  assert.equal(before.ready, 20);
  await page.evaluate(() => __ts.loseMoving()); await page.clock.runFor(20);
  assert.deepEqual(await page.evaluate(() => [__ts.moving.labKind, __ts.blockLab.offers, __ts.blockLab.repairReadyAt]), ['repair', 1, 20]);
  await drop(page);
  assert.ok(Math.abs(await page.evaluate(() => __ts.topArea) - before.area - 3.2 * 3.2 * .25) < 1e-5);
  assert.equal(await page.evaluate(() => __ts.blockLab.restores), 1);
  assert.match(await page.locator('#popup').textContent(), /Restored/);
  await page.evaluate(() => __ts.start('endless', 'square'));
  for (let n = 0; n < 7; n++) await drop(page, .3);
  const damaged = await page.evaluate(() => __ts.topArea);
  await drop(page, .3);
  assert.ok(await page.evaluate(() => __ts.topArea) < damaged, 'non-Perfect restore still slices normally');
  assert.equal(await page.evaluate(() => __ts.blockLab.restores), 0);
  while (await page.evaluate(() => __ts.moving.lvl) < 20) {
    assert.equal(await page.evaluate(() => __ts.moving.labKind), null);
    await drop(page, .15);
  }
  assert.equal(await page.evaluate(() => __ts.moving.labKind), 'repair');
  await drop(page, 7); await page.clock.runFor(700);
  assert.equal(await page.locator('#offer').isVisible(), false);
  assert.deepEqual(await page.evaluate(() => [JSON.parse(localStorage.ss_games), JSON.parse(localStorage.ss_best_endless_square), localStorage.getItem('ss_unlocked')]), [8, 70, null]);
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.ss_blocks_lab_best_v1_square)) >= 19);
  await page.locator('#againBtn').click();
  assert.equal(await page.evaluate(() => __ts.blockLab.offers), 0);
  await context.close();
});

test('Daily bombs roll back two floors and their Perfect progress once per slot, keep the tower narrow and allow completion/replay', async () => {
  const normalDays = { '2026-11-29': { done: true, best: 99, onTime: true, shape: 'square' } };
  const { page, context } = await fixture({ ss_days: normalDays, ss_games: 8 });
  await page.evaluate(() => { Math.random = () => 0; __ts.playDate('2026-11-29'); });
  await drop(page); await drop(page, .2);
  const before = await page.evaluate(() => [__ts.moving.lvl, __ts.moving.labKind, __ts.topArea]);
  assert.deepEqual(before.slice(0, 2), [3, 'bomb']);
  await drop(page, .5);
  assert.deepEqual(await page.evaluate(() => [__ts.state, __ts.score, __ts.perfects, __ts.blockLab.explosions, __ts.blockLab.lostFloors]), ['playing', 0, 0, 1, 2]);
  assert.ok(Math.abs((await page.evaluate(() => __ts.topArea)) - before[2]) < 1e-6, 'the tower stays as narrow as it was');
  for (let n = 0; n < 6; n++) { if (n === 2) assert.equal(await page.evaluate(() => __ts.moving.labKind), null, 'spent floor3 bomb does not repeat'); await drop(page); }
  assert.deepEqual(await page.evaluate(() => [__ts.moving.lvl, __ts.moving.labKind]), [7, 'bomb']);
  await drop(page, .2);
  assert.deepEqual(await page.evaluate(() => [__ts.blockLab.explosions, __ts.blockLab.bombFloors, __ts.score]), [2, [3, 7], 4]);
  let steps = 0;
  while (await page.evaluate(() => __ts.state) === 'playing' && steps++ < 30) await drop(page);
  assert.equal(await page.evaluate(() => __ts.state), 'over'); await page.clock.runFor(2000);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.ss_days)), normalDays);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.ss_games)), 8);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.ss_blocks_lab_days_v1)['2026-11-29'].done), true);
  assert.equal(await page.locator('#againBtn').isVisible(), true);
  await page.locator('#againBtn').click(); await drop(page); await drop(page);
  assert.deepEqual(await page.evaluate(() => [__ts.moving.lvl, __ts.moving.labKind, __ts.blockLab.explosions]), [3, 'bomb', 0]);
  await drop(page);
  assert.equal(await page.evaluate(() => __ts.blockLab.explosions), 0, 'Perfect defuses the bomb');
  assert.match(await page.locator('#popup').textContent(), /Defused/);
  await context.close();
});


test('new Lab modes are reachable from their Play buttons, have no intro/ad gate and keep normal preferences intact', async () => {
  const { page, context } = await fixture({ ss_games: 7, ss_shape: 'square', ss_mode2: 'time', ss_days: {} }, { width: 375, height: 667 });
  await page.evaluate(() => { window.adCalls = 0; Ads.showRewarded = async () => { adCalls++; return true; }; Ads.maybeInterstitial = async () => { adCalls++; }; __ts.menu('endless', 'heart'); });
  await page.clock.runFor(500);
  await page.screenshot({ path: 'artifacts/special-blocks-lab-2026-11-29/endless-menu-short.png' });
  await page.locator('[data-page="endless"] [data-play]').click();
  assert.deepEqual(await page.evaluate(() => [__ts.state, __ts.runShape, __ts.blockLab.mode]), ['playing', 'heart', 'endless']);
  await page.evaluate(() => __ts.menu('daily')); await page.clock.runFor(500);
  assert.equal(await page.locator('#intro').isVisible(), false);
  assert.equal(await page.locator('#dailyLabRules').isVisible(), true);
  await page.screenshot({ path: 'artifacts/special-blocks-lab-2026-11-29/daily-menu-short.png' });
  await page.locator('[data-page="daily"] [data-play]').click();
  assert.deepEqual(await page.evaluate(() => [__ts.state, __ts.mode, __ts.blockLab.mode]), ['playing', 'daily', 'daily']);
  await drop(page); await drop(page);
  assert.equal(await page.evaluate(() => __ts.moving.labKind), 'bomb');
  assert.deepEqual(await page.evaluate(() => [adCalls, JSON.parse(localStorage.ss_shape), JSON.parse(localStorage.ss_mode2), JSON.parse(localStorage.ss_days)]), [0, 'square', 'time', {}]);
  await context.close();
});
