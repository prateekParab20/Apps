# Brewsense design system

Direction from the user’s Tiff reference plus [ui-design](https://github.com/topics/ui-design) templates:
[ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) Soft UI Evolution,
[transitions.dev](https://github.com/Jakubantalik/transitions.dev) motion patterns,
[anti-slop](https://github.com/miqdadbadjuber/anti-slop) (no purple glow / generic AI chrome).

## Style

**Soft UI Evolution** — soft shadows, subtle depth, calming, organic radii. Wellness energy, espresso product.

## Color

| Role | Light | Dark |
|------|-------|------|
| Background | `#f6f1e8` cream paper | `#143028` deep forest |
| Elevated | `#fffcf7` | `#1c3d32` |
| Ink | `#1a2e24` | `#f4efe6` |
| Accent (CTA / active) | `#1f4d3a` forest | `#e8915a` soft sun |
| Warm highlight | `#e8915a` | `#f0b07a` |

Avoid: neon, purple→indigo gradients, flat pure black.

## Type

- Display: **Fraunces** (editorial serif — brand + section titles)
- UI: **DM Sans**
- Brand name is the hero signal on Brew; drink chips stay secondary

## Motion

- Ease: `cubic-bezier(0.22, 1, 0.36, 1)`
- Card hover: 1px lift + shadow deepen (card-resize family)
- Page / panel: short `riseIn` (opacity + 8px Y)
- Respect `prefers-reduced-motion`

## Components

- Chips: pill, soft shadow; active = solid accent fill
- Recipe cards: large radius (~18px), soft inset highlight
- Primary CTA: solid accent, no gradient chrome
- Theme toggle: Light / Dark / Auto (persisted)

## Checklist

- [x] Light + dark modes
- [x] Contrast-minded ink on paper / cream on forest
- [x] Focus-visible rings
- [x] Reduced motion
- [x] SVG nav icons (no emoji icons)
