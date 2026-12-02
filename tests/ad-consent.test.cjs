const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const html = readFileSync('src/game.html', 'utf8');
const source = html.slice(html.indexOf('window.Ads ='), html.indexOf('</script>', html.indexOf('window.Ads =')));
const info = (canRequestAds, extra = {}) => ({ status: canRequestAds ? 'NOT_REQUIRED' : 'REQUIRED', canRequestAds, privacyOptionsRequirementStatus: 'REQUIRED', ...extra });
const flush = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}
function setup(overrides = {}, platform = 'ios', autoStart = true, clock = Date) {
  const calls = [], timers = [], listeners = {};
  const plugin = {};
  for (const name of ['initialize', 'requestConsentInfo', 'showConsentForm', 'showPrivacyOptionsForm',
    'prepareRewardVideoAd', 'prepareInterstitial', 'requestTrackingAuthorization']) {
    plugin[name] = async (...args) => {
      calls.push(name);
      return overrides[name] ? overrides[name](...args) : info(true);
    };
  }
  plugin.trackingAuthorizationStatus = overrides.trackingAuthorizationStatus || (async () => ({ status: 'authorized' }));
  plugin.addListener = async (name, fn) => { listeners[name] = fn; return { remove() {} }; };
  plugin.showRewardVideoAd = async () => {
    calls.push('showRewardVideoAd');
    if (overrides.showRewardVideoAd) return overrides.showRewardVideoAd();
    listeners.onRewardedVideoAdReward({ amount: 1 });
    listeners.onRewardedVideoAdDismissed();
    return { amount: 1 };
  };
  plugin.showInterstitial = async () => {
    calls.push('showInterstitial');
    if (overrides.showInterstitial) return overrides.showInterstitial();
    listeners.interstitialAdDismissed?.();
  };
  const events = {};
  const window = { AgeAssurance: { refresh: async () => {}, ensure: async () => {}, requiresSharing: () => false, adsAllowed: () => true, trackingAllowed: () => true, consentOptions: () => ({}), adOptions: () => ({}) }, Analytics: { reconcile: async () => true, track() {} }, Capacitor: { getPlatform: () => platform },
    capacitorExports: { registerPlugin: () => plugin }, Store: { noAds: () => false } };
  vm.runInNewContext(source, { window, console: { warn() {} }, Event: class { constructor(type) { this.type = type; } },
    document: { dispatchEvent(e) { events[e.type]?.(); }, addEventListener(n, fn) { events[n] = fn; },
      getElementById: () => ({ hidden: true }) }, localStorage: { getItem: () => '10' },
    Date: clock, clearTimeout() {}, setTimeout(fn, ms) { if (ms === 250) queueMicrotask(fn); else timers.push(fn); } });
  if (autoStart) window.Ads.startup();
  return { ads: window.Ads, calls, timers, window };
}
for (const platform of ['ios', 'android']) {
  test(`${platform}: SDK eligibility gates initialization and all ad loads`, async () => {
    const s = setup({ requestConsentInfo: () => info(false) }, platform);
    await flush();
    assert.equal(await s.ads.showRewarded(), false);
    await s.ads.maybeInterstitial(4);
    assert.deepEqual(s.calls, ['requestConsentInfo']);
    assert.equal(s.ads.privacyRequired(), true);
  });
  test(`${platform}: form completes before SDK initialization; UMP owns ATT`, async () => {
    let requests = 0;
    const s = setup({ requestConsentInfo: () => ++requests === 1 ? info(false, { status: 'REQUIRED', isConsentFormAvailable: true }) : info(true),
      showConsentForm: () => info(true) }, platform);
    await flush();
    assert.deepEqual(s.calls, ['requestConsentInfo', 'showConsentForm', 'requestConsentInfo', 'initialize', 'prepareRewardVideoAd', 'prepareInterstitial']);
  });
}
test('iOS ATT completion uses refreshed UMP applicability instead of the form status', async () => {
  let requests = 0;
  const s = setup({
    requestConsentInfo: () => ++requests === 1 ? info(false, { isConsentFormAvailable: true }) : info(true),
    showConsentForm: () => info(true, { status: 'OBTAINED' })
  }, 'ios', false);
  const reconciled = [];
  s.window.Analytics.reconcile = async status => { reconciled.push(status); };
  await s.ads.startup(); await flush();
  assert.equal(s.ads.consentInfo().status, 'NOT_REQUIRED');
  assert.equal(reconciled.at(-1), 'NOT_REQUIRED');
  assert.ok(!reconciled.includes('OBTAINED'), 'form completion alone cannot grant analytics');
  await s.ads.refreshConsentInfo();
  assert.equal(requests, 2, 'the cached result is the refreshed post-form result');
});
test('a failed post-form refresh leaves collection and ad requests disabled', async () => {
  let requests = 0;
  const s = setup({
    requestConsentInfo: () => {
      if (++requests === 1) return info(false, { isConsentFormAvailable: true });
      throw Error('offline after ATT');
    }, showConsentForm: () => info(true, { status: 'OBTAINED' })
  }, 'ios', false);
  const reconciled = [];
  s.window.Analytics.reconcile = async status => { reconciled.push(status); };
  await s.ads.startup(); await flush();
  assert.equal(reconciled.at(-1), false);
  assert.ok(!s.calls.includes('initialize'));
  assert.equal(await s.ads.showRewarded(), false);
});
test('pending consent cannot be bypassed by a rewarded action', async () => {
  const pending = deferred();
  const s = setup({ requestConsentInfo: () => pending.promise });
  assert.equal(s.ads.isOpen(), false, 'fetching consent info is not a native dialog');
  assert.equal(await s.ads.showRewarded(), false);
  pending.resolve(info(true));
  await flush();
  assert.equal(s.calls.filter(c => c === 'initialize').length, 1);
});
for (const method of ['requestConsentInfo', 'showConsentForm', 'initialize']) {
  test(`${method} error disables ads and preserves buyer free rewards`, async () => {
    const s = setup({ requestConsentInfo: () => info(true, { status: 'REQUIRED', isConsentFormAvailable: true }),
      [method]: () => { throw Error('offline or unavailable'); } });
    await flush();
    assert.equal(await s.ads.showRewarded(), false);
    assert.ok(!s.calls.includes('prepareRewardVideoAd'));
    s.window.Store.noAds = () => true;
    assert.equal(await s.ads.showRewarded({ free: true }), true);
  });
}
test('missing canRequestAds is not treated as permission', async () => {
  const s = setup({ requestConsentInfo: () => ({ status: 'OBTAINED' }) });
  await flush();
  assert.equal(await s.ads.showRewarded(), false);
  assert.ok(!s.calls.includes('initialize'));
});
test('returning eligible user skips unavailable form and receives rewarded reward', async () => {
  const s = setup();
  await flush();
  assert.equal(await s.ads.showRewarded(), true);
  assert.equal(s.calls.filter(c => c === 'initialize').length, 1);
  assert.ok(!s.calls.includes('showConsentForm'));
});
test('concurrent reward preloads share a single native request', async () => {
  const load = deferred();
  const s = setup({ prepareRewardVideoAd: () => load.promise });
  await flush();
  const first = s.ads.showRewarded();
  assert.equal(s.calls.filter(c => c === 'prepareRewardVideoAd').length, 1);
  load.resolve();
  assert.equal(await first, true);
});
test('privacy change invalidates old loaded ads and rechecks SDK eligibility', async () => {
  let allowed = true;
  const s = setup({ requestConsentInfo: () => info(allowed) });
  await flush();
  allowed = false;
  await s.ads.showPrivacyOptions();
  assert.equal(await s.ads.showRewarded(), false);
  allowed = true;
  await s.ads.showPrivacyOptions();
  await flush();
  assert.equal(s.calls.filter(c => c === 'initialize').length, 1);
  assert.equal(s.calls.filter(c => c === 'prepareRewardVideoAd').length, 2);
});
test('privacy form cannot open twice, and in-flight old ads cannot survive revocation', async () => {
  const load = deferred(), form = deferred();
  let allowed = true;
  const s = setup({ requestConsentInfo: () => info(allowed), prepareRewardVideoAd: () => load.promise,
    showPrivacyOptionsForm: () => form.promise });
  await flush();
  const changing = s.ads.showPrivacyOptions();
  await s.ads.showPrivacyOptions();
  assert.equal(await s.ads.showRewarded(), false);
  await flush();
  assert.equal(s.calls.filter(c => c === 'showPrivacyOptionsForm').length, 1);
  load.resolve();
  allowed = false;
  form.resolve();
  await changing;
  assert.equal(await s.ads.showRewarded(), false);
});
test('privacy form failure leaves ads disabled and choices accessible', async () => {
  const s = setup({ showPrivacyOptionsForm: () => { throw Error('form error'); } });
  await flush();
  await s.ads.showPrivacyOptions();
  assert.equal(await s.ads.showRewarded(), false);
  assert.equal(s.ads.privacyRequired(), true);
});
test('scheduled ad retry respects subsequent privacy revocation', async () => {
  let allowed = true;
  const s = setup({ requestConsentInfo: () => info(allowed),
    prepareRewardVideoAd: () => { throw Error('no fill'); } });
  await flush();
  allowed = false;
  await s.ads.showPrivacyOptions();
  const before = s.calls.length;
  s.timers.forEach(fn => fn());
  await flush();
  assert.equal(s.calls.length, before);
});

test('startup is explicitly sequenced at a safe boundary and runs once', async () => {
  const form = deferred();
  const s = setup({ requestConsentInfo: () => info(false, { isConsentFormAvailable: true }),
    showConsentForm: () => form.promise }, 'ios', false);
  await flush();
  assert.deepEqual(s.calls, [], 'no form or ads before the safe boundary');
  const first = s.ads.startup();
  assert.equal(s.ads.startup(), first);
  await flush();
  assert.equal(s.ads.isOpen(), true);
  assert.deepEqual(s.calls, ['requestConsentInfo', 'showConsentForm']);
  form.resolve(info(false)); // refusal still completes startup
  await first;
  assert.equal(s.ads.isOpen(), false);
  assert.ok(!s.calls.includes('initialize'));
});
test('timed-out consent refresh cannot present a late form or request ads', async () => {
  const request = deferred();
  const s = setup({ requestConsentInfo: () => request.promise });
  await flush();
  s.timers[0](); // request watchdog, before any native presentation
  await s.ads.startup();
  request.resolve(info(true, { isConsentFormAvailable: true }));
  await flush();
  assert.deepEqual(s.calls, ['requestConsentInfo']);
  assert.equal(s.ads.isOpen(), false);
  assert.equal(await s.ads.showRewarded(), false);
});
test('ad initialization cannot hold the consent/play boundary indefinitely', async () => {
  const init = deferred();
  const s = setup({ initialize: () => init.promise });
  await s.ads.startup();
  assert.equal(s.ads.isOpen(), false);
  await flush();
  const reward = s.ads.showRewarded();
  assert.deepEqual(s.calls, ['requestConsentInfo', 'initialize']);
  s.timers.at(-1)(); // initialization watchdog; no late initialization may load ads
  assert.equal(await reward, false);
  init.resolve();
  await flush();
  assert.ok(!s.calls.includes('prepareRewardVideoAd'));
});

test('launch refresh is non-presenting and shared with the later consent boundary', async () => {
  const request = deferred();
  const s = setup({ requestConsentInfo: () => request.promise }, 'ios', false);
  const refresh = s.ads.refreshConsentInfo();
  assert.equal(s.ads.refreshConsentInfo(), refresh);
  assert.equal(s.ads.isOpen(), false, 'background consent info cannot freeze gameplay');
  request.resolve(info(false, { isConsentFormAvailable: true }));
  await refresh;
  assert.deepEqual(s.calls, ['requestConsentInfo']);
  await s.ads.startup();
  assert.equal(s.calls.filter(c => c === 'requestConsentInfo').length, 2);
  assert.equal(s.calls.filter(c => c === 'showConsentForm').length, 1);
});

test('reward waits for native initialization and then the shared rewarded preload', async () => {
  const init = deferred(), load = deferred();
  const s = setup({ initialize: () => init.promise, prepareRewardVideoAd: () => load.promise });
  await s.ads.startup();
  const reward = s.ads.showRewarded();
  await flush();
  assert.ok(!s.calls.includes('prepareRewardVideoAd'));
  init.resolve();
  await flush();
  assert.equal(s.calls.filter(c => c === 'prepareRewardVideoAd').length, 1);
  assert.ok(!s.calls.includes('showRewardVideoAd'));
  load.resolve();
  assert.equal(await reward, true);
  assert.equal(s.calls.filter(c => c === 'initialize').length, 1);
});

test('rewarded preload timeout returns no reward and cannot show a late ad', async () => {
  const load = deferred();
  const s = setup({ prepareRewardVideoAd: () => load.promise });
  await flush();
  const reward = s.ads.showRewarded();
  s.timers[2](); // refresh, initialize, then rewarded preload watchdog
  assert.equal(await reward, false);
  load.resolve();
  await flush();
  assert.ok(!s.calls.includes('showRewardVideoAd'));
});

test('native show rejection without an event resolves promptly without a reward', async () => {
  const s = setup({ showRewardVideoAd: () => { throw Error('ad expired'); } });
  await flush();
  assert.equal(await s.ads.showRewarded(), false);
});

for (const status of ['NOT_REQUIRED', 'OBTAINED', 'UNKNOWN']) test(`${status}: outside REQUIRED, Android skips the form and iOS only asks UMP to present if required`, async () => {
  const answer = () => info(status !== 'UNKNOWN', { status, isConsentFormAvailable: true });
  const android = setup({ requestConsentInfo: answer }, 'android');
  await android.ads.startup(); await flush();
  assert.ok(!android.calls.includes('showConsentForm'));
  const s = setup({ requestConsentInfo: answer, showConsentForm: answer });
  await s.ads.startup();
  await flush();
  assert.equal(s.calls.filter(c => c === 'showConsentForm').length, 1);
  assert.equal(s.ads.isOpen(), false);
  assert.equal(s.calls.includes('initialize'), status !== 'UNKNOWN');
});

test('privacy choices during background initialization share a single SDK initialization', async () => {
  const init = deferred();
  const s = setup({ initialize: () => init.promise });
  await s.ads.startup();
  assert.equal(s.ads.isOpen(), false);
  const changing = s.ads.showPrivacyOptions();
  await flush();
  assert.equal(s.calls.filter(c => c === 'initialize').length, 1);
  init.resolve();
  await changing;
  assert.equal(s.calls.filter(c => c === 'initialize').length, 1);
});

for (const platform of ['ios', 'android']) test(`${platform}: interstitial show rejection without a dismissal cannot hold replay for two minutes`, async () => {
  let now = 100000;
  const s = setup({ showInterstitial: () => { throw Error('ad expired'); } }, platform, true, { now: () => now });
  await s.ads.startup(); await flush();
  now += 46000;
  let finished = false;
  s.ads.maybeInterstitial(2).then(() => { finished = true; });
  await flush(); await flush();
  assert.equal(s.calls.filter(c => c === 'showInterstitial').length, 1);
  assert.equal(finished, true, 'replay releases after failed show without waiting for the 120-second watchdog');
});

test('the app never requests ATT itself: a refusal or unanswered status is left to the UMP form flow', async () => {
  for (const platform of ['ios', 'android']) for (const status of ['notDetermined', 'authorized', 'denied', 'restricted']) {
    const s = setup({ trackingAuthorizationStatus: async () => ({ status }) }, platform, false);
    await s.ads.startup(); await flush();
    await s.ads.showPrivacyOptions(); await flush();
    assert.ok(!s.calls.includes('requestTrackingAuthorization'), platform + ' ' + status);
  }
});
test('iOS runs the UMP load-and-present call outside REQUIRED; Android and known minors do not', async () => {
  for (const [platform, allowed, expected] of [['ios', true, 1], ['android', true, 0], ['ios', false, 0]]) {
    const s = setup({ requestConsentInfo: () => info(true, { isConsentFormAvailable: true }),
      showConsentForm: () => info(true) }, platform, false);
    s.window.AgeAssurance.trackingAllowed = () => allowed;
    await s.ads.startup(); await flush();
    assert.equal(s.calls.filter(c => c === 'showConsentForm').length, expected, platform + ' ' + allowed);
    assert.equal(s.calls.filter(c => c === 'requestConsentInfo').length, 1, 'an unchanged status needs no second refresh');
    assert.ok(s.calls.includes('initialize'));
  }
});
test('a failed optional iOS form call keeps the valid consent answer', async () => {
  const s = setup({ requestConsentInfo: () => info(true, { isConsentFormAvailable: true }),
    showConsentForm: () => { throw Error('no form'); } }, 'ios', false);
  await s.ads.startup(); await flush();
  assert.ok(s.calls.includes('initialize'));
  assert.equal(s.ads.consentError(), '');
});
