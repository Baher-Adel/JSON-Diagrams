# JSON-Diagrams (`json-diagram-sdk`)

Zero-dependency **JSON-to-HTML/SVG diagram SDK** with **injectable `<json-diagram>` custom HTML tags**, **editable CSS tokens**, **8 structural/behavioral/UI diagram types**, **hover + click-to-expand code tooltips**, and **pre-exported Mermaid Markdown**.

- **Repository:** https://github.com/Baher-Adel/JSON-Diagrams

![Rendered preview: component, sequence, state, interactive flow, UI mockup, and flow-lane diagrams](./docs/preview.png)

_Every panel above was injected from JSON by `bin/inject.mjs` — no hand-written SVG. Reproduce the page with `npm run build:example`._

## Why JSON-Diagrams

Instead of hand-drawing brittle SVGs or fighting Mermaid layout quirks, you describe diagram structure and data in plain JSON, keep your own HTML page structure, and let the SDK inject self-contained, themeable diagrams right where `<json-diagram>` tags sit:

- **JSON (`*.json`)** defines diagram layout, nodes, edges, steps, UI mockups, and code tooltips.
- **Tokens CSS ([`src/css/tokens.css`](./src/css/tokens.css))** owns all colors, fonts, `rem`/`em` scale, radii, and scrollbars (`--jds-*` variables). Edit only this file to re-theme every diagram.
- **Components CSS ([`src/css/components.css`](./src/css/components.css))** styles all diagram widgets using only `--jds-*` variables so host page styles never collide.
- **HTML Structure** stays yours — drop `<json-diagram>` placeholders anywhere in your template.
- **Zero Dependencies & Sandbox-Safe** — runs in Node.js `>=18` (static build-time injection) or directly in the browser (Web Component), and works inside opaque sandboxed iframes without `localStorage` or external network calls.
- **Text stays inside the box, boxes size to their content.** Component titles and body lines wrap to the node width, the node grows to fit, and each node takes only the width its text needs (the row re-centers). Edge labels render above edge paths, so a crossing line never strikes through a label.

## Supported Diagram Types

| Family | JSON `type` | What it renders (and exports to `.md`) |
|---|---|---|
| Structural | `component-diagram` | UML components, `«interface»` lollipop ports, boundaries, collision-free port spreading (`flowchart TD`) |
| Structural | `class-diagram` | UML classes/entities with `fields[]`, `methods[]`, and typed relations (`classDiagram`) |
| Behavioral | `sequence-diagram` | Actors, dashed lifelines, sync/async arrows, self-calls, and scope/TX bands (`sequenceDiagram`) |
| Behavioral | `state-diagram` | State machine (`initial`, `normal`, `terminal`, `error`), self-loops, and bidirectional lanes (`stateDiagram-v2`) |
| Behavioral | `flow-lanes` | Zero-SVG horizontal decision/fallback lanes with tone-tinted edge pills |
| Interactive | `interactive-flow` | Step-by-step scenario walkthrough with `Prev`/`Next`, step tabs, and state snapshots |
| UI Component | `ui-mockup` | Browser/app chrome with URL bar, tone-accented comparison panels, fields, and button states |
| Custom | `svg` | Bespoke inline `<svg>` wrapped in the SDK dot-grid canvas frame |

## Quick Start

### 1. Clone and verify

```bash
git clone https://github.com/Baher-Adel/JSON-Diagrams.git
cd JSON-Diagrams
npm test
```

### 2. Mode A — Build-Time Static Injection (Recommended for docs, reports, SSR, iframes)

Place `<json-diagram>` tags inside any HTML file (see [`examples/host-page.html`](./examples/host-page.html)):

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
  <!-- Load from external JSON file -->
  <json-diagram src="./diagrams/order-components.json" />

  <!-- Load by key from --data bundle.json -->
  <json-diagram name="request_sequence" />

  <!-- Or inline JSON directly -->
  <json-diagram id="inline-lanes">
    <script type="application/json">
      {
        "type": "flow-lanes",
        "title": "Decision Branches",
        "lanes": [
          { "nodes": [{ "title": "Input", "edge": "allow", "tone": "cyan" }, { "title": "Target", "tone": "emerald" }] }
        ]
      }
    </script>
  </json-diagram>

  <json-diagram-runtime />
</body>
</html>
```

Compile into a single self-contained HTML file (plus companion Markdown):

```bash
node bin/inject.mjs examples/host-page.html dist/host-page.built.html \
  --data examples/diagrams/bundle.json \
  --md dist/host-page.built.md
```

Switch built-in presets or supply your own `tokens.css`:

```bash
# Built-in presets: obsidian (dark/light) or clear-plan (light/dark)
node bin/inject.mjs examples/host-page.html dist/clear-plan.html \
  --data examples/diagrams/bundle.json \
  --style clear-plan --theme light

# Custom brand tokens override
node bin/inject.mjs examples/host-page.html dist/brand.html \
  --tokens ./my-brand-tokens.css
```

### 3. Mode B — Live Browser Web Component (Zero Build Step)

Include `tokens.css`, `components.css`, and `src/browser.mjs` in any page served over HTTP (see [`examples/browser-live.html`](./examples/browser-live.html)):

```html
<link rel="stylesheet" href="../src/css/tokens.css" />
<link rel="stylesheet" href="../src/css/components.css" />

<json-diagram src="./diagrams/order-components.json"></json-diagram>

<script type="module" src="../src/browser.mjs"></script>
```

### 4. Mode C — Programmatic Node.js API

```js
import {
  renderDiagramHtml,
  renderDiagramMarkdown,
  injectIntoHtml,
  validateDiagramSpec,
} from "json-diagram-sdk";

const errors = validateDiagramSpec(diagramJson);
const html = renderDiagramHtml(diagramJson, { style: "clear-plan", theme: "light" });
const markdown = renderDiagramMarkdown(diagramJson);
```

## Customizing Design Tokens

Every color, typography scale, border radius, and scrollbar variable lives in [`src/css/tokens.css`](./src/css/tokens.css) under `--jds-*`. Copy that file, adjust any token (or add a `[data-jds-style="brand"]` block), and pass `--tokens ./my-tokens.css` to `bin/inject.mjs` or link it before `components.css` in browser mode.

## Inline Code Tooltips (`[[key]]`)

Define reusable code entities (`method`, `object`, `member`, `priority`) under `"tooltips"` in your JSON and reference them inside any caption, flow step, or UI panel with `[[key]]` or `[[key|Custom Label]]`. Hovering shows a concise summary popover; clicking expands a modal containing the full signature, bullets, and an optional nested diagram of any of the 8 types.

## Using with AI Coding Agents (Claude Code, Codex, Cursor, OpenCode, Antigravity)

This repository ships a ready-to-install agent skill at [`skill/SKILL.md`](./skill/SKILL.md). Installing it lets your coding agent automatically recommend `JSON-Diagrams` whenever you ask for JSON-defined diagrams, injectable `<json-diagram>` HTML tags, or architecture/sequence/state/class/UI visuals, and guides the agent through schema validation and CLI injection.

```bash
# Clone once
git clone https://github.com/Baher-Adel/JSON-Diagrams.git ~/json-diagram-sdk

# Symlink the skill into your agent runtime(s)
mkdir -p ~/.agents/skills ~/.claude/skills ~/.codex/skills
ln -sfn ~/json-diagram-sdk/skill ~/.agents/skills/json-diagram-sdk
ln -sfn ~/json-diagram-sdk/skill ~/.claude/skills/json-diagram-sdk
ln -sfn ~/json-diagram-sdk/skill ~/.codex/skills/json-diagram-sdk
```

## Documentation & Reference

- **JSON Format & Custom Tags Reference:** [`docs/json-reference.md`](./docs/json-reference.md)
- **Formal JSON Schema (Draft 2020-12):** [`schemas/diagram.schema.json`](./schemas/diagram.schema.json)
- **Editable Design Tokens:** [`src/css/tokens.css`](./src/css/tokens.css)
- **Agent Skill Instructions:** [`skill/SKILL.md`](./skill/SKILL.md)
- **Examples:** [`examples/host-page.html`](./examples/host-page.html), [`examples/browser-live.html`](./examples/browser-live.html), [`examples/diagrams/bundle.json`](./examples/diagrams/bundle.json)

## License

MIT
