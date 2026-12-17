# Attribution

Brewsense itself is **MIT** open source. Coffee search uses only open data /
open-source services — no proprietary coffee APIs or paid SERP scrapers.

## Specialty roaster catalog

`public/data/specialty.json` is a curated open list of specialty bags (starting
with Counter Culture Coffee year-round coffees such as **Forty-Six**), built
from publicly listed product titles/tags on the roaster’s storefront. Brewsense
is not affiliated with Counter Culture Coffee.

## Open Food Facts (retail caf / decaf search)

Live bag search calls the public [Open Food Facts](https://world.openfoodfacts.org/)
API:

- Project & server software: open source ([GitHub](https://github.com/openfoodfacts/openfoodfacts-server))
- Product database: **Open Database License (ODbL)**
- Free, no API key; contributors retain rights under ODbL share-alike

Contains: “Data from Open Food Facts — https://openfoodfacts.org — ODbL”

## Coffee Quality Institute review data

Specialty catalog beans are derived from:

- [jldbc/coffee-quality-database](https://github.com/jldbc/coffee-quality-database)
- Original source: Coffee Quality Institute review pages (scraped January 2018)

Trimmed fields are vendored in `public/data/coffees.json` via
`scripts/build-coffee-data.mjs`.

## Libraries

| Package | License | Use |
| --- | --- | --- |
| React / Vite | MIT | App shell |
| idb | ISC | IndexedDB wrapper |
| tesseract.js | Apache-2.0 | Bag label OCR |
| @zxing/browser | Apache-2.0 / MIT | Barcode scanning |

## External tools (not bundled)

| Tool | License | Use |
| --- | --- | --- |
| [MIFARE Classic Tool](https://github.com/ikarus23/MifareClassicTool) | GPLv3 | Write dumps to physical tags on Android |

## Community Meraki resources

CoffeeSense field conventions reference owner documentation such as
[Rotary Pumpers Meraki recipes](https://rotarypumpers.com/pages/meraki-recipes/)
(unofficial community project).
