#!/usr/bin/env python3
"""Reject incomplete/mismatched iPhone + Watch archives before export or upload."""
import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import re
import subprocess


def require(condition, message):
    if not condition:
        raise SystemExit(f"Invalid combined archive: {message}")


def plist(path):
    require(path.is_file(), f"missing {path}")
    with path.open("rb") as stream:
        return plistlib.load(stream)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--build", required=True)
    parser.add_argument("--version", help="Expected version (defaults to the parent app's version)")
    parser.add_argument("--ads", choices=["test", "real"], default="test")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--signed", action="store_true", help="Also require the iPhone age entitlement in its actual signature")
    args = parser.parse_args()
    archive = args.archive.resolve()
    info = plist(archive / "Info.plist")
    require(info.get("ApplicationProperties", {}).get("ApplicationPath") == "Applications/App.app",
            "archive must have the iPhone app as its application product")
    apps = list((archive / "Products/Applications").glob("*.app"))
    require(len(apps) == 1 and apps[0].name == "App.app", "watch must be embedded, not a second installed archive product")
    phone = apps[0]
    watches = list((phone / "Watch").glob("*.app"))
    require(len(watches) == 1, "expected exactly one embedded watch application")
    watch = watches[0]
    phone_info, watch_info = plist(phone / "Info.plist"), plist(watch / "Info.plist")
    version = args.version or phone_info.get("CFBundleShortVersionString")
    require(bool(version), "parent marketing version missing")
    parent_id = "com.beno74.shapescraper"
    require(phone_info.get("CFBundleIdentifier") == parent_id, "wrong existing iOS app identity")
    require(watch_info.get("CFBundleIdentifier") == parent_id + ".watchkitapp", "watch identity changed")
    require(watch_info.get("WKCompanionAppBundleIdentifier") == parent_id, "watch is not associated with the iPhone app")
    require(watch_info.get("WKApplication") is True and not watch_info.get("WKWatchOnly", False), "watch-only packaging remains enabled")
    require(watch_info.get("WKRunsIndependentlyOfCompanionApp") is True, "watch must remain independently playable")
    for label, bundle, metadata, platform in [("iPhone", phone, phone_info, "iPhoneOS"), ("Watch", watch, watch_info, "WatchOS")]:
        require(metadata.get("CFBundleShortVersionString") == version, f"{label} marketing version mismatch")
        require(metadata.get("CFBundleVersion") == args.build, f"{label} build number mismatch")
        require(platform in metadata.get("CFBundleSupportedPlatforms", []), f"{label} is not a device build")
        require((bundle / metadata.get("CFBundleExecutable", "missing")).is_file(), f"{label} executable missing")

    phone_privacy = plist(phone / "PrivacyInfo.xcprivacy")
    phone_reasons = {item["NSPrivacyAccessedAPIType"]: item["NSPrivacyAccessedAPITypeReasons"] for item in phone_privacy.get("NSPrivacyAccessedAPITypes", [])}
    require("CA92.1" in phone_reasons.get("NSPrivacyAccessedAPICategoryUserDefaults", []), "iPhone native preferences API reason missing")
    privacy = plist(watch / "PrivacyInfo.xcprivacy")
    require(privacy.get("NSPrivacyTracking") is False and privacy.get("NSPrivacyCollectedDataTypes") == [], "unexpected watch tracking/data collection")
    reasons = {item["NSPrivacyAccessedAPIType"]: item["NSPrivacyAccessedAPITypeReasons"] for item in privacy.get("NSPrivacyAccessedAPITypes", [])}
    require("CA92.1" in reasons.get("NSPrivacyAccessedAPICategoryUserDefaults", []), "watch local-save API reason missing")
    require("35F9.1" in reasons.get("NSPrivacyAccessedAPICategorySystemBootTime", []), "watch game-clock API reason missing")
    frameworks = [path.name for path in watch.rglob("*.framework")]
    require(not any(re.search("Google|Firebase|Capacitor|AdMob", name, re.I) for name in frameworks), "phone SDKs were embedded in the watch")

    html = (phone / "public/index.html").read_text()
    test_ads = bool(re.search(r"\btesting:\s*true,", html))
    require(test_ads == (args.ads == "test"), "unexpected phone ad build mode")
    require("window.UMPTest =" not in html and 'id="umpTestChoices"' not in html, "private consent QA UI is packaged")
    if test_ads:
        require("const ANALYTICS_ALLOWED = false;" in html, "ordinary beta unexpectedly enables gameplay analytics")
        require(phone_info.get("FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED") is True, "native beta Analytics switch differs from web content")
    else:
        require("const ANALYTICS_ALLOWED = true;" in html, "production gameplay Analytics switch is missing")
        require(phone_info.get("FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED") is False, "production native Analytics remains deactivated")
        for key in ["FIREBASE_ANALYTICS_COLLECTION_ENABLED", "GOOGLE_ANALYTICS_DEFAULT_ALLOW_ANALYTICS_STORAGE",
                    "GOOGLE_ANALYTICS_DEFAULT_ALLOW_AD_STORAGE", "GOOGLE_ANALYTICS_DEFAULT_ALLOW_AD_USER_DATA",
                    "GOOGLE_ANALYTICS_DEFAULT_ALLOW_AD_PERSONALIZATION", "GOOGLE_ANALYTICS_IDFV_COLLECTION_ENABLED"]:
            require(phone_info.get(key) is False, f"production privacy default changed: {key}")
        for unit in ["ca-app-pub-5535097818156227/4814300757", "ca-app-pub-5535097818156227/5751058031"]:
            require(unit in html, "registered iOS production ad unit missing")
        require(phone_info.get("GADApplicationIdentifier") == "ca-app-pub-5535097818156227~6590416851", "wrong iOS AdMob app identity")
        require("ss_ump_test_config" not in html, "private UMP configuration remains in production")

    if args.signed:
        signature = subprocess.run(["codesign", "-d", "--entitlements", ":-", str(phone)], capture_output=True)
        require(signature.returncode == 0 and bool(signature.stdout), "signed archive requested but iPhone signature is unavailable")
        entitlements = plistlib.loads(signature.stdout)
        require(entitlements.get("com.apple.developer.declared-age-range") is True,
                "iPhone signature lost the existing age-assurance entitlement")

    result = {
        "archive": str(archive), "version": version, "build": args.build,
        "phone_bundle": phone_info["CFBundleIdentifier"], "watch_bundle": watch_info["CFBundleIdentifier"],
        "watch_embedded": True, "watch_independent": True, "watch_privacy_reasons": reasons,
        "ad_mode": args.ads, "private_qa_ui": False,
        "signed_age_entitlement_checked": args.signed,
        "web_sha256": hashlib.sha256((phone / "public/index.html").read_bytes()).hexdigest(),
        "checks_passed": True,
    }
    if args.output:
        args.output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
