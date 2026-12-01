/**
 * json-diagram-sdk · Pure Isomorphic Renderer (src/renderer.mjs)
 *
 * Works in BOTH Node.js (build-time static HTML injection) and modern Browsers
 * (Web Component <json-diagram> rendering) with zero external dependencies.
 *
 * Supported diagram types:
 *   Structural:  component-diagram | class-diagram
 *   Behavioral:  sequence-diagram  | state-diagram | flow-lanes
 *   Interactive: interactive-flow  | ui-mockup
 *   Custom:      svg
 */

export const SUPPORTED_DIAGRAM_TYPES = new Set([
  "component-diagram",
  "class-diagram",
  "sequence-diagram",
  "state-diagram",
  "flow-lanes",
  "interactive-flow",
  "ui-mockup",
  "svg",
]);

const VALID_TONES = new Set(["cyan", "emerald", "violet", "amber", "rose"]);
const TOOLTIP_TOKEN_RE = /\[\[([a-zA-Z0-9_.:-]+)(?:\|([^\]]+))?\]\]/g;

export function escapeHtml(rawText) {
  return String(rawText ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeTone(rawTone, fallbackTone = "cyan") {
  const normalizedTone = String(rawTone ?? "").trim().toLowerCase();
  return VALID_TONES.has(normalizedTone) ? normalizedTone : fallbackTone;
}

function slugifyIdentifier(rawText) {
  const cleanedSlug = String(rawText ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return cleanedSlug || "node";
}

function renderPlainInlineHtml(rawSegment) {
  let escaped = escapeHtml(rawSegment);
  escaped = escaped.replace(/`([^`]+)`/g, "<code>$1</code>");
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  escaped = escaped.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  escaped = escaped.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  return escaped;
}

export function renderInlineHtml(rawText, tooltipsMap = {}) {
  const sourceText = String(rawText ?? "");
  const renderedParts = [];
  let scanCursor = 0;
  const matcher = new RegExp(TOOLTIP_TOKEN_RE.source, "g");
  let tokenMatch;

  while ((tokenMatch = matcher.exec(sourceText)) !== null) {
    if (tokenMatch.index > scanCursor) {
      renderedParts.push(renderPlainInlineHtml(sourceText.slice(scanCursor, tokenMatch.index)));
    }
    const tooltipKey = tokenMatch[1];
    const customLabel = tokenMatch[2];
    const tooltipEntry = tooltipsMap[tooltipKey];
    if (!tooltipEntry) {
      renderedParts.push(escapeHtml(customLabel || tooltipKey));
    } else {
      const displayLabel = customLabel || tooltipEntry.label || tooltipKey;
      const hasExpandedDetail = Boolean(tooltipEntry.detail);
      const tone = sanitizeTone(tooltipEntry.tone, "cyan");
      const isMultiWordPhrase = /\s/.test(displayLabel.trim());
      const triggerClass = isMultiWordPhrase ? "jds-tt-trigger prose-phrase" : "jds-tt-trigger";
      const expandPlus = hasExpandedDetail ? '<span class="jds-tt-plus" aria-hidden="true">+</span>' : "";
      renderedParts.push(
        `<button type="button" class="${triggerClass}" data-jds-tt="${escapeHtml(tooltipKey)}" data-jds-has-detail="${hasExpandedDetail ? "true" : "false"}" data-tone="${tone}">${escapeHtml(displayLabel)}${expandPlus}</button>`
      );
    }
    scanCursor = tokenMatch.index + tokenMatch[0].length;
  }

  if (scanCursor < sourceText.length) {
    renderedParts.push(renderPlainInlineHtml(sourceText.slice(scanCursor)));
  }
  return renderedParts.join("");
}

export function renderInlineMarkdown(rawText, tooltipsMap = {}) {
  return String(rawText ?? "").replace(
    new RegExp(TOOLTIP_TOKEN_RE.source, "g"),
    (_, tooltipKey, customLabel) => {
      const tooltipEntry = tooltipsMap[tooltipKey];
      const visibleLabel = customLabel || (tooltipEntry && tooltipEntry.label) || tooltipKey;
      const isSingleToken = !/\s/.test(visibleLabel.trim());
      return isSingleToken ? `\`${visibleLabel}\`` : visibleLabel;
    }
  );
}

export function validateDiagramSpec(diagramSpec, tooltipsMap = {}) {
  const validationErrors = [];
  if (!diagramSpec || typeof diagramSpec !== "object") {
    validationErrors.push("Diagram spec must be a JSON object.");
    return validationErrors;
  }
  const diagramType = diagramSpec.type || "component-diagram";
  if (!SUPPORTED_DIAGRAM_TYPES.has(diagramType)) {
    validationErrors.push(
      `Unsupported diagram type "${diagramType}". Expected one of: ${Array.from(SUPPORTED_DIAGRAM_TYPES).join(", ")}.`
    );
  }
  if (diagramType === "sequence-diagram" && (!Array.isArray(diagramSpec.actors) || diagramSpec.actors.length < 2)) {
    validationErrors.push('sequence-diagram requires an "actors" array with at least 2 participants.');
  }
  if (diagramType === "state-diagram" && (!Array.isArray(diagramSpec.states) || diagramSpec.states.length === 0)) {
    validationErrors.push('state-diagram requires a non-empty "states" array.');
  }
  if (diagramType === "interactive-flow" && (!Array.isArray(diagramSpec.steps) || diagramSpec.steps.length === 0)) {
    validationErrors.push('interactive-flow requires a non-empty "steps" array.');
  }

  const combinedTooltips = { ...(tooltipsMap || {}), ...(diagramSpec.tooltips || {}) };
  const serializedSpec = JSON.stringify(diagramSpec);
  const matcher = new RegExp(TOOLTIP_TOKEN_RE.source, "g");
  let tokenMatch;
  while ((tokenMatch = matcher.exec(serializedSpec)) !== null) {
    const referencedKey = tokenMatch[1];
    if (!(referencedKey in combinedTooltips)) {
      validationErrors.push(`Unresolved tooltip reference "[[${referencedKey}]]".`);
    }
  }
  return validationErrors;
}

function buildMarkerDefs(markerPrefix) {
  return Array.from(VALID_TONES)
    .map(
      (tone) =>
        `<marker id="${markerPrefix}-${tone}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--jds-${tone})" /></marker>`
    )
    .join("");
}

function wrapCanvasCard(spec, innerHtml, tooltipsMap, exportBtnHtml = "") {
  const legendItems = Array.isArray(spec.legend) ? spec.legend : [];
  const legendHtml = legendItems
    .map((item) => {
      const tone = sanitizeTone(item.tone, "cyan");
      return `<span class="jds-dot-lbl"><i style="background:var(--jds-${tone})"></i>${escapeHtml(item.label)}</span>`;
    })
    .join("");
  const captionHtml = spec.caption
    ? `<div class="jds-canvas-cap">${renderInlineHtml(spec.caption, tooltipsMap)}</div>`
    : "";

  return `<div class="jds-canvas-card">
    <div class="jds-canvas-bar">
      <span class="jds-canvas-title">${escapeHtml(spec.title || "Diagram")}</span>
      <div class="jds-canvas-right"><div class="jds-legend">${legendHtml}</div>${exportBtnHtml}</div>
    </div>
    <div class="jds-canvas-svg">${innerHtml}</div>
    ${captionHtml}
  </div>`;
}

function computePortX(boxPos, slotIndex, slotCount) {
  if (slotCount <= 1) return boxPos.cx;
  const spreadRatio = 0.28 + (0.44 * slotIndex) / (slotCount - 1);
  return Math.round(boxPos.x + boxPos.w * spreadRatio);
}

function wrapComponentLine(lineText, maxChars) {
  const rawText = String(lineText ?? "").trim();
  if (rawText.length <= maxChars) return [rawText];
  const words = rawText.split(/\s+/);
  const lines = [];
  let currentLine = "";
  for (const word of words) {
    if (word.length > maxChars) {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }
      for (let start = 0; start < word.length; start += maxChars) {
        const chunk = word.slice(start, start + maxChars);
        if (start + maxChars < word.length) lines.push(chunk);
        else currentLine = chunk;
      }
      continue;
    }
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (candidate.length <= maxChars || !currentLine) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

function gapForLabel(label) {
  return Math.max(48, String(label || "").length * 6.8 + 24);
}

function renderComponentSvg(spec, diagramSeq) {
  const rows = Array.isArray(spec.rows) ? spec.rows : [];
  const edges = Array.isArray(spec.edges) ? spec.edges : [];
  const layout = spec.layout || {};
  const svgWidth = Number(layout.width) || 940;
  const outerPadX = 32;
  const hasInterfaceEdge = edges.some((edge) => Boolean(edge.interface));
  const defaultRowGap = hasInterfaceEdge ? 90 : 66;
  const rowGap = Number(layout.rowGap) || defaultRowGap;
  const innerWidth = svgWidth - outerPadX * 2;
  const markerPrefix = `jds-cmp-${diagramSeq}`;

  const nodePositions = new Map();
  const nodeMarkupList = [];
  let cursorY = spec.boundary ? 56 : 28;

  rows.forEach((rowNodes, rowIdx) => {
    const colCount = Math.max(1, rowNodes.length);
    // Rule: same-row edge labels size the gap between their two columns.
    const rowGaps = [];
    for (let colIdx = 0; colIdx < rowNodes.length - 1; colIdx += 1) {
      const fromId = rowNodes[colIdx].id;
      const toId = rowNodes[colIdx + 1].id;
      const linkingEdge = edges.find((edge) =>
        (edge.from === fromId && edge.to === toId) || (edge.from === toId && edge.to === fromId)
      );
      rowGaps.push(layout.colGap ? Number(layout.colGap) : gapForLabel(linkingEdge ? linkingEdge.label : ""));
    }
    const gapsTotal = rowGaps.reduce((sum, gap) => sum + gap, 0);
    // Rule: every component node sizes to its own content and wraps inside its share of the row.
    const minNodeWidth = 120;
    const usablePerNode = Math.max(minNodeWidth, Math.floor((innerWidth - gapsTotal) / colCount));
    const nodeLayouts = rowNodes.map((node) => {
      const titleText = String(node.title || node.id);
      const lines = Array.isArray(node.lines) ? node.lines : [];
      const longestBody = lines.reduce((max, line) => Math.max(max, String(line).length), 0);
      const naturalWidth = Math.ceil(Math.max(titleText.length * 7.4, longestBody * 6.8) + 28);
      return { node, w: Math.max(minNodeWidth, Math.min(usablePerNode, naturalWidth)) };
    });
    const nodeTextByNode = new Map();
    let maxRowHeight = 90;

    nodeLayouts.forEach((nl) => {
      const maxCharsPerLine = Math.max(10, Math.floor((nl.w - 28) / 6.8));
      const maxTitleChars = Math.max(8, Math.floor((nl.w - 28) / 7.4));
      const titleLines = wrapComponentLine(nl.node.title || nl.node.id, maxTitleChars);
      const bodyLines = (Array.isArray(nl.node.lines) ? nl.node.lines : [])
        .flatMap((lineText) => wrapComponentLine(lineText, maxCharsPerLine));
      nodeTextByNode.set(nl.node.id, { titleLines, bodyLines });
      nl.h = Math.max(90, 56 + (titleLines.length - 1) * 17 + bodyLines.length * 18 + 16);
      if (nl.h > maxRowHeight) maxRowHeight = nl.h;
    });

    // Rule: nodes center in their row band and the row centers in the diagram.
    const rowWidth = nodeLayouts.reduce((sum, nl) => sum + nl.w, 0) + rowGaps.reduce((sum, gap) => sum + gap, 0);
    let boxX = outerPadX + Math.max(0, Math.floor((innerWidth - rowWidth) / 2));
    nodeLayouts.forEach((nl, colIdx) => {
      const node = nl.node;
      const boxY = cursorY + Math.floor((maxRowHeight - nl.h) / 2);
      const tone = sanitizeTone(node.tone, "cyan");
      const fillVar = node.tinted ? "var(--jds-svg-box-2)" : "var(--jds-svg-box)";
      const stereoText = node.stereo ? `«${node.stereo}»` : "«component»";
      const glyphX = nl.w - 24;

      nodePositions.set(node.id, {
        x: boxX,
        y: boxY,
        w: nl.w,
        h: nl.h,
        cx: boxX + nl.w / 2,
        cy: boxY + nl.h / 2,
        row: rowIdx,
      });

      const nodeText = nodeTextByNode.get(node.id) || { titleLines: [node.title || node.id], bodyLines: [] };
      const titleEls = nodeText.titleLines
        .map((lineText, idx) => `<text x="14" y="${43 + idx * 17}" fill="var(--jds-ink)" font-family="var(--jds-font-display)" font-size="13.5" font-weight="700">${escapeHtml(lineText)}</text>`)
        .join("\n");
      const bodyStartY = 43 + (nodeText.titleLines.length - 1) * 17 + 21;
      const lineEls = nodeText.bodyLines
        .map((lineText, idx) => {
          const isAlertLine = String(lineText).trim().startsWith("!");
          const lineFill = isAlertLine ? "var(--jds-rose)" : "var(--jds-ink-2)";
          const weightAttr = isAlertLine ? ' font-weight="600"' : "";
          return `<text x="14" y="${bodyStartY + idx * 18}" fill="${lineFill}" font-family="var(--jds-font-mono)" font-size="10.8"${weightAttr}>${escapeHtml(lineText)}</text>`;
        })
        .join("\n");

      nodeMarkupList.push(`
        <g transform="translate(${boxX}, ${boxY})">
          <rect width="${nl.w}" height="${nl.h}" rx="10" fill="${fillVar}" stroke="var(--jds-${tone}-bd)" stroke-width="1.5" />
          <rect x="${glyphX}" y="10" width="14" height="16" rx="2" fill="none" stroke="var(--jds-${tone})" stroke-width="1.2" />
          <rect x="${glyphX - 4}" y="13" width="6" height="3.5" fill="${fillVar}" stroke="var(--jds-${tone})" stroke-width="1.1" />
          <rect x="${glyphX - 4}" y="19" width="6" height="3.5" fill="${fillVar}" stroke="var(--jds-${tone})" stroke-width="1.1" />
          <text x="14" y="24" fill="var(--jds-${tone})" font-family="var(--jds-font-mono)" font-size="10.5">${escapeHtml(stereoText)}</text>
          ${titleEls}
          ${lineEls}
        </g>`);

      boxX += nl.w + (rowGaps[colIdx] ?? 0);
    });
    cursorY += maxRowHeight + rowGap;
  });

  const svgHeight = Math.max(180, cursorY - rowGap + 30);
  const outgoingVertLists = new Map();
  const incomingVertLists = new Map();

  edges.forEach((edge, edgeIdx) => {
    const srcPos = nodePositions.get(edge.from);
    const dstPos = nodePositions.get(edge.to);
    if (!srcPos || !dstPos) return;
    const isSameRow = Math.abs(srcPos.cy - dstPos.cy) < 12;
    if (isSameRow) return;
    if (!outgoingVertLists.has(edge.from)) outgoingVertLists.set(edge.from, []);
    if (!incomingVertLists.has(edge.to)) incomingVertLists.set(edge.to, []);
    outgoingVertLists.get(edge.from).push({ edgeIdx, peerX: dstPos.cx });
    incomingVertLists.get(edge.to).push({ edgeIdx, peerX: srcPos.cx });
  });

  outgoingVertLists.forEach((list) => list.sort((a, b) => a.peerX - b.peerX));
  incomingVertLists.forEach((list) => list.sort((a, b) => a.peerX - b.peerX));

  const edgeMarkupList = [];
  const edgeLabelMarkupList = [];

  edges.forEach((edge, edgeIdx) => {
    const srcPos = nodePositions.get(edge.from);
    const dstPos = nodePositions.get(edge.to);
    if (!srcPos || !dstPos) return;

    const tone = sanitizeTone(edge.tone, "cyan");
    const colorVar = `var(--jds-${tone})`;
    const dashAttr = edge.dashed ? ' stroke-dasharray="5 4"' : "";
    const markerRef = `url(#${markerPrefix}-${tone})`;
    const isSameRow = Math.abs(srcPos.cy - dstPos.cy) < 12;

    let x1;
    let y1;
    let x2;
    let y2;
    if (isSameRow) {
      const goesRight = dstPos.cx >= srcPos.cx;
      x1 = goesRight ? srcPos.x + srcPos.w : srcPos.x;
      x2 = goesRight ? dstPos.x - 4 : dstPos.x + dstPos.w + 4;
      y1 = srcPos.cy;
      y2 = dstPos.cy;
    } else {
      const goesDown = dstPos.cy >= srcPos.cy;
      const outGroup = outgoingVertLists.get(edge.from) || [];
      const inGroup = incomingVertLists.get(edge.to) || [];
      const outSlot = outGroup.findIndex((entry) => entry.edgeIdx === edgeIdx);
      const inSlot = inGroup.findIndex((entry) => entry.edgeIdx === edgeIdx);
      x1 = computePortX(srcPos, Math.max(0, outSlot), outGroup.length);
      x2 = computePortX(dstPos, Math.max(0, inSlot), inGroup.length);
      y1 = goesDown ? srcPos.y + srcPos.h : srcPos.y;
      y2 = goesDown ? dstPos.y - 4 : dstPos.y + dstPos.h + 4;
    }

    const spansMultipleRows = !isSameRow && Math.abs(srcPos.row - dstPos.row) > 1;
    let pathD;
    let labelX;
    let labelY;
    if (isSameRow) {
      pathD = `M ${x1} ${y1} L ${x2} ${y2}`;
      labelX = (x1 + x2) / 2;
      labelY = (y1 + y2) / 2;
    } else if (spansMultipleRows) {
      const goesDown = dstPos.cy >= srcPos.cy;
      const channelX = dstPos.cx > srcPos.cx
        ? svgWidth - outerPadX / 2 - 4
        : outerPadX / 2 + 4;
      const bypassGapRatio = goesDown ? 0.85 : 0.5;
      const sourceGapY = goesDown ? srcPos.y + srcPos.h + rowGap * bypassGapRatio : srcPos.y - rowGap * bypassGapRatio;
      const destGapY = goesDown ? dstPos.y - rowGap * bypassGapRatio : dstPos.y + dstPos.h + rowGap * bypassGapRatio;
      pathD = `M ${x1} ${y1} L ${x1} ${sourceGapY} L ${channelX} ${sourceGapY} L ${channelX} ${destGapY} L ${x2} ${destGapY} L ${x2} ${y2}`;
      labelX = (x1 + channelX) / 2;
      labelY = sourceGapY;
    } else {
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      pathD = Math.abs(x1 - x2) < 8
        ? `M ${x1} ${y1} L ${x2} ${y2}`
        : `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
      labelX = midX;
      labelY = midY;
    }
    if (isSameRow || (!spansMultipleRows && Math.abs(x1 - x2) < 8)) {
      edgeMarkupList.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${colorVar}" stroke-width="1.6"${dashAttr} marker-end="${markerRef}" />`);
    } else {
      edgeMarkupList.push(`<path d="${pathD}" fill="none" stroke="${colorVar}" stroke-width="1.6"${dashAttr} marker-end="${markerRef}" />`);
    }

    // Rule: edge labels render after every edge path, so a crossing line never strikes through a label.
    if (edge.interface) {
      const pillW = Math.max(80, String(edge.interface).length * 6.8 + 18);
      const pillTopY = labelY - 27;
      edgeLabelMarkupList.push(`<circle cx="${labelX}" cy="${labelY}" r="6" fill="var(--jds-surface)" stroke="${colorVar}" stroke-width="1.8" />`);
      edgeLabelMarkupList.push(`<rect x="${labelX - pillW / 2}" y="${pillTopY}" width="${pillW}" height="18" rx="5" fill="var(--jds-surface)" stroke="${colorVar}" stroke-opacity="0.45" stroke-width="1" />`);
      edgeLabelMarkupList.push(`<text x="${labelX}" y="${pillTopY + 12.5}" text-anchor="middle" fill="${colorVar}" font-family="var(--jds-font-mono)" font-size="10" font-weight="600">${escapeHtml(edge.interface)}</text>`);
    } else if (edge.label) {
      const pillW = Math.max(46, String(edge.label).length * 6.4 + 14);
      edgeLabelMarkupList.push(`<rect x="${labelX - pillW / 2}" y="${labelY - 23}" width="${pillW}" height="17" rx="4.5" fill="var(--jds-surface)" stroke="var(--jds-border-strong)" stroke-width="1" />`);
      edgeLabelMarkupList.push(`<text x="${labelX}" y="${labelY - 11.5}" text-anchor="middle" fill="var(--jds-ink-2)" font-family="var(--jds-font-mono)" font-size="9.8">${escapeHtml(edge.label)}</text>`);
    }
  });

  const boundaryMarkup = spec.boundary
    ? `<rect x="14" y="14" width="${svgWidth - 28}" height="${svgHeight - 28}" rx="14" fill="none" stroke="var(--jds-svg-stroke)" stroke-dasharray="6 5" stroke-width="1.2" />
       <text x="30" y="36" fill="var(--jds-ink-3)" font-family="var(--jds-font-mono)" font-size="11.5" font-weight="600">${escapeHtml(spec.boundary)}</text>`
    : "";

  return `<svg viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(spec.title || "Component diagram")}">
    <defs>${buildMarkerDefs(markerPrefix)}</defs>
    ${boundaryMarkup}
    ${nodeMarkupList.join("\n")}
    ${edgeMarkupList.join("\n")}
    ${edgeLabelMarkupList.join("\n")}
  </svg>`;
}

function renderClassSvg(spec, diagramSeq) {
  const rows = Array.isArray(spec.rows) ? spec.rows : Array.isArray(spec.classes) ? [spec.classes] : [];
  const relations = Array.isArray(spec.relations) ? spec.relations : Array.isArray(spec.edges) ? spec.edges : [];
  const layout = spec.layout || {};
  const svgWidth = Number(layout.width) || 940;
  const padX = 32;
  const longestRel = relations.reduce((maxLen, rel) => Math.max(maxLen, String(rel.label || rel.kind || "").length), 0);
  const computedColGap = longestRel > 0 ? Math.max(64, Math.min(220, Math.round(longestRel * 6.8 + 26))) : 44;
  const colGap = Number(layout.colGap) || computedColGap;
  const rowGap = Number(layout.rowGap) || 68;
  const markerPrefix = `jds-cls-${diagramSeq}`;

  const posMap = new Map();
  const nodeMarkupList = [];
  let cursorY = 26;

  rows.forEach((rowClasses) => {
    const colCount = Math.max(1, rowClasses.length);
    const boxW = Math.floor((svgWidth - padX * 2 - colGap * (colCount - 1)) / colCount);
    let maxRowH = 92;

    rowClasses.forEach((cls) => {
      const fieldCount = Array.isArray(cls.fields) ? cls.fields.length : 0;
      const methodCount = Array.isArray(cls.methods) ? cls.methods.length : 0;
      const computedHeight = 48 + (fieldCount ? fieldCount * 17 + 14 : 0) + (methodCount ? methodCount * 17 + 14 : 0) + 12;
      if (computedHeight > maxRowH) maxRowH = computedHeight;
    });

    rowClasses.forEach((cls, colIdx) => {
      const x = padX + colIdx * (boxW + colGap);
      const y = cursorY;
      const tone = sanitizeTone(cls.tone, "cyan");
      posMap.set(cls.id, { x, y, w: boxW, h: maxRowH, cx: x + boxW / 2, cy: y + maxRowH / 2 });

      const fields = Array.isArray(cls.fields) ? cls.fields : [];
      const methods = Array.isArray(cls.methods) ? cls.methods : [];
      let innerY = 46;
      const compartments = [];

      if (fields.length) {
        compartments.push(`<line x1="0" y1="${innerY}" x2="${boxW}" y2="${innerY}" stroke="var(--jds-border-strong)" stroke-width="1" />`);
        innerY += 16;
        fields.forEach((field) => {
          compartments.push(`<text x="12" y="${innerY}" fill="var(--jds-ink-2)" font-family="var(--jds-font-mono)" font-size="10.5">${escapeHtml(field)}</text>`);
          innerY += 17;
        });
        innerY += 4;
      }
      if (methods.length) {
        compartments.push(`<line x1="0" y1="${innerY}" x2="${boxW}" y2="${innerY}" stroke="var(--jds-border-strong)" stroke-width="1" />`);
        innerY += 16;
        methods.forEach((method) => {
          compartments.push(`<text x="12" y="${innerY}" fill="var(--jds-${tone})" font-family="var(--jds-font-mono)" font-size="10.5">${escapeHtml(method)}</text>`);
          innerY += 17;
        });
      }

      nodeMarkupList.push(`
        <g transform="translate(${x}, ${y})">
          <rect width="${boxW}" height="${maxRowH}" rx="10" fill="var(--jds-svg-box)" stroke="var(--jds-${tone}-bd)" stroke-width="1.5" />
          <text x="12" y="19" fill="var(--jds-${tone})" font-family="var(--jds-font-mono)" font-size="9.8">${escapeHtml(cls.stereo ? `«${cls.stereo}»` : "«class»")}</text>
          <text x="12" y="37" fill="var(--jds-ink)" font-family="var(--jds-font-display)" font-size="13" font-weight="700">${escapeHtml(cls.title || cls.id)}</text>
          ${compartments.join("\n")}
        </g>`);
    });
    cursorY += maxRowH + rowGap;
  });

  const svgHeight = Math.max(175, cursorY - rowGap + 28);
  const outgoingVertLists = new Map();
  const incomingVertLists = new Map();

  relations.forEach((rel, relIdx) => {
    const srcPos = posMap.get(rel.from);
    const dstPos = posMap.get(rel.to);
    if (!srcPos || !dstPos) return;
    const isSameRow = Math.abs(srcPos.cy - dstPos.cy) < 12;
    if (isSameRow) return;
    if (!outgoingVertLists.has(rel.from)) outgoingVertLists.set(rel.from, []);
    if (!incomingVertLists.has(rel.to)) incomingVertLists.set(rel.to, []);
    outgoingVertLists.get(rel.from).push({ relIdx, peerX: dstPos.cx });
    incomingVertLists.get(rel.to).push({ relIdx, peerX: srcPos.cx });
  });

  outgoingVertLists.forEach((list) => list.sort((a, b) => a.peerX - b.peerX));
  incomingVertLists.forEach((list) => list.sort((a, b) => a.peerX - b.peerX));

  const edgeMarkupList = [];
  relations.forEach((rel, relIdx) => {
    const srcPos = posMap.get(rel.from);
    const dstPos = posMap.get(rel.to);
    if (!srcPos || !dstPos) return;
    const tone = sanitizeTone(rel.tone, "cyan");
    const colorVar = `var(--jds-${tone})`;
    const isDashed = rel.dashed || rel.kind === "implements" || rel.kind === "uses";
    const dashAttr = isDashed ? ' stroke-dasharray="5 4"' : "";
    const isSameRow = Math.abs(srcPos.cy - dstPos.cy) < 12;
    let pathD;
    let lx;
    let ly;
    if (isSameRow) {
      const goesRight = dstPos.cx >= srcPos.cx;
      const x1 = goesRight ? srcPos.x + srcPos.w : srcPos.x;
      const x2 = goesRight ? dstPos.x - 4 : dstPos.x + dstPos.w + 4;
      pathD = `M ${x1} ${srcPos.cy} L ${x2} ${dstPos.cy}`;
      lx = (x1 + x2) / 2;
      ly = srcPos.cy - 10;
    } else {
      const goesDown = dstPos.cy >= srcPos.cy;
      const outGroup = outgoingVertLists.get(rel.from) || [];
      const inGroup = incomingVertLists.get(rel.to) || [];
      const outSlot = outGroup.findIndex((entry) => entry.relIdx === relIdx);
      const inSlot = inGroup.findIndex((entry) => entry.relIdx === relIdx);
      const x1 = computePortX(srcPos, Math.max(0, outSlot), outGroup.length);
      const x2 = computePortX(dstPos, Math.max(0, inSlot), inGroup.length);
      const y1 = goesDown ? srcPos.y + srcPos.h : srcPos.y;
      const y2 = goesDown ? dstPos.y - 4 : dstPos.y + dstPos.h + 4;
      const midY = (y1 + y2) / 2;
      pathD = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
      lx = (x1 + x2) / 2;
      ly = midY - 8;
    }
    edgeMarkupList.push(`<path d="${pathD}" fill="none" stroke="${colorVar}" stroke-width="1.6"${dashAttr} marker-end="url(#${markerPrefix}-${tone})" />`);
    const relLabel = rel.label || rel.kind || "";
    if (relLabel) {
      const pillW = Math.max(46, relLabel.length * 6.4 + 14);
      edgeMarkupList.push(`<rect x="${lx - pillW / 2}" y="${ly - 13}" width="${pillW}" height="17" rx="4.5" fill="var(--jds-surface)" stroke="var(--jds-border-strong)" stroke-width="1" />`);
      edgeMarkupList.push(`<text x="${lx}" y="${ly - 1.5}" text-anchor="middle" fill="var(--jds-ink-2)" font-family="var(--jds-font-mono)" font-size="9.8">${escapeHtml(relLabel)}</text>`);
    }
  });

  return `<svg viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(spec.title || "Class diagram")}">
    <defs>${buildMarkerDefs(markerPrefix)}</defs>
    ${nodeMarkupList.join("\n")}
    ${edgeMarkupList.join("\n")}
  </svg>`;
}

function renderSequenceSvg(spec, diagramSeq) {
  const actors = Array.isArray(spec.actors) ? spec.actors : [];
  const items = Array.isArray(spec.items) ? spec.items : Array.isArray(spec.hops) ? spec.hops : [];
  if (actors.length < 2) return "";

  const actorIndexByName = (name) => {
    const idx = actors.findIndex((a) => String(a).toLowerCase() === String(name).toLowerCase());
    return idx === -1 ? 0 : idx;
  };

  let maxAdjacentLabelLen = 0;
  const flatHops = [];
  items.forEach((item) => {
    if (item.band || Array.isArray(item.hops)) {
      (item.hops || []).forEach((h) => flatHops.push(h));
    } else {
      flatHops.push(item);
    }
  });
  flatHops.forEach((hop) => {
    const actorSpan = Math.abs(actorIndexByName(hop.from) - actorIndexByName(hop.to));
    if (actorSpan === 1) {
      maxAdjacentLabelLen = Math.max(maxAdjacentLabelLen, String(hop.label || "").length);
    }
  });

  const colW = Math.max(216, Math.min(300, Math.round(maxAdjacentLabelLen * 6.7 + 44)));
  const padX = 28;
  const width = Math.max(760, actors.length * colW + padX * 2);
  const markerPrefix = `jds-seq-${diagramSeq}`;
  const actorX = (name) => padX + actorIndexByName(name) * colW + colW / 2;

  const bandMarkupList = [];
  const hopMarkupList = [];
  let cursorY = 82;

  function emitHop(hop) {
    const fromX = actorX(hop.from);
    const toX = actorX(hop.to);
    const tone = sanitizeTone(hop.tone, hop.async ? "violet" : "cyan");
    const colorVar = `var(--jds-${tone})`;
    const dashAttr = hop.async ? ' stroke-dasharray="5 4"' : "";
    const labelText = escapeHtml(hop.label || "");

    if (Math.abs(fromX - toX) < 2) {
      const loopW = 54;
      const loopH = 26;
      hopMarkupList.push(`<path d="M ${fromX} ${cursorY} L ${fromX + loopW} ${cursorY} L ${fromX + loopW} ${cursorY + loopH} L ${fromX + 4} ${cursorY + loopH}" fill="none" stroke="${colorVar}" stroke-width="1.6"${dashAttr} marker-end="url(#${markerPrefix}-${tone})" />`);
      hopMarkupList.push(`<text x="${fromX + loopW + 10}" y="${cursorY + 16}" fill="var(--jds-ink)" font-family="var(--jds-font-mono)" font-size="10.5">${labelText}</text>`);
      cursorY += 48;
      return;
    }

    const goesRight = toX > fromX;
    const endX = goesRight ? toX - 5 : toX + 5;
    const midX = (fromX + toX) / 2;
    const pillW = Math.max(58, String(hop.label || "").length * 6.5 + 18);
    hopMarkupList.push(`<line x1="${fromX}" y1="${cursorY}" x2="${endX}" y2="${cursorY}" stroke="${colorVar}" stroke-width="1.6"${dashAttr} marker-end="url(#${markerPrefix}-${tone})" />`);
    if (labelText) {
      hopMarkupList.push(`<rect x="${midX - pillW / 2}" y="${cursorY - 23}" width="${pillW}" height="18" rx="4.5" fill="var(--jds-surface)" stroke="var(--jds-border-strong)" stroke-width="1" />`);
      hopMarkupList.push(`<text x="${midX}" y="${cursorY - 11}" text-anchor="middle" fill="var(--jds-ink)" font-family="var(--jds-font-mono)" font-size="10.2">${labelText}</text>`);
    }
    cursorY += 44;
  }

  items.forEach((item) => {
    if (item.band || Array.isArray(item.hops)) {
      const bandTone = sanitizeTone(item.tone, "amber");
      const bandTop = cursorY - 22;
      cursorY += 20;
      (item.hops || []).forEach(emitHop);
      const bandBottom = cursorY - 24;
      const bandH = Math.max(58, bandBottom - bandTop);
      bandMarkupList.push(
        `<rect x="14" y="${bandTop}" width="${width - 28}" height="${bandH}" rx="10" fill="var(--jds-${bandTone}-bg)" stroke="var(--jds-${bandTone}-bd)" stroke-dasharray="5 3" stroke-width="1.2" />`,
        `<text x="26" y="${bandTop + 16}" fill="var(--jds-${bandTone})" font-family="var(--jds-font-mono)" font-size="10" font-weight="600">${escapeHtml(item.label || item.band || "Scope")}</text>`
      );
      cursorY += 18;
    } else {
      emitHop(item);
    }
  });

  const height = cursorY + 18;
  const lifelines = actors
    .map((actorName, idx) => {
      const cx = padX + idx * colW + colW / 2;
      const boxW = Math.min(colW - 22, 184);
      return `
        <line x1="${cx}" y1="48" x2="${cx}" y2="${height - 14}" stroke="var(--jds-svg-stroke)" stroke-dasharray="4 4" stroke-width="1.2" />
        <rect x="${cx - boxW / 2}" y="12" width="${boxW}" height="34" rx="8" fill="var(--jds-svg-box)" stroke="var(--jds-cyan-bd)" stroke-width="1.4" />
        <text x="${cx}" y="33" text-anchor="middle" fill="var(--jds-ink)" font-family="var(--jds-font-display)" font-size="12" font-weight="700">${escapeHtml(actorName)}</text>`;
    })
    .join("\n");

  return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(spec.title || "Sequence diagram")}">
    <defs>${buildMarkerDefs(markerPrefix)}</defs>
    ${bandMarkupList.join("\n")}
    ${lifelines}
    ${hopMarkupList.join("\n")}
  </svg>`;
}

function renderStateSvg(spec, diagramSeq) {
  const states = Array.isArray(spec.states) ? spec.states : [];
  const transitions = Array.isArray(spec.transitions) ? spec.transitions : [];
  if (!states.length) return "";

  const cols = Math.min(4, Math.max(2, Number(spec.columns || (spec.layout && spec.layout.columns) || states.length)));
  const indexByStateId = new Map(states.map((st, idx) => [st.id, idx]));

  let longestAdjacentLabelLen = 0;
  let hasSelfLoop = false;
  let hasBottomArc = false;
  const directedPairSet = new Set();

  transitions.forEach((tr) => {
    directedPairSet.add(`${tr.from}->${tr.to}`);
    if (tr.from === tr.to) {
      hasSelfLoop = true;
      return;
    }
    const srcIdx = indexByStateId.get(tr.from);
    const dstIdx = indexByStateId.get(tr.to);
    if (srcIdx === undefined || dstIdx === undefined) return;
    const srcRow = Math.floor(srcIdx / cols);
    const dstRow = Math.floor(dstIdx / cols);
    const colDelta = Math.abs((srcIdx % cols) - (dstIdx % cols));
    if (srcRow === dstRow && colDelta === 1) {
      longestAdjacentLabelLen = Math.max(longestAdjacentLabelLen, String(tr.label || "").length);
    } else if (srcRow === dstRow && colDelta > 1 && dstIdx < srcIdx) {
      hasBottomArc = true;
    }
  });

  const padX = 34;
  const computedColGap = longestAdjacentLabelLen > 0 ? Math.max(114, Math.min(200, Math.round(longestAdjacentLabelLen * 6.6 + 34))) : 68;
  const colGap = Number((spec.layout && spec.layout.colGap) || computedColGap);
  const rowGap = Number((spec.layout && spec.layout.rowGap) || 88);
  const minBoxW = 196;
  const minTotalWidth = padX * 2 + cols * minBoxW + (cols - 1) * colGap;
  const svgWidth = Math.max(940, minTotalWidth);
  const boxW = Math.floor((svgWidth - padX * 2 - colGap * (cols - 1)) / cols);
  const boxH = 82;
  const topPad = hasSelfLoop ? 68 : 38;
  const bottomPad = hasBottomArc ? 74 : 42;
  const markerPrefix = `jds-st-${diagramSeq}`;

  const posMap = new Map();
  const nodeMarkupList = [];

  states.forEach((st, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const x = padX + col * (boxW + colGap);
    const y = topPad + row * (boxH + rowGap);
    const fallbackTone = st.kind === "error" ? "rose" : st.kind === "terminal" ? "emerald" : st.kind === "initial" ? "cyan" : "violet";
    const tone = sanitizeTone(st.tone, fallbackTone);
    posMap.set(st.id, { x, y, w: boxW, h: boxH, cx: x + boxW / 2, cy: y + boxH / 2 });

    const borderWidth = st.kind === "terminal" ? "2.2" : "1.5";
    nodeMarkupList.push(`
      <g transform="translate(${x}, ${y})">
        <rect width="${boxW}" height="${boxH}" rx="14" fill="var(--jds-svg-box)" stroke="var(--jds-${tone}-bd)" stroke-width="${borderWidth}" />
        <text x="15" y="23" fill="var(--jds-${tone})" font-family="var(--jds-font-mono)" font-size="9.5" font-weight="600">${escapeHtml((st.kind || "state").toUpperCase())}</text>
        <text x="15" y="44" fill="var(--jds-ink)" font-family="var(--jds-font-display)" font-size="13.5" font-weight="700">${escapeHtml(st.label || st.id)}</text>
        ${st.detail ? `<text x="15" y="64" fill="var(--jds-ink-2)" font-family="var(--jds-font-mono)" font-size="10.2">${escapeHtml(st.detail)}</text>` : ""}
      </g>`);
  });

  const rowCount = Math.ceil(states.length / cols);
  const svgHeight = topPad + rowCount * boxH + Math.max(0, rowCount - 1) * rowGap + bottomPad;
  const edgeMarkupList = [];

  transitions.forEach((tr) => {
    const srcPos = posMap.get(tr.from);
    const dstPos = posMap.get(tr.to);
    if (!srcPos || !dstPos) return;
    const tone = sanitizeTone(tr.tone, "cyan");
    const colorVar = `var(--jds-${tone})`;
    const dashAttr = tr.dashed ? ' stroke-dasharray="5 4"' : "";
    const rawLabel = String(tr.label || "");
    const labelText = escapeHtml(rawLabel);

    if (tr.from === tr.to) {
      const loopTopY = srcPos.y - 34;
      edgeMarkupList.push(`<path d="M ${srcPos.cx - 20} ${srcPos.y} C ${srcPos.cx - 22} ${loopTopY}, ${srcPos.cx + 22} ${loopTopY}, ${srcPos.cx + 20} ${srcPos.y - 4}" fill="none" stroke="${colorVar}" stroke-width="1.6"${dashAttr} marker-end="url(#${markerPrefix}-${tone})" />`);
      if (labelText) {
        const pillW = Math.max(54, rawLabel.length * 6.4 + 16);
        const pillY = loopTopY - 22;
        edgeMarkupList.push(`<rect x="${srcPos.cx - pillW / 2}" y="${pillY}" width="${pillW}" height="18" rx="4.5" fill="var(--jds-surface)" stroke="var(--jds-border-strong)" stroke-width="1" />`);
        edgeMarkupList.push(`<text x="${srcPos.cx}" y="${pillY + 12.5}" text-anchor="middle" fill="var(--jds-ink-2)" font-family="var(--jds-font-mono)" font-size="9.8">${labelText}</text>`);
      }
      return;
    }

    const isSameRow = Math.abs(srcPos.cy - dstPos.cy) < 12;
    const goesRight = dstPos.cx > srcPos.cx;
    const isAdjacent = Math.abs(dstPos.cx - srcPos.cx) <= boxW + colGap + 10;
    const isBidirectionalPair = directedPairSet.has(`${tr.to}->${tr.from}`);
    let pathD;
    let labelCenterX;
    let pillTopY;

    if (isSameRow && isAdjacent) {
      const x1 = goesRight ? srcPos.x + srcPos.w : srcPos.x;
      const x2 = goesRight ? dstPos.x - 4 : dstPos.x + dstPos.w + 4;
      const yOffset = isBidirectionalPair ? (goesRight ? -13 : 13) : 0;
      const lineY = srcPos.cy + yOffset;
      pathD = `M ${x1} ${lineY} L ${x2} ${lineY}`;
      labelCenterX = (x1 + x2) / 2;
      const placeBelowLine = isBidirectionalPair && !goesRight;
      pillTopY = placeBelowLine ? lineY + 8 : lineY - 25;
    } else if (isSameRow) {
      const arcY = goesRight ? srcPos.y - 30 : srcPos.y + srcPos.h + 32;
      const yStart = goesRight ? srcPos.y : srcPos.y + srcPos.h;
      const yEnd = goesRight ? dstPos.y - 4 : dstPos.y + dstPos.h + 4;
      pathD = `M ${srcPos.cx} ${yStart} L ${srcPos.cx} ${arcY} L ${dstPos.cx} ${arcY} L ${dstPos.cx} ${yEnd}`;
      labelCenterX = (srcPos.cx + dstPos.cx) / 2;
      pillTopY = goesRight ? arcY - 22 : arcY + 6;
    } else {
      const goesDown = dstPos.cy > srcPos.cy;
      const y1 = goesDown ? srcPos.y + srcPos.h : srcPos.y;
      const y2 = goesDown ? dstPos.y - 4 : dstPos.y + dstPos.h + 4;
      const midY = (y1 + y2) / 2;
      pathD = `M ${srcPos.cx} ${y1} L ${srcPos.cx} ${midY} L ${dstPos.cx} ${midY} L ${dstPos.cx} ${y2}`;
      labelCenterX = (srcPos.cx + dstPos.cx) / 2;
      pillTopY = midY - 22;
    }

    edgeMarkupList.push(`<path d="${pathD}" fill="none" stroke="${colorVar}" stroke-width="1.6"${dashAttr} marker-end="url(#${markerPrefix}-${tone})" />`);
    if (labelText) {
      const pillW = Math.max(48, rawLabel.length * 6.4 + 14);
      edgeMarkupList.push(`<rect x="${labelCenterX - pillW / 2}" y="${pillTopY}" width="${pillW}" height="18" rx="4.5" fill="var(--jds-surface)" stroke="var(--jds-border-strong)" stroke-width="1" />`);
      edgeMarkupList.push(`<text x="${labelCenterX}" y="${pillTopY + 12.5}" text-anchor="middle" fill="var(--jds-ink-2)" font-family="var(--jds-font-mono)" font-size="9.8">${labelText}</text>`);
    }
  });

  return `<svg viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(spec.title || "State diagram")}">
    <defs>${buildMarkerDefs(markerPrefix)}</defs>
    ${nodeMarkupList.join("\n")}
    ${edgeMarkupList.join("\n")}
  </svg>`;
}

function renderFlowLanesInner(spec, tooltipsMap) {
  const lanes = Array.isArray(spec.lanes) ? spec.lanes : [];
  const laneRows = lanes
    .map((lane) => {
      const nodes = Array.isArray(lane.nodes) ? lane.nodes : Array.isArray(lane) ? lane : [];
      const rowHtml = nodes
        .map((node, idx) => {
          const tone = sanitizeTone(node.tone, "");
          const card = `<div class="jds-flow-node${tone ? " " + tone : ""}"><strong>${renderInlineHtml(node.title || "", tooltipsMap)}</strong>${node.detail ? `<span>${renderInlineHtml(node.detail, tooltipsMap)}</span>` : ""}</div>`;
          if (idx === nodes.length - 1) return card;
          const edgeLbl = node.edge ? `<span class="jds-flow-edge-lbl">${escapeHtml(node.edge)}</span>` : "";
          const edgeArrow = `<span class="jds-flow-edge-arrow" aria-hidden="true">${node.dashed ? "⇢" : "→"}</span>`;
          return `${card}<div class="jds-flow-edge${tone ? " " + tone : ""}">${edgeLbl}${edgeArrow}</div>`;
        })
        .join("");
      return `<div class="jds-flow-lane">${rowHtml}</div>`;
    })
    .join("\n");
  return `<div class="jds-flow-lanes">${laneRows}</div>`;
}

function renderInteractiveFlowMarkup(spec, tooltipsMap, exportBtnHtml = "") {
  const steps = Array.isArray(spec.steps) ? spec.steps : [];
  if (!steps.length) return "";
  const pillsHtml = steps
    .map(
      (step, idx) =>
        `<button type="button" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" class="jds-iflow-pill${idx === 0 ? " is-active" : ""}" data-jds-step="${idx}">${idx + 1}. ${escapeHtml(step.label || step.title || `Step ${idx + 1}`)}</button>`
    )
    .join("");

  const panesHtml = steps
    .map((step, idx) => {
      const stateBody = step.state || step.payload || step.code || "";
      const hasStatePanel = Boolean(stateBody);
      const tone = sanitizeTone(step.tone, "cyan");
      const badgeHtml = step.badge ? `<span class="jds-chip ${tone}">${escapeHtml(step.badge)}</span>` : "";
      const bulletsHtml = Array.isArray(step.bullets) && step.bullets.length
        ? `<ul>${step.bullets.map((b) => `<li>${renderInlineHtml(b, tooltipsMap)}</li>`).join("")}</ul>`
        : "";
      const stateHtml = hasStatePanel
        ? `<div class="jds-iflow-state"><div class="jds-iflow-state-lbl">${escapeHtml(step.stateTitle || "State Snapshot")}</div><pre>${escapeHtml(stateBody)}</pre></div>`
        : "";
      return `<div class="jds-iflow-pane" role="tabpanel" data-jds-pane="${idx}"${idx === 0 ? "" : " hidden"}>
        <div class="jds-iflow-stage${hasStatePanel ? "" : " is-single"}">
          <div class="jds-iflow-narrative">
            <div class="jds-ui-panel-head"><h4>${escapeHtml(step.title || step.label || `Step ${idx + 1}`)}</h4>${badgeHtml}</div>
            ${step.description ? `<p>${renderInlineHtml(step.description, tooltipsMap)}</p>` : ""}
            ${bulletsHtml}
          </div>
          ${stateHtml}
        </div>
      </div>`;
    })
    .join("\n");

  return `<div class="jds-iflow" data-jds-iflow>
    <div class="jds-iflow-head">
      <span class="jds-iflow-title">${escapeHtml(spec.title || "Interactive walkthrough")}</span>
      <div class="jds-iflow-controls">
        ${exportBtnHtml}
        <button type="button" class="jds-btn" data-jds-prev>Prev</button>
        <span class="jds-iflow-counter" data-jds-counter>1 / ${steps.length}</span>
        <button type="button" class="jds-btn primary" data-jds-next>Next</button>
      </div>
    </div>
    <div class="jds-iflow-bar" role="tablist">${pillsHtml}</div>
    ${panesHtml}
    ${spec.caption ? `<div class="jds-canvas-cap">${renderInlineHtml(spec.caption, tooltipsMap)}</div>` : ""}
  </div>`;
}

function renderUiMockupMarkup(spec, tooltipsMap, exportBtnHtml = "") {
  const panels = Array.isArray(spec.panels) ? spec.panels : [];
  const panelsHtml = panels
    .map((panel) => {
      const tone = sanitizeTone(panel.tone, "");
      const badgeHtml = panel.badge ? `<span class="jds-chip${tone ? " " + tone : ""}">${escapeHtml(panel.badge)}</span>` : "";
      const fieldsHtml = Array.isArray(panel.fields) && panel.fields.length
        ? `<dl class="jds-ui-kv">${panel.fields.map((f) => `<dt>${escapeHtml(f.label)}</dt><dd>${renderInlineHtml(f.value, tooltipsMap)}</dd>`).join("")}</dl>`
        : "";
      const actionsHtml = Array.isArray(panel.actions) && panel.actions.length
        ? `<div class="jds-ui-actions">${panel.actions
            .map((act) => {
              const actTone = sanitizeTone(act.tone, "");
              const disabledCls = act.disabled ? " disabled" : "";
              return `<span class="jds-ui-btn${actTone ? " " + actTone : ""}${disabledCls}">${escapeHtml(act.label)}</span>`;
            })
            .join("")}</div>`
        : "";
      return `<div class="jds-ui-panel${tone ? " " + tone : ""}">
        <div class="jds-ui-panel-head"><span class="jds-ui-panel-title">${escapeHtml(panel.title || "")}</span>${badgeHtml}</div>
        ${panel.note ? `<p class="jds-ui-note">${renderInlineHtml(panel.note, tooltipsMap)}</p>` : ""}
        ${fieldsHtml}
        ${actionsHtml}
      </div>`;
    })
    .join("\n");

  const chromeBadge = spec.badge ? `<span class="jds-chip ${sanitizeTone(spec.tone, "cyan")}">${escapeHtml(spec.badge)}</span>` : "";
  return `<div class="jds-ui-frame">
    <div class="jds-ui-chrome">
      <span class="jds-ui-title"><span class="jds-win-dots"><i></i><i></i><i></i></span><span>${escapeHtml(spec.title || "UI Preview")}</span></span>
      ${spec.url ? `<div class="jds-ui-url">${escapeHtml(spec.url)}</div>` : ""}
      ${chromeBadge}${exportBtnHtml}
    </div>
    <div class="jds-ui-body"><div class="jds-ui-panels">${panelsHtml}</div></div>
    ${spec.caption ? `<div class="jds-canvas-cap">${renderInlineHtml(spec.caption, tooltipsMap)}</div>` : ""}
  </div>`;
}

/**
 * Render one diagram JSON spec into self-contained HTML markup.
 */
export function renderDiagramHtml(diagramSpec, options = {}) {
  const tooltipsMap = { ...(options.tooltips || {}), ...(diagramSpec.tooltips || {}) };
  const diagramSeq = options.seq ?? 1;
  const styleAttr = options.style ? ` data-jds-style="${escapeHtml(options.style)}"` : "";
  const themeAttr = options.theme ? ` data-jds-theme="${escapeHtml(options.theme)}"` : "";
  const exportBtnHtml = options.includeExportMd
    ? `<button type="button" class="jds-btn" data-jds-export-md="${escapeHtml(options.exportId || `diagram-${diagramSeq}`)}">Export MD</button>`
    : "";

  const diagramType = diagramSpec.type || "component-diagram";
  let bodyMarkup = "";

  if (diagramType === "component-diagram") {
    bodyMarkup = wrapCanvasCard(diagramSpec, renderComponentSvg(diagramSpec, diagramSeq), tooltipsMap, exportBtnHtml);
  } else if (diagramType === "class-diagram") {
    bodyMarkup = wrapCanvasCard(diagramSpec, renderClassSvg(diagramSpec, diagramSeq), tooltipsMap, exportBtnHtml);
  } else if (diagramType === "sequence-diagram") {
    bodyMarkup = wrapCanvasCard(diagramSpec, renderSequenceSvg(diagramSpec, diagramSeq), tooltipsMap, exportBtnHtml);
  } else if (diagramType === "state-diagram") {
    bodyMarkup = wrapCanvasCard(diagramSpec, renderStateSvg(diagramSpec, diagramSeq), tooltipsMap, exportBtnHtml);
  } else if (diagramType === "flow-lanes") {
    bodyMarkup = wrapCanvasCard(diagramSpec, renderFlowLanesInner(diagramSpec, tooltipsMap), tooltipsMap, exportBtnHtml);
  } else if (diagramType === "interactive-flow") {
    bodyMarkup = renderInteractiveFlowMarkup(diagramSpec, tooltipsMap, exportBtnHtml);
  } else if (diagramType === "ui-mockup") {
    bodyMarkup = renderUiMockupMarkup(diagramSpec, tooltipsMap, exportBtnHtml);
  } else if (diagramType === "svg") {
    bodyMarkup = wrapCanvasCard(diagramSpec, diagramSpec.svg || "", tooltipsMap, exportBtnHtml);
  }

  return `<div class="jds-root"${styleAttr}${themeAttr}>${bodyMarkup}</div>`;
}

/**
 * Compile any diagram JSON spec into clean GitHub-flavored Markdown / Mermaid.
 */
export function renderDiagramMarkdown(diagramSpec, tooltipsMap = {}) {
  const mergedTooltips = { ...(tooltipsMap || {}), ...(diagramSpec.tooltips || {}) };
  const diagramType = diagramSpec.type || "component-diagram";
  const lines = [];
  if (diagramSpec.title) lines.push(`### ${diagramSpec.title}`, "");

  if (diagramType === "sequence-diagram") {
    lines.push("```mermaid", "sequenceDiagram");
    (diagramSpec.actors || []).forEach((a) => lines.push(`  participant ${slugifyIdentifier(a)} as ${a}`));
    const emit = (h) => {
      const arrow = h.async ? "-->>" : "->>";
      lines.push(`  ${slugifyIdentifier(h.from)}${arrow}${slugifyIdentifier(h.to)}: ${h.label || ""}`);
    };
    (diagramSpec.items || diagramSpec.hops || []).forEach((it) => {
      if (it.band || Array.isArray(it.hops)) {
        lines.push("  rect rgb(40, 44, 52)");
        (it.hops || []).forEach(emit);
        lines.push("  end");
      } else {
        emit(it);
      }
    });
    lines.push("```");
  } else if (diagramType === "state-diagram") {
    lines.push("```mermaid", "stateDiagram-v2");
    (diagramSpec.states || []).forEach((s) => {
      const sid = slugifyIdentifier(s.id);
      lines.push(`  ${sid}: ${s.label || s.id}`);
      if (s.kind === "initial") lines.push(`  [*] --> ${sid}`);
      if (s.kind === "terminal") lines.push(`  ${sid} --> [*]`);
    });
    (diagramSpec.transitions || []).forEach((tr) => {
      lines.push(`  ${slugifyIdentifier(tr.from)} --> ${slugifyIdentifier(tr.to)}${tr.label ? `: ${tr.label}` : ""}`);
    });
    lines.push("```");
  } else if (diagramType === "class-diagram") {
    lines.push("```mermaid", "classDiagram");
    const rows = Array.isArray(diagramSpec.rows) ? diagramSpec.rows : [diagramSpec.classes || []];
    rows.forEach((row) =>
      row.forEach((cls) => {
        const cid = slugifyIdentifier(cls.id);
        lines.push(`  class ${cid} {`);
        (cls.fields || []).forEach((f) => lines.push(`    ${f}`));
        (cls.methods || []).forEach((m) => lines.push(`    ${m}`));
        lines.push("  }");
      })
    );
    (diagramSpec.relations || diagramSpec.edges || []).forEach((r) => {
      const op = r.kind === "implements" ? "..|>" : r.kind === "extends" ? "--|>" : r.kind === "composes" ? "*--" : "-->";
      lines.push(`  ${slugifyIdentifier(r.from)} ${op} ${slugifyIdentifier(r.to)}${r.label ? ` : ${r.label}` : ""}`);
    });
    lines.push("```");
  } else if (diagramType === "flow-lanes") {
    (diagramSpec.lanes || []).forEach((lane, idx) => {
      const nodes = Array.isArray(lane.nodes) ? lane.nodes : Array.isArray(lane) ? lane : [];
      lines.push(`- Lane ${idx + 1}: ${nodes.map((n) => `**${renderInlineMarkdown(n.title, mergedTooltips)}**`).join(" -> ")}`);
    });
  } else if (diagramType === "interactive-flow") {
    (diagramSpec.steps || []).forEach((s, idx) => {
      lines.push(`#### Step ${idx + 1}: ${s.title || s.label || ""}`);
      if (s.description) lines.push(renderInlineMarkdown(s.description, mergedTooltips));
      (s.bullets || []).forEach((b) => lines.push(`- ${renderInlineMarkdown(b, mergedTooltips)}`));
      if (s.state || s.payload || s.code) {
        lines.push("```", s.state || s.payload || s.code, "```");
      }
      lines.push("");
    });
  } else if (diagramType === "ui-mockup") {
    if (diagramSpec.url) lines.push(`> Route: \`${diagramSpec.url}\``);
    (diagramSpec.panels || []).forEach((p) => {
      lines.push(`- **${p.title || "Panel"}**${p.badge ? ` (${p.badge})` : ""}: ${renderInlineMarkdown(p.note || "", mergedTooltips)}`);
      (p.fields || []).forEach((f) => lines.push(`  - ${f.label}: ${renderInlineMarkdown(f.value, mergedTooltips)}`));
    });
  } else if (diagramType === "svg") {
    lines.push(`*(Custom inline SVG: ${diagramSpec.title || "diagram"})*`);
  } else {
    lines.push("```mermaid", "flowchart TD");
    (diagramSpec.rows || []).forEach((row) =>
      row.forEach((n) => {
        const sub = Array.isArray(n.lines) && n.lines.length ? `<br/>${n.lines.join("<br/>")}` : "";
        lines.push(`  ${slugifyIdentifier(n.id)}["${String(`${n.title}${sub}`).replace(/"/g, "'")}"]`);
      })
    );
    (diagramSpec.edges || []).forEach((e) => {
      const arrow = e.dashed ? "-.->" : "-->";
      const lbl = e.interface || e.label || "";
      lines.push(`  ${slugifyIdentifier(e.from)} ${arrow}${lbl ? `|"${lbl.replace(/"/g, "'")}"|` : ""} ${slugifyIdentifier(e.to)}`);
    });
    lines.push("```");
  }

  if (diagramSpec.caption) lines.push("", `*${renderInlineMarkdown(diagramSpec.caption, mergedTooltips)}*`);
  return lines.join("\n").trim() + "\n";
}

/**
 * Render shared tooltip popover/modal templates + JSON index for static injection.
 */
export function renderTooltipBundleHtml(tooltipsMap = {}, nextSeq = () => 100) {
  const indexPayload = {};
  const templateHtmlList = [];

  Object.entries(tooltipsMap || {}).forEach(([ttKey, entry]) => {
    const hasDetail = Boolean(entry.detail);
    const hasDiagram = Boolean(entry.detail && entry.detail.diagram);
    indexPayload[ttKey] = {
      kind: entry.kind || "code",
      label: entry.label || ttKey,
      source: entry.source || "",
      tone: sanitizeTone(entry.tone, "cyan"),
      hover: entry.hover || "",
      hasDetail,
      hasDiagram,
    };
    if (hasDetail) {
      const detail = entry.detail;
      const innerParts = [];
      if (detail.signature) innerParts.push(`<pre class="jds-sig">${escapeHtml(detail.signature)}</pre>`);
      if (detail.summary) innerParts.push(`<p>${renderInlineHtml(detail.summary, {})}</p>`);
      if (Array.isArray(detail.bullets) && detail.bullets.length) {
        innerParts.push(`<ul>${detail.bullets.map((b) => `<li>${renderInlineHtml(b, {})}</li>`).join("")}</ul>`);
      }
      if (detail.diagram) {
        innerParts.push(renderDiagramHtml(detail.diagram, { seq: nextSeq(), tooltips: {} }));
      }
      templateHtmlList.push(`<template data-jds-detail="${escapeHtml(ttKey)}">${innerParts.join("\n")}</template>`);
    }
  });

  const safeJson = JSON.stringify(indexPayload).replace(/<\/script>/gi, "<\\/script>");
  return {
    templatesHtml: templateHtmlList.join("\n"),
    indexScriptHtml: `<script id="jds-tooltip-index" type="application/json">${safeJson}</script>`,
  };
}
