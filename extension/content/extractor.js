/* webpage-ss-to-md-converter — extractor.js */
(function () {
  const ns = (window.__clipmd = window.__clipmd || {});

  const REMOVE_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED']);

  function isHiddenOriginal(el) {
    try {
      if (el.hidden) return true;
      if (el.getAttribute('aria-hidden') === 'true') return true;
      const cs = window.getComputedStyle(el);
      if (!cs) return false;
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return true;
      if (parseFloat(cs.opacity) === 0) return true;
      return false;
    } catch (e) {
      return false;
    }
  }

  // Collect skip decisions by walking the ORIGINAL subtree in document order.
  // Returns a Map: element -> 'remove'|'prune-children' plus a list in document order.
  function analyzeOriginal(root) {
    const skip = new Set(); // original elements whose clone counterpart must be removed
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
    const check = (el) => {
      if (REMOVE_TAGS.has(el.tagName) || isHiddenOriginal(el)) skip.add(el);
    };
    if (root.nodeType === 1) check(root);
    let node;
    while ((node = walker.nextNode())) {
      check(node);
      // open shadow roots: their children are rendered even if not in light DOM;
      // no visibility re-check needed beyond the walker since shadow children
      // aren't reachable via TreeWalker — handled during parallel clone walk.
    }
    return skip;
  }

  function absolutizeUrls(el, baseHref) {
    const resolve = (url) => {
      try {
        return new URL(url, baseHref).href;
      } catch (e) {
        return url;
      }
    };
    const all = [el, ...el.querySelectorAll('[href],[src],[srcset]')];
    for (const node of all) {
      if (node.nodeType !== 1) continue;
      if (node.hasAttribute && node.hasAttribute('href')) {
        const v = node.getAttribute('href');
        if (v && !v.startsWith('#') && !/^javascript:/i.test(v.trim())) {
          node.setAttribute('href', resolve(v));
        }
      }
      if (node.hasAttribute && node.hasAttribute('src')) {
        const v = node.getAttribute('src');
        if (v && !/^javascript:/i.test(v.trim()) && !v.startsWith('data:')) {
          node.setAttribute('src', resolve(v));
        }
      }
      if (node.hasAttribute && node.hasAttribute('srcset')) {
        const v = node.getAttribute('srcset');
        if (v) {
          const parts = v.split(',').map((p) => {
            const bits = p.trim().split(/\s+/);
            if (bits[0] && !bits[0].startsWith('data:')) bits[0] = resolve(bits[0]);
            return bits.join(' ');
          });
          node.setAttribute('srcset', parts.join(', '));
        }
      }
    }
  }

  function stripUnsafe(el) {
    const all = [el, ...el.querySelectorAll('*')];
    for (const node of all) {
      if (!node.attributes) continue;
      for (const attr of Array.from(node.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on')) {
          node.removeAttribute(attr.name);
        } else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) {
          node.setAttribute(attr.name, '#');
        }
      }
    }
  }

  function removeComments(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_COMMENT, null);
    const comments = [];
    let n;
    while ((n = walker.nextNode())) comments.push(n);
    for (const c of comments) c.remove();
  }

  // Replace form controls with value-bearing spans (in clone).
  function serializeControls(el) {
    const controls = el.querySelectorAll('input, textarea, select');
    for (const ctrl of Array.from(controls)) {
      let value = '';
      const tag = ctrl.tagName;
      if (tag === 'TEXTAREA') {
        value = ctrl.value || ctrl.textContent || '';
      } else if (tag === 'SELECT') {
        const opt = ctrl.options ? ctrl.options[ctrl.selectedIndex] : null;
        value = opt ? (opt.textContent || '').trim() : '';
      } else {
        const type = (ctrl.getAttribute('type') || 'text').toLowerCase();
        if (type === 'checkbox' || type === 'radio') {
          value = ctrl.checked ? '[x]' : '[ ]';
        } else if (type === 'password' || type === 'hidden' || type === 'submit' || type === 'button' || type === 'reset' || type === 'file' || type === 'image') {
          ctrl.remove();
          continue;
        } else {
          value = ctrl.value || ctrl.getAttribute('value') || '';
        }
      }
      const span = el.ownerDocument.createElement('span');
      span.setAttribute('data-clipmd-value', '');
      span.textContent = value;
      ctrl.replaceWith(span);
    }
  }

  function expandDetails(el) {
    for (const d of Array.from(el.querySelectorAll('details'))) {
      d.setAttribute('open', '');
    }
  }

  // Parallel recursive walk of original & clone. Removes clone counterparts of
  // skipped original nodes; pierces open shadow roots by grafting shadow content.
  function parallelPrune(orig, clone, skip) {
    if (skip.has(orig)) {
      clone.remove();
      return;
    }
    // Build clone child list; when orig has an open shadowRoot, shadow children
    // replace light-DOM children in the clone (shadow content is what renders).
    if (orig.shadowRoot) {
      // wipe light-DOM children in clone, graft clones of shadow children
      while (clone.firstChild) clone.removeChild(clone.firstChild);
      for (const sc of Array.from(orig.shadowRoot.childNodes)) {
        const c = sc.cloneNode(true);
        clone.appendChild(c);
        if (sc.nodeType === 1) {
          if (skip.has(sc)) c.remove();
          else parallelPrune(sc, c, skip);
        }
      }
      return;
    }
    const origKids = Array.from(orig.childNodes);
    const cloneKids = Array.from(clone.childNodes);
    // childNodes correspond 1:1 because cloneNode(true) is structural
    const len = Math.min(origKids.length, cloneKids.length);
    for (let i = 0; i < len; i++) {
      const o = origKids[i];
      const c = cloneKids[i];
      if (o.nodeType !== 1) continue;
      parallelPrune(o, c, skip);
    }
  }

  function clean(rootEl) {
    if (!rootEl || rootEl.nodeType !== 1) {
      throw new Error('extractor.clean: rootEl must be an Element');
    }
    const baseHref = (rootEl.ownerDocument && rootEl.ownerDocument.location)
      ? rootEl.ownerDocument.location.href
      : window.location.href;

    const skip = analyzeOriginal(rootEl);
    const clone = rootEl.cloneNode(true);

    // Work in a detached container — never attached to document.
    const container = (rootEl.ownerDocument || document).createElement('div');
    container.appendChild(clone);

    parallelPrune(rootEl, clone, skip);

    if (!clone.isConnected && clone.parentNode !== container) {
      // clone root itself was removed (hidden/removed tag) — return empty shell
      const empty = container.ownerDocument.createElement('div');
      container.appendChild(empty);
      return empty;
    }

    removeComments(clone);
    expandDetails(clone);
    serializeControls(clone);
    absolutizeUrls(clone, baseHref);
    stripUnsafe(clone);

    return clone;
  }

  ns.extractor = { clean };
})();
