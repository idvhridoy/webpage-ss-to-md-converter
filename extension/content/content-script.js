/* webpage-ss-to-md-converter — content-script.js */
(function () {
  const ns = (window.__clipmd = window.__clipmd || {});

  if (ns.__wired) return; // guard against double-injection
  ns.__wired = true;

  let picking = false;

  function startPicker() {
    if (picking) return;
    if (!ns.picker || !ns.panel) return;
    picking = true;
    ns.picker.start({
      onDone(elements) {
        picking = false;
        if (!elements.length) return;
        ns.panel.show(
          elements.map((el) => ({ html: el.outerHTML })),
          {
            onClose() {},
            onCopy() {},
            onDownload() {},
          }
        );
      },
      onCancel() {
        picking = false;
      },
    });
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;
    if (msg.type === "ping") {
      sendResponse({ ok: true });
      return true;
    }
    if (msg.type === "start-picker") {
      startPicker();
      sendResponse({ ok: true });
      return true;
    }
  });
})();
