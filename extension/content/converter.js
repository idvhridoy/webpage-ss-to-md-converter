/* webpage-ss-to-md-converter — converter.js */
(function () {
  const ns = (window.__clipmd = window.__clipmd || {});

  const RICH_CONTENT_TAGS = new Set(['P', 'UL', 'OL', 'TABLE', 'IMG', 'PRE', 'BLOCKQUOTE', 'VIDEO', 'AUDIO', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'DL', 'SECTION', 'ARTICLE']);
  const MAX_TABLE_ROWS = 100;
  const MAX_TABLE_COLS = 20;

  function textOf(el) {
    return (el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function elementChildren(el) {
    return Array.from(el.children);
  }

  // Signature of a row: tag names of its element children joined.
  function rowSignature(row) {
    return elementChildren(row).map((c) => c.tagName).join(',');
  }

  function hasRichContent(el) {
    if (RICH_CONTENT_TAGS.has(el.tagName)) return true;
    return !!el.querySelector(Array.from(RICH_CONTENT_TAGS).join(',').toLowerCase());
  }

  // Does this container look like repeated label/value rows?
  // Every direct child row has exactly 2 element children; first cell short;
  // >=3 rows; >=80% homogeneous row structure; no rich content in rows.
  function keyValueGrid(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'TABLE' || el.tagName === 'DL') return false;
    if (!['DIV', 'SECTION', 'UL'].includes(el.tagName)) return false;

    const rows = elementChildren(el);
    if (rows.length < 3) return false;

    let validRows = 0;
    const sigCounts = new Map();
    for (const row of rows) {
      const cells = elementChildren(row).filter((c) => textOf(c) !== '' || c.tagName === 'BR');
      // rows that are pure whitespace/decorations are tolerated if empty
      if (elementChildren(row).length === 0) continue;
      if (cells.length !== 2) return false;
      const [key, value] = cells;
      const keyText = textOf(key).replace(/:$/, '');
      if (!keyText || keyText.length >= 60) return false;
      if (hasRichContent(key) || hasRichContent(value)) return false;
      validRows++;
      const sig = row.tagName + '|' + rowSignature(row);
      sigCounts.set(sig, (sigCounts.get(sig) || 0) + 1);
    }
    if (validRows < 3) return false;
    if (validRows / rows.length < 0.8) return false;
    let maxSig = 0;
    for (const n of sigCounts.values()) maxSig = Math.max(maxSig, n);
    return maxSig / validRows >= 0.8;
  }

  function makeCell(doc, tag, text) {
    const cell = doc.createElement(tag);
    cell.textContent = text;
    return cell;
  }

  // Replace a kv container with a real <table> in-place.
  function kvContainerToTable(container) {
    const doc = container.ownerDocument;
    const table = doc.createElement('table');
    const thead = doc.createElement('thead');
    const hr = doc.createElement('tr');
    hr.appendChild(makeCell(doc, 'th', 'Key'));
    hr.appendChild(makeCell(doc, 'th', 'Value'));
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = doc.createElement('tbody');
    for (const row of elementChildren(container)) {
      const cells = elementChildren(row).filter((c) => textOf(c) !== '');
      if (cells.length !== 2) continue;
      const tr = doc.createElement('tr');
      tr.appendChild(makeCell(doc, 'td', textOf(cells[0]).replace(/:$/, '')));
      tr.appendChild(makeCell(doc, 'td', textOf(cells[1])));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.replaceWith(table);
  }

  // Convert <dl> with dt/dd pairs into a table.
  function dlToTable(dl) {
    const doc = dl.ownerDocument;
    const pairs = [];
    let currentKey = null;
    for (const child of Array.from(dl.children)) {
      if (child.tagName === 'DT') {
        currentKey = textOf(child).replace(/:$/, '');
      } else if (child.tagName === 'DD' && currentKey !== null) {
        pairs.push([currentKey, textOf(child)]);
        currentKey = null;
      }
    }
    if (pairs.length < 2) return;
    const table = doc.createElement('table');
    const thead = doc.createElement('thead');
    const hr = doc.createElement('tr');
    hr.appendChild(makeCell(doc, 'th', 'Key'));
    hr.appendChild(makeCell(doc, 'th', 'Value'));
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = doc.createElement('tbody');
    for (const [k, v] of pairs) {
      const tr = doc.createElement('tr');
      tr.appendChild(makeCell(doc, 'td', k));
      tr.appendChild(makeCell(doc, 'td', v));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    dl.replaceWith(table);
  }

  // Flatten nested tables: inner table content becomes inline text in the cell.
  function flattenNestedTables(root) {
    let nested = root.querySelector('table table');
    while (nested) {
      const text = textOf(nested);
      nested.replaceWith(root.ownerDocument.createTextNode(text));
      nested = root.querySelector('table table');
    }
  }

  // Expand colspan/rowspan by repeating content into a normalized grid.
  function normalizeTable(table) {
    const doc = table.ownerDocument;
    const rows = Array.from(table.querySelectorAll('tr')).slice(0, MAX_TABLE_ROWS);
    if (rows.length === 0) return;

    // build grid matrix with span expansion
    const grid = []; // grid[r][c] = {text, header}
    const occupied = new Set(); // "r,c" keys filled by rowspan from above
    rows.forEach((tr, r) => {
      grid[r] = grid[r] || [];
      let c = 0;
      const cells = Array.from(tr.children).filter((x) => x.tagName === 'TD' || x.tagName === 'TH');
      for (const cell of cells) {
        while (occupied.has(r + ',' + c)) c++;
        const colspan = Math.min(parseInt(cell.getAttribute('colspan') || '1', 10) || 1, MAX_TABLE_COLS);
        const rowspan = Math.min(parseInt(cell.getAttribute('rowspan') || '1', 10) || 1, MAX_TABLE_ROWS);
        const text = textOf(cell);
        const header = cell.tagName === 'TH';
        for (let dr = 0; dr < rowspan && r + dr < MAX_TABLE_ROWS; dr++) {
          grid[r + dr] = grid[r + dr] || [];
          for (let dc = 0; dc < colspan && c + dc < MAX_TABLE_COLS; dc++) {
            grid[r + dr][c + dc] = { text, header };
            if (dr > 0 || dc > 0) occupied.add((r + dr) + ',' + (c + dc));
          }
        }
        c += colspan;
      }
    });

    const width = Math.max(0, ...grid.map((row) => (row ? row.length : 0)));
    if (width === 0) return;

    const newTable = doc.createElement('table');
    const thead = doc.createElement('thead');
    const tbody = doc.createElement('tbody');
    const headRow = doc.createElement('tr');
    for (let c = 0; c < width; c++) {
      const cell = (grid[0] && grid[0][c]) || { text: '', header: false };
      headRow.appendChild(makeCell(doc, 'th', cell.text));
    }
    thead.appendChild(headRow);
    newTable.appendChild(thead);
    // GFM tables require a header row; first row always becomes the header.
    for (let r = 1; r < grid.length; r++) {
      const row = grid[r];
      if (!row) continue;
      const tr = doc.createElement('tr');
      for (let c = 0; c < width; c++) {
        const cell = row[c] || { text: '' };
        tr.appendChild(makeCell(doc, 'td', cell.text));
      }
      tbody.appendChild(tr);
    }
    newTable.appendChild(tbody);
    table.replaceWith(newTable);
  }

  // Deep-first scan so inner containers transform before outer ones.
  function preprocessKvGrids(root) {
    // dl first
    for (const dl of Array.from(root.querySelectorAll('dl'))) {
      dlToTable(dl);
    }
    if (root.tagName === 'DL') dlToTable(root);
    // kv containers — recurse into children first
    const candidates = [];
    const scan = (el) => {
      for (const child of elementChildren(el)) scan(child);
      if (keyValueGrid(el)) candidates.push(el);
    };
    scan(root);
    for (const el of candidates) {
      if (el.isConnected || el.parentNode) kvContainerToTable(el);
    }
  }

  function preprocessTables(root) {
    flattenNestedTables(root);
    const tables = Array.from(root.querySelectorAll('table'));
    if (root.tagName === 'TABLE') tables.unshift(root);
    for (const t of tables) {
      if (t.parentNode) normalizeTable(t);
    }
  }

  function postProcess(md) {
    return md
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\s+/, '')
      .replace(/\s+$/, '')
      + '\n';
  }

  function buildService(mode) {
    const td = new TurndownService({
      headingStyle: 'atx',
      codeBlockStyle: 'fenced',
      bulletListMarker: '-',
    });
    if (typeof turndownPluginGfm !== 'undefined' && turndownPluginGfm.gfm) {
      td.use(turndownPluginGfm.gfm);
    }

    // details/summary
    td.addRule('clipmdDetails', {
      filter: 'details',
      replacement: function (content, node) {
        const summary = node.querySelector('summary');
        const summaryText = summary ? textOf(summary) : '';
        // remove summary content duplication: turndown already serialized it into content
        let body = content;
        if (summaryText) {
          body = body.replace(summaryText, '').trim();
        }
        return '\n\n' + (summaryText ? '**' + summaryText + '**\n\n' : '') + body.trim() + '\n\n';
      },
    });
    td.addRule('clipmdSummary', {
      filter: 'summary',
      replacement: function () {
        return '';
      },
    });

    // svg / canvas placeholders
    td.addRule('clipmdSvg', {
      filter: 'svg',
      replacement: function () {
        return '[diagram]';
      },
    });
    td.addRule('clipmdCanvas', {
      filter: 'canvas',
      replacement: function () {
        return '[canvas]';
      },
    });

    if (mode === 'llm') {
      td.addRule('clipmdLinksLlm', {
        filter: 'a',
        replacement: function (content, node) {
          const text = content.trim();
          if (text) return text;
          const href = node.getAttribute('href') || '';
          return href && href !== '#' ? href : '';
        },
      });
      td.addRule('clipmdImagesLlm', {
        filter: 'img',
        replacement: function (content, node) {
          const alt = (node.getAttribute('alt') || '').trim();
          return alt ? '[img: ' + alt + ']' : '';
        },
      });
    } else if (mode === 'reference') {
      td.addRule('clipmdImagesRef', {
        filter: 'img',
        replacement: function (content, node) {
          const alt = (node.getAttribute('alt') || '').trim();
          return alt ? '[img: ' + alt + ']' : '';
        },
      });
    }
    // archive: default turndown behavior for links/images

    return td;
  }

  function toMarkdown(rootEl, mode) {
    if (!rootEl) return '';
    mode = mode || 'llm';
    // Never mutate caller's DOM — converter may receive an already-cleaned
    // clone (owned) or a live element; clone defensively, cheap and safe.
    const work = rootEl.cloneNode(true);

    preprocessKvGrids(work);
    preprocessTables(work);

    const td = buildService(mode);
    const md = td.turndown(work);
    return postProcess(md);
  }

  ns.converter = { toMarkdown, keyValueGrid };
})();
