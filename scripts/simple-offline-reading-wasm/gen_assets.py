#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Generate WebAssembly assembly that embeds the firmware's EMBED_FILES assets under the same
_binary_<name>_start / _end symbols ESP-IDF provides (each followed by a NUL byte, as on the device)."""
import os, sys
asset_dir, out = sys.argv[1], sys.argv[2]
assets = [("lock_4bpp_bin", "lock_4bpp.bin"), ("loading_4bpp_bin", "loading_4bpp.bin"),
          ("builtin_ttf", "builtin.ttf"), ("reading_md", "reading.md")]
lines = []
for name, fn in assets:
    path = os.path.join(asset_dir, fn)
    size = os.path.getsize(path)
    lines += [f'.section .rodata.{name},"",@',
              f'.globl _binary_{name}_start', f'.globl _binary_{name}_end',
              '.p2align 4',
              f'_binary_{name}_start:', f'.incbin "{path}"', f'.size _binary_{name}_start, {size}',
              f'_binary_{name}_end:', '.byte 0', f'.size _binary_{name}_end, 1', '']
open(out, 'w').write('\n'.join(lines))
