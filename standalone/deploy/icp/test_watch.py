"""No network, cloud or system service calls."""
import datetime
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import watch as w

NUMBER = '浙ICP备1234567890号-2'
TARGET = '101.37.15.189'


def approved(domain=w.DOMAIN, name='深井冰', number=NUMBER, risk=None):
    site = dict(DomainList=[domain], SiteName=name, SiteRecordNum=number)
    return dict(Success=True, BaSuccessDataWithRiskList=[
        dict(IcpNumber=NUMBER.partition('-')[0], WebsiteList=[site], RiskList=risk)])


def records(*rows):
    return dict(TotalCount=len(rows), PageNumber=1, DomainRecords=dict(Record=list(rows)))


def address(ip=TARGET):
    return dict(DomainName=w.DOMAIN, RR='@', Type='A', Line='default', Value=ip,
                Status='Enable', TTL=600)


class WatchTests(unittest.TestCase):
    def stub(self, override):
        result = override.start()
        self.addCleanup(override.stop)
        return result

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.stub(patch.object(w, 'STATE', Path(tmp.name)))
        self.stub(patch.dict(os.environ, PUBLIC_IP=TARGET))
        self.clock = self.stub(patch.object(w, 'now', return_value=w.EXPIRES - datetime.timedelta(days=1)))
        self.cloud = self.stub(patch.object(w, 'cloud'))
        self.activate = self.stub(patch.object(w.activate, 'activate'))
        self.stub(patch.object(w.socket, 'getaddrinfo', return_value=[(None, None, None, None, (TARGET, 443))]))
        if os.name == 'nt':
            # Windows lacks directory fsync. Test the intent marker separately.
            self.stub(patch.object(w, 'save', side_effect=lambda k, v: (w.STATE / k).touch()))

    def assert_no_add(self):
        self.assertFalse(any(args[1] == 'AddDomainRecord' for args, _ in self.cloud.call_args_list))

    def test_not_approved(self):
        for domain in ['openimagic.cn', 'x.deepocean.fun', 'deepocean.fun.invalid']:
            self.cloud.return_value = approved(domain)
            self.assertEqual(w.tick('publish'), 'awaiting-approval')
        self.activate.assert_not_called()
        self.assert_no_add()

    def test_invalid_or_risky(self):
        ambiguous = approved()
        ambiguous['BaSuccessDataWithRiskList'] *= 2
        reused = approved()
        reused['BaSuccessDataWithRiskList'][0]['WebsiteList'].append(
            dict(DomainList=['example.com'], SiteName='其他站', SiteRecordNum=NUMBER))
        for data in [dict(Success=False), dict(Success=True), approved(name='其他站'), reused,
                     dict(approved(), ErrorCode=500), approved(number='浙ICP备12345678号-2'),
                     approved(number=NUMBER[:-2]), approved(number=NUMBER + 'A'),
                     approved(risk=['review']), ambiguous]:
            self.cloud.return_value = data
            with self.assertRaises(w.Hold):
                w.tick('publish')
        self.activate.assert_not_called()
        self.assert_no_add()

    def test_observe(self):
        self.cloud.return_value = approved()
        self.assertEqual(w.tick('observe'), 'approved-review')
        self.activate.assert_not_called()
        self.assert_no_add()

    def test_expiry(self):
        self.clock.return_value = w.EXPIRES
        self.assertEqual(w.tick('publish'), 'expired')
        self.cloud.assert_not_called()

    def test_conflicts(self):
        for existing in [records(address('192.0.2.1')), records(dict(address(), Type='AAAA')),
                         records(address(), address()), records(dict(address(), Status='Disable')),
                         dict(records(), TotalCount=2)]:
            self.cloud.side_effect = [approved(), existing]
            with self.assertRaises(w.Hold):
                w.tick('publish')
        self.activate.assert_not_called()
        self.assert_no_add()

    def test_guard_failed(self):
        self.cloud.side_effect = [approved(), records()]
        self.activate.side_effect = w.activate.ActivationError('fail')
        with self.assertRaises(w.activate.ActivationError):
            w.tick('publish')
        self.assert_no_add()

    def test_changed_after_checks(self):
        self.cloud.side_effect = [approved(), records(), approved('other.com')]
        with self.assertRaises(w.Hold):
            w.tick('publish')
        self.assert_no_add()

    def test_timeout_never_repeats_add(self):
        self.cloud.side_effect = [approved(), records(), approved(), records(), w.Hold('timeout'),
                                  approved(), records(), approved(), records(address()), records(address())]
        with self.assertRaisesRegex(w.Hold, 'timeout'):
            w.tick('publish')
        with self.assertRaisesRegex(w.Hold, 'needs-review'):
            w.tick('publish')
        self.assertEqual(w.tick('publish'), 'active-local-checks-passed')
        self.assertEqual(sum(args[1] == 'AddDomainRecord' for args, _ in self.cloud.call_args_list), 1)

    def test_publish(self):
        self.cloud.side_effect = [approved(), records(), approved(), records(),
                                  dict(RecordId='id'), records(address())]
        self.assertEqual(w.tick('publish'), 'active-local-checks-passed')
        self.activate.assert_called_once_with(NUMBER)
        self.cloud.assert_any_call('alidns', 'AddDomainRecord', '--DomainName', 'deepocean.fun',
                                   '--RR', '@', '--Type', 'A', '--Value', TARGET, '--TTL', '600',
                                   '--Line', 'default')


if __name__ == '__main__':
    unittest.main()
