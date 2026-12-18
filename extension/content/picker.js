/* webpage-ss-to-md-converter — picker.js */
(function () {
  "use strict";

  const ns = (window.__clipmd = window.__clipmd || {});

  let active = false;
  let host = null;
  let shadow = null;
  let hoverBox = null;
  let hoverLabel = null;
  let hintBar = null;
  let cursorStyle = null;
  let hoverEl = null;
  let picks = [];
  let rafId = 0;
  let callbacks = { onDone: null, onCancel: null };
  let labelCache = new WeakMap();

  const UI_CSS = `
    :host { all: initial; }
    .hover-box {
      position: fixed; display: none; box-sizing: border-box;
      border: 2px dashed #2563eb; background: rgba(37, 99, 235, 0.08);
      border-radius: 2px; pointer-events: none; z-index: 2147483647;
    }
    .hover-label {
      position: fixed; display: none; max-width: 360px; box-sizing: border-box;
      padding: 3px 7px; border-radius: 4px; color: #fff; background: #1d4ed8;
      font: 11px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      pointer-events: none; z-index: 2147483647; box-shadow: 0 1px 4px rgba(0,0,0,.3);
    }
    .badge {
      position: fixed; width: 22px; height: 22px; box-sizing: border-box;
      border: 2px solid #fff; border-radius: 50%; color: #fff; background: #dc2626;
      font: bold 11px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      text-align: center; cursor: pointer; pointer-events: auto;
      z-index: 2147483647; box-shadow: 0 1px 5px rgba(0,0,0,.45); user-select: none;
    }
    .hint {
      position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%);
      padding: 8px 12px; border-radius: 999px; color: #fff; background: rgba(17,24,39,.92);
      font: 12px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      white-space: nowrap; pointer-events: none; z-index: 2147483647;
      box-shadow: 0 3px 14px rgba(0,0,0,.35);
    }
  `;

  function safe(fn) {
    try {
      return fn();
    } catch (_) {
      return undefined;
    }
  }

  function usableElement(el) {
    return !!(
      el &&
      el.nodeType === 1 &&
      el !== host &&
      el.ownerDocument === document &&
      el.isConnected
    );
  }

  function eventPath(event) {
    return safe(() => (event.composedPath ? event.composedPath() : [])) || [];
  }

  function isOwnUIEvent(event) {
    const path = eventPath(event);
    return !!(host && path.indexOf(host) !== -1);
  }

  function elementFromTarget(target) {
    if (!target) return null;
    if (target.nodeType === 1) return target;
    if (target.nodeType === 3 && target.parentElement) return target.parentElement;
    return null;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(value, max));
  }

  function formatTokens(count) {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return String(count);
  }

  function estimateTokens(el) {
    let text = "";
    let estimate = NaN;
    safe(() => {
      text = el.innerText || el.textContent || "";
    });
    safe(() => {
      if (ns.tokens && typeof ns.tokens.estimate === "function") {
        estimate = ns.tokens.estimate(text);
      }
    });
    if (!Number.isFinite(estimate)) estimate = Math.ceil(text.length / 4);
    return Math.max(0, Math.round(estimate));
  }

  function elementName(el) {
    return safe(() => {
      let name = el.tagName.toLowerCase();
      if (el.id) name += `#${el.id}`;
      const classes = Array.from(el.classList || []).slice(0, 3);
      if (classes.length) name += `.${classes.join(".")}`;
      return name;
    }) || "element";
  }

  function labelFor(el) {
    const cached = safe(() => labelCache.get(el));
    if (cached) return cached;
    const label = `${elementName(el)} — ${formatTokens(estimateTokens(el))} tokens est`;
    safe(() => labelCache.set(el, label));
    return label;
  }

  function updateHint() {
    if (!hintBar) return;
    hintBar.textContent = `Click regions to clip · ↑/↓ resize selection · Enter done · Esc cancel — ${picks.length} picked`;
  }

  function renumberBadges() {
    picks.forEach((pick, index) => {
      pick.badge.textContent = String(index + 1);
    });
  }

  function removePickAt(index) {
    const pick = picks[index];
    if (!pick) return;
    safe(() => pick.badge.remove());
    picks.splice(index, 1);
    renumberBadges();
    updateHint();
  }

  function isPicked(el) {
    return picks.some((pick) => pick.el === el);
  }

  function addPick(el) {
    if (!usableElement(el) || isPicked(el) || !shadow) return;
    const badge = document.createElement("div");
    badge.className = "badge";
    badge.title = "Remove this pick";
    badge.textContent = String(picks.length + 1);
    shadow.appendChild(badge);
    picks.push({ el, badge });
    updateHint();
  }

  function pickedBadgeIndex(event) {
    const path = eventPath(event);
    for (let i = 0; i < picks.length; i += 1) {
      if (path.indexOf(picks[i].badge) !== -1) return i;
    }
    return -1;
  }

  function pruneDetachedPicks() {
    for (let i = picks.length - 1; i >= 0; i -= 1) {
      if (!usableElement(picks[i].el)) removePickAt(i);
    }
  }

  function rectFor(el) {
    return safe(() => el.getBoundingClientRect()) || {
      left: 0,
      top: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
    };
  }

  function setBox(node, rect) {
    node.style.left = `${rect.left}px`;
    node.style.top = `${rect.top}px`;
    node.style.width = `${Math.max(rect.width, 1)}px`;
    node.style.height = `${Math.max(rect.height, 1)}px`;
  }

  function updatePositions() {
    pruneDetachedPicks();

    if (hoverEl && !usableElement(hoverEl)) hoverEl = null;
    if (hoverEl && hoverBox && hoverLabel) {
      const rect = rectFor(hoverEl);
      setBox(hoverBox, rect);
      hoverBox.style.display = "block";

      hoverLabel.textContent = labelFor(hoverEl);
      const above = rect.top > 34;
      const x = clamp(rect.left, 4, Math.max(4, window.innerWidth - 180));
      const y = above
        ? rect.top - 5
        : clamp(rect.bottom + 5, 4, Math.max(4, window.innerHeight - 24));
      hoverLabel.style.left = `${x}px`;
      hoverLabel.style.top = `${y}px`;
      hoverLabel.style.transform = above ? "translateY(-100%)" : "none";
      hoverLabel.style.display = "block";
    } else if (hoverBox && hoverLabel) {
      hoverBox.style.display = "none";
      hoverLabel.style.display = "none";
    }

    picks.forEach((pick) => {
      const rect = rectFor(pick.el);
      pick.badge.style.left = `${rect.left + 2}px`;
      pick.badge.style.top = `${rect.top + 2}px`;
    });
  }

  function frame() {
    if (!active) return;
    safe(updatePositions);
    rafId = window.requestAnimationFrame(frame);
  }

  function suppressClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") {
      event.stopImmediatePropagation();
    }
  }

  function onMouseMove(event) {
    if (!active) return;
    safe(() => {
      if (isOwnUIEvent(event)) return;
      const el = elementFromTarget(event.target);
      if (usableElement(el)) hoverEl = el;
    });
  }

  function onClick(event) {
    if (!active) return;
    safe(() => {
      suppressClick(event);
      const badgeIndex = pickedBadgeIndex(event);
      if (badgeIndex !== -1) {
        removePickAt(badgeIndex);
        return;
      }
      if (isOwnUIEvent(event)) return;
      const el = elementFromTarget(event.target);
      if (usableElement(el)) {
        hoverEl = el;
        addPick(el);
      }
    });
  }

  function suppressKey(event) {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") {
      event.stopImmediatePropagation();
    }
  }

  function expandSelection() {
    if (!usableElement(hoverEl)) return;
    const parent = hoverEl.parentElement;
    if (usableElement(parent)) hoverEl = parent;
  }

  function shrinkSelection() {
    if (!usableElement(hoverEl)) return;
    const child = hoverEl.firstElementChild;
    if (usableElement(child)) hoverEl = child;
  }

  function finish() {
    if (!active) return;
    const done = callbacks.onDone;
    const elements = picks.map((pick) => pick.el).filter(usableElement);
    if (!elements.length) {
      cancel();
      return;
    }
    try {
      if (typeof done === "function") done(elements);
    } catch (_) {
      // Picker must never break the host page.
    } finally {
      stop();
    }
  }

  function cancel() {
    if (!active) return;
    const onCancel = callbacks.onCancel;
    stop();
    safe(() => {
      if (typeof onCancel === "function") onCancel();
    });
  }

  function onKeyDown(event) {
    if (!active) return;
    safe(() => {
      suppressKey(event);
      if (event.key === "ArrowUp" || event.key === "[") {
        expandSelection();
      } else if (event.key === "ArrowDown" || event.key === "]") {
        shrinkSelection();
      } else if (event.key === "Enter") {
        finish();
      } else if (event.key === "Escape") {
        cancel();
      }
    });
  }

  function addListeners() {
    window.addEventListener("mousemove", onMouseMove, true);
    window.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKeyDown, true);
  }

  function removeListeners() {
    window.removeEventListener("mousemove", onMouseMove, true);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("keydown", onKeyDown, true);
  }

  function buildUI() {
    host = document.createElement("div");
    host.setAttribute("data-clipmd-picker", "");
    [
      ["display", "block"],
      ["position", "fixed"],
      ["left", "0"],
      ["top", "0"],
      ["width", "0"],
      ["height", "0"],
      ["margin", "0"],
      ["padding", "0"],
      ["border", "0"],
      ["pointer-events", "none"],
      ["z-index", "2147483647"],
    ].forEach(([name, value]) => host.style.setProperty(name, value, "important"));

    shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>${UI_CSS}</style>
      <div class="hover-box" aria-hidden="true"></div>
      <div class="hover-label" aria-hidden="true"></div>
      <div class="hint" aria-hidden="true"></div>
    `;
    hoverBox = shadow.querySelector(".hover-box");
    hoverLabel = shadow.querySelector(".hover-label");
    hintBar = shadow.querySelector(".hint");
    document.documentElement.appendChild(host);

    cursorStyle = document.createElement("style");
    cursorStyle.setAttribute("data-clipmd-cursor", "");
    cursorStyle.textContent = "body, body * { cursor: crosshair !important; }";
    (document.head || document.documentElement).appendChild(cursorStyle);
  }

  function start(options) {
    if (active) return;
    safe(() => {
      active = true;
      callbacks = {
        onDone: options && options.onDone,
        onCancel: options && options.onCancel,
      };
      picks = [];
      hoverEl = null;
      labelCache = new WeakMap();
      buildUI();
      updateHint();
      addListeners();
      rafId = window.requestAnimationFrame(frame);
    });
    if (
      active &&
      (!host ||
        !shadow ||
        !host.isConnected ||
        !hoverBox ||
        !hoverLabel ||
        !hintBar ||
        !cursorStyle)
    ) {
      stop();
    }
  }

  function stop() {
    active = false;
    if (rafId) {
      safe(() => window.cancelAnimationFrame(rafId));
      rafId = 0;
    }
    removeListeners();
    safe(() => {
      if (host) host.remove();
    });
    safe(() => {
      if (cursorStyle) cursorStyle.remove();
    });
    host = null;
    shadow = null;
    hoverBox = null;
    hoverLabel = null;
    hintBar = null;
    cursorStyle = null;
    hoverEl = null;
    picks = [];
    callbacks = { onDone: null, onCancel: null };
    labelCache = new WeakMap();
  }

  ns.picker = { start, stop };
})();
