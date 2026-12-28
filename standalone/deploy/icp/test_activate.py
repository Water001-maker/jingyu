"""Offline cutover tests. All filesystem writes go into a temporary directory."""
import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import activate as a


NUMBER = '浙ICP备1234567890号-2'
INITIAL = b'SITE_ORIGIN=https://deepocean.fun\nEXAMPLE=keep-me'
APPROVED = INITIAL + b'\nICP_NUMBER=' + NUMBER.encode() + b'\n'


class CutoverTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        ingress = b'reviewed vhost'
        overrides = patch.multiple(a, ENV=root / 'site.env', STAGE=root / 'stage',
                                   LIVE=root / 'live.conf', _read=Path.read_bytes,
                                   INGRESS_SHA256=hashlib.sha256(ingress).hexdigest())
        overrides.start()
        self.addCleanup(overrides.stop)
        a.ENV.write_bytes(INITIAL)
        a.STAGE.write_bytes(ingress)
        self.calls = []
        self.bad = None
        for override in (patch.object(a, '_run', side_effect=self.command), patch.object(a.time, 'sleep')):
            override.start()
            self.addCleanup(override.stop)

    def command(self, *args):
        self.calls.append(args)
        if args[0] == 'nginx' and a.LIVE.exists() and self.bad == 'nginx':
            return b'[warn] conflicting server name'
        if args[0] != 'curl':
            return b''
        self.assertIn('-q', args)
        self.assertNotIn('-k', args)
        url = args[-1]
        private = '--connect-to' in args
        if not private:
            self.assertIn('--resolve', args)
        if url.startswith('http://deepocean.fun/'):
            return b'\n308\nhttps://deepocean.fun/'
        if url.endswith('/login'):
            if self.bad == 'private' and private:
                return b'incorrect\n200\n'
            return ('<h1>深井冰</h1><a href="https://beian.miit.gov.cn/" target="_blank" '
                    'rel="noopener noreferrer">{}</a>\n200\n'.format(NUMBER)).encode()
        if url.endswith('/api/sea'):
            if self.bad == 'unauthenticated' and not private:
                return b'\n200\n'
            return b'\n401\n'
        if url.startswith('https://deepocean.fun/'):
            return b'\n404\n'
        if self.bad == 'neighbor' and 'admin.openimagic.cn' in url and a.LIVE.exists():
            return b'\n503\n'
        return b'\n200\n'

    def test_success_and_retry(self):
        a.activate(NUMBER)
        self.assertEqual(a.ENV.read_bytes(), APPROVED)
        self.assertEqual(a.LIVE.read_bytes(), a.STAGE.read_bytes())
        self.assertIn(('systemctl', 'reload', 'nginx'), self.calls)
        self.calls.clear()
        a.activate(NUMBER)
        self.assertFalse(any(c[0] == 'systemctl' for c in self.calls))

    def test_refuse_unsafe_candidates(self):
        for bad in ('浙ICP备12345678号', '浙ICP备12345678号-０', NUMBER + '\nBAD=x', None):
            with self.assertRaises(a.ActivationError):
                a.activate(bad)
        a.ENV.write_bytes(APPROVED)
        with self.assertRaises(a.ActivationError):
            a.activate('浙ICP备12345678号-3')
        self.assertEqual(a.ENV.read_bytes(), APPROVED)
        a.LIVE.write_bytes(b'another site')
        with self.assertRaises(a.ActivationError):
            a.activate(NUMBER)
        self.assertEqual(a.LIVE.read_bytes(), b'another site')
        a.STAGE.write_bytes(b'another site')
        with self.assertRaises(a.ActivationError):
            a.activate(NUMBER)
        self.assertFalse(self.calls)

    def test_rollback(self):
        for self.bad in ('private', 'nginx', 'unauthenticated', 'neighbor'):
            with self.subTest(failure=self.bad):
                self.calls.clear()
                with self.assertRaises(a.ActivationError):
                    a.activate(NUMBER)
                self.assertEqual(a.ENV.read_bytes(), INITIAL)
                self.assertFalse(a.LIVE.exists())
                self.assertEqual(self.calls.count(('systemctl', 'restart', 'deepocean.service')), 2)
                self.assertEqual(self.calls.count(('systemctl', 'reload', 'nginx')),
                                 0 if self.bad in ('private', 'nginx') else 2)

    def test_bad_previous_configuration_is_untouched(self):
        for env in (b'', b'SITE_ORIGIN=https://other.invalid',
                    INITIAL + b'\nSITE_ORIGIN=https://deepocean.fun',
                    INITIAL + b'\nICP_NUMBER', INITIAL + b'\nexport ICP_NUMBER=invalid',
                    INITIAL + b'\nICP_NUMBER=', APPROVED + b'ICP_NUMBER=' + NUMBER.encode()):
            a.ENV.write_bytes(env)
            with self.assertRaises(a.ActivationError):
                a.activate(NUMBER)
            self.assertEqual(a.ENV.read_bytes(), env)
            self.assertFalse(a.LIVE.exists())
        self.assertFalse(self.calls)

    def test_failure_does_not_remove_existing_files(self):
        a.ENV.write_bytes(APPROVED)
        a.LIVE.write_bytes(a.STAGE.read_bytes())
        self.bad = 'unauthenticated'
        with self.assertRaises(a.ActivationError):
            a.activate(NUMBER)
        self.assertEqual(a.ENV.read_bytes(), APPROVED)
        self.assertEqual(a.LIVE.read_bytes(), a.STAGE.read_bytes())


if __name__ == '__main__':
    unittest.main()
