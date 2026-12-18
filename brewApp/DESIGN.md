# Brewsense design system

Soft UI Evolution ([ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)) +
[transitions.dev](https://github.com/Jakubantalik/transitions.dev) motion, with a **coffee** palette
(milk paper, espresso, honey) — not forest wellness green.

Screen references: **not Mobbin**. Prefer OSS — [Monet.Design](https://github.com/monet-design/monet-registry),
[Sqrap](https://github.com/jaequery/sqrap), [Screen Commons](https://github.com/lmdevv/screen-commons).

## Style

Soft shadows, subtle depth, organic radii. Espresso product energy.

## Color

| Role | Light | Dark |
|------|-------|------|
| Background | `#faf6f1` milk paper | `#1a120e` espresso |
| Elevated | `#fffdfb` | `#261a14` |
| Ink | `#2a1810` | `#f6efe7` |
| Accent (CTA / active) | `#5c3a28` espresso | `#d4a05a` honey |
| Warm highlight | `#c9853a` honey | `#e0b46a` |
| Focus panel | `#3f261a` | `#2e1c14` |

Avoid: forest green, neon, purple→indigo gradients, flat pure black.

## Type

- Display: **Fraunces**
- UI: **DM Sans**
- Brand name is the hero signal on Brew

## Motion

- Ease: `cubic-bezier(0.22, 1, 0.36, 1)`
- Card hover lift + staggered recipe reveal
- Respect `prefers-reduced-motion`

## Components

- Chips: pill; active = solid accent
- Focus panel: espresso brown with cream chips
- Theme toggle: Light / Dark / Auto
- Recipe cards expand in place: summary → full Meraki dial grid + Brew / Rate / Save / NFC
- Library beans and saved dial-ins use the same expand pattern
