/* webpage-ss-to-md-converter — popup.js */
const CONTENT_FILES = [
  "lib/turndown.js",
  "lib/turndown-plugin-gfm.js",
  "content/tokens.js",
  "content/extractor.js",
  "content/converter.js",
  "content/panel.js",
  "content/picker.js",
  "content/content-script.js",
];

const pickButton = document.getElementById("pick-region");
const statusEl = document.getElementById("status");
const optionsButton = document.getElementById("open-options");
const versionEl = document.getElementById("version");

function setStatus(text, kind) {
  statusEl.textContent = text;
  statusEl.className = "status" + (kind ? " " + kind : "");
}

function isRestrictedUrl(url) {
  if (!url) return false;
  if (/^(chrome|chrome-extension|edge|brave|opera|vivaldi|about|devtools|view-source):/i.test(url)) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.hostname === "chromewebstore.google.com" ||
      (parsed.hostname === "chrome.google.com" && parsed.pathname.startsWith("/webstore"));
  } catch (_err) {
    return false;
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id == null) throw new Error("No active tab");
  return tab;
}

async function sendStartPicker(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "ping" });
  } catch (_err) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: CONTENT_FILES,
    });
  }
  return chrome.tabs.sendMessage(tabId, { type: "start-picker" });
}

function friendlyError(err) {
  const message = err && err.message ? err.message : String(err);
  if (/cannot access|cannot be scripted|extensions gallery|chrome:\/\//i.test(message)) {
    return "Can't run on this browser page.";
  }
  if (/file:\/\//i.test(message)) {
    return "Enable file access for ClipMD to use it on local files.";
  }
  return "Couldn't start the picker on this page.";
}

async function init() {
  versionEl.textContent = "v" + chrome.runtime.getManifest().version;
  try {
    const tab = await getActiveTab();
    if (isRestrictedUrl(tab.url)) {
      pickButton.disabled = true;
      setStatus("Can't run on this browser page.", "error");
      return;
    }
    setStatus("Ready to clip part of this page.");
  } catch (_err) {
    pickButton.disabled = true;
    setStatus("No active page is available.", "error");
  }
}

pickButton.addEventListener("click", async () => {
  pickButton.disabled = true;
  let keepDisabled = false;
  setStatus("Starting picker…");
  try {
    const tab = await getActiveTab();
    if (isRestrictedUrl(tab.url)) {
      keepDisabled = true;
      setStatus("Can't run on this browser page.", "error");
      return;
    }
    await sendStartPicker(tab.id);
    keepDisabled = true;
    setStatus("Picker active — click elements on the page", "ok");
    window.setTimeout(() => window.close(), 350);
  } catch (err) {
    setStatus(friendlyError(err), "error");
  } finally {
    pickButton.disabled = keepDisabled;
  }
});

optionsButton.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

init();
