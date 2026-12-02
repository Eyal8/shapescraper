"""Critical packaging isolation checks; no device, signing or account writes."""
import importlib.util
from pathlib import Path
import sys
import unittest

sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location('ios_lab', Path(__file__).parents[1] / 'scripts/package-ios-lab.py')
lab = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lab)


class LabIsolation(unittest.TestCase):
    def entitlements(self, bundle=lab.LAB_BUNDLE_ID):
        return {'application-identifier': 'TEAM.' + bundle, 'get-task-allow': True,
                'com.apple.developer.declared-age-range': True, 'keychain-access-groups': ['TEAM.*']}

    def test_new_identity_has_separate_keychain_and_no_original_deep_links(self):
        original = {'CFBundleIdentifier': lab.STORE_BUNDLE_ID, 'CFBundleURLTypes': [{'CFBundleURLSchemes': ['shapescraper']}]}
        config = {'appId': lab.STORE_BUNDLE_ID}
        info, new_config, ent = lab.isolated_metadata(original, config, self.entitlements(), '54')
        self.assertEqual(info['CFBundleIdentifier'], lab.LAB_BUNDLE_ID)
        self.assertEqual(new_config['appId'], lab.LAB_BUNDLE_ID)
        self.assertEqual(ent['keychain-access-groups'], ['TEAM.' + lab.LAB_BUNDLE_ID])
        self.assertNotIn('CFBundleURLTypes', info)
        self.assertTrue(info['FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED'])
        self.assertEqual(original['CFBundleIdentifier'], lab.STORE_BUNDLE_ID)
        self.assertEqual(config['appId'], lab.STORE_BUNDLE_ID)

    def test_original_or_wildcard_profile_cannot_package_the_lab(self):
        for bundle in [lab.STORE_BUNDLE_ID, '*', lab.LAB_BUNDLE_ID + '.other']:
            with self.assertRaises(ValueError):
                lab.isolated_metadata({}, {}, self.entitlements(bundle), '54')

    def test_no_shared_data_group_or_missing_required_capability(self):
        for changes in [{'com.apple.security.application-groups': ['group.original']},
                        {'get-task-allow': False}, {'com.apple.developer.declared-age-range': False}]:
            with self.assertRaises(ValueError):
                lab.isolated_metadata({}, {}, {**self.entitlements(), **changes}, '54')


if __name__ == '__main__':
    unittest.main()
