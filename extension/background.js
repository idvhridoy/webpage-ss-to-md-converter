/* webpage-ss-to-md-converter — background.js */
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
const MENU_ID = "clipmd-region";

async function sendStartPicker(tabId) {
  if (!tabId) throw new Error("No active tab");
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

async function startInActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return sendStartPicker(tab && tab.id);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.remove(MENU_ID, () => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Clip region as Markdown",
      contexts: ["page", "selection", "frame"],
    });
  });
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== "start-picker") return;
  startInActiveTab().catch((err) => {
    console.warn("ClipMD could not start the picker:", err && err.message ? err.message : err);
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab || tab.id == null) return;
  sendStartPicker(tab.id).catch((err) => {
    console.warn("ClipMD could not start the picker:", err && err.message ? err.message : err);
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "download") return false;
  const text = String(msg.text || "");
  const filename = String(msg.filename || "clip.md").replace(/[\\/]+/g, "-");
  const url = "data:text/markdown;charset=utf-8," + encodeURIComponent(text);

  chrome.downloads.download({ url, filename, saveAs: true }).then(
    () => sendResponse({ ok: true }),
    (err) => sendResponse({ ok: false, error: err && err.message ? err.message : String(err) })
  );
  return true;
});
