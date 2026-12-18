/* webpage-ss-to-md-converter — panel.js */
(function () {
  const ns = (window.__clipmd = window.__clipmd || {});

  let host = null; // shadow host element
  let state = null; // {clips, opts, mode, frontmatter, tab, markdown, els}
  let escHandler = null;

  const DEFAULTS = { mode: 'llm', frontmatter: true };

  function parseClip(html) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return doc.body.firstElementChild || doc.body;
    } catch (e) {
      const t = document.createElement('template');
      t.innerHTML = html;
      return t.content.firstElementChild;
    }
  }

  function toMarkdown(clips, mode) {
    if (typeof ns.converter !== 'object' || typeof ns.converter.toMarkdown !== 'function') {
      // graceful degradation: rough text fallback
      return clips
        .map((c) => {
          const el = parseClip(c.html);
          return el ? el.textContent.trim() : '';
        })
        .filter(Boolean)
        .join('\n\n---\n\n');
    }
    // NOTE: skip ns.extractor here — it needs live elements for computed-style
    // visibility filtering; the user already picked visible content and clips
    // arrive as HTML strings, so pass parsed detached elements straight to the
    // converter.
    return clips
      .map((c) => {
        try {
          const el = parseClip(c.html);
          if (!el) return '';
          return ns.converter.toMarkdown(el, mode) || '';
        } catch (e) {
          return '';
        }
      })
      .filter((s) => s && s.trim())
      .join('\n\n---\n\n');
  }

  function yamlEscape(s) {
    return String(s).replace(/"/g, '\\"');
  }

  function withFrontmatter(md, mode, include) {
    if (!include) return md;
    let title = '';
    try { title = document.title || ''; } catch (e) {}
    let url = '';
    try { url = location.href || ''; } catch (e) {}
    const fm =
      '---\n' +
      'title: "' + yamlEscape(title) + '"\n' +
      'url: "' + yamlEscape(url) + '"\n' +
      'date: "' + new Date().toISOString() + '"\n' +
      'mode: "' + mode + '"\n' +
      '---\n\n';
    return fm + md;
  }

  // ---- minimal markdown -> html renderer (convenience preview only) ----
  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function inlineMd(s) {
    // order matters: code first so its contents aren't formatted
    const codeSlots = [];
    s = s.replace(/`([^`]+)`/g, (m, c) => {
      codeSlots.push('<code>' + escapeHtml(c) + '</code>');
      return '\x00' + (codeSlots.length - 1) + '\x00';
    });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, '<img alt="$1" src="$2" style="max-width:100%">');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/\x00(\d+)\x00/g, (m, i) => codeSlots[+i] || '');
    return s;
  }

  function renderMd(md) {
    const lines = md.split('\n');
    const out = [];
    let i = 0;
    let inCode = false;
    let codeBuf = [];
    let listType = null; // 'ul' | 'ol'

    function closeList() {
      if (listType) {
        out.push('</' + listType + '>');
        listType = null;
      }
    }

    while (i < lines.length) {
      const line = lines[i];

      if (/^```/.test(line)) {
        if (inCode) {
          out.push('<pre><code>' + escapeHtml(codeBuf.join('\n')) + '</code></pre>');
          codeBuf = [];
          inCode = false;
        } else {
          closeList();
          inCode = true;
        }
        i++;
        continue;
      }
      if (inCode) {
        codeBuf.push(line);
        i++;
        continue;
      }

      // tables: header row then separator row
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        closeList();
        const header = line.trim().slice(1, -1).split('|').map((c) => c.trim());
        let html = '<table><thead><tr>' + header.map((c) => '<th>' + inlineMd(c) + '</th>').join('') + '</tr></thead><tbody>';
        i += 2;
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
          const cells = lines[i].trim().slice(1, -1).split('|').map((c) => c.trim());
          html += '<tr>' + cells.map((c) => '<td>' + inlineMd(c) + '</td>').join('') + '</tr>';
          i++;
        }
        html += '</tbody></table>';
        out.push(html);
        continue;
      }

      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        closeList();
        const lvl = h[1].length;
        out.push('<h' + lvl + '>' + inlineMd(h[2]) + '</h' + lvl + '>');
        i++;
        continue;
      }

      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        closeList();
        out.push('<hr>');
        i++;
        continue;
      }

      if (/^>\s?/.test(line)) {
        closeList();
        let buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          buf.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + buf.map(inlineMd).join('<br>') + '</blockquote>');
        continue;
      }

      const ulm = line.match(/^\s*[-*+]\s+(.*)$/);
      const olm = line.match(/^\s*\d+\.\s+(.*)$/);
      if (ulm || olm) {
        const want = ulm ? 'ul' : 'ol';
        if (listType !== want) {
          closeList();
          out.push('<' + want + '>');
          listType = want;
        }
        out.push('<li>' + inlineMd((ulm || olm)[1]) + '</li>');
        i++;
        continue;
      }

      closeList();
      if (line.trim() === '') {
        i++;
        continue;
      }
      out.push('<p>' + inlineMd(line) + '</p>');
      i++;
    }
    if (inCode) out.push('<pre><code>' + escapeHtml(codeBuf.join('\n')) + '</code></pre>');
    closeList();
    return out.join('\n');
  }

  // ---- panel construction ----

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .clipmd-panel {
      position: fixed; top: 16px; right: 16px; width: 480px; max-width: 95vw;
      max-height: 80vh; z-index: 2147483647;
      display: flex; flex-direction: column;
      background: #16181d; color: #d7dae0;
      border: 1px solid #2c313a; border-radius: 10px;
      box-shadow: 0 12px 40px rgba(0,0,0,.55);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px; overflow: hidden;
    }
    .clipmd-header {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 10px; background: #1d2026; border-bottom: 1px solid #2c313a;
      cursor: move; user-select: none;
    }
    .clipmd-title { font-weight: 600; font-size: 14px; color: #e8eaf0; }
    .clipmd-badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px; background: #2a2f38; color: #9fb4ff;
      padding: 2px 7px; border-radius: 10px; white-space: nowrap;
    }
    .clipmd-spacer { flex: 1; }
    .clipmd-close {
      background: none; border: none; color: #8b919d; font-size: 16px;
      cursor: pointer; padding: 2px 6px; border-radius: 5px; line-height: 1;
    }
    .clipmd-close:hover { background: #333a45; color: #fff; }
    .clipmd-modes {
      display: flex; gap: 0; margin: 10px 12px 6px;
      background: #1d2026; border: 1px solid #2c313a; border-radius: 7px; overflow: hidden;
    }
    .clipmd-modes button {
      flex: 1; background: none; border: none; color: #9aa0ac;
      padding: 6px 4px; font-size: 12px; cursor: pointer;
    }
    .clipmd-modes button.active { background: #33415e; color: #dfe6ff; font-weight: 600; }
    .clipmd-modes button:hover:not(.active) { background: #262b33; }
    .clipmd-stats { padding: 0 12px 4px; font-size: 12px; color: #b7bcc7; }
    .clipmd-stats .save { color: #6fce8f; }
    .clipmd-ctx { padding: 0 12px 6px; font-size: 11px; color: #7f8592;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .clipmd-tabs { display: flex; gap: 4px; padding: 0 12px 6px; }
    .clipmd-tabs button {
      background: #1d2026; border: 1px solid #2c313a; color: #9aa0ac;
      font-size: 12px; padding: 4px 12px; border-radius: 6px; cursor: pointer;
    }
    .clipmd-tabs button.active { background: #33415e; color: #dfe6ff; border-color: #41538a; }
    .clipmd-preview {
      margin: 0 12px 10px; flex: 1; min-height: 180px; overflow: auto;
      border: 1px solid #2c313a; border-radius: 7px; background: #101216;
    }
    .clipmd-preview textarea {
      width: 100%; height: 100%; min-height: 180px; border: none; outline: none; resize: none;
      background: transparent; color: #c9d1d9; padding: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px; line-height: 1.5; white-space: pre; display: block;
    }
    .clipmd-rendered {
      padding: 10px 12px; font-size: 13px; line-height: 1.55; color: #c9d1d9;
      word-wrap: break-word;
    }
    .clipmd-rendered h1, .clipmd-rendered h2, .clipmd-rendered h3 { margin: .6em 0 .3em; color: #e8eaf0; }
    .clipmd-rendered h1 { font-size: 18px; } .clipmd-rendered h2 { font-size: 16px; } .clipmd-rendered h3 { font-size: 14px; }
    .clipmd-rendered code { background: #262b33; padding: 1px 4px; border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; }
    .clipmd-rendered pre { background: #1a1e24; padding: 8px; border-radius: 6px; overflow-x: auto; }
    .clipmd-rendered pre code { background: none; padding: 0; }
    .clipmd-rendered a { color: #7aa2ff; }
    .clipmd-rendered table { border-collapse: collapse; margin: 8px 0; font-size: 12px; }
    .clipmd-rendered th, .clipmd-rendered td { border: 1px solid #333a45; padding: 4px 8px; }
    .clipmd-rendered th { background: #1d2026; }
    .clipmd-rendered blockquote { border-left: 3px solid #33415e; margin: 6px 0; padding: 2px 10px; color: #9aa0ac; }
    .clipmd-rendered hr { border: none; border-top: 1px solid #2c313a; margin: 10px 0; }
    .clipmd-rendered ul, .clipmd-rendered ol { margin: 4px 0; padding-left: 22px; }
    .clipmd-rendered p { margin: 6px 0; }
    .clipmd-actions { display: flex; gap: 8px; padding: 0 12px 12px; }
    .clipmd-actions button {
      flex: 1; border: none; border-radius: 7px; padding: 8px 10px;
      font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .clipmd-copy { background: #2f6b4f; color: #e6fff0; }
    .clipmd-copy:hover { background: #37805f; }
    .clipmd-dl { background: #33415e; color: #dfe6ff; }
    .clipmd-dl:hover { background: #3d4e73; }
  `;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function fullPageTokens() {
    try {
      if (typeof ns.tokens !== 'object' || typeof ns.tokens.estimate !== 'function') return 0;
      return ns.tokens.estimate(document.body ? document.body.innerText : '');
    } catch (e) {
      return 0;
    }
  }

  function rebuild() {
    if (!state) return;
    const raw = toMarkdown(state.clips, state.mode);
    state.markdown = withFrontmatter(raw, state.mode, state.frontmatter);
    updateStats();
    updatePreview();
  }

  function updateStats() {
    if (!state) return;
    const { statsEl, ctxEl, badge } = state.els;
    if (typeof ns.tokens !== 'object') {
      statsEl.textContent = state.markdown.length + ' chars';
      ctxEl.textContent = '';
      badge.textContent = '—';
      return;
    }
    const s = ns.tokens.stats(state.markdown);
    badge.textContent = '≈' + s.tokens + ' tok';
    const full = fullPageTokens();
    let saveHtml = '';
    if (full > s.tokens && full > 0) {
      const pctSaved = Math.round((1 - s.tokens / full) * 100);
      saveHtml = ' · <span class="save">full page ≈ ' + full + ' — you save ' + pctSaved + '%</span>';
    } else if (full > 0) {
      saveHtml = ' · <span class="save">full page ≈ ' + full + '</span>';
    }
    statsEl.innerHTML = '≈' + s.tokens + ' tokens · ' + s.words + ' words' + saveHtml;
    if (typeof ns.tokens.contextPercent === 'function') {
      const cp = ns.tokens.contextPercent(s.tokens);
      ctxEl.textContent = 'Claude ' + cp.claude + ' · GPT-4 ' + cp.gpt4 + ' · Gemini ' + cp.gemini;
    }
  }

  function updatePreview() {
    if (!state) return;
    const { preview } = state.els;
    preview.innerHTML = '';
    if (state.tab === 'markdown') {
      const ta = document.createElement('textarea');
      ta.readOnly = true;
      ta.value = state.markdown;
      preview.appendChild(ta);
    } else {
      const div = el('div', 'clipmd-rendered');
      try {
        div.innerHTML = renderMd(state.markdown);
      } catch (e) {
        div.textContent = state.markdown;
      }
      preview.appendChild(div);
    }
  }

  function copyMarkdown() {
    const text = state ? state.markdown : '';
    const btn = state && state.els.copyBtn;
    function flash(ok) {
      if (!btn) return;
      const orig = btn.textContent;
      btn.textContent = ok ? 'Copied ✓' : 'Copy failed';
      setTimeout(() => {
        if (btn.isConnected) btn.textContent = orig;
      }, 1500);
    }
    function fallback() {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        flash(ok);
      } catch (e) {
        flash(false);
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => flash(true), fallback);
      } else {
        fallback();
      }
    } catch (e) {
      fallback();
    }
    if (state && state.opts && typeof state.opts.onCopy === 'function') {
      try { state.opts.onCopy(text); } catch (e) {}
    }
  }

  function downloadMd() {
    if (!state) return;
    let name = 'clip';
    try {
      name = (document.title || 'clip')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'clip';
    } catch (e) {}
    const filename = name + '-clip.md';
    try {
      chrome.runtime.sendMessage({ type: 'download', filename, text: state.markdown });
    } catch (e) {}
    if (state.opts && typeof state.opts.onDownload === 'function') {
      try { state.opts.onDownload(filename, state.markdown); } catch (e) {}
    }
  }

  function makeDraggable(panel, handle) {
    let sx = 0, sy = 0, sl = 0, st = 0, dragging = false;
    function onMove(e) {
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      panel.style.left = sl + dx + 'px';
      panel.style.top = st + dy + 'px';
      panel.style.right = 'auto';
    }
    function onUp() {
      dragging = false;
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseup', onUp, true);
    }
    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('.clipmd-close')) return;
      dragging = true;
      const r = panel.getBoundingClientRect();
      sl = r.left; st = r.top;
      sx = e.clientX; sy = e.clientY;
      document.addEventListener('mousemove', onMove, true);
      document.addEventListener('mouseup', onUp, true);
      e.preventDefault();
    });
    state.dragCleanup = () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseup', onUp, true);
    };
  }

  function loadSettings(cb) {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get('clipmdSettings', (res) => {
          try {
            const s = (res && res.clipmdSettings) || {};
            cb({
              mode: ['llm', 'reference', 'archive'].indexOf(s.mode) >= 0 ? s.mode : DEFAULTS.mode,
              frontmatter: typeof s.frontmatter === 'boolean' ? s.frontmatter : DEFAULTS.frontmatter,
            });
          } catch (e) {
            cb(DEFAULTS);
          }
        });
        return;
      }
    } catch (e) {}
    cb(DEFAULTS);
  }

  function show(clips, opts) {
    try {
      hide();
      if (!Array.isArray(clips) || !clips.length) return;

      state = {
        clips,
        opts: opts || {},
        mode: DEFAULTS.mode,
        frontmatter: DEFAULTS.frontmatter,
        tab: 'markdown',
        markdown: '',
        els: {},
      };

      host = document.createElement('div');
      host.setAttribute('data-clipmd-panel', '');
      const root = host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      const panel = el('div', 'clipmd-panel');

      // header
      const header = el('div', 'clipmd-header');
      header.appendChild(el('span', 'clipmd-title', 'ClipMD'));
      const badge = el('span', 'clipmd-badge', '…');
      header.appendChild(badge);
      header.appendChild(el('span', 'clipmd-spacer'));
      const closeBtn = el('button', 'clipmd-close', '✕');
      closeBtn.title = 'Close';
      closeBtn.addEventListener('click', () => {
        const cb = state && state.opts && state.opts.onClose;
        hide();
        if (typeof cb === 'function') {
          try { cb(); } catch (e) {}
        }
      });
      header.appendChild(closeBtn);
      panel.appendChild(header);

      // mode toggle
      const modes = el('div', 'clipmd-modes');
      const modeDefs = [
        ['llm', 'LLM-lean'],
        ['reference', 'Reference'],
        ['archive', 'Archive'],
      ];
      const modeBtns = {};
      modeDefs.forEach(([key, label]) => {
        const b = el('button', '', label);
        b.dataset.mode = key;
        b.addEventListener('click', () => {
          if (!state) return;
          state.mode = key;
          Object.keys(modeBtns).forEach((k) => modeBtns[k].classList.toggle('active', k === key));
          rebuild();
        });
        modeBtns[key] = b;
        modes.appendChild(b);
      });
      panel.appendChild(modes);

      const statsEl = el('div', 'clipmd-stats', '…');
      panel.appendChild(statsEl);
      const ctxEl = el('div', 'clipmd-ctx', '');
      panel.appendChild(ctxEl);

      // tabs
      const tabs = el('div', 'clipmd-tabs');
      const tabMd = el('button', 'active', 'Markdown');
      const tabRd = el('button', '', 'Rendered');
      tabMd.addEventListener('click', () => {
        if (!state) return;
        state.tab = 'markdown';
        tabMd.classList.add('active'); tabRd.classList.remove('active');
        updatePreview();
      });
      tabRd.addEventListener('click', () => {
        if (!state) return;
        state.tab = 'rendered';
        tabRd.classList.add('active'); tabMd.classList.remove('active');
        updatePreview();
      });
      tabs.appendChild(tabMd);
      tabs.appendChild(tabRd);
      panel.appendChild(tabs);

      const preview = el('div', 'clipmd-preview');
      panel.appendChild(preview);

      // actions
      const actions = el('div', 'clipmd-actions');
      const copyBtn = el('button', 'clipmd-copy', 'Copy Markdown');
      copyBtn.addEventListener('click', copyMarkdown);
      const dlBtn = el('button', 'clipmd-dl', 'Download .md');
      dlBtn.addEventListener('click', downloadMd);
      actions.appendChild(copyBtn);
      actions.appendChild(dlBtn);
      panel.appendChild(actions);

      root.appendChild(panel);
      document.documentElement.appendChild(host);

      state.els = { statsEl, ctxEl, badge, preview, copyBtn };
      makeDraggable(panel, header);

      escHandler = (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          const cb = state && state.opts && state.opts.onClose;
          hide();
          if (typeof cb === 'function') {
            try { cb(); } catch (err) {}
          }
        }
      };
      document.addEventListener('keydown', escHandler, true);

      loadSettings((s) => {
        if (!state) return;
        state.mode = s.mode;
        state.frontmatter = s.frontmatter;
        Object.keys(modeBtns).forEach((k) => modeBtns[k].classList.toggle('active', k === s.mode));
        rebuild();
      });
      // initial render with defaults in case storage is slow/broken
      Object.keys(modeBtns).forEach((k) => modeBtns[k].classList.toggle('active', k === state.mode));
      rebuild();
    } catch (e) {
      // never throw into the page
    }
  }

  function hide() {
    try {
      if (escHandler) {
        document.removeEventListener('keydown', escHandler, true);
        escHandler = null;
      }
      if (state && typeof state.dragCleanup === 'function') {
        try { state.dragCleanup(); } catch (e) {}
      }
      if (host && host.parentNode) host.parentNode.removeChild(host);
      host = null;
      state = null;
    } catch (e) {
      host = null;
      state = null;
    }
  }

  ns.panel = { show, hide };
})();
