# Deep Research — Webpage Region → Markdown Tools

Date: 2026-12-17 · Purpose: competitive/landscape scan before building `webpage-ss-to-md-converter`

## The problem (restated)

Webpages are huge blobs of HTML/CSS/JS. LLMs don't need any of that — they need
the **content a human sees**. Copy-pasting a selection loses structure (tables
become flat text, headings vanish). Copying full source costs enormous tokens.
The ideal tool: **point at a region → get clean, structure-preserving,
token-lean Markdown**.

---

## Category A — Page/selection clippers (closest competitors)

| Tool | What it does | Element picker? | Token features | Weakness vs our use-case |
|---|---|---|---|---|
| **mdyoink** ([github](https://github.com/jeffgreendesign/mdyoink)) | Article/FullPage/Selection → MD, 3 output modes (LLM/Obsidian/Raw), token counter w/ model context %, domain CSS selectors, shadow DOM support | ✅ yes | ✅ token count + strip-links mode | Readability-first; picker is secondary. No table/data-report specialization |
| **Clipdown** ([chrome store](https://chromewebstore.google.com/detail/clipdown/iffifmohbmackpidlnjnffennifmenkb)) | One-click page→MD, selection clip via right-click, prefers site's own .md sidecar if published, GFM tables, token estimate (cl100k) | ❌ no visual picker | ✅ token count | No visual region picker — selection-only |
| **CleanClip** ([github](https://github.com/pratstick/cleanclip)) | Readability+Turndown, **visual element picker** (`Alt+Shift+E`) with parent-expand, 3 formats incl. LLM `<source>` tag wrapper, token estimator, local history | ✅ yes, good UX (hover highlight, ↑ expands to parent) | ✅ live estimator | Still article-oriented conversion; no special handling of data grids/reports |
| **WebToMD** ([github](https://github.com/ramaaudra/web-to-markdown)) | Readability + 3 presets (Chat-ready strips images/links), selection clip, token estimate | ❌ | ✅ | No picker |
| **Lark Markdown Clipper** ([site](https://larkandlever.github.io/markdown-clipper/)) | Article/selection clip, GFM tables, YAML frontmatter, $7 Pro for templates + batch tab export | ❌ | partial | No picker |

## Category B — Element pickers for *developers* (different goal, useful tech)

| Tool | What it does | Lesson for us |
|---|---|---|
| **tegakari** ([github](https://github.com/iemong/tegakari)) | Click elements → capture DOM info, computed styles, React/Vue component hierarchy as MD/JSONL for AI *coding* assistants. `\` key moves up/down DOM tree; multi-element pins; annotations | Best-in-class picker UX: keyboard DOM-tree traversal, multi-select pins, iframe support. We can adopt the interaction model but extract *content*, not code context |
| **Twiq** ([docs](https://twiq.4kb.in/docs.html)) | Click → DOM snapshot + bounding box + computed styles + console errors → MD bug report for Cursor/Copilot | Proves demand for "click → structured markdown for LLM". Their output is dev-forensics, ours is human-readable content |
| **Element Copier** ([github](https://github.com/md2it/browser-extension-element-copier)) | Copy element/page as rich text, PNG/JPEG, Markdown, HTML, XPath etc. Full DOM ancestor chain via context menu | Ancestor-chain selection is a proven pattern for "I clicked too deep" problem |
| **Selector** ([chrome store](https://chromewebstore.google.com/detail/selector-visual-element-p/dehelfjghnppjbikajcgenjhkmnlbnbf)) | Visual multi-element picker → structured prompt w/ selectors + optional cropped screenshot | Screenshot+MD pairing is a nice optional feature |

## Core libraries (the conversion engine layer)

- **Mozilla Readability.js** — the standard article extractor (Firefox reader mode). Great for articles; **wrong tool for data reports** — it *guesses* the "main content" and discards everything else, and on non-article pages (whois reports, dashboards, tables) it often fails or mangles output.
- **Turndown** — the standard HTML→MD converter (JS). Extensible rules, GFM plugin for tables/strikethrough/task-lists. Every serious competitor uses it. We should too.
- **turndown-plugin-gfm** — tables, fenced code, task lists. Essential for the who.is table use-case.
- **Defuddle** (kepano, Obsidian ecosystem) — newer Readability alternative with better metadata; worth evaluating but Readability is incidental to us since the *user* picks the region.
- **Jina Reader** (`r.jina.ai/URL`) — hosted full-page→MD proxy; simonw uses it. Not a competitor to a picker tool: no region selection, sends data to third party, needs the URL to be public (whois result pages often aren't re-fetchable).
- Token counting: `cl100k_base` (GPT-4) approximation is what competitors use; @dqbd/tiktoken or a cheap heuristic (chars/4) both work locally.

## Key gap analysis — why existing tools don't solve the user's problem

1. **Readability bias**: every clipper is optimized for *articles/blog posts*. A who.is report, a dashboard panel, a pricing table, a search-result block — these are **structured data regions**, not prose. Readability either rejects them or strips the structure that matters.
2. **Selection-copy loses structure**: raw mouse selection → clipboard HTML is inconsistent; converting `getSelection()` HTML misses context (table headers outside the selection, list structure).
3. **No "what a human sees" fidelity**: nobody focuses on *rendered, visible* content — ignoring `display:none`/collapsed noise, capturing input values, expanding `<details>`, converting definition lists and key-value grids into clean MD.
4. **Token economics is an afterthought**: token counters exist, but no tool is *designed around* the budget: before/after comparison vs full page, aggressive-but-safe strip modes, per-region cost preview *before* you commit.
5. **Non-article table fidelity**: GFM tables exist in some tools, but merged cells, nested tables, key/value `<dl>` grids, and card-layout-as-tables (very common in modern report UIs) are handled poorly or not at all.

## Verdict

The idea is validated (a dozen tools, real users, even a $7 paid tier) **but the
exact niche — visual region picker + structure-faithful conversion of
non-article content + token-budget-first design — is open.** mdyoink and
CleanClip are the two closest; both are article-centric. Differentiate on
data-report fidelity and token economics.

## Sources

- mdyoink: https://github.com/jeffgreendesign/mdyoink
- Clipdown: https://chromewebstore.google.com/detail/clipdown/iffifmohbmackpidlnjnffennifmenkb
- CleanClip: https://github.com/pratstick/cleanclip
- WebToMD: https://github.com/ramaaudra/web-to-markdown
- Lark Markdown Clipper: https://larkandlever.github.io/markdown-clipper/
- tegakari: https://github.com/iemong/tegakari
- Twiq: https://twiq.4kb.in/docs.html
- Element Copier: https://github.com/md2it/browser-extension-element-copier
- Extractor comparison: https://thisisjam.es/experimenting/choosing-a-web-page-to-markdown-extractor/index.html
- HTML→MD conversion notes: https://www.markdownee.com/html-to-markdown/
- simonw on Jina reader + Readability/Turndown: https://news.ycombinator.com/item?id=45410473
