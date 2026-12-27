/**
 * Lê o histórico de crashes do Aviator no iframe Spribe e responde ao hub.
 */
(function () {
  if (typeof window.__gogAviatorReadHistory === "function") return;

  function parseMultiplier(raw) {
    const text = String(raw ?? "")
      .trim()
      .toLowerCase()
      .replace(/x$/i, "")
      .replace(/\s+/g, "")
      .replace(",", ".");
    if (!text) return null;
    const value = Number(text);
    if (!Number.isFinite(value) || value < 1) return null;
    return Math.round(value * 100);
  }

  function collectHistoryNewestFirst() {
    const selectors = [
      ".payouts-block .payout",
      ".payouts-block app-payout-item",
      "app-stats-widget .payout",
      ".bubble-multiplier",
      "[class*='payout']",
    ];
    const seen = new Set();
    const values = [];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      if (!nodes.length) continue;
      for (const node of nodes) {
        const cents = parseMultiplier(node.textContent);
        if (cents == null) continue;
        const key = `${cents}:${values.length}`;
        if (seen.has(key)) continue;
        seen.add(key);
        values.push(cents);
      }
      if (values.length >= 4) break;
    }
    return values.slice(0, 40);
  }

  function snapshot() {
    const history = collectHistoryNewestFirst();
    return {
      ok: history.length > 0,
      href: location.href,
      history,
      newest: history[0] ?? null,
    };
  }

  window.__gogAviatorReadHistory = snapshot;

  let lastHead = null;
  const emit = () => {
    const snap = snapshot();
    if (!snap.ok) return;
    const head = `${snap.history.length}:${snap.newest}:${snap.history.slice(0, 8).join(",")}`;
    if (head === lastHead) return;
    lastHead = head;
    try {
      chrome.runtime.sendMessage({ kind: "aviator-history", ...snap });
    } catch {
      /* extensão recarregada */
    }
  };

  const obs = new MutationObserver(() => emit());
  const start = () => {
    if (!document.documentElement) return;
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    emit();
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
  setInterval(emit, 1000);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.kind === "aviator-history-snapshot") {
      sendResponse(snapshot());
      return true;
    }
    return undefined;
  });
})();
