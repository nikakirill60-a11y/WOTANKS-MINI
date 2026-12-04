"""Rebuild the offline ZIP from the assets the game actually uses, not the source tree."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
START = ("CITY TANKS 1.7 — проверочная сборка\n\n"
         "Распакуйте архив целиком и откройте index.html в современном браузере с WebGL 2. "
         "Для игры не нужен интернет. Папки assets, js, css, models и vendor должны оставаться рядом.\n\n"
         "На заставке выберите «Вход», «Регистрация» (через интернет) или «Гость» (без сети). "
         "У каждого свой локальный ангар. Вернуться на заставку: «Профиль → К выбору входа».\n"
         "Нажмите «Режим» для выбора выезда, затем «В бой». "
         "Пополнить запас можно в ангаре кнопкой «Снаряды и снаряжение».\n"
         "Все правила, цены и управление — в UPDATE-1.7.txt. Ангар основного сайта не меняется.\n")


class EntryAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'script' and 'src' in attrs:
            self.paths.add(attrs['src'])
        if tag == 'link' and attrs.get('rel') in ('stylesheet', 'icon'):
            self.paths.add(attrs['href'])


def runtime_files():
    assets = EntryAssets()
    assets.feed((ROOT / 'index.html').read_text(encoding='utf-8'))
    files = {'index.html', 'README.md', 'UPDATE-1.7.txt', 'UPDATE-1.6.txt', 'UPDATE-1.5.1.txt', 'UPDATE-1.5.txt', 'UPDATE-1.4.3.txt', 'UPDATE-1.4.2.txt', 'docs/clip-times.md', 'docs/national-vehicles.tsv', 'docs/batch25-vehicles.tsv', 'docs/british-vehicles.tsv', 'docs/british-special-vehicles.tsv', 'docs/hungarian-supply.tsv', 'assets/depot-entry.webp', 'vendor/three.LICENSE', 'vendor/supabase-auth.LICENSE', 'vendor/realtime.LICENSE', 'vendor/tslib.LICENSE'} | assets.paths
    files.add('js/depot-desk.js')  # Loaded on demand for an eligible online session.
    files.update(p.relative_to(ROOT).as_posix() for p in (ROOT / 'assets/flags').glob('*.webp'))
    files.update(p.relative_to(ROOT).as_posix() for p in (ROOT / 'assets/fonts').iterdir() if p.suffix in ('.woff2', '.txt'))
    for sector in ('city','field','desert','port','quarry','frost','burgstadt','cape','sawmill','airfield'):
        files.add(f'assets/sectors/{sector}.webp')
    files.update(p.relative_to(ROOT).as_posix() for p in (ROOT / 'assets/profile').glob('*.svg'))
    files.add('assets/ornaments/winter-yard.svg')
    files.update(f'assets/ornaments/{toy}.webp' for toy in ('gingerbread', 'deer', 'fir', 'bauble'))
    countries = ('ussr', 'germany', 'france', 'sweden', 'usa', 'japan', 'hungary', 'uk')
    for crate in ('basic', 'premium', 'collection', 'ornament', 'golden', 'insignia', *(f'national-{c}' for c in countries)):
        for pose in ('', '-open', '-motion'):
            files.add(f'assets/crates/{crate}{pose}.webp')
    for model in (ROOT / 'models').glob('*.mesh.js'):
        files.add('models/' + model.name)
        files.add('models/' + model.name.removesuffix('.mesh.js') + '.webp')
    return sorted(files)


if __name__ == '__main__':
    files = runtime_files()
    for name in files:
        if not (ROOT / name).is_file() or not (ROOT / name).resolve().is_relative_to(ROOT):
            raise ValueError(f'Invalid runtime asset: {name}')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'CITY-TANKS.zip',
                        help='Output archive path (default: CITY-TANKS.zip at the repository root)')
    output = parser.parse_args().output
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, 'w', compression=ZIP_DEFLATED, compresslevel=9) as z:
        for name in files:
            z.write(ROOT / name, name)
        z.writestr('СТАРТ.txt', START)
    with ZipFile(output) as z:
        assert z.testzip() is None
    print(f'{output.name}: {len(files)+1} files · {output.stat().st_size:,} bytes')
