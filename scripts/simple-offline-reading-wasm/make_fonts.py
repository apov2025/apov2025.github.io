#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""网页模拟器默认用霞鹜臻楷：从完整字体裁出两份。
Make LXGW ZhenKai the web simulator's default font by cutting two subsets from the full font.

  builtin.ttf   界面字体，替换固件里嵌的 builtin.ttf：原界面字体的全部字符，加上自带书的书名和作者。
                Interface font, replacing the firmware's embedded builtin.ttf: every character of the original
                interface font plus the built-in books' titles and authors.
  霞鹜臻楷.ttf   阅读字体，放进机身 /flash/fonts（唯一的一个）：自带书和说明书用到的字、界面字、GB2312 一级字。
                Reading font, the only one in internal /flash/fonts: characters used by the built-in books and
                guides, the interface characters, and GB2312 level 1.

需要 fontTools：pip install fonttools / Needs fontTools: pip install fonttools
用法 / Usage: make_fonts.py <full ZhenKai .ttf> <firmware dir> <device: pico|metalio> <out dir>
"""
import glob, html, os, re, sys, zipfile
from fontTools import subset
from fontTools.ttLib import TTFont

source, fw, device, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)

ui = set(TTFont(os.path.join(fw, 'main/assets/builtin.ttf')).getBestCmap())

books, titles = set(), set()
manual = 'metalio' if device == 'metalio' else 'pico'
for path in glob.glob(f'{fw}/builtin/pico/books/*.epub') + glob.glob(f'{fw}/builtin/{manual}/manual/*.epub'):
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if not name.endswith(('.xhtml', '.html', '.htm', '.opf', '.ncx')):
                continue
            raw = z.read(name).decode('utf-8', 'ignore')
            books |= set(map(ord, html.unescape(re.sub(r'<[^>]+>', ' ', raw))))
            if name.endswith('.opf'):
                for tag in ('title', 'creator'):
                    for value in re.findall(rf'<dc:{tag}[^>]*>(.*?)</dc:{tag}>', raw, re.S):
                        titles |= set(map(ord, html.unescape(value)))

gb2312_level1 = set()
for hi in range(0xB0, 0xD8):
    for lo in range(0xA1, 0xFF):
        try:
            gb2312_level1.add(ord(bytes([hi, lo]).decode('gb2312')))
        except UnicodeDecodeError:
            pass
ascii_ = set(range(0x20, 0x7F))


def cut(unicodes, path):
    options = subset.Options()
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.notdef_outline = True
    options.hinting = False
    font = subset.load_font(source, options)
    s = subset.Subsetter(options)
    s.populate(unicodes=sorted(unicodes))
    s.subset(font)
    subset.save_font(font, path, options)
    have = set(TTFont(path).getBestCmap())
    missing = ''.join(chr(c) for c in sorted(unicodes - have) if c > 0x7F and chr(c).isprintable())
    print(f'{os.path.basename(path)}: {len(have)} characters, {os.path.getsize(path) // 1024} KB'
          + (f'; not in ZhenKai: {missing}' if missing else ''))


cut(ui | titles | ascii_, os.path.join(out, 'builtin.ttf'))
cut(ui | books | gb2312_level1 | ascii_, os.path.join(out, '霞鹜臻楷.ttf'))
