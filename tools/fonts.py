"""The page's two typefaces, cut down to what it writes: site/landing/*.woff2.

    python tools/fonts.py STIXTwoText.ttf inter-latin.woff2

STIX Two Text (github.com/stipub/stixfonts), weight 400: the letters of the headline, read from the page. A changed headline
needs this run again; tests/page.test.mjs says so. Inter, weights 400 to 500: the letters of Basic Latin.
Needs fontTools and brotli. Both faces are under the SIL Open Font License; the texts lie beside the files.
"""
import re
import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

landing = Path(__file__).resolve().parent.parent / 'site/landing'


def cut(source, axes, text, name):
    font = TTFont(source)
    options = Options(layout_features=['kern', 'liga', 'calt', 'ccmp', 'mark', 'locl'], hinting=False, notdef_outline=True, name_IDs=[0, 1, 2, 13, 14])
    subsetter = Subsetter(options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    have = {axis.axisTag for axis in font['fvar'].axes}
    font = instantiateVariableFont(font, {tag: at for tag, at in axes.items() if tag in have})
    font.flavor = 'woff2'
    font.save(landing / name)
    print(name, (landing / name).stat().st_size, 'bytes,', len(font.getBestCmap()), 'characters')


headline = re.sub(r'<[^>]+>', '', re.search(r'<h1>(.*?)</h1>', (landing.parent / 'index.html').read_text('utf-8'), re.S)[1])
cut(sys.argv[1], {'wght': 400}, headline, 'stix-two-text-headline.woff2')
cut(sys.argv[2], {'wght': (400, 500), 'opsz': 14}, ''.join(map(chr, range(0x20, 0x7F))), 'inter-latin.woff2')
