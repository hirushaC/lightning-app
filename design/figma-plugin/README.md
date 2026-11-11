# Lightning Figma builder (development plugin)

Builds the **Illustrations** and **App Views** pages of the Lightning design file
(https://www.figma.com/design/y6rKjRnemfHBZoI4P0r3pP) from the variables, text styles, effect
styles, icons and components already on its **Design System** page. It runs locally in Figma
desktop, so it is not limited by the Figma MCP tool-call allowance.

## Run it

1. Open the Lightning design file in the **Figma desktop app** (development plugins do not run in the browser).
2. Menu: **Plugins > Development > Import plugin from manifest...** and pick `design/figma-plugin/manifest.json`.
3. Run **Plugins > Development > Lightning: build illustrations + app views**.

`code.js` is committed, so no build step is needed to run it.

## What it builds

| Page | Section | Contents |
| --- | --- | --- |
| Illustrations | Illustrations | 8 components `Illustration/<Name>` from `design/illustrations/*.svg`, each with use and alt text (also in the component description) |
| App Views | Runner app (mobile) | R1 sign in, R2 home, R3 location permission primer, R4 check in (near), R5 you're in (clan reveal), R6 QR fallback, R7 clan (together), R8 no signal. 390 x 844 |
| App Views | Organiser dashboard (web) | W1 attendance (live), W2 door roster (marshal). 1440 x 900 |

Screens use instances of the Design System components and bind fills to the `Color` variables, so
changes to components or tokens flow through.

Re-running is safe: it replaces only the sections it created (matched by exact name) and reuses
existing `Illustration/*` components so instances stay linked. To regenerate the illustrations,
delete the "Illustrations" section first.

If anything cannot be built (a renamed component, a missing variant), the other screens still
build and a **Build report** frame appears to the left of the App Views sections listing the issues.

## Develop

```sh
npm install
npm run typecheck   # regenerates src/illustrations.ts, then tsc against @figma/plugin-typings
npm run build       # regenerates src/illustrations.ts, then bundles src/code.ts to code.js (es2017)
```

Edit an SVG in `design/illustrations/` (keep its `<title>` alt text) and rebuild to update the plugin.
