"""Local preflight and optional ZIP creation. No network, tags or pushes."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
FILES = ('manifest.json', 'background.js', 'content.js', 'content.css', 'popup.html',
         'popup.js', 'popup.css', 'LICENSE', 'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png')


def check(ok, message):
    if not ok:
        raise SystemExit(message)


def read(name):
    return (ROOT / name).read_text(encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, help='Write a new archive outside the repository')
    args = parser.parse_args()
    manifest = json.loads(read('manifest.json'))
    version = manifest['version']
    check(re.fullmatch(r'\d+\.\d+\.\d+', version), 'Expected a three-part version')
    filename = f'Local-Translator-{version}.zip'
    for name in FILES:
        path = ROOT / name
        check(path.is_file() and path.resolve() == path, f'Missing or linked: {name}')
    assets = {manifest['background']['service_worker'], manifest['action']['default_popup'],
              *manifest['icons'].values(), *manifest['action']['default_icon'].values()}
    for entry in manifest['content_scripts']:
        assets.update(entry.get('js', []))
        assets.update(entry.get('css', []))
    assets.update(re.findall(r'(?:src|href)="([^"]+)"', read('popup.html')))
    check(not assets.difference(FILES), f'Unpackaged dependencies: {assets.difference(FILES)}')
    for name, other in [('README.md', 'README.zh-CN.md'), ('README.zh-CN.md', 'README.md')]:
        text = read(name)
        for marker in (f'href="{other}"', f'/releases/download/v{version}/{filename}',
                       f'/releases/tag/v{version}', 'CHANGELOG.md'):
            check(marker in text, f'{name}: missing {marker}')
        for link in re.findall(r'(?:\]\(|(?:href|src)=")([^)"]+)', text):
            if not link.startswith(('https://', '#')):
                check((ROOT / link.split('#')[0]).is_file(), f'{name}: missing {link}')
    headings = re.findall(r'^## \[(.*?)\] - (.+)$', read('CHANGELOG.md'), re.M)
    check(headings and headings[0][0] == version and re.fullmatch(r'\d{4}-\d{2}-\d{2}', headings[0][1]),
          'The first changelog entry must match the manifest and have a release date')
    for name in FILES:
        if name.endswith('.js'):
            subprocess.run(['node', '--check', name], cwd=ROOT, check=True)
    for cmd in (['node', 'test-collect.js'], ['node', '--test', 'tests/regression.cjs']):
        subprocess.run(cmd, cwd=ROOT, check=True)
    print(f'Preflight OK: {filename}, {len(FILES)} files')
    if args.out is None:
        return
    out = args.out.resolve()
    check(ROOT not in (out, *out.parents), 'Use a directory outside the checkout')
    out.mkdir(parents=True, exist_ok=True)
    archive = out / filename
    with zipfile.ZipFile(archive, 'x', zipfile.ZIP_DEFLATED) as z:
        for name in FILES:
            z.writestr(name, (ROOT / name).read_bytes())
    with zipfile.ZipFile(archive) as z:
        check(z.testzip() is None and tuple(z.namelist()) == FILES and
              all(z.read(n) == (ROOT / n).read_bytes() for n in FILES), 'ZIP verification failed')
    print(hashlib.sha256(archive.read_bytes()).hexdigest(), archive)


if __name__ == '__main__':
    main()
