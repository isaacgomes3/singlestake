/** Hub do Aviator — lê o histórico no iframe do jogo (sem DGA Pragmatic). */
const AVIATOR_HUB_DEFAULTS = {
  pollMs: 800,
  tableId: 1,
};

function centsListToSpins(history) {
  if (!Array.isArray(history)) return [];
  return history
    .map((n, idx) => {
      const number = typeof n === "number" ? n : Number(n);
      if (!Number.isInteger(number) || number < 100) return null;
      return { number, gameId: `${number}:${idx}:${history.slice(0, 6).join("-")}` };
    })
    .filter(Boolean);
}

function createAviatorHub(options) {
  const pollMs = options.config?.pollMs ?? AVIATOR_HUB_DEFAULTS.pollMs;
  const tableId = options.tableIds?.[0] ?? AVIATOR_HUB_DEFAULTS.tableId;
  let timer = null;
  let running = false;
  let lastHead = null;
  let primed = false;

  async function readFromTabs() {
    const tabs = await chrome.tabs.query({});
    const snaps = [];
    for (const tab of tabs) {
      if (tab.id == null || !tab.url) continue;
      if (!/1wldzp\.life|spribe|aviator/i.test(tab.url)) continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: ["content-aviator-game.js"],
        });
        const frames = await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          func: () => window.__gogAviatorReadHistory?.() ?? null,
        });
        for (const frame of frames) {
          if (frame?.result?.ok && Array.isArray(frame.result.history) && frame.result.history.length) {
            snaps.push(frame.result);
          }
        }
      } catch {
        /* aba sem permissão / ainda a carregar */
      }
    }
    snaps.sort((a, b) => (b.history?.length ?? 0) - (a.history?.length ?? 0));
    return snaps[0] ?? null;
  }

  async function tick() {
    if (!running) return;
    const snap = await readFromTabs();
    if (!snap) {
      options.onStatus?.({ state: "waiting-game", tableId });
      return;
    }
    const spins = centsListToSpins(snap.history);
    if (spins.length === 0) return;
    const head = `${spins[0].number}:${spins.map((s) => s.number).join(",")}`;
    options.onStatus?.({ state: "live", tableId, href: snap.href });
    if (!primed) {
      primed = true;
      lastHead = head;
      options.onHistorySnapshot?.(tableId, spins);
      return;
    }
    if (head === lastHead) return;
    lastHead = head;
    options.onSpin?.(tableId, {
      number: spins[0].number,
      gameId: `${spins[0].number}:${Date.now()}`,
    });
  }

  function onRuntimeMessage(message) {
    if (!running || message?.kind !== "aviator-history" || !Array.isArray(message.history)) return;
    const spins = centsListToSpins(message.history);
    if (spins.length === 0) return;
    const head = `${spins[0].number}:${spins.map((s) => s.number).join(",")}`;
    if (!primed) {
      primed = true;
      lastHead = head;
      options.onHistorySnapshot?.(tableId, spins);
      return;
    }
    if (head === lastHead) return;
    lastHead = head;
    options.onSpin?.(tableId, {
      number: spins[0].number,
      gameId: `${spins[0].number}:${Date.now()}`,
    });
  }

  return {
    start() {
      if (running) return;
      running = true;
      primed = false;
      lastHead = null;
      chrome.runtime.onMessage.addListener(onRuntimeMessage);
      options.onLog?.("Hub Aviator ligado · a ler o histórico do iframe");
      void tick();
      timer = setInterval(() => void tick(), pollMs);
    },
    stop() {
      running = false;
      if (timer) clearInterval(timer);
      timer = null;
      try {
        chrome.runtime.onMessage.removeListener(onRuntimeMessage);
      } catch {
        /* ignore */
      }
      options.onLog?.("Hub Aviator desligado");
    },
    isRunning() {
      return running;
    },
  };
}

if (typeof globalThis !== "undefined") {
  globalThis.SinglestakeAviatorHub = { createAviatorHub, AVIATOR_HUB_DEFAULTS };
  globalThis.SinglestakeDgaHub = {
    createDgaHub: createAviatorHub,
    DGA_DEFAULTS: { wsUrl: "", casinoId: "", currency: "BRL" },
  };
}
