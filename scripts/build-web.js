// Builds www/ from src/game.html: local three.js + Capacitor runtime, full HTML document.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
// Explicit release gate: keep collection off in both native SDKs, including on
// devices which opted in to an earlier build. Never couple analytics to ad mode.
const realAds = process.env.ADS_TEST === 'false';
const analyticsTest = process.env.ANALYTICS_TEST === 'true';
const umpTest = process.env.UMP_TEST === 'true';
const timeAttackLab = process.env.TIME_ATTACK_LAB === 'true';
if (timeAttackLab && realAds) throw new Error('TIME_ATTACK_LAB requires test ads');
if (timeAttackLab && (analyticsTest || umpTest)) throw new Error('TIME_ATTACK_LAB keeps Analytics and private consent controls disabled');
if (analyticsTest && realAds) throw new Error('ANALYTICS_TEST requires test ads');
if (umpTest && (!analyticsTest || realAds)) throw new Error('UMP_TEST requires ANALYTICS_TEST=true and test ads');
const analyticsEnabled = realAds || analyticsTest;
if (analyticsEnabled) {
  for (const file of ['android/app/google-services.json', 'ios/App/App/GoogleService-Info.plist']) {
    if (!fs.existsSync(path.join(root, file))) throw new Error(`Analytics configuration missing: ${file}`);
  }
}
function nativeAnalyticsSwitch(file, pattern, replacement) {
  const target = path.join(root, file), source = fs.readFileSync(target, 'utf8');
  if (!pattern.test(source)) throw new Error(`Native analytics switch missing: ${file}`);
  fs.writeFileSync(target, source.replace(pattern, replacement));
}
nativeAnalyticsSwitch('ios/App/App/Info.plist',
  /(<key>FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED<\/key>)<(?:true|false)\/>/,
  `$1<${analyticsEnabled ? 'false' : 'true'}/>`);
nativeAnalyticsSwitch('android/app/src/main/AndroidManifest.xml',
  /(android:name="firebase_analytics_collection_deactivated" android:value=")(?:true|false)(")/,
  `$1${!analyticsEnabled}$2`);
const www = path.join(root, 'www');
fs.mkdirSync(www, { recursive: true });

let game = fs.readFileSync(path.join(root, 'src/game.html'), 'utf8');
if (!game.includes('const TIME_ATTACK_LAB = false;')) throw new Error('Time Attack lab build switch missing');
if (timeAttackLab) game = game.replace('const TIME_ATTACK_LAB = false;', 'const TIME_ATTACK_LAB = true;');
console.log(`Time Attack lab: ${timeAttackLab ? 'enabled' : 'disabled'}`);
if (!game.includes('const ANALYTICS_ALLOWED = false;')) throw new Error('Analytics build switch missing');
if (analyticsEnabled) game = game.replace('const ANALYTICS_ALLOWED = false;', 'const ANALYTICS_ALLOWED = true;');
if (!umpTest) {
  for (const section of ['controls', 'dialog', 'menu']) game = game.replace(new RegExp(`<!-- UMP test ${section} start -->[\\s\\S]*?<!-- UMP test ${section} end -->\\n?`), '');
  game = game.replace(/  \/\/ UMP test UI start[\s\S]*?  \/\/ UMP test UI end\n?/, '');
}
console.log(`Analytics: ${analyticsEnabled ? 'UMP-controlled' : 'disabled'}`);
const launchDesign = require('../assets/launch-design.json');
game = game.replace('--bg-fallback: #9dbef2;', `--bg-fallback: ${launchDesign.fallback};`)
  .replace('min(44vw, 44vh, 180px)', `min(${launchDesign.symbolWidthFraction * 100}vw, ${launchDesign.symbolWidthFraction * 100}vh, ${launchDesign.symbolMaxPoints}px)`)
  .replace('hueBase = coldStart ? 205 :', `hueBase = coldStart ? ${launchDesign.startupHue} :`);
// Embed the generated native launch background and symbol before the first WebView paint.
const launchSky = fs.readFileSync(path.join(root, 'ios/App/App/Assets.xcassets/Splash.imageset/Default@1x~universal~anyany.png'));
game = game.replace('url("launch-background.png")', `url("data:image/png;base64,${launchSky.toString('base64')}")`);
const launchSymbol = fs.readFileSync(path.join(root, 'assets/launch-symbol.svg'));
game = game.replace('src="launch-symbol.svg"', `src="data:image/svg+xml;base64,${launchSymbol.toString('base64')}"`);
const cdn = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
if (!game.includes(cdn)) throw new Error('three.js CDN tag not found in src/game.html');
game = game.replace(`<script src="${cdn}"></script>`, '<script src="capacitor.js"></script>\n<script src="three.min.js"></script>');
const clipCdn = 'https://cdn.jsdelivr.net/npm/polygon-clipping@0.15.7/dist/polygon-clipping.umd.min.js';
if (!game.includes(clipCdn)) throw new Error('polygon-clipping CDN tag not found in src/game.html');
game = game.replace(`<script src="${clipCdn}"></script>`, '<script src="polygon-clipping.min.js"></script>');

// Use bundled fonts so the app works offline
game = game.replace(/<link rel="preconnect"[^>]*>\n?/, '').replace(/<link rel="stylesheet" href="https:\/\/fonts.googleapis.com[^>]*>/,
  `<style>
@font-face{font-family:"Unbounded";font-weight:500;font-display:swap;src:url(fonts/unbounded-500.woff2) format("woff2")}
@font-face{font-family:"Unbounded";font-weight:800;font-display:swap;src:url(fonts/unbounded-800.woff2) format("woff2")}
@font-face{font-family:"DM Mono";font-weight:500;font-display:swap;src:url(fonts/dm-mono-500.woff2) format("woff2")}
</style>`);
if (game.includes('fonts.googleapis.com')) throw new Error('Google Fonts link not replaced');

// Real ads only in store builds: ADS_TEST=false. Everything else shows Google's test ads.
if (!game.includes('    testing: true,')) throw new Error('ads testing flag not found');
if (realAds) game = game.replace('    testing: true,', '    testing: false,');
console.log(realAds ? 'Ads: REAL (store build)' : 'Ads: test mode');

// Keep title, fonts and CSS in the head: no unstyled body frame while libraries load.
const bodyAt = game.indexOf('<canvas id="c"');
if (bodyAt < 0) throw new Error('Game body not found');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
${game.slice(0, bodyAt)}
</head>
<body>
${game.slice(bodyAt)}
</body>
</html>
`;
fs.writeFileSync(path.join(www, 'index.html'), html);
fs.copyFileSync(path.join(root, 'node_modules/three/build/three.min.js'), path.join(www, 'three.min.js'));
fs.copyFileSync(path.join(root, 'node_modules/polygon-clipping/dist/polygon-clipping.umd.min.js'), path.join(www, 'polygon-clipping.min.js'));
fs.copyFileSync(path.join(root, 'node_modules/@capacitor/core/dist/capacitor.js'), path.join(www, 'capacitor.js'));
const fonts = path.join(www, 'fonts');
fs.mkdirSync(fonts, { recursive: true });
const fs_ = (pkg, file, out) => fs.copyFileSync(path.join(root, 'node_modules/@fontsource', pkg, 'files', file), path.join(fonts, out));
fs_('unbounded', 'unbounded-latin-500-normal.woff2', 'unbounded-500.woff2');
fs_('unbounded', 'unbounded-latin-800-normal.woff2', 'unbounded-800.woff2');
fs_('dm-mono', 'dm-mono-latin-500-normal.woff2', 'dm-mono-500.woff2');
fs.copyFileSync(path.join(root, 'ios/App/App/GoogleService-Info.plist'), path.join(www, 'GoogleService-Info.plist'));
console.log('Built www/');
