#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""网页模拟器的小词库：从完整的 offline.dict 里只留自带书和说明书里出现过的词。
A small dictionary for the web simulator: keep only the entries of the full offline.dict whose words
appear in the built-in books and guides.

完整词库约 210 MB，浏览器存不下；书里出现的词只占很小一部分。格式不变（SORDICT1），固件照常读。
The full dictionary is about 210 MB, too large for browser storage; the words in the books are a small
part of it. The format stays SORDICT1, so the firmware reads it as usual.

用法 / Usage: make_dict.py <full offline.dict> <firmware dir> <out .dict>
"""
import glob, html, os, re, struct, sys, unicodedata, zipfile

source, fw, out = sys.argv[1:4]
HEADER = struct.Struct('<8s6I')
ROW = struct.Struct('<64sQII')
LOWER = str.maketrans("ABCDEFGHIJKLMNOPQRSTUVWXYZ’‘", "abcdefghijklmnopqrstuvwxyz''")
HAN_RUN = re.compile(r'[㐀-䶿一-鿿豈-﫿\U00020000-\U000323af]+')
EN_WORD = re.compile(r"[a-z]+(?:['\-][a-z]+)*")
LONGEST_HAN, LONGEST_EN = 12, 5


def normalize(text):
    return unicodedata.normalize('NFKC', text).translate(LOWER)


text = []
for path in sorted(glob.glob(f'{fw}/builtin/pico/books/*.epub') + glob.glob(f'{fw}/builtin/*/manual/*.epub')):
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if name.endswith(('.xhtml', '.html', '.htm')):
                raw = z.read(name).decode('utf-8', 'ignore')
                text.append(normalize(html.unescape(re.sub(r'<[^>]+>', ' ', raw))))
text = '\n'.join(text)

# 书里出现过的中文片段（最长 12 字）和英文词组（最多 5 个词）。
# Chinese spans (up to 12 characters) and English phrases (up to 5 words) that occur in the books.
wanted = set()
for run in HAN_RUN.findall(text):
    for i in range(len(run)):
        for j in range(i + 1, min(len(run), i + LONGEST_HAN) + 1):
            wanted.add(run[i:j])
for line in text.splitlines():
    words = EN_WORD.findall(line)
    for w in words:
        wanted.update(w.split('-'))
        if w.endswith("'s"):
            wanted.add(w[:-2])
    for i in range(len(words)):
        for j in range(i + 1, min(len(words), i + LONGEST_EN) + 1):
            wanted.add(' '.join(words[i:j]))

with open(source, 'rb') as f:
    magic, version, count, header, data, size, zero = HEADER.unpack(f.read(HEADER.size))
    assert magic == b'SORDICT1' and version == 1 and header == HEADER.size
    rows = []
    for _ in range(count):
        key, offset, length, _ = ROW.unpack(f.read(ROW.size))
        key = key.rstrip(b'\0').decode()
        if key in wanted:
            rows.append((key, offset, length))
    # 别名键指向同一条记录：每条记录只写一次。/ Alias keys point at the same record: write each record once.
    records = {}
    for _, offset, length in rows:
        if offset not in records:
            f.seek(offset)
            records[offset] = f.read(length)

start = HEADER.size + len(rows) * ROW.size
moved, blob = {}, bytearray()
for offset in sorted(records):
    moved[offset] = start + len(blob)
    blob += records[offset]
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
with open(out, 'wb') as f:
    f.write(HEADER.pack(b'SORDICT1', 1, len(rows), HEADER.size, start, start + len(blob), 0))
    for key, offset, length in rows:  # 原文件已按键排好序。/ Already sorted by key in the source.
        f.write(ROW.pack(key.encode(), moved[offset], length, 0))
    f.write(blob)
print(f'{os.path.basename(out)}: {len(rows)} of {count} keys, {os.path.getsize(out) // 1024} KB')
