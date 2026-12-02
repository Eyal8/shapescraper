"""Repackage the retained native phone shell as an isolated, development-only Lab.

This never installs an app or changes the main app's Xcode/bundle configuration.
The caller must supply an existing native app, a Lab-only profile and signing identity.
"""
import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import shutil
import subprocess

LAB_BUNDLE_ID = 'com.beno74.shapescraper.lab'
STORE_BUNDLE_ID = 'com.beno74.shapescraper'


def isolated_metadata(info, config, profile_entitlements, build):
    """Constrain both app identity and keychain access to the independent Lab."""
    identifier = profile_entitlements.get('application-identifier', '')
    if not identifier.endswith('.' + LAB_BUNDLE_ID):
        raise ValueError('A Lab-specific profile is required; the App Store profile is forbidden')
    if profile_entitlements.get('get-task-allow') is not True:
        raise ValueError('A development profile is required')
    if profile_entitlements.get('com.apple.developer.declared-age-range') is not True:
        raise ValueError('Preserve the required Declared Age Range capability')
    if profile_entitlements.get('com.apple.security.application-groups'):
        raise ValueError('The Lab must not share app data containers')
    info, config, entitlements = dict(info), dict(config), dict(profile_entitlements)
    info.update(CFBundleIdentifier=LAB_BUNDLE_ID, CFBundleDisplayName='Shapescraper Lab',
                CFBundleName='ShapescraperLab', CFBundleVersion=str(build),
                FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED=True)
    # Do not claim the original app's deep links or share its keychain groups.
    info.pop('CFBundleURLTypes', None)
    info.pop('NSUserActivityTypes', None)
    config.update(appId=LAB_BUNDLE_ID, appName='Shapescraper Lab')
    entitlements['keychain-access-groups'] = [identifier]
    entitlements.pop('beta-reports-active', None)
    return info, config, entitlements


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--native-app', type=Path, required=True)
    parser.add_argument('--profile', type=Path, required=True)
    parser.add_argument('--identity', required=True)
    parser.add_argument('--device', required=True)
    parser.add_argument('--output-dir', type=Path, required=True)
    parser.add_argument('--stage-dir', type=Path, required=True)
    parser.add_argument('--build', required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    html = (root / 'www/index.html').read_text()
    if not all(marker in html for marker in ['const TIME_ATTACK_LAB = true;', 'const ANALYTICS_ALLOWED = false;', 'testing: true,']):
        raise ValueError('Build the Lab with test ads and Analytics off first')
    base_info = plistlib.loads((args.native_app / 'Info.plist').read_bytes())
    if base_info['CFBundleIdentifier'] != STORE_BUNDLE_ID:
        raise ValueError('Expected the retained Shapescraper native shell')
    profile = plistlib.loads(subprocess.check_output(['security', 'cms', '-D', '-i', str(args.profile)]))
    if args.device not in profile.get('ProvisionedDevices', []):
        raise ValueError('The requested iPhone is not provisioned')
    config = json.loads((args.native_app / 'capacitor.config.json').read_text())
    info, config, entitlements = isolated_metadata(base_info, config, profile['Entitlements'], args.build)
    app = args.stage_dir.resolve() / 'Shapescraper-Lab.app'
    if app.exists():
        raise ValueError('Refusing to overwrite an existing signed candidate')
    args.output_dir.mkdir(parents=True, exist_ok=True)
    app.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ditto', str(args.native_app), str(app)], check=True)
    if (app / 'Watch').exists():
        shutil.rmtree(app / 'Watch')
    shutil.rmtree(app / 'public')
    shutil.copytree(root / 'www', app / 'public')
    shutil.copyfile(args.profile, app / 'embedded.mobileprovision')
    (app / 'Info.plist').write_bytes(plistlib.dumps(info, fmt=plistlib.FMT_BINARY))
    (app / 'capacitor.config.json').write_text(json.dumps(config, indent=2) + '\n')
    shutil.copyfile(root / 'ios/App/App/PrivacyInfo.xcprivacy', app / 'PrivacyInfo.xcprivacy')
    ent_path = args.output_dir / 'lab-entitlements.plist'
    ent_path.write_bytes(plistlib.dumps(entitlements))
    for attr in ['com.apple.FinderInfo', 'com.apple.ResourceFork']:
        subprocess.run(['xattr', '-r', '-d', attr, str(app)], capture_output=True)
    for item in sorted((app / 'Frameworks').glob('*.framework')) + sorted((app / 'Frameworks').glob('*.dylib')):
        subprocess.run(['codesign', '--force', '--sign', args.identity, '--timestamp=none', str(item)], check=True)
    subprocess.run(['codesign', '--force', '--sign', args.identity, '--entitlements', str(ent_path), '--timestamp=none', str(app)], check=True)
    subprocess.run(['codesign', '--verify', '--deep', '--strict', str(app)], check=True)
    signed = plistlib.loads(subprocess.check_output(['codesign', '-d', '--entitlements', ':-', str(app)], stderr=subprocess.DEVNULL))
    assert signed['application-identifier'].endswith('.' + LAB_BUNDLE_ID)
    assert signed['keychain-access-groups'] == [signed['application-identifier']]
    sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    archive = args.output_dir / ('Shapescraper-Lab-1.2.1-' + args.build + '.zip')
    subprocess.run(['ditto', '-c', '-k', '--keepParent', '--norsrc', str(app), str(archive)], check=True)
    manifest = {
        'bundle_id': LAB_BUNDLE_ID, 'app_store_bundle_id': STORE_BUNDLE_ID,
        'version': info['CFBundleShortVersionString'], 'build': args.build, 'app': str(app),
        'profile_uuid': profile['UUID'], 'age_entitlement': True, 'keychain_isolated': True,
        'app_groups': [], 'test_ads': True, 'analytics_deactivated': True, 'phone_only': True,
        'native_recompiled': False, 'native_base': str(args.native_app),
        'source_sha256': sha(root / 'src/game.html'), 'web_sha256': sha(app / 'public/index.html'),
        'package_sha256': sha(archive), 'signature_verified': True,
        'files': {str(p.relative_to(app)): sha(p) for p in sorted(app.rglob('*')) if p.is_file()},
        'installed': False, 'store_upload': False, 'app_store_installation_modified': False
    }
    assert manifest['web_sha256'] == sha(root / 'www/index.html')
    (args.output_dir / 'build-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
