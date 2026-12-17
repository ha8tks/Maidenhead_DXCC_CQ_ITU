// Reader for the .dat files (qra_osm.dat: DXCC entities, cq_osm.dat: CQ zones, itu_osm.dat: ITU zones):
// Maidenhead locator (2, 4 or 6 characters; of 8 or 10 the first 6 count) -> code(s). Format: README.md. MIT license.
//   const q = await QraDat.load('data/cq_osm.dat');   q.lookup('JN97KM')  // [15]   q.lookup('JN')  // every zone of JN
//   from text you already have: const q = new QraDat(text);
// The file is read once into rectangles of 6-character cells, kept per 2-character field.
class QraDat {
  static async load(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ': HTTP ' + r.status);
    return new QraDat(await r.text());
  }
  // x, y (6-character cells, 0..4319 from west / south) and the size of the named field / square / cell
  static corner(t) {
    let x = (t.charCodeAt(0) - 65) * 240, y = (t.charCodeAt(1) - 65) * 240, w = 240;
    if (t.length >= 4) { x += +t[2] * 24; y += +t[3] * 24; w = 24; }
    if (t.length === 6) { x += t.charCodeAt(4) - 65; y += t.charCodeAt(5) - 65; w = 1; }
    return [x, y, w];
  }
  constructor(text) {
    this.fields = new Map();   // field index (0..323) -> [x0, x1, y0, y1, code, ...]
    const B = /^([A-R]{2}(?:\d\d)?(?:[A-X]{2})?)(?:-([A-R]{2}(?:\d\d)?))?(?:\[\{(.*)\}\])?$/;
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line || line[0] === '#') continue;
      const i = line.indexOf(':'), code = +line.slice(0, i), rest = line.slice(i + 1).trim();
      for (const blk of rest.slice(1, -1).split(', ')) {
        const m = B.exec(blk.trim());
        if (!m) throw new Error('bad block: ' + blk);
        const [x0, y0, w] = QraDat.corner(m[1]), [x1, y1] = m[2] ? QraDat.corner(m[2]) : [x0, y0];
        if (m[3] === undefined) { this.add(x0, x1 + w, y0, y1 + w, code); continue; }
        for (const r of m[3].split(';')) {   // one square with its cells: rectangles of the last two letters
          const [s, e] = r.includes('-') ? r.split('-') : [r, r];
          this.add(x0 + s.charCodeAt(0) - 65, x0 + e.charCodeAt(0) - 64, y0 + s.charCodeAt(1) - 65, y0 + e.charCodeAt(1) - 64, code);
        }
      }
    }
  }
  add(x0, x1, y0, y1, code) {
    for (let fx = Math.floor(x0 / 240); fx <= Math.floor((x1 - 1) / 240); fx++)
      for (let fy = Math.floor(y0 / 240); fy <= Math.floor((y1 - 1) / 240); fy++) {
        const k = fx * 18 + fy; if (!this.fields.has(k)) this.fields.set(k, []);
        this.fields.get(k).push(x0, x1, y0, y1, code);
      }
  }
  /** [x0, x1, y0, y1] of the field / square / cell (x0 <= x < x1), or null when the locator is invalid */
  static range(loc) {
    const l = String(loc).trim().toUpperCase();
    if (!/^[A-R]{2}(?:\d\d(?:[A-X]{2}(?:\d\d(?:[A-X]{2})?)?)?)?$/.test(l)) return null;
    const [x, y, w] = QraDat.corner(l.slice(0, 6)); return [x, x + w, y, y + w];
  }
  static valid(loc) { return QraDat.range(loc) !== null; }
  /** codes of the field / square / cell: every code whose area it overlaps, sorted; [] = none / invalid */
  lookup(loc) {
    const r = QraDat.range(loc);
    if (!r) return [];
    const [x0, x1, y0, y1] = r, a = this.fields.get(Math.floor(x0 / 240) * 18 + Math.floor(y0 / 240)) || [], out = new Set();
    for (let i = 0; i < a.length; i += 5) if (a[i] < x1 && x0 < a[i + 1] && a[i + 2] < y1 && y0 < a[i + 3]) out.add(a[i + 4]);
    return [...out].sort((p, q) => p - q);
  }
}
if (typeof module !== 'undefined') module.exports = QraDat;
