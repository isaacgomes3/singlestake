/**
 * Painel de configuração fixo na 1win Portuguese Roulette.
 * Corre no top frame e embute popup.html num iframe da extensão
 * para preservar chrome.runtime.sendMessage.
 */
(function () {
  if (window !== window.top) return;
  if (globalThis.__ssOneWin2fConfigBooted) return;
  globalThis.__ssOneWin2fConfigBooted = true;

  const ROOT_ID = "ss-onewin2f-config-root";
  const STYLE_ID = "ss-onewin2f-config-style";
  const FRAME_ID = "ss-onewin2f-config-frame";
  const MIN_KEY = "ss-onewin2f-config-minimized";

  function pageIsOneWin2fRoulette() {
    if (!/1wldzp\.life/i.test(location.hostname)) return false;
    const path = `${location.pathname}${location.hash}${location.search}`.toLowerCase();
    return (
      /v_pragmatic:1winportugueseroulette/i.test(path) ||
      /1winportugueseroulette|portuguese[-_]?roulette|roleta[-_]?portuguesa/i.test(path)
    );
  }

  function isMinimized() {
    try {
      return sessionStorage.getItem(MIN_KEY) === "1";
    } catch {
      return false;
    }
  }

  function setMinimized(value) {
    try {
      sessionStorage.setItem(MIN_KEY, value ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${ROOT_ID} {
        position: fixed;
        top: 12px;
        right: 12px;
        z-index: 2147483640;
        width: min(380px, calc(100vw - 24px));
        max-height: calc(100vh - 24px);
        display: flex;
        flex-direction: column;
        pointer-events: auto;
        font: 12px/1.4 system-ui, -apple-system, sans-serif;
        box-shadow: 0 16px 40px rgba(0,0,0,0.45);
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid #1e293b;
        background: #06120e;
      }
      #${ROOT_ID}[data-minimized="1"] {
        width: auto;
        max-height: none;
        box-shadow: 0 8px 24px rgba(0,0,0,0.4);
      }
      #${ROOT_ID} .ss-onewin2f-config-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 8px 6px 10px;
        background: #0b1a14;
        color: #a7f3d0;
        border-bottom: 1px solid #1e293b;
        flex: 0 0 auto;
      }
      #${ROOT_ID}[data-minimized="1"] .ss-onewin2f-config-bar {
        border-bottom: 0;
      }
      #${ROOT_ID} .ss-onewin2f-config-title {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }
      #${ROOT_ID} .ss-onewin2f-config-min {
        border: 1px solid #334155;
        background: #1e293b;
        color: #e2e8f0;
        border-radius: 6px;
        width: 24px;
        height: 22px;
        padding: 0;
        font-size: 14px;
        line-height: 20px;
        cursor: pointer;
      }
      #${ROOT_ID} .ss-onewin2f-config-min:hover { background: #334155; }
      #${ROOT_ID} iframe {
        display: block;
        width: 100%;
        height: min(720px, calc(100vh - 62px));
        border: 0;
        background: #06120e;
        flex: 1 1 auto;
      }
      #${ROOT_ID}[data-minimized="1"] iframe { display: none; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function applyMinimized(root, minimized) {
    root.dataset.minimized = minimized ? "1" : "0";
    const btn = root.querySelector(".ss-onewin2f-config-min");
    if (btn) {
      btn.textContent = minimized ? "+" : "–";
      btn.title = minimized ? "Mostrar configuração" : "Minimizar";
      btn.setAttribute("aria-label", btn.title);
    }
    setMinimized(minimized);
  }

  function showPanel() {
    if (!pageIsOneWin2fRoulette()) {
      unmount();
      return false;
    }
    mount();
    const root = document.getElementById(ROOT_ID);
    if (!root) return false;
    applyMinimized(root, false);
    root.style.display = "flex";
    return true;
  }

  function unmount() {
    document.getElementById(ROOT_ID)?.remove();
  }

  let mountedOnce = false;

  function mount() {
    if (!pageIsOneWin2fRoulette()) return;
    if (!mountedOnce) {
      document.getElementById(ROOT_ID)?.remove();
      mountedOnce = true;
    } else if (document.getElementById(ROOT_ID)) {
      return;
    }
    const mountEl = document.body || document.documentElement;
    if (!mountEl) return;

    ensureStyle();

    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("data-ss-onewin2f-config", "1");

    const bar = document.createElement("div");
    bar.className = "ss-onewin2f-config-bar";
    const title = document.createElement("span");
    title.className = "ss-onewin2f-config-title";
    title.textContent = "stake37 · configuração";
    const minBtn = document.createElement("button");
    minBtn.type = "button";
    minBtn.className = "ss-onewin2f-config-min";
    minBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      applyMinimized(root, root.dataset.minimized !== "1");
    });
    bar.append(title, minBtn);

    const frame = document.createElement("iframe");
    frame.id = FRAME_ID;
    frame.title = "stake37 configuração 1win cor/paridade";
    frame.src = chrome.runtime.getURL("popup.html");
    frame.setAttribute("allow", "clipboard-read; clipboard-write");

    root.append(bar, frame);
    mountEl.appendChild(root);
    applyMinimized(root, isMinimized());
  }

  function syncToPage() {
    if (pageIsOneWin2fRoulette()) mount();
    else unmount();
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return;
    if (message.kind === "onewin2f-config-ping") {
      sendResponse({ ok: true, mounted: Boolean(document.getElementById(ROOT_ID)) });
      return true;
    }
    if (message.kind === "onewin2f-config-show") {
      sendResponse({ ok: showPanel() });
      return true;
    }
    return false;
  });

  window.addEventListener("message", (ev) => {
    if (!ev.data || ev.data.kind !== "onewin2f-config-minimize") return;
    const root = document.getElementById(ROOT_ID);
    if (root) applyMinimized(root, true);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncToPage, { once: true });
  } else {
    syncToPage();
  }

  let lastHref = location.href;
  setInterval(() => {
    if (location.href === lastHref) {
      if (pageIsOneWin2fRoulette() && !document.getElementById(ROOT_ID)) mount();
      return;
    }
    lastHref = location.href;
    syncToPage();
  }, 1000);
})();
