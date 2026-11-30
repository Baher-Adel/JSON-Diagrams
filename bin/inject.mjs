#!/usr/bin/env node
/**
 * json-diagram-inject CLI (bin/inject.mjs)
 *
 * Replaces <json-diagram>, <json-diagram-tokens>, <json-diagram-styles>, and
 * <json-diagram-runtime> tags in any host HTML file with pre-rendered diagrams,
 * CSS tokens, component styles, tooltip modals, and pre-exported Markdown.
 *
 * Usage:
 *   node bin/inject.mjs <template.html> <output.html> \
 *     [--data bundle.json] [--tokens custom-tokens.css] \
 *     [--style obsidian|clear-plan] [--theme dark|light] [--md output.md]
 */

import fs from "node:fs";
import path from "node:path";
import { injectIntoHtml } from "../src/index.mjs";

const cliArgs = process.argv.slice(2);
const templatePath = cliArgs[0];
const outputHtmlPath = cliArgs[1];

if (!templatePath || !outputHtmlPath) {
  console.error(
    "Usage: json-diagram-inject <template.html> <output.html> [--data bundle.json] [--tokens tokens.css] [--style obsidian|clear-plan] [--theme dark|light] [--md output.md]"
  );
  process.exit(2);
}

function readOption(flagName) {
  const flagIdx = cliArgs.indexOf(flagName);
  return flagIdx !== -1 ? cliArgs[flagIdx + 1] : null;
}

const dataBundlePath = readOption("--data");
const customTokensPath = readOption("--tokens");
const styleOverride = readOption("--style") || "";
const themeOverride = readOption("--theme") || "";
const outputMdPath = readOption("--md");

const templateHtml = fs.readFileSync(templatePath, "utf8");
const parsedBundle = dataBundlePath ? JSON.parse(fs.readFileSync(dataBundlePath, "utf8")) : {};

const injectionOutcome = injectIntoHtml(templateHtml, {
  baseDir: path.dirname(path.resolve(templatePath)),
  data: parsedBundle,
  tokensPath: customTokensPath ? path.resolve(customTokensPath) : null,
  style: styleOverride,
  theme: themeOverride,
});

fs.mkdirSync(path.dirname(path.resolve(outputHtmlPath)), { recursive: true });
fs.writeFileSync(outputHtmlPath, injectionOutcome.html, "utf8");

if (outputMdPath) {
  fs.mkdirSync(path.dirname(path.resolve(outputMdPath)), { recursive: true });
  fs.writeFileSync(outputMdPath, injectionOutcome.markdown, "utf8");
}

console.log(
  `Injected ${injectionOutcome.diagramCount} diagram(s) and ${injectionOutcome.tooltipCount} tooltip(s) into ${outputHtmlPath} (${Buffer.byteLength(injectionOutcome.html, "utf8")} B)` +
    (outputMdPath ? ` + MD ${outputMdPath}` : "")
);
