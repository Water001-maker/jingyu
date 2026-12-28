"""Short-lived ICP watcher for the Hangzhou installation. No browser session or AK."""
import datetime
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile

import activate


DOMAIN = 'deepocean.fun'
STATE = Path('/var/lib/deepocean-icp')
EXPIRES = datetime.datetime(2027, 1, 31, 16, tzinfo=datetime.timezone.utc)
WEBSITE = re.compile(r'浙ICP备(?:[0-9]{8}|[0-9]{10})号-[1-9][0-9]*')


class Hold(Exception):
    """Use only fixed non-sensitive status codes here."""


def check(ok, reason):
    if not ok:
        raise Hold(reason)


def cloud(product, action, *args):
    # The CLI uses short-lived instance credentials. Never log its raw output
    # (including error output and filing data for unrelated sites).
    prefix = 'icp' if product == 'companyreg' else 'dns'
    cmd = ['/usr/local/bin/aliyun', product, action, *args, '--secure',
           '--mode', 'EcsRamRole', '--ram-role-name', os.environ['ECS_ROLE'],
           '--region', 'cn-hangzhou', '--connect-timeout', '5', '--read-timeout', '10']
    try:
        r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                           stdin=subprocess.DEVNULL, timeout=25)
        if r.returncode:
            denied = b'Forbidden' in r.stderr + r.stdout
            raise Hold(prefix + ('-access-denied' if denied else '-request-failed'))
        d = json.loads(r.stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired):
        raise Hold(prefix + '-unavailable') from None
    check(isinstance(d, dict) and d.get('RequestId'), prefix + '-invalid-response')
    if d.get('Success') is False:
        denied = '未授权' in str(d.get('ErrorMessage')) or '权限' in str(d.get('ErrorMessage'))
        raise Hold(prefix + ('-access-denied' if denied else '-service-error'))
    return d


def approval(d):
    entries = d.get('BaSuccessDataWithRiskList')
    check(d.get('Success') is True and d.get('ErrorCode') in (None, 0, '0')
          and isinstance(entries, list), 'icp-invalid-response')
    found = []
    other_numbers = set()
    for entry in entries:
        sites = entry.get('WebsiteList', [])
        check(isinstance(sites, list), 'icp-invalid-response')
        for site in sites:
            domains = site.get('DomainList')
            check(isinstance(domains, list), 'icp-invalid-response')
            number = site.get('SiteRecordNum')
            if not any(isinstance(x, str) and x.lower() == DOMAIN for x in domains):
                other_numbers.add(number)
                continue
            check(site.get('SiteName') == '深井冰' and isinstance(number, str)
                  and entry.get('IcpNumber') == number.partition('-')[0]
                  and all(isinstance(x, str) and x.lower() == DOMAIN for x in domains)
                  and WEBSITE.fullmatch(number), 'icp-identity-mismatch')
            check(not entry.get('RiskList'), 'icp-risk-review')
            found.append(number)
    check(len(found) <= 1 and not other_numbers.intersection(found), 'icp-ambiguous')
    return found[0] if found else None


def query():
    # CLI 3.0 predates the companyreg RPC. Supply the official API version and
    # endpoint explicitly, bypassing only the local CLI's product catalog.
    return approval(cloud('companyreg', 'QuerySuccessIcpData', '--force', '--version',
                          '2026-04-23', '--method', 'GET', '--endpoint', 'companyreg.aliyuncs.com'))


def has_record(ip):
    d = cloud('alidns', 'DescribeDomainRecords', '--DomainName', DOMAIN,
              '--PageSize', '500', '--PageNumber', '1')
    rows = d.get('DomainRecords', {}).get('Record')
    check(isinstance(rows, list) and d.get('TotalCount') == len(rows)
          and d.get('PageNumber') == 1, 'dns-incomplete')
    present = False
    for r in rows:
        check(r.get('DomainName') == DOMAIN and r.get('RR') and r.get('Type'),
              'dns-invalid-record')
        if r['RR'] != '@' or r['Type'] in ('TXT', 'MX', 'CAA', 'NS', 'SOA'):
            continue
        check(not present and r['Type'] == 'A' and r.get('Value') == ip
              and r.get('Line') == 'default' and r.get('Status') == 'Enable'
              and r.get('TTL') == 600, 'dns-conflict')
        present = True
    return present


def save(name, value):
    with tempfile.NamedTemporaryFile(dir=str(STATE), delete=False) as f:
        f.write((json.dumps(value, sort_keys=True) + '\n').encode())
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, str(STATE / name))
    fd = os.open(str(STATE), os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def now():
    return datetime.datetime.now(datetime.timezone.utc)


def tick(mode):
    if now() >= EXPIRES:
        return 'expired'
    if mode == 'preflight':
        activate._neighbors()
        activate._test_nginx()
        activate._get(DOMAIN, '/login', port=18443)
        activate._get(DOMAIN, '/api/sea', 401, 18443)
        for path in ('/api/tide', '/healthz'):
            activate._get(DOMAIN, path, 404, 18443)
        return 'preflight-ok'
    number = query()
    if mode == 'observe':
        return 'approved-review' if number else 'awaiting-approval'
    check(mode == 'publish', 'invalid-mode')
    ip = os.environ['PUBLIC_IP']
    check(ip == '101.37.15.189', 'unexpected-target')
    if not number:
        return 'awaiting-approval'
    present = has_record(ip)
    marker = STATE / 'add-attempt.json'
    check(present or not marker.exists(), 'dns-add-needs-review')
    check(now() < EXPIRES, 'expired')
    activate.activate(number)
    if not present:
        check(query() == number, 'icp-changed')
        if not has_record(ip):
            check(now() < EXPIRES, 'expired')
            # A network timeout can follow a successful mutation. Persist intent
            # first, then reconcile on later polls. Do not issue a second ADD.
            save(marker.name, {'utc': now().isoformat()})
            result = cloud('alidns', 'AddDomainRecord', '--DomainName', DOMAIN,
                           '--RR', '@', '--Type', 'A', '--Value', ip, '--TTL', '600',
                           '--Line', 'default')
            check(result.get('RecordId'), 'dns-add-uncertain')
    check(has_record(ip), 'dns-verification-pending')
    try:
        addresses = {r[4][0] for r in socket.getaddrinfo(DOMAIN, 443)}
    except socket.gaierror:
        return 'dns-propagating'
    if addresses != {ip}:
        return 'dns-propagating'
    return 'active-local-checks-passed'


def main():
    import fcntl  # systemd entry point runs only on Linux

    os.umask(0o077)
    with (STATE / 'lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if (STATE / 'done').exists():
            return 0
        mode = os.environ.get('ICP_MODE', 'observe')
        failed = False
        try:
            status = tick(mode)
        except Hold as error:
            status, failed = str(error), True
        except activate.ActivationError as error:
            status, failed = 'ingress-check-failed', True
            if 'rollback incomplete' in str(error):
                status = 'rollback-needs-review'
        except Exception:
            status, failed = 'unexpected-error', True
        report = {'utc': now().isoformat(), 'mode': mode, 'status': status}
        save('status.json', report)
        print(json.dumps(report, sort_keys=True))
        if status in ('expired', 'active-local-checks-passed', 'rollback-needs-review'):
            save('done', report)
        return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
