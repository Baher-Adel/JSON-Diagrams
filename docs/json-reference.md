# JSON Diagram Reference

`json-diagram-sdk` separates **layout and diagram data (JSON)** from **design tokens (`tokens.css`)**, **component styling (`components.css`)**, **HTML structure (custom tags)**, and **interactivity (`runtime.js` / `browser.mjs`)**.

---

## 1. Injectable Custom Tags (HTML Structure)

Place these tags anywhere inside your HTML page or layout template:

| Custom tag | What `json-diagram-inject` replaces it with |
|---|---|
| `<json-diagram-tokens />` *(or `<!-- @inject:tokens -->`)* | `<style data-jds-tokens>` containing `src/css/tokens.css` (or your `--tokens` file). Auto-injected before `</head>` if omitted. |
| `<json-diagram-styles />` *(or `<!-- @inject:styles -->`)* | `<style data-jds-styles>` containing `src/css/components.css`. Auto-injected before `</head>` if omitted. |
| `<json-diagram src="./path.json" />` | Loads a JSON diagram file relative to the HTML file and replaces the tag with static HTML/SVG markup. |
| `<json-diagram name="key" />` | Reads `diagrams[key]` from `--data bundle.json` and replaces the tag in place. |
| `<json-diagram><script type="application/json">{...}</script></json-diagram>` | Parses inline JSON and replaces the tag in place. |
| `<json-diagram-runtime />` *(or `<!-- @inject:runtime -->`)* | Tooltip `<template>` blocks, tooltip index JSON, pre-exported Markdown scripts, and `runtime.js`. Auto-injected before `</body>` if omitted. |

### Supported attributes on `<json-diagram>`

- `src="./diagrams/arch.json"` — path (CLI) or URL (browser SDK) to a diagram JSON file.
- `name="request_seq"` — diagram key inside a `--data bundle.json` file (CLI mode).
- `style="obsidian" | "clear-plan" | "brand"` — sets `data-jds-style` for that diagram wrapper.
- `theme="dark" | "light"` — sets `data-jds-theme` for that diagram wrapper.
- `export-md="true" | "false"` — toggles the per-diagram **Export MD** button (default `true`).
- `id="my-diagram"` — filename stem used when downloading Markdown (`my-diagram.md`).

---

## 2. Common Top-Level JSON Fields

Every diagram JSON object shares these fields:

```json
{
  "type": "component-diagram",
  "title": "Human-readable bar title",
  "caption": "Optional footer note with [[tooltip_key|inline terms]].",
  "legend": [{ "label": "Core", "tone": "cyan" }],
  "layout": { "width": 940, "colGap": 56, "rowGap": 62 },
  "tooltips": { }
}
```

Valid `tone` values across all diagrams: `cyan`, `emerald`, `violet`, `amber`, `rose`.

---

## 3. Structural Diagrams

### A. `component-diagram`
Use for services, registries, adapters, network zones, and interface lollipop ports.

```json
{
  "type": "component-diagram",
  "title": "Enrichment Architecture",
  "boundary": "«system» warden-backend",
  "legend": [{ "label": "Core", "tone": "cyan" }, { "label": "Adapters", "tone": "emerald" }],
  "rows": [
    [
      { "id": "svc", "stereo": "component", "title": "EnrichmentService", "tone": "cyan", "lines": ["• Validates & caches", "! Bottleneck note"] },
      { "id": "reg", "stereo": "registry", "title": "ProviderRegistry", "tone": "emerald", "tinted": true, "lines": ["• Dispatches by type_id"] }
    ],
    [
      { "id": "vt", "stereo": "adapter", "title": "VirusTotal v3", "tone": "emerald", "lines": ["• Fixed public host"] },
      { "id": "misp", "stereo": "adapter", "title": "MISP", "tone": "cyan", "lines": ["• Per-tenant URL + TLP"] }
    ]
  ],
  "edges": [
    { "from": "svc", "to": "reg", "label": "resolve", "tone": "cyan" },
    { "from": "reg", "to": "vt", "interface": "IEnrichmentProvider", "tone": "emerald" },
    { "from": "reg", "to": "misp", "interface": "ITlpAware", "tone": "cyan", "dashed": true }
  ]
}
```

Lines beginning with `!` render highlighted in `--jds-rose` as callout warnings.

### B. `class-diagram`
Use for data models, DB tables/schemas, Protocols, and object relationships.

```json
{
  "type": "class-diagram",
  "title": "Credential & Rate-Limiter Structure",
  "rows": [
    [
      {
        "id": "cred",
        "stereo": "dataclass",
        "title": "ResolvedProviderCredential",
        "tone": "violet",
        "fields": ["+ provider: str", "+ company_id: UUID", "+ api_key: SecretStr"],
        "methods": []
      },
      {
        "id": "lim",
        "stereo": "Protocol",
        "title": "RateLimiter",
        "tone": "cyan",
        "fields": ["- _window: deque"],
        "methods": ["+ async acquire() -> None"]
      }
    ]
  ],
  "relations": [
    { "from": "cred", "to": "lim", "kind": "composes", "label": "1 per (provider, company)", "tone": "violet" }
  ]
}
```

Relation `kind`: `implements`, `extends`, `composes`, `uses`.

---

## 4. Behavioral Diagrams

### C. `sequence-diagram`
Use for time-ordered calls across actors, locks, transaction bands, and async callbacks.

```json
{
  "type": "sequence-diagram",
  "title": "Per-Tenant Enrichment Request",
  "actors": ["Analyst UI", "API", "Postgres", "VirusTotal"],
  "items": [
    { "from": "Analyst UI", "to": "API", "label": "1. POST /enrich", "tone": "cyan" },
    {
      "band": "Tenant Lock",
      "label": "company_id = Bank A",
      "tone": "amber",
      "hops": [
        { "from": "API", "to": "Postgres", "label": "2. Load key & cache", "tone": "amber" },
        { "from": "Postgres", "to": "API", "label": "3. Miss + SecretStr", "async": true, "tone": "violet" }
      ]
    },
    { "from": "API", "to": "VirusTotal", "label": "4. GET /ip_addresses/{ip}", "tone": "emerald" },
    { "from": "VirusTotal", "to": "API", "label": "5. 200 stats", "async": true, "tone": "emerald" }
  ]
}
```

Set `"from": "API", "to": "API"` for a self-call loop.

### D. `state-diagram`
Use for cache lifecycles, job state machines, and retry/error transitions.

```json
{
  "type": "state-diagram",
  "title": "Enrichment Cache Row Lifecycle",
  "columns": 4,
  "states": [
    { "id": "miss", "label": "Cache Miss", "kind": "initial", "detail": "No row", "tone": "cyan" },
    { "id": "fresh", "label": "Fresh Hit", "kind": "terminal", "detail": "now < ttl", "tone": "emerald" },
    { "id": "stale", "label": "Stale", "kind": "normal", "detail": "Provider outage", "tone": "amber" },
    { "id": "err", "label": "503 Error", "kind": "error", "detail": "Past stale cap", "tone": "rose" }
  ],
  "transitions": [
    { "from": "miss", "to": "fresh", "label": "200 ok", "tone": "emerald" },
    { "from": "fresh", "to": "fresh", "label": "force_refresh", "tone": "cyan" },
    { "from": "fresh", "to": "stale", "label": "outage", "tone": "amber", "dashed": true },
    { "from": "stale", "to": "err", "label": "expired", "tone": "rose" }
  ]
}
```

### E. `flow-lanes`
Zero-SVG horizontal branch lanes that scroll/stack cleanly on mobile.

```json
{
  "type": "flow-lanes",
  "title": "Egress Gate Branches",
  "lanes": [
    {
      "nodes": [
        { "title": "Public IP", "detail": "185.220.101.4", "tone": "cyan", "edge": "allow" },
        { "title": "Provider Pool", "detail": "VirusTotal + MISP", "tone": "emerald" }
      ]
    },
    {
      "nodes": [
        { "title": "Private RFC1918", "detail": "10.0.4.12", "tone": "amber", "edge": "refuse", "dashed": true },
        { "title": "422 Refused", "detail": "No packet leaves box", "tone": "rose" }
      ]
    }
  ]
}
```

---

## 5. Interactive Flows, UI Mockups & Custom SVG

### F. `interactive-flow`
Step-by-step scenario walkthrough with `Prev` / `Next` controls, step pills, and a side-by-side state/wire snapshot.

```json
{
  "type": "interactive-flow",
  "title": "MSSP Tenant Switch Walkthrough",
  "steps": [
    {
      "label": "Bank A",
      "title": "Step 1: Assume Bank A",
      "badge": "Acting token",
      "tone": "cyan",
      "description": "Mints acting token for Bank A and runs [[enrich_method]].",
      "bullets": ["Audit log records TENANT_CROSS_ACCESS."],
      "stateTitle": "Request Context",
      "state": "company_id: bank-a\nproviders: [virustotal, misp]"
    }
  ]
}
```

### G. `ui-mockup`
Faux browser/app UI preview comparing panel states, fields, and enabled/disabled buttons.

```json
{
  "type": "ui-mockup",
  "title": "Analyst Observable Drawer",
  "url": "https://app.local/incidents/INC-4021",
  "badge": "Before vs After",
  "tone": "violet",
  "panels": [
    {
      "title": "Bank A (Configured)",
      "badge": "enrichable: true",
      "tone": "emerald",
      "note": "Buttons stay active.",
      "fields": [{ "label": "Verdict", "value": "Malicious (6)" }],
      "actions": [{ "label": "Enrich", "tone": "cyan" }]
    },
    {
      "title": "Bank B (No Key)",
      "badge": "enrichable: false",
      "tone": "rose",
      "note": "Enrich button disabled.",
      "actions": [{ "label": "Enrich", "tone": "rose", "disabled": true }]
    }
  ]
}
```

### H. `svg`
Escape hatch for bespoke inline SVG charts wrapped in `.jds-canvas-card` and the dot-grid stage:

```json
{
  "type": "svg",
  "title": "Custom Timeline",
  "svg": "<svg viewBox=\"0 0 600 120\">...</svg>",
  "caption": "Uses CSS variables like var(--jds-cyan) so themes flip automatically."
}
```

---

## 6. Interactive Code Tooltips (`tooltips`)

Define reusable tooltips on any diagram (or in a `--data bundle.json` file) and reference them anywhere inside `caption`, `description`, `bullets`, `note`, or `fields` with `[[key]]` or `[[key|custom word or sentence]]`:

```json
"tooltips": {
  "enrich_method": {
    "kind": "method",
    "label": "ObservableEnrichmentService.enrich()",
    "source": "src/app/services/observable_enrichment_service.py:345",
    "tone": "cyan",
    "hover": "Short 1-2 sentence overview shown immediately on hover.",
    "detail": {
      "signature": "async def enrich(self, obs: Observable) -> EnrichedObservableView",
      "summary": "Expanded explanation shown on click.",
      "bullets": ["Validates public scope before network I/O."],
      "diagram": { "type": "sequence-diagram", "actors": ["Caller", "Service"], "items": [] }
    }
  }
}
```

- **Hover:** shows the floating `.jds-popover` with `kind`, `label`, `source`, and `hover` overview.
- **Click:** opens `.jds-modal` with the pre-generated `signature`, `summary`, `bullets`, and nested `detail.diagram` (or pins the popover if no `detail` block is defined).

---

## 7. Customizing Design Tokens (`src/css/tokens.css`)

Anyone can change colors, typography (`rem`/`em`), border radii, dot-grid spacing, or scrollbar thumb colors by editing **`src/css/tokens.css`** or passing `--tokens my-brand-tokens.css` to the CLI. All tokens use the `--jds-*` prefix so host-site styles stay untouched.
