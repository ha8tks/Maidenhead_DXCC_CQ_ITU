// Reader for the QRA6RLE1 files (qra_osm.bin, cq_osm.bin, itu_osm.bin): 6-character Maidenhead locator ->
// code(s) (DXCC entity, CQ zone or ITU zone). No dependencies; works in any browser.
//   const q = await Qra6Rle.load('data/cq_osm.bin');   q.lookup('JN97KM')  // [15]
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
  /** codes of the cell (6, 8 or 10 characters; the first 6 count); [] = none / invalid */
  lookup(loc) {
    const xy = Qra6Rle.cellXY(loc);
    if (!xy || xy[1] >= this.rows) return [];
    const [x, y] = xy, a = this.rowStart[y], e = this.rowStart[y + 1];
    if (e <= a) return [];
    const p = { p: this.roff + a }, n = this.varint(p);
    let pos = 0;
    for (let i = 0; i < n; i++) {
      pos += this.varint(p); const len = this.varint(p), cid = this.varint(p);
      if (x < pos) return [];
      if (x < pos + len) return this.combos[cid] || [];
      pos += len;
    }
    return [];
  }
}
if (typeof module !== 'undefined') module.exports = Qra6Rle;
