"""Reader for tinyasr's TZF weight files (format: tinyasr src/model.rs, parse_cursor)."""
import gzip, struct
import numpy as np


def read(path):
    b = gzip.open(path, 'rb').read() if str(path).endswith('.gz') else open(path, 'rb').read()
    p = 4
    magic = b[:4]
    assert magic in (b'TZF2', b'TZF3', b'TZF4', b'TZF5', b'TZF6', b'TZF7'), magic

    def u(fmt):
        nonlocal p
        v = struct.unpack_from('<' + fmt, b, p)[0]
        p += struct.calcsize('<' + fmt)
        return v

    def s():
        nonlocal p
        n = u('H')
        v = b[p:p + n].decode()
        p += n
        return v

    def align():
        nonlocal p
        p += -p % 4

    def take(n):
        nonlocal p
        v = b[p:p + n]
        p += n
        return v

    cfg = {}
    for _ in range(u('I')):
        k = s()
        cfg[k] = u('i')
    text = {}
    if magic != b'TZF2':
        for _ in range(u('I')):
            k = s()
            text[k] = s()
    t, codes = {}, {}
    for _ in range(u('I')):
        k = s()
        integer = u('B') == 1
        nd = u('B')
        dims = [u('I') for _ in range(nd)]
        n = int(np.prod(dims)) if dims else 1
        if not integer:
            align()
            t[k] = np.frombuffer(take(4 * n), '<f4').reshape(dims).copy()
            continue
        bits, group, st = u('B'), u('I'), u('B')
        align()
        rows = dims[0]
        cols = n // rows
        row = -(-cols // group) * group
        total = rows * row
        raw = np.frombuffer(take(total if bits == 8 else (total + 1) // 2), 'u1')
        if bits == 8:
            code = raw.view('i1').astype('f4')
        else:
            code = np.stack([raw & 15, raw >> 4], 1).reshape(-1)[:total].astype('f4') - 8
        align()
        ns = total // group
        sc = np.frombuffer(take(ns * (2 if st == 1 else 4)), '<f2' if st == 1 else '<f4').astype('f4')
        v = (code.reshape(ns, group) * sc[:, None]).reshape(rows, row)[:, :cols]
        t[k] = v.reshape(dims).copy()
        if bits == 4 and group == 64 and len(dims) == 2:
            codes[k] = code.reshape(rows, row), sc.reshape(rows, -1)
    pieces = [s() for _ in range(u('I'))]
    return cfg, text, t, pieces, codes   # codes: 4-bit matrices as (codes, scales per block of 64)
