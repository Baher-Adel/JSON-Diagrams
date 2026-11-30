# json-diagram-sdk

Zero-dependency JSON-to-HTML/SVG diagram SDK with **injectable custom HTML tags**, **editable CSS tokens**, **8 structural/behavioral/UI diagram types**, **hover + click-to-expand code tooltips**, and **pre-exported Markdown**.

## Architecture

- **JSON (`*.json`)** defines diagram layout, nodes, edges, steps, UI mockups, and tooltips.
- **Tokens CSS (`src/css/tokens.css`)** owns all colors, fonts, `rem`/`em` scale, radii, and scrollbars (`--jds-*` variables). Edit only this file to re-theme every diagram.
- **Components CSS (`src/css/components.css`)** owns layout and interactive widget styling using only `--jds-*` tokens.
- **HTML Structure** is your own HTML page containing injectable `<json-diagram>` custom tags.
- **SDK Scripts** render and hydrate those tags either at **build time (static HTML CLI)** or **in the browser (Web Component)**.

## Quick Start

### 1. Clone and run tests

```bash
git clone <your-repo-url> json-diagram-sdk
cd json-diagram-sdk
npm test
```

### 2. Mode A — Build-time Static Injection (Recommended for docs, reports, SSR, iframes)

Put `<json-diagram>` tags inside any HTML file (`examples/host-page.html`):

```html
<!doctype html>
<html lang="en" data-jds-style="obsidian" data-jds-theme="dark">
<head>
  <meta charset="utf-8" />
  <title>Architecture Docs</title>
  <json-diagram-tokens />
  <json-diagram-styles />
</head>
<body>
  <json-diagram src="./diagrams/enrichment-components.json" />
  <json-diagram name="request_sequence" />
  <json-diagram-runtime />
</body>
</html>
```

Inject static HTML/SVG + tooltips + pre-exported Markdown:

```bash
node bin/inject.mjs examples/host-page.html dist/host-page.built.html \
  --data examples/diagrams/bundle.json \
  --md dist/host-page.built.md
```

Swap theme or pass your own custom `tokens.css`:

```bash
node bin/inject.mjs examples/host-page.html dist/clear-plan.html \
  --data examples/diagrams/bundle.json \
  --style clear-plan --theme light

node bin/inject.mjs examples/host-page.html dist/brand.html \
  --tokens ./my-brand-tokens.css
```

### 3. Mode B — Live Browser Web Component SDK (Zero build step)

Drop `tokens.css`, `components.css`, and `src/browser.mjs` into any page served over HTTP (see `examples/browser-live.html`):

```html
<link rel="stylesheet" href="../src/css/tokens.css" />
<link rel="stylesheet" href="../src/css/components.css" />

<json-diagram src="./diagrams/request-sequence.json"></json-diagram>

<script type="module" src="../src/browser.mjs"></script>
```

### 4. Programmatic Node.js API

```js
import { renderDiagramHtml, renderDiagramMarkdown, injectIntoHtml } from "json-diagram-sdk";

const html = renderDiagramHtml(diagramJson, { style: "clear-plan", theme: "light" });
const md = renderDiagramMarkdown(diagramJson);
```

## Documentation

- Complete JSON format & custom tags reference: [docs/json-reference.md](./docs/json-reference.md)
- Formal JSON Schema (Draft 2020-12): [schemas/diagram.schema.json](./schemas/diagram.schema.json)
- Editable design tokens: [src/css/tokens.css](./src/css/tokens.css)
- Agent usage skill: [skill/SKILL.md](./skill/SKILL.md)
