"""Run the packaged Linux app (tar.gz + shell launcher) with an isolated, synthetic-only profile.

Mirrors work/tests/launch-packaged-1125.py (Windows EXE) but for the Linux
tarball. Only the basic smoke checks run: the native/DPAPI checks and the
reopen check are Windows-only (they need the native fixture book and the
Windows device-protection helper, neither of which the Linux v1 build has).
Run under xvfb-run so Electron has a display.
"""
from pathlib import Path
import json
import os
import subprocess
import sys
import tarfile
import time
import uuid

ROOT = Path(__file__).resolve().parents[2]
VERSION = json.loads((ROOT / 'work/thingsbook-desktop/package.json').read_text(encoding='utf-8'))['version']
ARCHIVE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / f'outputs/AnF-Books-Linux-{VERSION}.tar.gz'
if not ARCHIVE.is_file():
    raise SystemExit(f'Packaged Linux archive not found: {ARCHIVE}')
folder = ROOT / 'work' / ('packaged-linux-smoke-' + uuid.uuid4().hex)
folder.mkdir()
with tarfile.open(ARCHIVE, 'r:gz') as bundle:
    bundle.extractall(folder)
top = next(p for p in folder.iterdir() if p.is_dir())
launcher = top / 'anf-books'
if not launcher.is_file():
    raise SystemExit('Linux launcher not found in the package.')
launcher.chmod(0o755)
result = folder / 'result.json'
env = dict(os.environ, THINGSBOOK_TEST_PROFILE=str(folder / 'profile'),
           THINGSBOOK_TEST_HIDDEN='1', THINGSBOOK_SMOKE_RESULT=str(result))
launch = subprocess.run([str(launcher)], env=env, timeout=120)
if launch.returncode:
    raise SystemExit('Packaged Linux launcher failed: ' + str(launch.returncode))
deadline = time.monotonic() + 90
while not result.exists() and time.monotonic() < deadline:
    time.sleep(.25)
if not result.exists():
    raise SystemExit('Packaged Linux app did not return its smoke result.')
data = json.loads(result.read_text(encoding='utf-8'))
assert not data.get('error'), data
assert all(data.get(name) for name in ('secure', 'storage', 'crypto', 'desktop', 'pdf', 'epub')), data
assert data['title'] == 'AnF Books ' + chr(183) + ' Your private reading room', data
assert data['version'] == VERSION, data
(ROOT / 'work/tests/packaged-linux-smoke.json').write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
print('PASS: real Linux package extraction/startup and secure renderer in an isolated synthetic profile.')
