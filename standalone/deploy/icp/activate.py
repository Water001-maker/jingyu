"""Local cutover only. The caller must verify final ICP approval before activate()."""
import hashlib
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile
import time


HOST = 'deepocean.fun'
ENV = Path('/etc/deepocean/site.env')
STAGE = Path('/opt/deepocean/stage/ingress/deepocean.fun.conf')
LIVE = Path('/etc/nginx/conf.d/deepocean.fun.conf')
# Exact output of prepare-hangzhou.sh reviewed on the Hangzhou host.
INGRESS_SHA256 = '3382d0d248ec372aa8d520b1770ef2608a9f576aaa5589f39a433d97d294c255'


class ActivationError(RuntimeError):
    pass


def _require(ok, reason):
    if not ok:
        raise ActivationError(reason)


def _read(path):
    s = path.lstat()
    _require(stat.S_ISREG(s.st_mode) and s.st_uid == 0 and stat.S_IMODE(s.st_mode) == 0o600,
             'unsafe file metadata')
    return path.read_bytes()


def _write(path, data, previous):
    # Create in the destination directory, with no .conf suffix, mode 0600.
    with tempfile.NamedTemporaryFile(dir=str(path.parent), delete=False) as f:
        tmp = f.name
        try:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            if previous is None:
                os.link(tmp, str(path))  # never replace a competing vhost
            else:
                _require(_read(path) == previous, 'configuration changed')
                os.replace(tmp, str(path))
        finally:
            if os.path.lexists(tmp):
                os.unlink(tmp)


def _run(*args):
    result = subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, timeout=80)
    _require(result.returncode == 0, args[0] + ' failed')
    return result.stdout


def _get(host, path, status=200, port=443):
    proto = 'https' if port in (443, 18443) else 'http'
    if port == 18443:
        route = ['--connect-to', HOST + ':443:127.0.0.1:18443']
    else:
        route = ['--resolve', '{}:{}:127.0.0.1'.format(host, port)]
    url = proto + '://' + host + (':18740' if port == 18740 else '') + path
    response = _run('curl', '-q', '-s', '--noproxy', '*', '--max-time', '6',
                    '-w', '\n%{http_code}\n%{redirect_url}', *route, url)
    body, code, location = response.rsplit(b'\n', 2)
    _require(code == str(status).encode(), 'unexpected status at ' + host + path)
    if status == 308:
        _require(location == b'https://deepocean.fun/', 'incorrect HTTP redirect')
    return body


def _neighbors():
    for host in ('openimagic.cn', 'admin.openimagic.cn'):
        _get(host, '/healthz')


def _verify(number, port):
    page = _get(HOST, '/login', port=port)
    link = '<a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">{}</a>'
    _require('<h1>深井冰</h1>'.encode() in page and link.format(number).encode() in page,
             'incorrect site name or ICP link')
    _get(HOST, '/api/sea', 401, port)
    _get(HOST, '/api/tide', 404, port)
    _get(HOST, '/healthz', 404, port)


def _restart():
    _run('systemctl', 'restart', 'deepocean.service')
    for attempt in range(20):
        try:
            _get('127.0.0.1', '/healthz', port=18740)
            return
        except ActivationError:
            if attempt == 19:
                raise
            time.sleep(0.5)


def _test_nginx():
    log = _run('nginx', '-t').lower()
    _require(not any(term in log for term in (b'[warn]', b'conflicting', b'duplicate', b'ignored')),
             'nginx warnings')


def _activate(number):
    _require(isinstance(number, str) and re.fullmatch(r'浙ICP备(?:[0-9]{8}|[0-9]{10})号-[1-9][0-9]*', number),
             'invalid website ICP number')
    conf = _read(STAGE)
    _require(hashlib.sha256(conf).hexdigest() == INGRESS_SHA256, 'unreviewed ingress')
    existing = os.path.lexists(str(LIVE))
    _require(not existing or _read(LIVE) == conf, 'conflicting ingress')
    before = _read(ENV)
    # Accept only the exact known assignments, including on retries. Reject
    # duplicate, malformed or exported definitions instead of appending to them.
    origins = re.findall(rb'(?m)^[ \t]*(?:export[ \t]+)?SITE_ORIGIN\b.*$', before)
    _require(origins == [b'SITE_ORIGIN=https://deepocean.fun'], 'unexpected origin')
    values = re.findall(rb'(?m)^[ \t]*(?:export[ \t]+)?ICP_NUMBER\b.*$', before)
    _require(not values or values == [b'ICP_NUMBER=' + number.encode()], 'conflicting ICP number')
    after = before + (b'' if before.endswith(b'\n') else b'\n') + b'ICP_NUMBER=' + number.encode() + b'\n'
    _neighbors()
    _test_nginx()
    edited = installed = reloaded = False
    try:
        if not values:
            _write(ENV, after, before)
            edited = True
            _restart()
        _verify(number, 18443)
        if not existing:
            _write(LIVE, conf, None)
            installed = True
            _test_nginx()
            reloaded = True
            _run('systemctl', 'reload', 'nginx')
            time.sleep(1)  # let graceful reload start its new workers
        _get(HOST, '/', 308, 80)
        _verify(number, 443)
        _neighbors()
    except Exception:
        failed = False
        if installed:
            try:
                _require(_read(LIVE) == conf, 'ingress changed')
                LIVE.unlink()
                if reloaded:
                    _test_nginx()
                    _run('systemctl', 'reload', 'nginx')
            except Exception:
                failed = True
        if edited:
            try:
                _write(ENV, before, after)
                _restart()
            except Exception:
                failed = True
        _require(not failed, 'rollback incomplete, manual inspection required')
        raise


def activate(number):
    """Run under the watcher's exclusive lock. Raise before any DNS action on failure."""
    try:
        _activate(number)
    except ActivationError:
        raise
    except Exception:
        raise ActivationError('local cutover failed') from None
