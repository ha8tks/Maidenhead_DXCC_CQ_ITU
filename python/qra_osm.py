#!/usr/bin/env python3
"""2-, 4- or 6-character Maidenhead locator -> code(s), read from a .bin file: qra_osm.bin (DXCC entities),
cq_osm.bin (CQ zones) or itu_osm.bin (ITU zones). Format: README.md of Maidenhead-DXCC_osm.

    from qra_osm import QraOsm
    q = QraOsm('data/qra_osm.bin')
    q.lookup('JN')          # all codes of the 2-character field (several when a border crosses it)
    q.lookup('JN97KM')      # [239]
    q.lookup('KP00NH')      # [5, 224]  (a border cell: Aland Is. and Finland)

Command line:  python qra_osm.py data/qra_osm.bin JN97KM KP00NH ...
"""
import struct
import sys
import zlib


class QraOsm:
    def __init__(self, path):
        with open(path, 'rb') as f:
            self.b = f.read()
        magic = self.b[:8]
        if magic == b'QRA6RLE1':
            self.rows, ncombos, coff, self.roff = struct.unpack_from('<4I', self.b, 8)
            self.row_start = struct.unpack_from('<%dI' % (self.rows + 1), self.b, 24)
        elif magic == b'QRA6RLE2':   # row groups, raw-deflate compressed (format: README.md)
            self.rows, ncombos, self.k, ng = struct.unpack_from('<4I', self.b, 8)
            self.group_start = struct.unpack_from('<%dI' % (ng + 1), self.b, 24)
            self.data_off = 24 + 4 * (ng + 1)
            coff = self.data_off + self.group_start[ng]
            self.roff = None
        else:
            raise ValueError('not a QRA6RLE file: %s' % path)
        self.cache = {}
        self.combos = [()]
        p = coff
        for _ in range(ncombos):
            n, p = self._varint(p)
            c = []
            for _ in range(n):
                d, p = self._varint(p)
                c.append(d)
            self.combos.append(tuple(c))

    def _varint(self, p, b=None):
        b = self.b if b is None else b
        v = s = 0
        while True:
            x = b[p]
            p += 1
            v |= (x & 127) << s
            s += 7
            if x < 128:
                return v, p

    def segments(self, y):
        """row y as segments covering x = 0..4319: (east ends + 1, combo ids); combo 0 = no code"""
        r = self.cache.get(y)
        if r is not None:
            return r
        if self.roff is not None:   # QRA6RLE1
            e, c, x = [], [], 0
            a, z = self.row_start[y], self.row_start[y + 1]
            if z > a:
                n, p = self._varint(self.roff + a)
                for _ in range(n):
                    sk, p = self._varint(p)
                    ln, p = self._varint(p)
                    cid, p = self._varint(p)
                    if sk:
                        x += sk
                        e.append(x)
                        c.append(0)
                    x += ln
                    e.append(x)
                    c.append(cid)
            if x < 4320:
                e.append(4320)
                c.append(0)
            r = (e, c)
            self.cache[y] = r
            return r
        g = y // self.k   # QRA6RLE2: decode the whole group of the row
        d = zlib.decompress(self.b[self.data_off + self.group_start[g]:self.data_off + self.group_start[g + 1]], -15)
        p, prev = 0, None
        for yy in range(g * self.k, min((g + 1) * self.k, self.rows)):
            e, c = [], []
            if prev is None:
                n, p = self._varint(p, d)
                x = 0
                for _ in range(n):
                    v, p = self._varint(p, d)
                    x += v
                    e.append(x)
                    v, p = self._varint(p, d)
                    c.append(v)
            else:
                op, p = self._varint(p, d)
                if op == 3:
                    e, c = prev
                else:
                    i = x = 0
                    while op != 4:
                        n, p = self._varint(p, d)
                        if op == 0:
                            for _ in range(n):
                                z, p = self._varint(p, d)
                                x = prev[0][i] + (-((z + 1) >> 1) if z & 1 else z >> 1)
                                e.append(x)
                                c.append(prev[1][i])
                                i += 1
                        elif op == 1:
                            i += n
                        else:
                            for _ in range(n):
                                v, p = self._varint(p, d)
                                x += v
                                e.append(x)
                                v, p = self._varint(p, d)
                                c.append(v)
                        op, p = self._varint(p, d)
            prev = (e, c)
            self.cache[yy] = prev
        return self.cache[y]

    @staticmethod
    def cell_xy(loc):
        l = loc.strip().upper()[:6]
        if len(l) != 6 or not ('A' <= l[0] <= 'R' and 'A' <= l[1] <= 'R' and l[2:4].isdigit()
                               and 'A' <= l[4] <= 'X' and 'A' <= l[5] <= 'X'):
            return None
        return ((ord(l[0]) - 65) * 240 + int(l[2]) * 24 + ord(l[4]) - 65,
                (ord(l[1]) - 65) * 240 + int(l[3]) * 24 + ord(l[5]) - 65)

    @classmethod
    def cell_range(cls, loc):
        """(x0, x1, y0, y1) of a 2-character field, a 4-character square or a 6-character cell (8 / 10 characters:
        the first 6 count), x0 <= x < x1; None when the locator is invalid."""
        l = loc.strip().upper()
        if len(l) in (2, 4) and 'A' <= l[0] <= 'R' and 'A' <= l[1] <= 'R' and (len(l) == 2 or l[2:4].isdigit()):
            x, y = (ord(l[0]) - 65) * 240, (ord(l[1]) - 65) * 240
            if len(l) == 2:
                return x, x + 240, y, y + 240
            x, y = x + int(l[2]) * 24, y + int(l[3]) * 24
            return x, x + 24, y, y + 24
        if len(l) not in (6, 8, 10) or (len(l) >= 8 and not l[6:8].isdigit()) or \
                (len(l) == 10 and not ('A' <= l[8] <= 'X' and 'A' <= l[9] <= 'X')):
            return None
        c = cls.cell_xy(l)
        return None if c is None else (c[0], c[0] + 1, c[1], c[1] + 1)

    def lookup(self, loc):
        """DXCC codes of the field / square / cell (2, 4 or 6 characters; of 8 or 10 the first 6 count): every code whose
        area it overlaps, sorted; [] = sea / no DXCC / invalid."""
        r = self.cell_range(loc)
        if r is None:
            return []
        x0, x1, y0, y1 = r
        out = set()
        for y in range(y0, min(y1, self.rows)):
            e, c = self.segments(y)
            st = 0
            for end, cid in zip(e, c):
                if st >= x1:
                    break
                if end > x0 and cid:
                    out.update(self.combos[cid])
                st = end
        return sorted(out)

if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit('usage: qra_osm.py <qra_osm.bin> <locator> [...]')
    q = QraOsm(sys.argv[1])
    for l in sys.argv[2:]:
        print(l, q.lookup(l))
