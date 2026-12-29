"""Run the packaged macOS app from its .dmg with an isolated, synthetic-only profile.

Mirrors work/tests/launch-packaged-linux.py. The .dmg is mounted read-only
and the real .app inside it is started, so a broken bundle or disk image
fails here instead of on a user's Mac. Only the basic smoke checks run: the
native/DPAPI checks are Windows-only (macOS has no SpeechBridge or DPAPI).
"""
from pathlib import Path
import glob
import json
import os
import plistlib
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
VERSION = json.loads((ROOT / 'work/thingsbook-desktop/package.json').read_text(encoding='utf-8'))['version']
if len(sys.argv) > 1:
    ARCHIVE = Path(sys.argv[1]).resolve()
else:
    found = sorted(glob.glob(str(ROOT / f'outputs/AnF-Books-macOS-{VERSION}-*.dmg')))
    ARCHIVE = Path(found[0]) if found else ROOT / f'outputs/AnF-Books-macOS-{VERSION}-arm64.dmg'
if not ARCHIVE.is_file():
    raise SystemExit(f'Packaged macOS disk image not found: {ARCHIVE}')

with tempfile.TemporaryDirectory(prefix='anf-books-macos-smoke-') as folder:
    folder = Path(folder)
    mount = folder / 'mount'
    mount.mkdir()
    subprocess.run(['hdiutil', 'attach', '-nobrowse', '-readonly',
                    '-mountpoint', str(mount), str(ARCHIVE)], check=True)
    try:
        app = mount / 'AnF Books.app'
        if not app.is_dir():
            raise SystemExit('AnF Books.app not found in the disk image.')
        with (app / 'Contents/Info.plist').open('rb') as handle:
            plist = plistlib.load(handle)
        assert plist['CFBundleName'] == 'AnF Books', plist
        assert plist['CFBundleShortVersionString'] == VERSION, plist
        assert (app / 'Contents/Resources/thingsbook-core').is_file(), 'Native core missing from the .app'
        assert not (app / 'Contents/Resources/default_app.asar').exists(), 'Electron default app must not ship'
        executable = app / 'Contents/MacOS' / plist['CFBundleExecutable']
        result = folder / 'result.json'
        env = dict(os.environ, THINGSBOOK_TEST_PROFILE=str(folder / 'profile'),
                   THINGSBOOK_TEST_HIDDEN='1', THINGSBOOK_SMOKE_RESULT=str(result))
        launch = subprocess.run([str(executable)], env=env, timeout=120)
        if launch.returncode:
            raise SystemExit('Packaged macOS app failed: ' + str(launch.returncode))
        deadline = time.monotonic() + 90
        while not result.exists() and time.monotonic() < deadline:
            time.sleep(.25)
        if not result.exists():
            raise SystemExit('Packaged macOS app did not return its smoke result.')
        data = json.loads(result.read_text(encoding='utf-8'))
    finally:
        subprocess.run(['hdiutil', 'detach', str(mount)], check=False)
assert not data.get('error'), data
assert all(data.get(name) for name in ('secure', 'storage', 'crypto', 'desktop', 'pdf', 'epub')), data
assert data['title'] == 'AnF Books ' + chr(183) + ' Your private reading room', data
assert data['version'] == VERSION, data
(ROOT / 'work/tests/packaged-macos-smoke.json').write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
print('PASS: real macOS .dmg mount/startup and secure renderer in an isolated synthetic profile.')
