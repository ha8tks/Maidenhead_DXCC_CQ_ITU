# Maidenhead_DXCC_CQ_ITU — locator → DXCC, CQ zone, ITU zone

**Live demo:** <https://ha8tks.github.io/Maidenhead_DXCC_CQ_ITU/>

One demo page (`index.html`, HTML + JavaScript, no server code): for a 2-, 4- or 6-character Maidenhead locator
(field, square or cell) it shows the DXCC entities, the CQ zones and the ITU zones it overlaps (one each inside an
area, several on a border). A cell with no DXCC entity is not on land: the page says so.

The three lookup files come from their own repositories (with their lists, readers and description):

| File | From |
|---|---|
| `data/qra_osm.bin`, `data/dxcc_names.json` | [Maidenhead-DXCC_osm](https://github.com/ha8tks/Maidenhead-DXCC_osm) |
| `data/cq_osm.bin` | [Maidenhead-CQ_osm](https://github.com/ha8tks/Maidenhead-CQ_osm) |
| `data/itu_osm.bin` | [Maidenhead-ITU_osm](https://github.com/ha8tks/Maidenhead-ITU_osm) |
| `js/qra6rle.js` | the reader (same in every repository) |

Run it: serve the folder over http, e.g. `python -m http.server`, then open <http://localhost:8000/>
(browsers do not let a page read local files). Or enable GitHub Pages for the repository.

## License

* **Data** (`data/`, `lists/`): derived from OpenStreetMap, © OpenStreetMap contributors, available under the
  [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). If you use it, credit
  “© OpenStreetMap contributors”; a modified database you publish must stay under the ODbL.
* **Code** (`php/`, `python/`, `js/`, `demo/`): MIT, see `LICENSE`.

Made by HA8TKS.
