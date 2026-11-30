/**
 * json-diagram-sdk · Browser Custom Element SDK (src/browser.mjs)
 *
 * Drop-in browser SDK with zero build step. Registers `<json-diagram>` as a
 * standard Web Component and hydrates interactive flows, hover/click tooltips,
 * and Markdown export automatically.
 *
 * Usage in any HTML page:
 *   <link rel="stylesheet" href="./src/css/tokens.css" />
 *   <link rel="stylesheet" href="./src/css/components.css" />
 *   <json-diagram src="./examples/diagrams/request-sequence.json"></json-diagram>
 *   <script type="module" src="./src/browser.mjs"></script>
 */

import {
  renderDiagramHtml,
  renderDiagramMarkdown,
  renderTooltipBundleHtml,
  validateDiagramSpec,
} from "./renderer.mjs";
import "./runtime.js";

let browserDiagramSeq = 0;

export { renderDiagramHtml, renderDiagramMarkdown, validateDiagramSpec };

export class JsonDiagramElement extends HTMLElement {
  async connectedCallback() {
    if (this.getAttribute("data-jds-rendered") === "true") return;
    this.setAttribute("data-jds-rendered", "true");

    const srcUrl = this.getAttribute("src");
    const styleName = this.getAttribute("style-preset") || this.getAttribute("data-jds-style") || "";
    const themeName = this.getAttribute("theme") || this.getAttribute("data-jds-theme") || "";
    const includeExportMd = this.getAttribute("export-md") !== "false";

    try {
      let diagramSpec = null;
      if (srcUrl) {
        const response = await fetch(srcUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status} loading ${srcUrl}`);
        diagramSpec = await response.json();
      } else {
        const inlineScript = this.querySelector('script[type="application/json"]');
        const rawText = inlineScript ? inlineScript.textContent : this.textContent;
        diagramSpec = JSON.parse(String(rawText || "{}").trim());
      }

      const tooltipsMap = diagramSpec.tooltips || {};
      const validationErrors = validateDiagramSpec(diagramSpec, tooltipsMap);
      if (validationErrors.length > 0) {
        throw new Error(validationErrors.join(" | "));
      }

      const seqId = ++browserDiagramSeq;
      const exportId = this.id || `jds-browser-${seqId}`;
      const renderedHtml = renderDiagramHtml(diagramSpec, {
        seq: seqId,
        style: styleName,
        theme: themeName,
        tooltips: tooltipsMap,
        includeExportMd,
        exportId,
      });

      const diagramMd = renderDiagramMarkdown(diagramSpec, tooltipsMap);
      const mdTag = includeExportMd
        ? `<script type="text/plain" data-jds-md="${exportId}" data-filename="${exportId}.md">${diagramMd.replace(/<\/script>/gi, "<\\/script>")}</script>`
        : "";

      let templatesHtml = "";
      let tooltipIndex = {};
      if (Object.keys(tooltipsMap).length > 0) {
        const ttBundle = renderTooltipBundleHtml(tooltipsMap, () => ++browserDiagramSeq);
        templatesHtml = ttBundle.templatesHtml;
        const jsonMatch = ttBundle.indexScriptHtml.match(/>([\s\S]*)<\/script>/i);
        if (jsonMatch) tooltipIndex = JSON.parse(jsonMatch[1]);
      }

      this.innerHTML = `${renderedHtml}\n${templatesHtml}\n${mdTag}`;
      if (window.JDS && typeof window.JDS.hydrate === "function") {
        window.JDS.hydrate(this, tooltipIndex);
      }
    } catch (err) {
      this.innerHTML = `<div class="jds-root"><div class="jds-canvas-card"><div class="jds-canvas-cap" style="color:var(--jds-rose);">json-diagram error: ${String(err.message || err)}</div></div></div>`;
    }
  }
}

export function registerJsonDiagramElement(tagName = "json-diagram") {
  if (typeof customElements !== "undefined" && !customElements.get(tagName)) {
    customElements.define(tagName, JsonDiagramElement);
  }
}

registerJsonDiagramElement();
