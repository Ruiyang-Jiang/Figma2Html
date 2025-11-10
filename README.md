# softlight-figma2html

`softlight-figma2html` is a small CLI that turns a Figma document (or a single page/frame) into static HTML + CSS, plus the exported SVG/PNG assets required to make the output visually faithful. It’s meant for quick demos or design audits where you want to inspect the produced DOM/CSS rather than manually recreating screens.

## Highlights

- **Figma REST integration** – fetches `/v1/files/:key` and optionally scopes to a page (`--page`) or a specific node (`--node`).
- **Auto Layout → flexbox** – understands direction, wrap, gap, paddings, `layoutGrow/Shrink/Align`, and HUG/FILL/FIXED combinations. Absolute-positioned children coexist with Auto Layout siblings using offset math.
- **Rich fills** – supports stacked solid colors, linear/radial/diamond/conic gradients, and image paints with `scaleMode` (FILL/FIT/TILE/CROP) translated into the corresponding `background-*` rules.
- **Text fidelity** – parses `characterStyleOverrides + styleOverrideTable`, slicing each TEXT node into `<span>` segments so local font weight/color/decoration survive. `textAutoResize` toggles `white-space`, keeping “this is a test text” in a single line when Figma says so.
- **Effects & strokes** – inner/outside strokes become inset/normal box-shadows; multiple drop/inner shadows stack correctly; `LAYER_BLUR` → `filter`, `BACKGROUND_BLUR` → `backdrop-filter` with a fallback fill.
- **Asset export** – every image fill or vector-only node queues a render via `/v1/images/:key`, downloading into `out/assets/` and wiring up `<img>` references automatically.
- **Verbose logging** – `mappers.ts` and `css.ts` emit step-by-step logs so you can investigate mismatches quickly.

## Requirements

- Node.js 18+  
- A Figma personal access token with read access to the target file  
- The file key (`https://www.figma.com/file/<FILE_KEY>/…`) and optional node id/page name

## Getting Started

```bash
git clone <repo>
cd softlight-figma2html
npm install

# Option 1: .env
cat <<EOF > .env
FIGMA_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxx
FIGMA_FILE_KEY=xxxxxxAbCd
FIGMA_NODE_ID=1:75        # optional
EOF
npm run gen                # uses .env

# Option 2: CLI flags
npm run gen -- \
  --token $FIGMA_TOKEN \
  --file  $FIGMA_FILE_KEY \
  --page  "Landing" \
  --node  1:75
```

When the script finishes you’ll see something like:

```
Wrote out/index.html, styles.css, and 6 asset(s).
```

Open `out/index.html` in a browser and you’ll get a static rendering of the frame. The default template loads Inter from Google Fonts; if your design uses a different typeface, make sure it’s available.

## Output layout

```
out/
├── index.html        # DOM structure mirrors the Figma tree
├── styles.css        # One class per node, deterministic naming
└── assets/           # PNG/SVG exports referenced by the HTML
```

## Mapping cheatsheet

| Figma field                              | CSS counterpart                                                     |
|-----------------------------------------|---------------------------------------------------------------------|
| `layoutMode`, `layoutWrap`, `itemSpacing`| `display:flex`, `flex-direction`, `flex-wrap`, `gap`                |
| `layoutGrow/Shrink`, `layoutAlign`       | `flex-grow`, `flex-shrink`, `align-self`                            |
| `layoutSizing = HUG / FILL / FIXED`      | removes width/height, or sets `100%` when filling                   |
| `absoluteBoundingBox`                   | `position:absolute` offsets from parent                             |
| `fills` (solid/gradients/image)         | stacked `background` layers; image `scaleMode` controls sizing      |
| `strokes + strokeAlign`                 | borders or inset/outset `box-shadow` rings                          |
| `effects`                               | drop/inner shadows + blur/backdrop blur                             |
| `characterStyleOverrides` + table       | inline `<span style="…">` segments preserving overrides             |
| `textAutoResize`                        | `white-space: pre` vs `pre-wrap`                                    |



