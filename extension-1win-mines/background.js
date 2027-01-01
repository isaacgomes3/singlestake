/**
 * Cliques reais via chrome.debugger / CDP, no mesmo esquema da roleta 1win.
 * Converte coordenadas do iframe Spribe para o separador e corre o ciclo Mines.
 */
importScripts("mines-cycle.js");

const STORAGE = {
  amount: "minesAmount",
  counter: "minesCounter",
  enabled: "minesEnabled",
  status: "minesStatus",
  error: "minesError",
  phase: "minesPhase",
};

const CDP_BAR_SETTLE_MS = 1500;
const DEFAULT_TIMEOUTS = MinesCycle.defaultTimeouts;

let cycleEpoch = 0;
let cycleRunning = false;
let cdpAttach = null;
let cdpSettledForTab = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isOneWinHost(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "1wldzp.life" || host.endsWith(".1wldzp.life");
  } catch {
    return /1wldzp\.life/i.test(url);
  }
}

function isMinesPageUrl(url) {
  if (!isOneWinHost(url)) return false;
  try {
    const u = new URL(url);
    const path = `${u.pathname}${u.hash}${u.search}`.toLowerCase();
    return /v_spribe:mines/.test(path) || /\/mines(?:\/|$|\?)/.test(path);
  } catch {
    return /v_spribe:mines/i.test(url);
  }
}

async function readState() {
  const stored = await chrome.storage.local.get(Object.values(STORAGE));
  return {
    amount: stored[STORAGE.amount] ?? "",
    counter: Math.max(0, Number(stored[STORAGE.counter]) || 0),
    enabled: stored[STORAGE.enabled] === true,
    status: stored[STORAGE.status] || MinesCycle.STATUS.idle,
    error: stored[STORAGE.error] || "",
    phase: stored[STORAGE.phase] || "idle",
  };
}

async function writeState(patch) {
  const next = {};
  if (patch.amount != null) next[STORAGE.amount] = String(patch.amount);
  if (patch.counter != null) next[STORAGE.counter] = Math.max(0, Number(patch.counter) || 0);
  if (patch.enabled != null) next[STORAGE.enabled] = patch.enabled === true;
  if (patch.status != null) next[STORAGE.status] = String(patch.status);
  if (patch.error != null) next[STORAGE.error] = String(patch.error);
  if (patch.phase != null) next[STORAGE.phase] = String(patch.phase);
  if (Object.keys(next).length) await chrome.storage.local.set(next);
  return readState();
}

async function findMinesTabId(preferredTabId) {
  if (preferredTabId != null) {
    try {
      const tab = await chrome.tabs.get(preferredTabId);
      if (isMinesPageUrl(tab.url)) return tab.id;
    } catch {
      /* ignore */
    }
  }
  try {
    const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const active = activeTabs[0];
    if (active?.id != null && isMinesPageUrl(active.url)) return active.id;
  } catch {
    /* ignore */
  }
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id != null && isMinesPageUrl(tab.url)) return tab.id;
  }
  return null;
}

async function listTabFrames(tabId) {
  try {
    const frames = await chrome.webNavigation.getAllFrames({ tabId });
    if (Array.isArray(frames) && frames.length) return frames;
  } catch {
    /* fallback abaixo */
  }
  return [{ frameId: 0, url: "" }];
}

async function readTopIframes(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: () =>
        [...document.querySelectorAll("iframe")].map((frame) => ({
          src: frame.src || frame.getAttribute("src") || "",
          w: Math.round(frame.getBoundingClientRect().width),
          h: Math.round(frame.getBoundingClientRect().height),
        })),
    });
    return results[0]?.result ?? [];
  } catch {
    return [];
  }
}

function mergeScans(scans, frameNotes) {
  const list = (scans || []).filter(Boolean);
  const jogar =
    list.find((s) => s.jogar && s.jogar.nearCurrency)?.jogar ||
    list.find((s) => s.jogar)?.jogar ||
    null;
  const board = list.find((s) => s.boardReady) || null;
  const amountField = board?.amountField || list.find((s) => s.amountField)?.amountField || null;
  const apostaBtn = board?.apostaBtn || list.find((s) => s.apostaBtn)?.apostaBtn || null;
  const cashoutBtn = board?.cashoutBtn || list.find((s) => s.cashoutBtn)?.cashoutBtn || null;
  const numpad = list.find((s) => s.numpad)?.numpad || null;
  const amountValue = amountField?.value ?? board?.amountValue ?? null;
  const boardReady = Boolean(amountField && (apostaBtn || cashoutBtn));
  const betAccepted = Boolean(cashoutBtn) && !apostaBtn;
  const roundIdle = Boolean(apostaBtn) && !cashoutBtn;
  return {
    jogar,
    boardReady,
    amountField,
    amountValue,
    apostaBtn,
    cashoutBtn,
    numpad,
    betAccepted,
    roundIdle,
    frames: frameNotes && frameNotes.length ? frameNotes : list.map((s) => s.href),
  };
}

async function scanOneFrame(tabId, frameId) {
  await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    files: ["content-scan.js"],
  });
  const injected = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    func: () => window.__minesScan?.() ?? null,
  });
  return injected[0]?.result ?? null;
}

async function scanTab(tabId) {
  const frames = await listTabFrames(tabId);
  const scans = [];
  const notes = [];
  for (const frame of frames) {
    const label = `${frame.frameId}:${frame.url || "?"}`;
    try {
      const result = await scanOneFrame(tabId, frame.frameId);
      if (result) scans.push(result);
      notes.push(result ? `${label} ok` : `${label} vazio`);
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      notes.push(`${label} sem acesso (${detail.slice(0, 80)})`);
    }
  }

  if (scans.length === 0) {
    try {
      const top = await scanOneFrame(tabId, 0);
      if (top) scans.push(top);
    } catch {
      /* topo também inacessível */
    }
  }

  const iframes = await readTopIframes(tabId);
  for (const iframe of iframes) {
    if (iframe.src) notes.push(`iframe:${iframe.src} ${iframe.w}x${iframe.h}`);
  }

  return mergeScans(scans, notes);
}

async function measureGameIframeOffsetFromTop(tabId, frameHref) {
  let host = "";
  try {
    host = new URL(frameHref || "https://local/").hostname.toLowerCase();
  } catch {
    host = "";
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: (hostArg) => {
        function findOffset(doc, depth) {
          if (!doc || depth > 10) return null;
          const iframes = Array.from(doc.querySelectorAll("iframe"));
          for (const iframe of iframes) {
            const r = iframe.getBoundingClientRect();
            const src = (iframe.src || iframe.getAttribute("src") || "").toLowerCase();
            const isGame =
              (hostArg && src.includes(hostArg)) ||
              src.includes("spribe") ||
              src.includes("mines") ||
              src.includes("game") ||
              src.includes("launch") ||
              src.includes("casino");
            if (isGame && r.width * r.height > 40000) {
              return { left: r.left, top: r.top };
            }
            try {
              const childDoc = iframe.contentDocument;
              if (childDoc) {
                const inner = findOffset(childDoc, depth + 1);
                if (inner) {
                  return { left: r.left + inner.left, top: r.top + inner.top };
                }
              }
            } catch {
              if (isGame) return { left: r.left, top: r.top };
            }
          }
          let best = null;
          let area = 0;
          for (const iframe of iframes) {
            const r = iframe.getBoundingClientRect();
            const a = r.width * r.height;
            if (a > area) {
              area = a;
              best = { left: r.left, top: r.top };
            }
          }
          return best;
        }
        return findOffset(document, 0);
      },
      args: [host],
    });
    return results[0]?.result ?? null;
  } catch {
    return null;
  }
}

async function computeTabAbsCoords(tabId, localX, localY, frameHref) {
  const lx = Number(localX);
  const ly = Number(localY);
  if (!Number.isFinite(lx) || !Number.isFinite(ly)) {
    return { x: Number(localX) || 0, y: Number(localY) || 0 };
  }

  let host = "";
  try {
    host = new URL(frameHref || "https://local/").hostname.toLowerCase();
  } catch {
    host = "";
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: (x, y, hostArg, hrefArg) => {
        const href = String(hrefArg || "").toLowerCase();
        const here = location.href.toLowerCase();
        const h = String(hostArg || "").toLowerCase();
        const inTarget =
          (h && here.includes(h)) ||
          (href && (here === href || here.startsWith(href))) ||
          /spribe|mines/i.test(here);
        if (!inTarget) return null;

        let tx = x;
        let ty = y;
        let win = window;
        let partial = false;
        for (let i = 0; i < 20 && win !== win.top; i++) {
          const fe = win.frameElement;
          if (!fe) {
            partial = true;
            break;
          }
          const r = fe.getBoundingClientRect();
          tx += r.left;
          ty += r.top;
          try {
            win = win.parent;
          } catch {
            partial = true;
            break;
          }
        }
        return { x: tx, y: ty, partial, href: location.href };
      },
      args: [lx, ly, host, frameHref || ""],
    });

    const hits = (results || [])
      .map((r) => r.result)
      .filter((h) => h && Number.isFinite(h.x) && Number.isFinite(h.y));

    const full = hits.find((h) => h.partial !== true);
    if (full) return { x: full.x, y: full.y };

    const off = await measureGameIframeOffsetFromTop(tabId, frameHref);
    if (off) return { x: lx + off.left, y: ly + off.top };

    if (hits[0]) return { x: hits[0].x, y: hits[0].y };
  } catch {
    /* fallback abaixo */
  }

  const off = await measureGameIframeOffsetFromTop(tabId, frameHref);
  if (off) return { x: lx + off.left, y: ly + off.top };
  return { x: lx, y: ly };
}

chrome.debugger.onDetach.addListener((source) => {
  if (cdpAttach?.tabId === source.tabId) {
    cdpAttach = null;
    cdpSettledForTab = null;
  }
});

async function ensureCdpAttached(tabId) {
  if (cdpAttach?.tabId != null && cdpAttach.tabId !== tabId) {
    await releaseCdpSession();
  }
  if (cdpAttach?.tabId === tabId) return { ok: true };
  try {
    await chrome.debugger.attach({ tabId }, "1.3");
    cdpAttach = { tabId };
    if (cdpSettledForTab !== tabId) {
      await sleep(CDP_BAR_SETTLE_MS);
      cdpSettledForTab = tabId;
    }
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      detail: e instanceof Error ? e.message : String(e),
    };
  }
}

async function releaseCdpSession() {
  if (cdpAttach?.tabId == null) return;
  try {
    await chrome.debugger.detach({ tabId: cdpAttach.tabId });
  } catch {
    /* ignore */
  }
  cdpAttach = null;
  cdpSettledForTab = null;
}

async function cdpViewportClick(tabId, x, y) {
  const attach = await ensureCdpAttached(tabId);
  if (!attach.ok) {
    return {
      ok: false,
      detail: `Debugger: ${attach.detail} (feche DevTools nessa aba)`,
    };
  }

  const target = { tabId };
  try {
    await chrome.debugger.sendCommand(target, "Page.bringToFront");
    const px = Math.round(x);
    const py = Math.round(y);
    const base = { x: px, y: py, button: "left", clickCount: 1, buttons: 1 };
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: px,
      y: py,
    });
    await sleep(10);
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mousePressed",
      ...base,
    });
    await sleep(25);
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: px,
      y: py,
      button: "left",
      clickCount: 1,
      buttons: 0,
    });
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      detail: e instanceof Error ? e.message : String(e),
    };
  }
}

async function clickTarget(tabId, target) {
  if (!target || target.x == null || target.y == null) {
    return { ok: false, detail: "Alvo de clique em falta" };
  }
  if (MinesCycle.isForbiddenClick(target.kind)) {
    return { ok: false, detail: `Clique bloqueado: ${target.kind}` };
  }
  const label = String(target.text || "").toLowerCase();
  if (/aleat[oó]rio|modo demo|^demo$/.test(label)) {
    return { ok: false, detail: `Clique bloqueado: ${target.text}` };
  }
  const abs = await computeTabAbsCoords(tabId, target.x, target.y, target.href || "");
  const clicked = await cdpViewportClick(tabId, abs.x, abs.y);
  if (!clicked.ok) return clicked;
  return {
    ok: true,
    detail: `Clique real · ${target.kind || target.text || "alvo"} · tab(${Math.round(abs.x)},${Math.round(abs.y)})`,
  };
}

async function cdpInsertText(tabId, text) {
  const attach = await ensureCdpAttached(tabId);
  if (!attach.ok) {
    return { ok: false, detail: `Debugger: ${attach.detail}` };
  }
  try {
    await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "a",
      code: "KeyA",
      modifiers: 2,
      windowsVirtualKeyCode: 65,
    });
    await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "a",
      code: "KeyA",
      modifiers: 2,
      windowsVirtualKeyCode: 65,
    });
    await chrome.debugger.sendCommand({ tabId }, "Input.insertText", { text });
    return { ok: true };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

async function fillAmountOnTab(tabId, amount) {
  const formatted = MinesCycle.formatAmount(amount);
  if (!formatted) return { ok: false, detail: "Valor da aposta inválido" };

  let snap = await scanTab(tabId);
  if (MinesCycle.amountsEqual(snap.amountValue, formatted)) {
    return { ok: true, skipped: true };
  }
  if (!snap.amountField) {
    return { ok: false, detail: `Campo da aposta não encontrado. Nada foi clicado. ${MinesCycle.formatScanDiagnostic(snap)}` };
  }

  const openPad = await clickTarget(tabId, { ...snap.amountField, kind: "amount" });
  if (!openPad.ok) return openPad;
  await sleep(350);

  snap = await scanTab(tabId);
  if (!snap.numpad) {
    const retry = await clickTarget(tabId, { ...snap.amountField, kind: "amount" });
    if (!retry.ok) return retry;
    await sleep(350);
    snap = await scanTab(tabId);
  }
  if (!snap.numpad) {
    const typed = await cdpInsertText(tabId, formatted);
    if (!typed.ok) {
      return { ok: false, detail: typed.detail || "Não foi possível escrever o valor da aposta." };
    }
    await sleep(250);
    snap = await scanTab(tabId);
    if (MinesCycle.amountsEqual(snap.amountValue, formatted)) return { ok: true };
    return { ok: false, detail: "Teclado do valor da aposta não apareceu. APOSTA não foi clicada." };
  }

  if (snap.numpad.back) {
    for (let i = 0; i < 10; i++) {
      const cleared = await scanTab(tabId);
      if (!cleared.amountValue) break;
      await clickTarget(tabId, cleared.numpad?.back || snap.numpad.back);
      await sleep(60);
    }
  }

  for (const ch of formatted) {
    snap = await scanTab(tabId);
    const key = snap.numpad?.digits?.[ch];
    if (!key) {
      return { ok: false, detail: `Tecla ${ch} do valor da aposta não encontrada.` };
    }
    const typed = await clickTarget(tabId, { ...key, kind: "numpad" });
    if (!typed.ok) return typed;
    await sleep(70);
  }

  snap = await scanTab(tabId);
  if (!snap.numpad?.done) {
    return { ok: false, detail: "Botão de confirmar o valor da aposta não encontrado." };
  }
  const confirmed = await clickTarget(tabId, { ...snap.numpad.done, kind: "numpad-done" });
  if (!confirmed.ok) return confirmed;
  await sleep(250);

  snap = await scanTab(tabId);
  if (!MinesCycle.amountsEqual(snap.amountValue, formatted)) {
    return {
      ok: false,
      detail: `Campo ficou em ${snap.amountValue ?? "vazio"} em vez de ${formatted}.`,
    };
  }
  return { ok: true };
}

async function waitTabComplete(tabId, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === "complete" && isMinesPageUrl(tab.url)) return true;
    } catch {
      return false;
    }
    await sleep(200);
  }
  return false;
}

function makeIo(tabId, epoch) {
  return {
    timeouts: DEFAULT_TIMEOUTS,
    now: () => Date.now(),
    sleep,
    async isEnabled() {
      if (cycleEpoch !== epoch) return false;
      const state = await readState();
      return state.enabled === true;
    },
    async setEnabled(value) {
      await writeState({ enabled: value === true });
    },
    async getAmount() {
      return (await readState()).amount;
    },
    async getCounter() {
      return (await readState()).counter;
    },
    async setCounter(value) {
      await writeState({ counter: value });
    },
    async getUi() {
      return readState();
    },
    async setUi(ui) {
      await writeState({
        phase: ui.phase,
        status: ui.status,
        error: ui.error ?? "",
      });
    },
    async scan() {
      return scanTab(tabId);
    },
    async click(target) {
      return clickTarget(tabId, target);
    },
    async fillAmount(amount) {
      return fillAmountOnTab(tabId, amount);
    },
    async reload() {
      await releaseCdpSession();
      await chrome.tabs.reload(tabId);
      await waitTabComplete(tabId, 30000);
      await sleep(2500);
    },
  };
}

async function startCycle(preferredTabId) {
  const tabId = await findMinesTabId(preferredTabId);
  if (tabId == null) {
    await writeState({
      enabled: false,
      phase: "error",
      status: MinesCycle.STATUS.error,
      error: "Abra a página do Mines na 1win antes de ligar.",
    });
    return { ok: false };
  }

  const epoch = ++cycleEpoch;
  cycleRunning = true;
  try {
    const io = makeIo(tabId, epoch);
    await MinesCycle.runMinesLoop(io);
  } finally {
    if (cycleEpoch === epoch) {
      cycleRunning = false;
      await releaseCdpSession();
    }
  }
  return { ok: true };
}

async function stopCycle() {
  cycleEpoch += 1;
  cycleRunning = false;
  await writeState({
    enabled: false,
    phase: "idle",
    status: MinesCycle.STATUS.idle,
  });
  await releaseCdpSession();
}

chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local.get([STORAGE.counter, STORAGE.amount]).then((stored) => {
    const patch = { [STORAGE.enabled]: false, [STORAGE.status]: MinesCycle.STATUS.idle };
    if (stored[STORAGE.counter] == null) patch[STORAGE.counter] = 0;
    if (stored[STORAGE.amount] == null) patch[STORAGE.amount] = "";
    return chrome.storage.local.set(patch);
  });
});

chrome.runtime.onStartup.addListener(() => {
  void readState().then((state) => {
    if (state.enabled) void startCycle(null);
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const url = changeInfo.url ?? tab.url;
  if (changeInfo.status === "complete" && isMinesPageUrl(url)) {
    void readState().then((state) => {
      if (state.enabled && !cycleRunning) void startCycle(tabId);
    });
  }
});

chrome.action.onClicked.addListener((tab) => {
  if (tab?.id != null && isMinesPageUrl(tab.url)) {
    void chrome.tabs.sendMessage(tab.id, { kind: "mines-panel-ping" }, { frameId: 0 }).catch(() => {
      void chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content-panel.js"],
      });
    });
  } else {
    void chrome.tabs.create({ url: "https://1wldzp.life/pt/casino/play/v_spribe:mines" });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return;

  if (message.kind === "mines-get-state") {
    void readState().then((state) => sendResponse({ ok: true, ...state }));
    return true;
  }

  if (message.kind === "mines-set-amount") {
    const parsed = MinesCycle.parseAmount(message.amount);
    const storedAmount = parsed == null ? String(message.amount ?? "").trim() : MinesCycle.formatAmount(parsed);
    void writeState({ amount: storedAmount }).then((state) =>
      sendResponse({
        ok: parsed != null,
        ...state,
        error: parsed == null ? "Defina o valor da aposta antes de apostar." : "",
      }),
    );
    return true;
  }

  if (message.kind === "mines-start") {
    void (async () => {
      const state = await readState();
      if (MinesCycle.parseAmount(state.amount) == null) {
        const next = await writeState({
          enabled: false,
          phase: "error",
          status: MinesCycle.STATUS.error,
          error: "Defina o valor da aposta antes de apostar.",
        });
        sendResponse({ ok: false, ...next });
        return;
      }
      await writeState({
        enabled: true,
        phase: "waiting_launch",
        status: MinesCycle.STATUS.waiting_launch,
        error: "",
      });
      void startCycle(sender.tab?.id ?? null);
      sendResponse({ ok: true, ...(await readState()) });
    })();
    return true;
  }

  if (message.kind === "mines-stop") {
    void stopCycle().then(async () => sendResponse({ ok: true, ...(await readState()) }));
    return true;
  }

  if (message.kind === "mines-reset-counter") {
    void writeState({ counter: 0 }).then((state) => sendResponse({ ok: true, ...state }));
    return true;
  }
});
