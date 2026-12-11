# Local sample — My Ingredients scan (not merged)

Test the hamburger drawer, barcode → Open Food Facts macros, and assumed-vs-actual compare **before** any PR.

## Run

From the repo root:

```bash
python3 -m http.server 8765 --bind 127.0.0.1 -d foodApp
```

Open: **http://127.0.0.1:8765/**  
(Camera APIs work on localhost.)

## Try it

1. Tap **☰** → **My Ingredients** (or go to `#/ingredients`).
2. **Enter barcode** → use sample `3017620422003` (Nutella in Open Food Facts) → **Look up** → **Save**.
3. Or **Scan barcode** with the camera / upload a barcode image (html5-qrcode).
4. If not found: enter macros manually or **OCR label photo** (tesseract.js), then save.
5. Under **Compare to recipe**: pick the saved product, a recipe, and an ingredient line → **Compare macros**.

Personal pantry is stored in `localStorage` on this device only.

## Stack

- Scanner: html5-qrcode (Apache-2.0)
- OCR fallback: tesseract.js (Apache-2.0)
- Macros: Open Food Facts API (free, no key; soft ~15 req/min)
