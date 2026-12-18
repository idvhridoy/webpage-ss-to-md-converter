/* webpage-ss-to-md-converter — tokens.js */
(function () {
  const ns = (window.__clipmd = window.__clipmd || {});

  // Heuristic token estimate for cl100k-ish tokenizers.
  // Formula: blend of word-based (1 word ≈ 1.33 tokens) and char-based
  // (4 chars ≈ 1 token) estimates, plus punctuation runs (often own tokens):
  //   tokens = ceil((words*1.33 + chars/4 + punct) / 2) — but the /2 would
  //   halve the char term incorrectly, so we use the plain average of the two
  //   estimators plus a small punctuation bonus:
  //   tokens = ceil((words*1.33 + chars/4)/2 + punct*0.5)
  // Monotonic in words/chars/punct; ~= chars/4 baseline for prose but a bit
  // more accurate for markdown with heavy punctuation/formatting.
  function countParts(text) {
    const words = (text.match(/\S+/g) || []).length;
    const chars = text.length;
    const punctRuns = (text.match(/[^\w\s]+/g) || []).length;
    return { words, chars, punctRuns };
  }

  function estimate(text) {
    if (!text) return 0;
    text = String(text);
    const { words, chars, punctRuns } = countParts(text);
    if (!chars) return 0;
    return Math.ceil((words * 1.33 + chars / 4) / 2 + punctRuns * 0.5);
  }

  function stats(text) {
    text = text ? String(text) : '';
    const words = (text.match(/\S+/g) || []).length;
    return { tokens: estimate(text), words, chars: text.length };
  }

  function pct(tokens, window) {
    return ((tokens / window) * 100).toFixed(1) + '%';
  }

  function contextPercent(tokens) {
    tokens = Math.max(0, Number(tokens) || 0);
    return {
      claude: pct(tokens, 200000),
      gpt4: pct(tokens, 128000),
      gemini: pct(tokens, 1000000),
    };
  }

  ns.tokens = { estimate, stats, contextPercent };
})();
