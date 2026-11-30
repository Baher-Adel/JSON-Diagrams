/* ============================================================================
 * json-diagram-sdk · Static Runtime Hydrator (src/runtime.js)
 * Zero dependencies · Sandbox-safe · Works in static HTML & opaque iframes.
 * Hydrates: interactive-flow steppers, hover/click code tooltips + modal,
 * and pre-exported Markdown downloads.
 * ============================================================================ */
(function () {
  if (window.__JDS_RUNTIME_INITIALIZED__) return;
  window.__JDS_RUNTIME_INITIALIZED__ = true;

  var ttIndexEl = document.getElementById("jds-tooltip-index");
  var tooltipMap = {};
  if (ttIndexEl) {
    try { tooltipMap = JSON.parse(ttIndexEl.textContent || "{}"); } catch (e) { tooltipMap = {}; }
  }

  function ensureOverlayChrome() {
    if (document.getElementById("jds-popover")) return;
    var wrapper = document.createElement("div");
    wrapper.innerHTML =
      '<div class="jds-popover" id="jds-popover" role="tooltip" aria-hidden="true">' +
        '<div class="jds-pop-head"><span class="jds-pop-label" id="jds-pop-label"></span><span class="jds-chip cyan" id="jds-pop-kind"></span></div>' +
        '<div class="jds-pop-src" id="jds-pop-src"></div>' +
        '<div class="jds-pop-body" id="jds-pop-body"></div>' +
        '<div class="jds-pop-cue" id="jds-pop-cue" hidden>Click to expand details</div>' +
      '</div>' +
      '<div class="jds-modal-backdrop" id="jds-modal-backdrop" hidden>' +
        '<div class="jds-modal" role="dialog" aria-modal="true" aria-labelledby="jds-modal-title">' +
          '<div class="jds-modal-head">' +
            '<div><div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;"><h3 class="jds-modal-title" id="jds-modal-title"></h3><span class="jds-chip cyan" id="jds-modal-kind"></span></div><div class="jds-modal-src" id="jds-modal-src"></div></div>' +
            '<button class="jds-btn" id="jds-modal-close" type="button">Close (Esc)</button>' +
          '</div>' +
          '<div class="jds-modal-body" id="jds-modal-body"></div>' +
        '</div>' +
      '</div>';
    while (wrapper.firstChild) document.body.appendChild(wrapper.firstChild);
  }
  ensureOverlayChrome();

  var popoverEl = document.getElementById("jds-popover");
  var popLabel = document.getElementById("jds-pop-label");
  var popKind = document.getElementById("jds-pop-kind");
  var popSrc = document.getElementById("jds-pop-src");
  var popBody = document.getElementById("jds-pop-body");
  var popCue = document.getElementById("jds-pop-cue");
  var modalBackdrop = document.getElementById("jds-modal-backdrop");
  var modalTitle = document.getElementById("jds-modal-title");
  var modalKind = document.getElementById("jds-modal-kind");
  var modalSrc = document.getElementById("jds-modal-src");
  var modalBody = document.getElementById("jds-modal-body");
  var modalClose = document.getElementById("jds-modal-close");

  var activeAnchor = null;
  var pinnedAnchor = null;
  var modalReturnFocusEl = null;

  function positionPopover(anchorEl) {
    if (!popoverEl || !anchorEl) return;
    var rect = anchorEl.getBoundingClientRect();
    var popRect = popoverEl.getBoundingClientRect();
    var pad = 12;
    var left = Math.max(pad, Math.min(window.innerWidth - popRect.width - pad, rect.left + rect.width / 2 - popRect.width / 2));
    var top = rect.top - popRect.height - 10;
    if (top < pad) top = rect.bottom + 10;
    if (top + popRect.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - popRect.height - pad);
    popoverEl.style.left = Math.round(left) + "px";
    popoverEl.style.top = Math.round(top) + "px";
  }

  function showPopover(anchorEl) {
    var key = anchorEl.getAttribute("data-jds-tt");
    var entry = tooltipMap[key];
    if (!entry || !popoverEl) return;
    activeAnchor = anchorEl;
    popLabel.textContent = entry.label || key;
    popKind.textContent = entry.kind || "code";
    popKind.className = "jds-chip " + (entry.tone || "cyan");
    popSrc.textContent = entry.source || "";
    popSrc.hidden = !entry.source;
    popBody.textContent = entry.hover || "";
    popCue.hidden = !entry.hasDetail;
    if (entry.hasDetail) {
      popCue.textContent = entry.hasDiagram ? "Click to expand flow & diagram" : "Click to expand details";
    }
    popoverEl.classList.add("is-open");
    popoverEl.setAttribute("aria-hidden", "false");
    positionPopover(anchorEl);
  }

  function hidePopover() {
    if (popoverEl) {
      popoverEl.classList.remove("is-open");
      popoverEl.setAttribute("aria-hidden", "true");
    }
    activeAnchor = null;
  }

  function openModal(ttKey, triggerEl) {
    var entry = tooltipMap[ttKey];
    var tpl = document.querySelector('template[data-jds-detail="' + ttKey + '"]');
    if (!entry || !tpl || !modalBackdrop || !modalBody) return;
    modalReturnFocusEl = triggerEl || document.activeElement;
    pinnedAnchor = null;
    hidePopover();
    modalTitle.textContent = entry.label || ttKey;
    modalKind.textContent = entry.kind || "code";
    modalKind.className = "jds-chip " + (entry.tone || "cyan");
    modalSrc.textContent = entry.source || "";
    modalSrc.hidden = !entry.source;
    modalBody.innerHTML = "";
    modalBody.appendChild(tpl.content.cloneNode(true));
    hydrateTooltips(modalBody);
    hydrateFlows(modalBody);
    modalBackdrop.hidden = false;
    document.body.style.overflow = "hidden";
    if (modalClose) modalClose.focus();
  }

  function closeModal() {
    if (!modalBackdrop || modalBackdrop.hidden) return;
    modalBackdrop.hidden = true;
    document.body.style.overflow = "";
    if (modalReturnFocusEl && typeof modalReturnFocusEl.focus === "function") {
      modalReturnFocusEl.focus();
    }
    modalReturnFocusEl = null;
  }

  if (modalClose) modalClose.addEventListener("click", closeModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", function (ev) {
      if (ev.target === modalBackdrop) closeModal();
    });
  }
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      closeModal();
      pinnedAnchor = null;
      hidePopover();
    }
  });
  window.addEventListener("scroll", function () {
    if (activeAnchor) positionPopover(activeAnchor);
  }, { passive: true });

  function hydrateTooltips(scopeEl) {
    (scopeEl || document).querySelectorAll(".jds-tt-trigger").forEach(function (trigger) {
      if (trigger.getAttribute("data-jds-bound") === "true") return;
      trigger.setAttribute("data-jds-bound", "true");
      trigger.addEventListener("pointerenter", function (ev) {
        if (ev.pointerType !== "touch" && !pinnedAnchor) showPopover(trigger);
      });
      trigger.addEventListener("pointerleave", function (ev) {
        if (ev.pointerType !== "touch" && !pinnedAnchor) hidePopover();
      });
      trigger.addEventListener("focus", function () {
        if (!pinnedAnchor) showPopover(trigger);
      });
      trigger.addEventListener("blur", function () {
        if (!pinnedAnchor) hidePopover();
      });
      trigger.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var key = trigger.getAttribute("data-jds-tt");
        var hasDetail = trigger.getAttribute("data-jds-has-detail") === "true";
        if (hasDetail) {
          openModal(key, trigger);
        } else if (pinnedAnchor === trigger) {
          pinnedAnchor = null;
          hidePopover();
        } else {
          pinnedAnchor = trigger;
          showPopover(trigger);
        }
      });
    });
  }

  function hydrateFlows(scopeEl) {
    (scopeEl || document).querySelectorAll("[data-jds-iflow]").forEach(function (flowEl) {
      if (flowEl.getAttribute("data-jds-bound") === "true") return;
      flowEl.setAttribute("data-jds-bound", "true");
      var pills = Array.prototype.slice.call(flowEl.querySelectorAll("[data-jds-step]"));
      var panes = Array.prototype.slice.call(flowEl.querySelectorAll("[data-jds-pane]"));
      var prevBtn = flowEl.querySelector("[data-jds-prev]");
      var nextBtn = flowEl.querySelector("[data-jds-next]");
      var counterEl = flowEl.querySelector("[data-jds-counter]");
      var idx = 0;

      function setStep(nextIdx) {
        if (!panes.length) return;
        idx = Math.max(0, Math.min(panes.length - 1, nextIdx));
        pills.forEach(function (p, i) {
          var isSelected = i === idx;
          p.classList.toggle("is-active", isSelected);
          p.setAttribute("aria-selected", isSelected ? "true" : "false");
        });
        panes.forEach(function (pane, i) { pane.hidden = i !== idx; });
        if (counterEl) counterEl.textContent = (idx + 1) + " / " + panes.length;
        if (prevBtn) prevBtn.disabled = idx === 0;
        if (nextBtn) nextBtn.disabled = idx === panes.length - 1;
      }

      pills.forEach(function (p, i) { p.addEventListener("click", function () { setStep(i); }); });
      if (prevBtn) prevBtn.addEventListener("click", function () { setStep(idx - 1); });
      if (nextBtn) nextBtn.addEventListener("click", function () { setStep(idx + 1); });
      setStep(0);
    });
  }

  function hydrateExports(scopeEl) {
    (scopeEl || document).querySelectorAll("[data-jds-export-md]").forEach(function (btn) {
      if (btn.getAttribute("data-jds-bound") === "true") return;
      btn.setAttribute("data-jds-bound", "true");
      btn.addEventListener("click", function () {
        var exportId = btn.getAttribute("data-jds-export-md");
        var mdEl = document.querySelector('script[data-jds-md="' + exportId + '"]') || document.getElementById("jds-preexported-md");
        if (!mdEl) return;
        var mdText = mdEl.textContent.replace(/<\\\/script>/gi, "</" + "script>");
        var fileName = mdEl.getAttribute("data-filename") || (exportId + ".md");
        try {
          var blob = new Blob([mdText], { type: "text/markdown;charset=utf-8" });
          var url = URL.createObjectURL(blob);
          var link = document.createElement("a");
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        } catch (e) {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(mdText);
        }
      });
    });
  }

  document.addEventListener("click", function () {
    if (pinnedAnchor || activeAnchor) {
      pinnedAnchor = null;
      hidePopover();
    }
  });

  window.JDS = {
    hydrate: function (scopeEl, extraTooltips) {
      if (extraTooltips && typeof extraTooltips === "object") {
        Object.assign(tooltipMap, extraTooltips);
      }
      hydrateTooltips(scopeEl);
      hydrateFlows(scopeEl);
      hydrateExports(scopeEl);
    },
  };

  window.JDS.hydrate(document);
})();
