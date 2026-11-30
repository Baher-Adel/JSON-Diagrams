/**
 * json-diagram-sdk · Node.js SDK Entrypoint (src/index.mjs)
 *
 * Exports:
 *   - renderDiagramHtml(spec, options)
 *   - renderDiagramMarkdown(spec, tooltips)
 *   - validateDiagramSpec(spec, tooltips)
 *   - injectIntoHtml(templateHtml, options)
 *   - readTokensCss(customPath?) / readComponentsCss() / readRuntimeJs()
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  escapeHtml,
  renderDiagramHtml,
  renderDiagramMarkdown,
  renderTooltipBundleHtml,
  SUPPORTED_DIAGRAM_TYPES,
  validateDiagramSpec,
} from "./renderer.mjs";

const srcDir = path.dirname(fileURLToPath(import.meta.url));

export {
  escapeHtml,
  renderDiagramHtml,
  renderDiagramMarkdown,
  renderTooltipBundleHtml,
  SUPPORTED_DIAGRAM_TYPES,
  validateDiagramSpec,
};

export function readTokensCss(customTokensPath = null) {
  const targetPath = customTokensPath || path.join(srcDir, "css", "tokens.css");
  return fs.readFileSync(targetPath, "utf8");
}

export function readComponentsCss() {
  return fs.readFileSync(path.join(srcDir, "css", "components.css"), "utf8");
}

export function readRuntimeJs() {
  const runtimeSource = fs.readFileSync(path.join(srcDir, "runtime.js"), "utf8");
  if (/<\/script>/i.test(runtimeSource)) {
    throw new Error("runtime.js must not contain a literal closing script tag.");
  }
  new Function(runtimeSource);
  return runtimeSource;
}

function parseTagAttributes(rawAttrString) {
  const parsedAttrs = {};
  const attrRe = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
  let attrMatch;
  while ((attrMatch = attrRe.exec(rawAttrString || "")) !== null) {
    parsedAttrs[attrMatch[1].toLowerCase()] = attrMatch[2] ?? attrMatch[3] ?? "true";
  }
  return parsedAttrs;
}

/**
 * Replace all injectable custom tags in a host HTML template:
 *   - <json-diagram src="..." | name="..." | inline JSON></json-diagram>
 *   - <json-diagram-tokens />  (or <!-- @inject:tokens -->)
 *   - <json-diagram-styles />  (or <!-- @inject:styles -->)
 *   - <json-diagram-runtime /> (or <!-- @inject:runtime -->)
 *
 * Returns { html, markdown, diagramCount, tooltipCount }.
 */
export function injectIntoHtml(templateHtml, options = {}) {
  const baseDir = options.baseDir || process.cwd();
  const dataBundle = options.data || {};
  const sharedTooltips = { ...(dataBundle.tooltips || {}), ...(options.tooltips || {}) };
  const namedDiagrams = dataBundle.diagrams || {};
  const defaultStyle = options.style || "";
  const defaultTheme = options.theme || "";

  let diagramSeq = 0;
  const collectedTooltips = { ...sharedTooltips };
  const exportedMarkdownSections = [];
  const perDiagramMdScripts = [];

  const diagramTagRe =
    /<json-diagram(?=\s|\/|>)([^>]*?)(?:\/>|>([\s\S]*?)<\/json-diagram>)/gi;

  let transformedHtml = templateHtml.replace(diagramTagRe, (_, rawAttrStr, innerContent) => {
    const attrs = parseTagAttributes(rawAttrStr);
    let diagramSpec = null;

    if (attrs.src) {
      const resolvedJsonPath = path.resolve(baseDir, attrs.src);
      diagramSpec = JSON.parse(fs.readFileSync(resolvedJsonPath, "utf8"));
    } else if (attrs.name) {
      diagramSpec = namedDiagrams[attrs.name];
      if (!diagramSpec) {
        throw new Error(`Named diagram "${attrs.name}" not found in --data bundle.`);
      }
    } else if (innerContent && innerContent.trim()) {
      const scriptMatch = innerContent.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i);
      const rawJsonBody = scriptMatch ? scriptMatch[1].trim() : innerContent.trim();
      diagramSpec = JSON.parse(rawJsonBody);
    } else {
      throw new Error("<json-diagram> requires src=\"...\", name=\"...\", or inline JSON body.");
    }

    if (diagramSpec.tooltips && typeof diagramSpec.tooltips === "object") {
      Object.assign(collectedTooltips, diagramSpec.tooltips);
    }

    const validationErrors = validateDiagramSpec(diagramSpec, collectedTooltips);
    if (validationErrors.length > 0) {
      throw new Error(`Invalid diagram "${attrs.name || attrs.src || diagramSpec.title || "inline"}":\n  - ${validationErrors.join("\n  - ")}`);
    }

    const currentSeq = ++diagramSeq;
    const exportId = attrs.id || attrs.name || `diagram-${currentSeq}`;
    const includeExportMd = attrs["export-md"] !== "false";
    const resolvedStyle = attrs.style || defaultStyle;
    const resolvedTheme = attrs.theme || defaultTheme;

    const diagramMd = renderDiagramMarkdown(diagramSpec, collectedTooltips);
    exportedMarkdownSections.push(diagramMd);
    if (includeExportMd) {
      const safeMd = diagramMd.replace(/<\/script>/gi, "<\\/script>");
      perDiagramMdScripts.push(
        `<script type="text/plain" data-jds-md="${escapeHtml(exportId)}" data-filename="${escapeHtml(exportId)}.md">${safeMd}</script>`
      );
    }

    return renderDiagramHtml(diagramSpec, {
      seq: currentSeq,
      style: resolvedStyle,
      theme: resolvedTheme,
      tooltips: collectedTooltips,
      includeExportMd,
      exportId,
    });
  });

  const tokensCss = readTokensCss(options.tokensPath || null);
  const componentsCss = readComponentsCss();
  const runtimeJs = readRuntimeJs();
  const tooltipBundle = renderTooltipBundleHtml(collectedTooltips, () => ++diagramSeq);
  const fullMarkdown = exportedMarkdownSections.join("\n\n---\n\n").trim() + "\n";
  const safeFullMd = fullMarkdown.replace(/<\/script>/gi, "<\\/script>");

  const tokensTagMarkup = `<style data-jds-tokens>\n${tokensCss}\n</style>`;
  const stylesTagMarkup = `<style data-jds-styles>\n${componentsCss}\n</style>`;
  const runtimeTagMarkup = [
    tooltipBundle.templatesHtml,
    tooltipBundle.indexScriptHtml,
    ...perDiagramMdScripts,
    `<script id="jds-preexported-md" type="text/plain" data-filename="diagrams.md">${safeFullMd}</script>`,
    `<script data-jds-runtime>\n${runtimeJs}\n</script>`,
  ]
    .filter(Boolean)
    .join("\n");

  const tokensSlotRe = /<json-diagram-tokens\s*\/?>|<!--\s*@inject:tokens\s*-->/i;
  const stylesSlotRe = /<json-diagram-styles\s*\/?>|<!--\s*@inject:styles\s*-->/i;
  const runtimeSlotRe = /<json-diagram-runtime\s*\/?>|<!--\s*@inject:runtime\s*-->/i;

  if (tokensSlotRe.test(transformedHtml)) {
    transformedHtml = transformedHtml.replace(tokensSlotRe, () => tokensTagMarkup);
  } else if (/<\/head>/i.test(transformedHtml)) {
    transformedHtml = transformedHtml.replace(/<\/head>/i, () => `${tokensTagMarkup}\n</head>`);
  }

  if (stylesSlotRe.test(transformedHtml)) {
    transformedHtml = transformedHtml.replace(stylesSlotRe, () => stylesTagMarkup);
  } else if (/<\/head>/i.test(transformedHtml)) {
    transformedHtml = transformedHtml.replace(/<\/head>/i, () => `${stylesTagMarkup}\n</head>`);
  }

  if (runtimeSlotRe.test(transformedHtml)) {
    transformedHtml = transformedHtml.replace(runtimeSlotRe, () => runtimeTagMarkup);
  } else if (/<\/body>/i.test(transformedHtml)) {
    transformedHtml = transformedHtml.replace(/<\/body>/i, () => `${runtimeTagMarkup}\n</body>`);
  } else {
    transformedHtml += `\n${runtimeTagMarkup}`;
  }

  return {
    html: transformedHtml,
    markdown: fullMarkdown,
    diagramCount: diagramSeq,
    tooltipCount: Object.keys(collectedTooltips).length,
  };
}
