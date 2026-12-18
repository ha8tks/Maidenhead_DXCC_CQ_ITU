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
| `js/qra6rle.js` | the `.bin` reader (same in every repository) |
| `python/qra_dat.py`, `php/QraDat.php`, `js/qradat.js` | the `.dat` reader (same in every repository) |

Run it: serve the folder over http, e.g. `python -m http.server`, then open <http://localhost:8000/>
(browsers do not let a page read local files). Or enable GitHub Pages for the repository.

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
