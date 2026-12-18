# CONTRACT.md — module interfaces (BINDING for all agents)

Architecture decision: **no-build vanilla JS, Manifest V3**. No npm, no bundler.
Turndown/Readability are vendored in `extension/lib/` as plain scripts.
Everything runs in-page: the picker, preview panel, copy/download all happen
inside the content script. The popup is only a launcher. All modules attach to
a single global namespace `window.__clipmd` (created by content-script.js).

## File layout (ownership)

```
extension/
  manifest.json            OWNER: main session (DONE)
  background.js            OWNER: agent-shell
  content/content-script.js  OWNER: main session (DONE)
  content/picker.js        OWNER: agent-picker
  content/extractor.js     OWNER: agent-converter
  content/converter.js     OWNER: agent-converter
  content/panel.js         OWNER: agent-panel
  content/tokens.js        OWNER: agent-panel
  popup/popup.html|css|js  OWNER: agent-shell
  options/options.html|js  OWNER: agent-shell
  lib/turndown.js, turndown-plugin-gfm.js, readability.js  OWNER: agent-shell (vendored)
  icons/*.png              OWNER: agent-shell
test/fixtures/*.html       OWNER: agent-fixtures
TESTING.md                 OWNER: agent-fixtures
```

**RULE: never edit files you don't own. Never redefine another module's API.**

## Namespace & module pattern

Every content module is an IIFE attaching to `window.__clipmd`:

```js
(function () {
  const ns = (window.__clipmd = window.__clipmd || {});
  ns.picker = { ... };
})();
```

No ES modules, no imports — scripts load in manifest order:
`lib/turndown.js`, `lib/turndown-plugin-gfm.js`, `content/tokens.js`,
`content/extractor.js`, `content/converter.js`, `content/panel.js`,
`content/picker.js`, `content/content-script.js` (last, wires everything).

## APIs

### ns.tokens (tokens.js)
- `ns.tokens.estimate(markdown) -> number` — fast heuristic tokens (chars/4 refined)
- `ns.tokens.stats(markdown) -> {tokens, words, chars}`
- `ns.tokens.contextPercent(tokens) -> {claude: str, gpt4: str, gemini: str}` — % of 200k/128k/1M windows, formatted like "0.6%"

### ns.extractor (extractor.js)
- `ns.extractor.clean(rootEl) -> HTMLElement` — deep-clones the element, then:
  removes invisible nodes (display:none, visibility:hidden, opacity:0,
  aria-hidden="true", zero-area), script/style/noscript/template, comments;
  expands `<details>` (forces open); replaces input/textarea/select with
  inline text of their value; absolutizes href/src against `location.href`;
  pierces shadow DOM (replaces shadow hosts with their shadow content).
  Input MUST NOT be mutated — always work on the clone. Never touch the live DOM.

### ns.converter (converter.js)
- `ns.converter.toMarkdown(rootEl, mode) -> string`
  - `mode`: `'llm' | 'reference' | 'archive'` (see PLAN.md §5)
  - Uses vendored `TurndownService` + `turndownPluginGfm.gfm` (globals from lib/).
  - Custom rules: key-value grid detection → GFM table; table normalization;
    details/summary; svg → `[diagram]`; canvas → `[canvas]`.
  - llm mode: strip link URLs (keep text), images → `[img: alt]` or dropped.
  - reference: keep URLs, strip images. archive: keep everything.
- `ns.converter.keyValueGrid(el) -> boolean` exported for testing.

### ns.panel (panel.js)
- `ns.panel.show(clips, opts)` — renders the floating preview panel (shadow-DOM
  isolated, top-right, draggable). `clips` = array of `{html: string}` (outerHTML
  of picked elements, in order). `opts` = `{onClose, onCopy, onDownload}`.
  Panel features: mode toggle (llm/reference/archive), rendered/raw preview,
  token stats via ns.tokens (updates live on mode change), savings line
  ("clip: N tokens · full page: M — saved X%"), Copy and Download .md buttons.
  Internally uses ns.extractor + ns.converter to produce markdown.
- `ns.panel.hide()`
- Panel must call `ns.converter` fresh on each mode toggle (cheap, fine).
- Download: create Blob, use `chrome.runtime.sendMessage({type:'download', ...})`
  relayed by background.js (popup may be closed; content scripts can't download).

### ns.picker (picker.js)
- `ns.picker.start({onDone, onCancel})` — activates picking mode:
  hover highlight (shadow-root isolated overlay), click = pin region
  (numbered badge), keyboard: `ArrowUp`/`[` expand to parent,
  `ArrowDown`/`]` shrink into first element child, `Enter` finish,
  `Esc` cancel. Multi-select: each click adds a region.
  While active, page clicks/keys must be fully captured (capture phase,
  preventDefault) so picking never triggers page actions.
- `onDone(elements)` receives array of HTMLElements (the LIVE picked elements —
  extractor handles cloning later). `onCancel()` on Esc with zero picks.
- `ns.picker.stop()` — remove all overlays/badges/listeners, restore cursor.
- Small floating hint bar while picking: "Click regions · ↑/↓ resize · Enter done · Esc cancel (N picked)"
- Must work inside same-origin iframes is OUT OF SCOPE for v1 — top frame only.

### content-script.js wiring (already written by main session)
Flow: `chrome.runtime.onMessage` `{type:'start-picker'}` →
`ns.picker.start({onDone: els => ns.panel.show(els.map(e=>({html:e.outerHTML})), ...)})`.
Panel copy/download use extractor+converter inside panel.js.
Message `{type:'ping'} -> {ok:true}` for popup health-check.

### background.js
- Toolbar click / command `Alt+Shift+E` → send `{type:'start-picker'}` to active tab
  (inject content scripts via chrome.scripting if ping fails — edge: pages where
  scripts aren't auto-registered).
- `{type:'download', filename, text}` → chrome.downloads.download with data URL.
- Context menu "Clip region as Markdown" → same as toolbar click.

### popup
- Single button "Pick a region" (sends start-picker, closes popup), status line
  (picker active?), link to options. Minimal.

### options
- Default mode (llm/reference/archive), include frontmatter checkbox,
  frontmatter template fields. Stored in chrome.storage.local key `clipmdSettings`.
- `ns.panel` reads settings via `chrome.storage.local.get('clipmdSettings')` with
  defaults `{mode:'llm', frontmatter:true}`.

## Style rules for all agents

- Plain ES2020 JavaScript, no frameworks, no TypeScript, no imports.
- All UI (picker overlay, panel, hint bar) inside a single shadow host div
  appended to `document.documentElement` so page CSS can't leak in. Use
  `z-index: 2147483647` inside shadow root.
- Never break the host page: restore cursor, remove all nodes/listeners on stop.
- No external network calls ever. No analytics.
- Comments only where non-obvious. Compact, idiomatic code.
- Each file must start with `/* webpage-ss-to-md-converter — <filename> */`
