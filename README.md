# Maidenhead_DXCC_CQ_ITU_6char — locator → DXCC, CQ zone, ITU zone

**Live demo:** <https://ha8tks.github.io/Maidenhead_DXCC_CQ_ITU_6char/>

For 8- and 10-character locators (about 20 × 20 m squares along the borders and coasts) see
[Maidenhead_DXCC_CQ_ITU_10char](https://github.com/ha8tks/Maidenhead_DXCC_CQ_ITU_10char).

One demo page (`index.html`, HTML + JavaScript, no server code): for a 2-, 4- or 6-character Maidenhead locator
(field, square or cell) it shows the DXCC entities, the CQ zones and the ITU zones it overlaps (one each inside an
area, several on a border). A cell with no DXCC entity is not on land: the page says so.

The three lookup files come from their own repositories (with their readers and description):

| File | From |
|---|---|
| `data/qra_osm.bin`, `data/qra_osm.dat`, `data/dxcc_names.json` | [Maidenhead-DXCC_osm](https://github.com/ha8tks/Maidenhead-DXCC_osm) |
| `data/cq_osm.bin`, `data/cq_osm.dat` | [Maidenhead-CQ_osm](https://github.com/ha8tks/Maidenhead-CQ_osm) |
| `data/itu_osm.bin`, `data/itu_osm.dat` | [Maidenhead-ITU_osm](https://github.com/ha8tks/Maidenhead-ITU_osm) |
| `python/qra_osm.py`, `php/QraOsmLookup.php`, `js/qra6rle.js` | the `.bin` reader (Python, PHP, JavaScript; the same for all three files) |
| `python/qra_dat.py`, `php/QraDat.php`, `js/qradat.js` | the `.dat` reader (same in every repository) |

Run it: serve the folder over http, e.g. `python -m http.server`, then open <http://localhost:8000/>
(browsers do not let a page read local files). Or enable GitHub Pages for the repository.

## Reading the .bin files

The `.bin` files are the compact form (DXCC 141 KB, CQ 33 KB, ITU 30 KB): fast to open, little memory, the demo page
reads them. The same reader opens all three. Example, all three at once:

```python
from qra_osm import QraOsm    # python/
dxcc, cq, itu = (QraOsm('data/%s_osm.bin' % k) for k in ('qra', 'cq', 'itu'))
for loc in ('JN97KM', 'JN97', 'KP00NH'):
    print(loc, dxcc.lookup(loc), cq.lookup(loc), itu.lookup(loc))
# JN97KM [239] [15] [28]
# JN97 [239, 504] [15] [28]
# KP00NH [5, 224] [15] [18]
```
Command line: `python python/qra_osm.py data/cq_osm.bin JN97KM KP00NH`

```php
require 'php/QraOsmLookup.php';
$dxcc = new QraOsm\QraOsmLookup('data/qra_osm.bin');
$cq = new QraOsm\QraOsmLookup('data/cq_osm.bin');
$itu = new QraOsm\QraOsmLookup('data/itu_osm.bin');
echo json_encode([$dxcc->lookup('JN97KM'), $cq->lookup('JN97KM'), $itu->lookup('JN97KM')]);   // [[239],[15],[28]]
```

```js
// <script src="js/qra6rle.js"></script>
const [dxcc, cq, itu] = await Promise.all(['qra', 'cq', 'itu'].map(k => Qra6Rle.load(`data/${k}_osm.bin`)));
console.log(dxcc.lookup('JN97KM'), cq.lookup('JN97KM'), itu.lookup('JN97KM'));   // [239] [15] [28]
```

`lookup()` returns every code the field, square or cell overlaps, sorted; 8- and 10-character locators: the first 6
characters count. An empty result means sea (no DXCC land) or an invalid locator. The `.bin` and `.dat` readers give
the same answers (checked on 4,000 random fields, squares and cells of each file).

### The .bin format

Little endian. The world is 4320 × 4320 cells; `x` = column (longitude), `y` = row (latitude):

```
x = (L0-'A')*240 + D2*24 + (L4-'A')        locator L0 L1 D2 D3 L4 L5
y = (L1-'A')*240 + D3*24 + (L5-'A')
```

```
0   'QRA6RLE2'                      8 bytes
8   uint32 rows (4320), uint32 combos, uint32 K (rows per group, 64), uint32 groups
24  uint32 group_start[groups + 1]  relative to D = 24 + 4*(groups + 1)
D + group_start[g]:       group g (rows g*K .. g*K+K-1), raw deflate (zlib wbits -15)
D + group_start[groups]:  per combo id 1..combos: varint n, n × varint code (DXCC entity / CQ zone / ITU zone)
```

A row is a list of segments (len, combo) covering x = 0..4319 west to east; combo 0 = no code.
Inside an inflated group:

```
first row:    varint nseg, nseg × (varint len, varint combo)
other rows:   varint 3 = the same as the row before; otherwise operations on the row before, ended by 4:
                0 n  copy the next n segments, each followed by a zigzag varint: how far its east end moved
                1 n  drop the next n segments
                2 n  n new segments: n × (varint len, varint combo)
```

Varints are LEB128 (7 bits per byte, high bit = more); zigzag: 0, -1, 1, -2, … = 0, 1, 2, 3, ….
A lookup inflates one group (a few KB) and walks its rows; the readers keep the decoded rows.
The readers also open the older `QRA6RLE1` files (rows not compressed).

## Reading the .dat files

The `.dat` files hold the same data as text (format: see the three source repositories). Example, all three at once:

```python
from qra_dat import QraDat
dxcc, cq, itu = (QraDat('data/%s_osm.dat' % k) for k in ('qra', 'cq', 'itu'))
for loc in ('JN97KM', 'JN97', 'NP'):
    print(loc, dxcc.lookup(loc), cq.lookup(loc), itu.lookup(loc))
# JN97KM [239] [15] [28]
```

```php
require 'php/QraDat.php';
$dxcc = new QraDat('data/qra_osm.dat');
$cq = new QraDat('data/cq_osm.dat');
$itu = new QraDat('data/itu_osm.dat');
echo json_encode([$dxcc->lookup('JN97KM'), $cq->lookup('JN97KM'), $itu->lookup('JN97KM')]);   // [[239],[15],[28]]
```

```js
const [dxcc, cq, itu] = await Promise.all(['qra', 'cq', 'itu'].map(k => QraDat.load(`data/${k}_osm.dat`)));
console.log(dxcc.lookup('JN97KM'), cq.lookup('JN97KM'), itu.lookup('JN97KM'));   // [239] [15] [28]
```

## License

* **Data** (`data/`): derived from OpenStreetMap, © OpenStreetMap contributors, available under the
  [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). If you use it, credit
  “© OpenStreetMap contributors”; a modified database you publish must stay under the ODbL.
* **Code** (`php/`, `python/`, `js/`, `demo/`): MIT, see `LICENSE`.

Made by HA8TKS.
