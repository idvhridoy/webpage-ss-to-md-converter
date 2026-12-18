/* webpage-ss-to-md-converter — options.js */
const DEFAULT_SETTINGS = { mode: "llm", frontmatter: true };
const SETTINGS_KEY = "clipmdSettings";

const modeInputs = Array.from(document.querySelectorAll('input[name="mode"]'));
const frontmatterInput = document.getElementById("frontmatter");
const saveStatus = document.getElementById("save-status");

let settings = { ...DEFAULT_SETTINGS };
let statusTimer = 0;

function selectedMode() {
  const checked = modeInputs.find((input) => input.checked);
  return checked ? checked.value : DEFAULT_SETTINGS.mode;
}

function renderSettings() {
  for (const input of modeInputs) input.checked = input.value === settings.mode;
  frontmatterInput.checked = Boolean(settings.frontmatter);
}

function collectSettings() {
  return {
    ...settings,
    mode: selectedMode(),
    frontmatter: frontmatterInput.checked,
  };
}

function showSaved(text) {
  window.clearTimeout(statusTimer);
  saveStatus.textContent = text;
  saveStatus.classList.add("visible");
  statusTimer = window.setTimeout(() => {
    saveStatus.classList.remove("visible");
  }, 1300);
}

async function saveSettings() {
  settings = collectSettings();
  saveStatus.textContent = "Saving…";
  saveStatus.classList.add("visible");
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  showSaved("Saved");
}

async function loadSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  settings = { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
  renderSettings();
}

for (const input of modeInputs) {
  input.addEventListener("change", () => {
    saveSettings().catch(() => showSaved("Could not save"));
  });
}

frontmatterInput.addEventListener("change", () => {
  saveSettings().catch(() => showSaved("Could not save"));
});

loadSettings().catch(() => {
  settings = { ...DEFAULT_SETTINGS };
  renderSettings();
});
