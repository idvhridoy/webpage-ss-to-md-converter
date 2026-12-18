# ClipMD — webpage-ss-to-md-converter

Visually pick any region of any webpage — a whois report, a pricing table, a
dashboard panel, an article — and convert exactly that region into clean,
structure-preserving, token-lean Markdown ready to paste into any LLM.

## Why

- Copy-pasting a selection loses structure (tables flatten, headings vanish)
- Copying full page source costs enormous tokens ($$$)
- Existing clippers are article-centric — they mangle data reports, key-value
  grids, and card layouts

ClipMD is built around three pillars:

1. **Visual region picker, first-class** — hover, click, `↑`/`↓` to resize the
   selection up/down the DOM tree, multi-region accumulation
2. **Structure fidelity for non-article content** — key-value grids and
   tables survive conversion (the who.is report case)
3. **Token economics built-in** — live token count, "you saved X% vs full page"

## Install (unpacked, dev)

1. Open `chrome://extensions` in Chrome/Brave/Edge
2. Enable **Developer mode**
3. **Load unpacked** → select the `extension/` folder
4. On any page: click the toolbar icon → "Pick a region", or press `Alt+Shift+E`

## Use

| Key | Action |
|---|---|
| Click | pin region (click again on badge to unpin) |
| `↑` / `[` | expand selection to parent |
| `↓` / `]` | shrink into first child |
| `Enter` | finish — open the Markdown preview panel |
| `Esc` | cancel |

In the panel: pick mode (LLM-lean / Reference / Archive), check token savings,
copy or download the `.md`.

## Docs

- `PLAN.md` — product mega plan and roadmap
- `RESEARCH.md` — competitive landscape scan
- `CONTRACT.md` — module interfaces (for contributors)
- `TESTING.md` — manual verification matrix

## Privacy

100% local. No accounts, no analytics, no network calls, no `<all_urls>`
host permission — content touches a page only when you invoke it.
