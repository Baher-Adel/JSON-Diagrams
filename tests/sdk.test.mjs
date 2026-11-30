import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  injectIntoHtml,
  renderDiagramHtml,
  renderDiagramMarkdown,
  validateDiagramSpec,
} from "../src/index.mjs";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testDir, "..");

test("renders all 8 diagram types to HTML and Markdown", () => {
  const bundle = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "examples/diagrams/bundle.json"), "utf8")
  );
  const componentSpec = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "examples/diagrams/enrichment-components.json"), "utf8")
  );

  const allSpecs = [
    componentSpec,
    bundle.diagrams.request_sequence,
    bundle.diagrams.cache_state,
    bundle.diagrams.mssp_walkthrough,
    bundle.diagrams.analyst_ui,
    bundle.tooltips.resolved_credential.detail.diagram,
    {
      type: "flow-lanes",
      title: "Branch Test",
      lanes: [{ nodes: [{ title: "A", edge: "next" }, { title: "B" }] }],
    },
    {
      type: "svg",
      title: "Custom SVG Test",
      svg: '<svg viewBox="0 0 100 40"><rect width="100" height="40" /></svg>',
    },
  ];

  allSpecs.forEach((spec, idx) => {
    const errors = validateDiagramSpec(spec, bundle.tooltips);
    assert.deepEqual(errors, [], `Unexpected validation error for ${spec.type}`);

    const htmlOutput = renderDiagramHtml(spec, { seq: idx + 1, tooltips: bundle.tooltips });
    assert.ok(htmlOutput.includes("jds-root"), `Missing jds-root wrapper for ${spec.type}`);

    const mdOutput = renderDiagramMarkdown(spec, bundle.tooltips);
    assert.ok(mdOutput.length > 10, `Empty Markdown output for ${spec.type}`);
  });
});

test("validateDiagramSpec catches unresolved tooltip references and invalid types", () => {
  const unresolvedErrors = validateDiagramSpec({
    type: "component-diagram",
    caption: "Missing [[ghost_symbol]] reference",
    rows: [],
    edges: [],
  });
  assert.ok(unresolvedErrors.some((msg) => msg.includes("ghost_symbol")));

  const badTypeErrors = validateDiagramSpec({ type: "nonexistent-diagram" });
  assert.ok(badTypeErrors.some((msg) => msg.includes("Unsupported diagram type")));
});

test("injectIntoHtml replaces all custom tags cleanly and embeds tooltips + Markdown", () => {
  const templateHtml = fs.readFileSync(path.join(repoRoot, "examples/host-page.html"), "utf8");
  const bundle = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "examples/diagrams/bundle.json"), "utf8")
  );

  const outcome = injectIntoHtml(templateHtml, {
    baseDir: path.join(repoRoot, "examples"),
    data: bundle,
  });

  assert.equal(outcome.html.includes("<json-diagram"), false, "All <json-diagram*> tags must be replaced");
  assert.equal(outcome.html.includes("data-jds-tokens"), true, "Tokens CSS must be injected");
  assert.equal(outcome.html.includes("data-jds-styles"), true, "Components CSS must be injected");
  assert.equal(outcome.html.includes("data-jds-runtime"), true, "Runtime JS must be injected");
  assert.equal(outcome.html.includes("data-jds-detail=\"enrich_method\""), true, "Tooltip detail templates must be pre-generated");
  assert.ok(outcome.markdown.includes("sequenceDiagram"), "Markdown must include sequenceDiagram");
  assert.ok(outcome.markdown.includes("stateDiagram-v2"), "Markdown must include stateDiagram-v2");
  assert.ok(outcome.tooltipCount >= 2);
});
