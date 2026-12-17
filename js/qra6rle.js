// Reader for the QRA6RLE1 files (qra_osm.bin, cq_osm.bin, itu_osm.bin): 2-, 4- or 6-character Maidenhead locator ->
// code(s) (DXCC entity, CQ zone or ITU zone). No dependencies; works in any browser.
//   const q = await Qra6Rle.load('data/cq_osm.bin');   q.lookup('JN97KM')  // [15]   q.lookup('JN')  // [14, 15, ...]
// Format: see README.md. MIT license.
class Qra6Rle {
  static async load(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ': HTTP ' + r.status);
    return new Qra6Rle(await r.arrayBuffer());
  }
  constructor(buf) {
    const u = new Uint8Array(buf), dv = new DataView(buf);
    if (String.fromCharCode(...u.slice(0, 8)) !== 'QRA6RLE1') throw new Error('not a QRA6RLE1 file');
    this.u = u; this.rows = dv.getUint32(8, true);
    const ncombos = dv.getUint32(12, true), coff = dv.getUint32(16, true); this.roff = dv.getUint32(20, true);
    this.rowStart = new Uint32Array(this.rows + 1);
    for (let i = 0; i <= this.rows; i++) this.rowStart[i] = dv.getUint32(24 + 4 * i, true);
    this.combos = [[]]; let p = { p: coff };
    for (let i = 0; i < ncombos; i++) { const n = this.varint(p), c = []; for (let k = 0; k < n; k++) c.push(this.varint(p)); this.combos.push(c); }
  }
  varint(p) { let v = 0, s = 0, b; do { b = this.u[p.p++]; v += (b & 127) * 2 ** s; s += 7; } while (b >= 128); return v; }
  static cellXY(loc) {
    const l = String(loc).trim().toUpperCase().slice(0, 6);
    if (!/^[A-R]{2}[0-9]{2}[A-X]{2}$/.test(l)) return null;
    const c = i => l.charCodeAt(i) - 65;
    return [c(0) * 240 + +l[2] * 24 + c(4), c(1) * 240 + +l[3] * 24 + c(5)];
  }
  /** the cell range of a 2-character field, a 4-character square or a 6-character cell (8 / 10 characters: the
   *  first 6 count): [x0, x1, y0, y1] (x0 <= x < x1), or null when the locator is invalid */
  static range(loc) {
    const l = String(loc).trim().toUpperCase();
    if (/^[A-R]{2}$/.test(l)) { const x = (l.charCodeAt(0) - 65) * 240, y = (l.charCodeAt(1) - 65) * 240; return [x, x + 240, y, y + 240]; }
    if (/^[A-R]{2}[0-9]{2}$/.test(l)) { const x = (l.charCodeAt(0) - 65) * 240 + +l[2] * 24, y = (l.charCodeAt(1) - 65) * 240 + +l[3] * 24; return [x, x + 24, y, y + 24]; }
    if (!/^[A-R]{2}[0-9]{2}[A-X]{2}(?:[0-9]{2}(?:[A-X]{2})?)?$/.test(l)) return null;
    const xy = Qra6Rle.cellXY(l); return [xy[0], xy[0] + 1, xy[1], xy[1] + 1];
  }
  static valid(loc) { return Qra6Rle.range(loc) !== null; }
  /** codes of the field / square / cell: every code whose area it overlaps, sorted; [] = none / invalid */
  lookup(loc) {
    const r = Qra6Rle.range(loc);
    if (!r) return [];
    const [x0, x1, y0, y1] = r, out = new Set();
    for (let y = y0; y < y1 && y < this.rows; y++) {
      const a = this.rowStart[y], e = this.rowStart[y + 1];
      if (e <= a) continue;
      const p = { p: this.roff + a }, n = this.varint(p);
      let pos = 0;
      for (let i = 0; i < n; i++) {
        pos += this.varint(p); const len = this.varint(p), cid = this.varint(p);
        if (pos >= x1) break;
        if (pos + len > x0) for (const c of this.combos[cid] || []) out.add(c);
        pos += len;
      }
    }
    return [...out].sort((a, b) => a - b);
  }
}
if (typeof module !== 'undefined') module.exports = Qra6Rle;
