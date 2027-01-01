"""Package the macOS Electron app into an ad-hoc signed .app inside a .dmg.

Mirrors work/package-linux.py (Windows: work/package-independent.py): the
official Electron macOS runtime plus the final ThingsBook reader and the
native core, laid out as a normal .app bundle. There is no Apple Developer
account and no spending, so the bundle is ad-hoc signed only
(`codesign --sign -`): it is NOT notarized and Gatekeeper will ask the user
to right-click > Open the first time. The install text shipped in the .dmg
says exactly that; nothing here pretends otherwise.

No SpeechBridge.exe and no Pocket voice runtime: both are Windows-only.
macOS uses the free Piper voice (installed separately, as on Linux) and the
profile-key fallback for device access, not the Keychain.
"""
from pathlib import Path
import hashlib
import json
import platform
import plistlib
import re
import shutil
import struct
import subprocess
import time
import zlib

root = Path(__file__).resolve().parents[1]
desktop = root / 'work/thingsbook-desktop'
electron_app = desktop / 'node_modules/electron/dist/Electron.app'
assert electron_app.is_dir(), 'Electron macOS runtime is missing (run npm ci, then work/build-apps.py macos)'
version = json.loads((desktop / 'package.json').read_text())['version']
arch = platform.machine()  # arm64 (Apple Silicon) or x86_64 (Intel); named honestly in the file name
assert arch in ('arm64', 'x86_64'), f'Unsupported macOS architecture: {arch}'

pkg = root / 'work/macos-package'
if pkg.exists():
    shutil.rmtree(pkg)
app = pkg / 'AnF Books.app'
# symlinks=True: Electron.framework relies on symlinks inside the bundle;
# dereferencing them bloats the app and can break code signing.
shutil.copytree(electron_app, app, symlinks=True)
contents = app / 'Contents'
resources = contents / 'Resources'
default_app = resources / 'default_app.asar'
if default_app.exists():
    default_app.unlink()

# The app: every desktop .cjs module ships (see package-linux.py: a hand-kept
# list dropped modules main.cjs requires and the packaged app crashed).
app_dir = resources / 'app'
(app_dir / 'web').mkdir(parents=True)
for p in sorted((desktop / 'web').rglob('*')):
    if p.is_file():
        dest = app_dir / 'web' / p.relative_to(desktop / 'web').as_posix()
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
for p in sorted(desktop.glob('*.cjs')):
    shutil.copy2(p, app_dir / p.name)
for name in ('custom-voice.py', 'narration_text.py', 'package.json', 'icon.ico'):
    shutil.copy2(desktop / name, app_dir / name)
# main.cjs looks for the native core in process.resourcesPath when packaged,
# which is Contents/Resources inside a .app bundle.
shutil.copy2(desktop / 'native/thingsbook-core', resources / 'thingsbook-core')
(resources / 'thingsbook-core').chmod(0o755)
for p in (desktop / 'native-licenses').rglob('*'):
    if p.is_file():
        dest = resources / 'native-licenses' / p.relative_to(desktop / 'native-licenses').as_posix()
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)


def icns_from_ico(ico_path):
    """Convert the repo's single 64x64 BMP-in-ICO icon to a PNG-in-ICNS icon.

    The repo has no .icns and no larger icon source; a real 64px icon that
    macOS scales is honest, the default Electron atom would not be. The
    shipped icon is 4bpp paletted; 32bpp is handled too so a future icon
    swap does not silently break the macOS build.
    """
    data = ico_path.read_bytes()
    reserved, kind, count = struct.unpack('<HHH', data[:6])
    assert (reserved, kind, count) == (0, 1, 1), 'Expected a single-image .ico'
    width, height, _colours, _res, _planes, _bpp, size, offset = struct.unpack('<BBBBHHII', data[6:22])
    width, height = width or 256, height or 256
    assert (width, height) == (64, 64), f'Expected a 64x64 icon, got {width}x{height}'
    bmp = data[offset:offset + size]
    header_size = struct.unpack('<I', bmp[:4])[0]
    bpp = struct.unpack('<H', bmp[14:16])[0]  # BITMAPINFOHEADER biBitCount; the ICO entry field is 0
    rows = []
    if bpp == 32:
        pixels = bmp[header_size:header_size + width * height * 4]  # BGRA, bottom-up
        assert len(pixels) == width * height * 4, 'Icon pixel data is truncated'
        for y in range(height - 1, -1, -1):
            row = bytearray()
            for x in range(width):
                b, g, r, a = pixels[(y * width + x) * 4:(y * width + x) * 4 + 4]
                row += bytes((r, g, b, a if a else 255))
            rows.append(b'\x00' + bytes(row))
    elif bpp == 4:
        palette = [bmp[header_size + i * 4:header_size + i * 4 + 4] for i in range(16)]  # BGRA entries
        stride = width // 2  # two 4bpp pixels per byte, bottom-up
        pixels = bmp[header_size + 64:header_size + 64 + stride * height]
        mask_stride = ((width + 31) // 32) * 4  # 1bpp AND mask rows are 32-bit aligned
        mask = bmp[header_size + 64 + stride * height:
                   header_size + 64 + stride * height + mask_stride * height]
        assert len(pixels) == stride * height and len(mask) == mask_stride * height, 'Icon data is truncated'
        for y in range(height - 1, -1, -1):
            row = bytearray()
            for x in range(width):
                byte = pixels[y * stride + x // 2]
                b, g, r, _a = palette[byte >> 4 if x % 2 == 0 else byte & 15]
                transparent = mask[y * mask_stride + x // 8] >> (7 - x % 8) & 1
                row += bytes((r, g, b, 0 if transparent else 255))
            rows.append(b'\x00' + bytes(row))
    else:
        raise AssertionError(f'Unsupported icon depth: {bpp}bpp')

    def chunk(tag, payload):
        return struct.pack('>I', len(payload)) + tag + payload + struct.pack('>I', zlib.crc32(tag + payload))

    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(b''.join(rows)))
           + chunk(b'IEND', b''))
    entry = b'icp6' + struct.pack('>I', len(png) + 8) + png  # icp6 = 64x64 PNG
    return b'icns' + struct.pack('>I', len(entry) + 8) + entry


(resources / 'icon.icns').write_bytes(icns_from_ico(desktop / 'icon.ico'))

# Name the bundle honestly. The executable keeps Electron's name (renaming it
# risks the helper apps); Finder, the Dock and Gatekeeper show CFBundleName.
plist_path = contents / 'Info.plist'
with plist_path.open('rb') as handle:
    plist = plistlib.load(handle)
plist.update({
    'CFBundleName': 'AnF Books',
    'CFBundleDisplayName': 'AnF Books',
    'CFBundleIdentifier': 'com.thingsbook.desktop',
    'CFBundleShortVersionString': version,
    'CFBundleVersion': version,
    'CFBundleIconFile': 'icon.icns',
})
with plist_path.open('wb') as handle:
    plistlib.dump(plist, handle)

# Verify the bundle before signing or wrapping it.
for req in re.findall(r"require\('\./([\w-]+\.cjs)'\)", (desktop / 'main.cjs').read_text(encoding='utf-8')):
    assert (app_dir / req).is_file(), req + ' required by main.cjs is missing from the macOS package'
for required in (contents / 'MacOS' / plist['CFBundleExecutable'], app_dir / 'main.cjs',
                 app_dir / 'web/index.html', resources / 'thingsbook-core', resources / 'icon.icns'):
    assert required.is_file(), f'{required} missing from the macOS package'
assert not default_app.exists(), 'Electron default_app.asar must not ship'
assert not list(app.rglob('SpeechBridge.exe')), 'SpeechBridge.exe is Windows-only and must not ship on macOS'
assert plist['CFBundleName'] == 'AnF Books' and plist['CFBundleShortVersionString'] == version
# The architecture in the file name must describe the actual binaries,
# not just the build host: a wrong-arch Electron/core would not run.
file_tool = shutil.which('file')
if file_tool:
    for binary in (contents / 'MacOS' / plist['CFBundleExecutable'], resources / 'thingsbook-core'):
        kind = subprocess.run([file_tool, str(binary)], check=True, capture_output=True, text=True).stdout
        assert arch in kind, f'{binary.name} is not {arch}: {kind.strip()}'

install_text = f"""AnF Books {version} for macOS ({arch})
=====================================

This build is for {'Apple Silicon (M1 or later)' if arch == 'arm64' else 'Intel'} Macs.
{'An Intel Mac cannot run it.' if arch == 'arm64' else 'An Apple Silicon Mac runs it through Rosetta.'}

Install
-------
1. Before opening anything, check the download: the .sha256 file next to
   the .dmg holds its SHA-256 checksum. In Terminal, in the folder holding
   both files, run:  shasum -a 256 -c <the .dmg.sha256 file>
   It must say OK. If it does not, delete both files and download again;
   do not install a copy that fails its checksum.
2. Open the .dmg and drag "AnF Books" onto the Applications folder shortcut.
3. First launch only: right-click (or Control-click) "AnF Books" in
   Applications and choose Open, then choose Open again in the dialog.
   Double-clicking first will be refused, because this app is ad-hoc signed
   and NOT notarized: there is no Apple Developer account behind it, by
   choice. If macOS still refuses, open System Settings > Privacy &
   Security, scroll down, and choose "Open Anyway" for AnF Books.
   Do not turn Gatekeeper off for the whole Mac to install this one app.

Updating: drag the new "AnF Books" over the old one and choose Replace.
Your library lives in ~/Library/Application Support/ThingsBookDesktop and
is not touched by replacing the app. Never delete that folder to "update":
it holds your private library. Move libraries between devices with the
app's encrypted backup, as on Windows and Android.

What works, and what does not (yet)
-----------------------------------
Reading, the encrypted library, search (including the native core) and
backups are the same app as on Windows and Linux.
- Windows system voices are not here: that helper is Windows-only. Read
  aloud uses the free Piper voice, installed separately; the app says how
  when it is missing.
- The personal Pocket voice runtime is Windows-only, so pack voices fall
  back exactly as the app labels them; nothing is silently substituted.
- Device protection uses the profile-key fallback (as on Linux), not the
  macOS Keychain and not Windows DPAPI.
- Updates are manual: download the new .dmg and replace the app. The app
  can tell you a newer release exists; it never downloads or installs one.
"""
install_name = f'AnF-Books-macOS-{version}-INSTALL.txt'
(root / 'outputs' / install_name).write_text(install_text, encoding='utf-8')

codesign = shutil.which('codesign')
if codesign:
    # Ad-hoc signature (no certificate, no cost). Modifying Electron.app
    # invalidated its original signature, and Apple Silicon refuses to run
    # unsigned code at all, so this step is required, not cosmetic.
    subprocess.run([codesign, '--force', '--deep', '--sign', '-', str(app)], check=True)
    subprocess.run([codesign, '--verify', '--deep', str(app)], check=True)
else:
    print('WARNING: codesign not found; the .app is unsigned and will not run on Apple Silicon.')

hdiutil = shutil.which('hdiutil')
if not hdiutil:
    print(f'macOS .app assembled and verified at {app} ({arch}); no .dmg made: hdiutil only exists on macOS.')
    raise SystemExit(0)

staging = pkg / 'dmg'
staging.mkdir()
shutil.copytree(app, staging / 'AnF Books.app', symlinks=True)
(staging / 'Applications').symlink_to('/Applications')
(staging / install_name).write_text(install_text, encoding='utf-8')
dmg = root / f'outputs/AnF-Books-macOS-{version}-{arch}.dmg'
if dmg.exists():
    dmg.unlink()
# hdiutil intermittently fails 'Resource busy' while the system indexes the
# freshly staged folder (seen on CI, macos-15-intel); that is transient, so
# retry a bounded number of times instead of failing the whole package.
for attempt in range(6):
    made = subprocess.run([hdiutil, 'create', '-volname', 'AnF Books', '-srcfolder', str(staging),
                           '-ov', '-format', 'UDZO', str(dmg)], capture_output=True, text=True)
    if made.returncode == 0:
        break
    if 'Resource busy' not in (made.stderr or '') or attempt == 5:
        raise SystemExit(f"hdiutil create failed: {(made.stderr or made.stdout or '').strip()}")
    if dmg.exists():
        dmg.unlink()
    time.sleep(5 * (attempt + 1))
digest = hashlib.sha256(dmg.read_bytes()).hexdigest()
(dmg.with_suffix('.dmg.sha256')).write_text(f'{digest}  {dmg.name}\n', encoding='utf-8')
print(f'macOS package verified: {dmg.name} {dmg.stat().st_size:,} bytes, sha256 {digest}; '
      f'ad-hoc signed, not notarized.')
