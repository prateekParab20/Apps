# Brewsense design system

Clear, finished surfaces. Light mode follows specialty-coffee references on [Sqrap](https://www.sqrap.com/designs.md?q=coffee) such as [SEY Coffee](https://www.seycoffee.com/) and [Coffee Roasting Man](https://coffeeroastingman.rs/): a pale page, white cards, dark type. The brew list follows [Cofi](https://native-index-gilt.vercel.app/apps/cofi) on Native Index: labeled facts, one accent, high contrast. [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) recipe and cafe rows keep brown as the accent, on cream or white.

Screen references: **not Mobbin**. Prefer OSS — [Monet.Design](https://github.com/monet-design/monet-registry),
[Sqrap](https://github.com/jaequery/sqrap), [Screen Commons](https://github.com/lmdevv/screen-commons),
[Native Index](https://github.com/r69shabh/native-index).

## Style

Pale stone canvas with frosted glass cards, header, and nav. The wash stays visible through the cards so the glass reads. Espresso or honey is reserved for the selected drink and the primary action. Ink stays dark so measurements remain easy to read.

## Color

| Role | Light | Dark |
|------|-------|------|
| Background | `#e3e0da` stone | `#111110` charcoal |
| Elevated | `#ffffff` | `#1c1b19` |
| Ink | `#1a1816` | `#f5f3f0` |
| Muted | `#5c5854` | `#b7b2ab` |
| Accent (CTA / active) | `#3f2a22` espresso | `#e0b56a` honey |
| Warm highlight | `#8f5a28` | `#e0b56a` |

Avoid: a brown page wash, low-contrast type on glass, forest green, neon, purple→indigo gradients.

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
- Current dial lives once, on the card above the selected recipe: Dose is shown to one decimal gram, Yield is a whole gram, plus ratio, grind, brew temp, pre-infusion, and milk when the drink needs it. Adjust turns those cells into steppers so the shot can match the machine. Shot time is a target to watch, not a setting. Group head is named in a note: it holds the brew temperature, and it is not a separate control
- Theme toggle: Light / Dark / Auto, compact in the header
- Recipe list is a name picker. Tapping a recipe opens that dial in a card that rises from below and sits directly above the selected recipe. The list does not repeat the measurements. Tapping the selected recipe again closes the card
- Library saved dial-ins expand in place, because Library has no dial card of its own. Brew never repeats that dial on the recipe row.
- App shell: header, scrolling main, and tab bar share the viewport so content never sits under the nav
- Drink chips wrap; Library tools sit in a compact toolbar
- Brew stays on the drink, the current dial, and one recipe list. Bags are picked on Beans. Suggested appears once. Stars can be whole or half, such as 4.5. A rating of 4 or higher keeps the dial and milk that were liked. Under 4, the same rate panel asks what was off, and the next shot moves from that miss.
- Beans shows one catalog at a time: Mine, Roasters, Cupped, Retail. Search looks across all of them.
