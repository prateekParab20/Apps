# Brewsense

Open-source Meraki espresso companion: CQI coffee DB, recipe dial-ins, bag scan,
and a **separate** Android MIFARE Classic tag-writer flow for CoffeeSense.

**Unofficial — not affiliated with Meraki.**

## Features

- Search **specialty roasters** (Counter Culture Forty-Six & more), **Open Food
  Facts** (ODbL caf/decaf), and ~1,300 CQI coffees; lock recipes to the active bag
- Suggest full Meraki dial-ins: dose, grind, brew temp, brew size/yield, ratio,
  shot time, pre-infusion (3/4 bar, 5–15 s), milk/steam, americano hot water
- Style templates on Brew — applied to your selected bag; rate after the shot
- Local dial model (`brewsense-dial-v1`) tweaks grind/temp/PI from your ratings
- Personal library (IndexedDB) + camera OCR / barcode scan to add bags
- **Demo send** preview (labeled Demo — no radio write)
- **Write Tag** tab: export `.mct` / JSON / profile card + Android MCT steps

## NFC reality

Meraki’s CoffeeSense pad **reads** MIFARE Classic 1K tags. Stock Android cannot
emulate Classic as a bag. Brewsense exports a dump; you write it with
[MIFARE Classic Tool](https://github.com/ikarus23/MifareClassicTool), then tap
the **tag** on the machine.

## Develop

```bash
npm install
node scripts/build-coffee-data.mjs /path/to/arabica_data_cleaned.csv  # optional refresh
npm run dev
```

```bash
npm run build
npm run preview
```

### Deploy

- **Vercel (same pattern as StrongLean):** from `brewApp/`, link a Vercel project with
  root directory `brewApp`, framework Vite, output `dist`. Production alias e.g.
  `meraki-brewsense.vercel.app` (`brewsense.vercel.app` may already be taken).
  ```bash
  cd brewApp && npx vercel --prod
  ```
  Anonymous temp: `npx vercel deploy --temporary` then claim the URL to keep it.
- **GitHub Pages:** `npm run build:pages`, commit `dist/`, merge to `main`.  
  Live at `https://prateekparab20.github.io/Apps/brewApp/dist/`

## License

MIT — see `LICENSE`, `NOTICE`, and `ATTRIBUTION.md`.
