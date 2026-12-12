"""Package the Linux Electron app into a .tar.gz with a shell launcher.

Mirrors work/package-independent.py (Windows): the official Electron Linux
runtime plus the final ThingsBook reader and the native core, laid out so
the launcher can run it with no install step. No SpeechBridge.exe and no
ProviderProtection.exe — both are Windows-only; Linux uses the free Piper
voice and the profile key instead (see main.cjs and vendor/vault.js).
"""
from pathlib import Path
import shutil, tarfile, json
root = Path(__file__).resolve().parents[1]
desktop = root / 'work/thingsbook-desktop'
dist = desktop / 'node_modules/electron/dist'
assert (dist / 'electron').exists(), 'Electron runtime is missing'
version = json.loads((desktop / 'package.json').read_text())['version']
pkg = root / 'work/linux-package'
if pkg.exists():
    shutil.rmtree(pkg)
pkg.mkdir(parents=True)
# Electron runtime (skip the default app and non-English locales).
for p in sorted(dist.rglob('*')):
    if not p.is_file():
        continue
    relative = p.relative_to(dist).as_posix()
    if relative == 'resources/default_app.asar':
        continue
    if relative.startswith('locales/') and p.stem not in ('en-US', 'en-GB'):
        continue
    dest = pkg / relative
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(p, dest)
# The app.
for p in sorted((desktop / 'web').rglob('*')):
    if p.is_file():
        dest = pkg / 'resources/app/web' / p.relative_to(desktop / 'web').as_posix()
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
# Every desktop .cjs module ships (see package-independent.py: a hand-kept
# list dropped modules main.cjs requires and the packaged app crashed).
for p in sorted(desktop.glob('*.cjs')):
    shutil.copy2(p, pkg / 'resources/app' / p.name)
for name in ('custom-voice.py', 'narration_text.py', 'package.json', 'icon.ico'):
    shutil.copy2(desktop / name, pkg / 'resources/app' / name)
shutil.copy2(desktop / 'native/thingsbook-core', pkg / 'resources/thingsbook-core')
for p in (desktop / 'native-licenses').rglob('*'):
    if p.is_file():
        dest = pkg / 'resources/native-licenses' / p.relative_to(desktop / 'native-licenses').as_posix()
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
# The shell launcher.
shutil.copy2(desktop / 'linux/anf-books.sh', pkg / 'anf-books')
(pkg / 'anf-books').chmod(0o755)
(pkg / 'electron').chmod(0o755)
(pkg / 'resources/thingsbook-core').chmod(0o755)
archive = root / f'outputs/AnF-Books-Linux-{version}.tar.gz'
top = f'AnF-Books-Linux-{version}'
with tarfile.open(archive, 'w:gz', format=tarfile.PAX_FORMAT) as bundle:
    bundle.add(pkg, arcname=top, recursive=True)
with tarfile.open(archive, 'r:gz') as bundle:
    names = bundle.getnames()
    import re
    for req in re.findall(r"require\('\.\/([\w-]+\.cjs)'\)", (desktop / 'main.cjs').read_text(encoding='utf-8')):
        assert f'{top}/resources/app/{req}' in names, req + ' required by main.cjs is missing from the Linux package'
    for required in (f'{top}/anf-books', f'{top}/electron', f'{top}/resources/app/main.cjs', f'{top}/resources/thingsbook-core'):
        assert required in names, f'{required} missing from the Linux package'
    assert all(not name.startswith('/') and '..' not in name.split('/') for name in names)
print(f'Linux package verified: {archive.stat().st_size:,} bytes; official Electron plus final ThingsBook reader and native core.')
