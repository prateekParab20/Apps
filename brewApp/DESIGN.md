# Brewsense design system

Clear, finished surfaces. Light mode follows specialty-coffee references on [Sqrap](https://www.sqrap.com/designs.md?q=coffee) such as [SEY Coffee](https://www.seycoffee.com/) and [Coffee Roasting Man](https://coffeeroastingman.rs/): a pale page, white cards, dark type. The brew list follows [Cofi](https://native-index-gilt.vercel.app/apps/cofi) on Native Index: labeled facts, one accent, high contrast. [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) recipe and cafe rows keep brown as the accent, on cream or white.

Screen references: **not Mobbin**. Prefer OSS — [Monet.Design](https://github.com/monet-design/monet-registry),
[Sqrap](https://github.com/jaequery/sqrap), [Screen Commons](https://github.com/lmdevv/screen-commons),
[Native Index](https://github.com/r69shabh/native-index).

## Style

Solid surfaces, hairline borders, and dark ink. Espresso or honey is reserved for the selected drink and the primary action. Cards, forms, header, and nav stay opaque so measurements stay easy to read.

## Color

| Role | Light | Dark |
|------|-------|------|
| Background | `#f4f3f0` paper | `#111110` charcoal |
| Elevated | `#ffffff` | `#1c1b19` |
| Ink | `#1a1816` | `#f5f3f0` |
| Muted | `#5c5854` | `#b7b2ab` |
| Accent (CTA / active) | `#3f2a22` espresso | `#e0b56a` honey |
| Warm highlight | `#8f5a28` | `#e0b56a` |

Avoid: a brown page wash, frosted low-contrast cards, forest green, neon, purple→indigo gradients.

## Type

- Display: **Fraunces**
- UI: **DM Sans**
- Brand name lives in the app header; each tab has its own page title

## Motion

- Ease: `cubic-bezier(0.22, 1, 0.36, 1)`
- Card hover lift + staggered recipe reveal
- Respect `prefers-reduced-motion`

## Components

- Chips: pill; active = solid accent
- Drink chips: light track; the selected drink is solid espresso or honey
- Current dial: labeled Dose, Ratio, Grind, Temp, Time, and Pre-infusion
- Theme toggle: Light / Dark / Auto, compact in the header
- Recipe cards expand in place: summary → full Meraki dial grid + Brew / Rate / Save / NFC in a 2-column action grid
- Library beans and saved dial-ins use the same expand pattern
- App shell: header, scrolling main, and tab bar share the viewport so content never sits under the nav
- Drink chips wrap; Library tools sit in a compact toolbar
- Brew stays on the drink, the current dial, and one recipe list. Bags are picked on Beans. Suggested appears once.
- Beans shows one catalog at a time: Mine, Roasters, Cupped, Retail. Search looks across all of them.
