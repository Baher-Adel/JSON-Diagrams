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
  "title": "Order Checkout Architecture",
  "boundary": "«system» commerce-api",
  "legend": [{ "label": "Core", "tone": "cyan" }, { "label": "Adapters", "tone": "emerald" }],
  "rows": [
    [
      { "id": "svc", "stereo": "component", "title": "OrderOrchestrator", "tone": "cyan", "lines": ["• Validates & reserves", "! Bottleneck note"] },
      { "id": "ctx", "stereo": "object", "title": "PaymentContext", "tone": "amber", "tinted": true, "lines": ["• Scoped idempotency key"] }
    ],
    [
      { "id": "stripe", "stereo": "adapter", "title": "Stripe Gateway", "tone": "emerald", "lines": ["• Card authorize + capture"] },
      { "id": "warehouse", "stereo": "adapter", "title": "Warehouse Service", "tone": "cyan", "lines": ["• Regional SKU reservation"] }
    ]
  ],
  "edges": [
    { "from": "svc", "to": "ctx", "label": "binds per request", "tone": "amber" },
    { "from": "svc", "to": "stripe", "interface": "IPaymentGateway", "tone": "emerald" },
    { "from": "svc", "to": "warehouse", "interface": "IInventoryReserve", "tone": "cyan", "dashed": true }
  ]
}
```

Lines beginning with `!` render highlighted in `--jds-rose` as callout warnings.

**Layout rules.** Every node sizes to its own content: the box takes the width its title and longest body line need (up to an equal share of the row) and the height its wrapped text needs. Shorter boxes center vertically beside taller ones, and the row re-centers when no edge label needs the space. Same-row edge labels size the gap between their two columns. Edge labels render after all edge paths, so a crossing edge never strikes through a label.

### B. `class-diagram`
Use for data models, DB tables/schemas, Protocols, and object relationships.

```json
{
  "type": "class-diagram",
  "title": "PaymentContext & RetryPolicy Structure",
  "rows": [
    [
      {
        "id": "ctx",
        "stereo": "interface",
        "title": "PaymentContext",
        "tone": "violet",
        "fields": ["+ orderId: string", "+ idempotencyKey: string", "+ currency: Currency"],
        "methods": []
      },
      {
        "id": "policy",
        "stereo": "class",
        "title": "RetryPolicy",
        "tone": "cyan",
        "fields": ["- maxAttempts: number"],
        "methods": ["+ nextDelay(attempt): number"]
      }
    ]
  ],
  "relations": [
    { "from": "ctx", "to": "policy", "kind": "composes", "label": "1 per checkout request", "tone": "violet" }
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
  "title": "Placing Order #ORD-4021",
  "actors": ["Storefront UI", "Commerce API", "PostgreSQL", "Stripe"],
  "items": [
    { "from": "Storefront UI", "to": "Commerce API", "label": "1. POST /orders/checkout", "tone": "cyan" },
    {
      "band": "Transaction",
      "label": "order_id = ORD-4021",
      "tone": "amber",
      "hops": [
        { "from": "Commerce API", "to": "PostgreSQL", "label": "2. Lock cart & check key", "tone": "amber" },
        { "from": "PostgreSQL", "to": "Commerce API", "label": "3. Draft order row", "async": true, "tone": "violet" }
      ]
    },
    { "from": "Commerce API", "to": "Stripe", "label": "4. POST /v1/charges", "tone": "emerald" },
    { "from": "Stripe", "to": "Commerce API", "label": "5. 200 ch_91a4", "async": true, "tone": "emerald" }
  ]
}
```

Set `"from": "API", "to": "API"` for a self-call loop.

### D. `state-diagram`
Use for order lifecycles, job state machines, and retry/error transitions.

```json
{
  "type": "state-diagram",
  "title": "Order Fulfillment Lifecycle",
  "columns": 4,
  "states": [
    { "id": "draft", "label": "Draft Cart", "kind": "initial", "detail": "Awaiting checkout", "tone": "cyan" },
    { "id": "paid", "label": "Confirmed", "kind": "terminal", "detail": "Captured + reserved", "tone": "emerald" },
    { "id": "hold", "label": "Retry Hold", "kind": "normal", "detail": "Gateway timeout", "tone": "amber" },
    { "id": "cancelled", "label": "Cancelled", "kind": "error", "detail": "Stock released", "tone": "rose" }
  ],
  "transitions": [
    { "from": "draft", "to": "paid", "label": "capture 200", "tone": "emerald" },
    { "from": "paid", "to": "paid", "label": "idempotent retry", "tone": "cyan" },
    { "from": "paid", "to": "hold", "label": "settlement pending", "tone": "amber", "dashed": true },
    { "from": "hold", "to": "cancelled", "label": "retry cap reached", "tone": "rose" }
  ]
}
```

### E. `flow-lanes`
Zero-SVG horizontal branch lanes that scroll/stack cleanly on mobile.

```json
{
  "type": "flow-lanes",
  "title": "Fraud & Risk Gate Branches",
  "lanes": [
    {
      "nodes": [
        { "title": "Low-Risk Order", "detail": "Score 12 / 100", "tone": "cyan", "edge": "allow" },
        { "title": "Instant Capture", "detail": "Stripe + Warehouse", "tone": "emerald" }
      ]
    },
    {
      "nodes": [
        { "title": "High-Risk Order", "detail": "Score 91 / 100", "tone": "amber", "edge": "hold", "dashed": true },
        { "title": "Manual Review", "detail": "No automatic capture", "tone": "rose" }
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
  "title": "Idempotent Checkout Walkthrough",
  "steps": [
    {
      "label": "Reserve Stock",
      "title": "Step 1: Reserve Warehouse Stock",
      "badge": "Soft lock",
      "tone": "cyan",
      "description": "Locks inventory and runs [[checkout_method]].",
      "bullets": ["Prevents overselling during flash sales."],
      "stateTitle": "Request Context",
      "state": "order_id: ORD-4021\nwarehouse: eu-west-1"
    }
  ]
}
```

### G. `ui-mockup`
Faux browser/app UI preview comparing panel states, fields, and enabled/disabled buttons.

```json
{
  "type": "ui-mockup",
  "title": "Checkout Summary Panel",
  "url": "https://shop.example.com/checkout/ORD-4021",
  "badge": "State Diff",
  "tone": "violet",
  "panels": [
    {
      "title": "Order #ORD-4021 (Ready)",
      "badge": "in_stock: true",
      "tone": "emerald",
      "note": "Checkout actions stay active.",
      "fields": [{ "label": "Total", "value": "$129.00 USD" }],
      "actions": [{ "label": "Place Order", "tone": "cyan" }]
    },
    {
      "title": "Order #ORD-4022 (Backordered)",
      "badge": "in_stock: false",
      "tone": "rose",
      "note": "Place Order button disabled.",
      "actions": [{ "label": "Place Order", "tone": "rose", "disabled": true }]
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
  "checkout_method": {
    "kind": "method",
    "label": "OrderOrchestrator.placeOrder()",
    "source": "src/orders/order_orchestrator.ts:142",
    "tone": "cyan",
    "hover": "Short 1-2 sentence overview shown immediately on hover.",
    "detail": {
      "signature": "async placeOrder(cart: Cart, ctx: PaymentContext): Promise<OrderReceipt>",
      "summary": "Expanded explanation shown on click.",
      "bullets": ["Checks idempotency key before charging the card."],
      "diagram": { "type": "sequence-diagram", "actors": ["Caller", "Orchestrator"], "items": [] }
    }
  }
}
```

- **Hover:** shows the floating `.jds-popover` with `kind`, `label`, `source`, and `hover` overview.
- **Click:** opens `.jds-modal` with the pre-generated `signature`, `summary`, `bullets`, and nested `detail.diagram` (or pins the popover if no `detail` block is defined).

---

## 7. Customizing Design Tokens (`src/css/tokens.css`)

Anyone can change colors, typography (`rem`/`em`), border radii, dot-grid spacing, or scrollbar thumb colors by editing **`src/css/tokens.css`** or passing `--tokens my-brand-tokens.css` to the CLI. All tokens use the `--jds-*` prefix so host-site styles stay untouched.
