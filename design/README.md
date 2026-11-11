# Lightning design assets

**Figma file:** https://www.figma.com/design/y6rKjRnemfHBZoI4P0r3pP (personal team "Hirusha Chamod's team")

## In Figma now (page "Design System")

| Section | Contents |
| --- | --- |
| 00 Cover | Title, index |
| 01 UX principles | 10 principles for a run club app, with sources |
| 02 Colour | 17 semantic tokens aliasing 19 primitives, contrast ratios, Pacer (blue) theme |
| 03 Typography | 15 Fredoka text styles |
| 04 Space, radius, size | Spacing, radius and touch-target tokens |
| 05 Effects + motion | 4 effect styles, motion and flash-safety rules |
| 06 Icons | 24 icon components (`icon/*`) |
| 07 Components | Button, Pill, Tab, Input, Check-in button, Proximity meter, Stat, Runner row, Clan card, Notice, Event card, Panel, Nav item, Nav bar |

Variables: collections `Primitives`, `Color`, `Spacing`, `Radius`, `Size`, each with WEB code syntax matching the CSS variables in `apps/web/src/app/globals.css`. The Starter plan allows one mode per collection, so the Blue "Pacer" theme is documented as swatches rather than a variable mode.

## Illustrations (`illustrations/*.svg`)

360 x 280, flat three-colour style (cream `#FDFCF8`, pacer blue `#1B46C2`, navy shadow `#091843`, yellow `#F2B705` accent) for use on the red canvas. Each SVG carries its alt text in `<title>`.

| File | Use | Alt text |
| --- | --- | --- |
| arrival.svg | Sign-in, check-in opens | A runner bursting through a finish arch marked with a lightning bolt. |
| location-ping.svg | Location permission primer, proximity screen | A phone showing a map pin with a bolt, surrounded by dashed location rings. |
| clan-flags.svg | Clan pages, clan setup | Three clan flags in blue, cream and yellow, each with a lightning bolt. |
| group-run.svg | Runner home, clan totals | Three runners in yellow, cream and blue running side by side. |
| no-runs-yet.svg | Empty state: no registered runs | An empty calendar with a dotted route leading to a yellow flag. |
| no-signal.svg | GPS off or weak, offline (pair with a fallback) | A map pin with a yellow line through it, meaning no location signal. |
| qr-fallback.svg | Door fallback when GPS fails | A phone showing a QR code inside yellow scan corners, with a check mark. |
| celebration.svg | Check-in success, clan reveal (animate gently, never strobe) | A large cream lightning bolt in a blue circle with radiating lines and confetti. |

To add them to Figma, run the development plugin in `figma-plugin/` (see its README). It also builds the App Views reference screens. Or drag the SVG files onto the "Illustrations" page by hand (they import as editable vectors).
