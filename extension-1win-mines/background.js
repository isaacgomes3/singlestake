/**
 * Cliques reais via chrome.debugger / CDP, no mesmo esquema da roleta 1win.
 * Converte coordenadas do iframe Spribe para o separador e corre o ciclo Mines.
 */
importScripts("mines-cycle.js");

const STORAGE = {
  amount: "minesAmount",
  budget: "minesBudget",
  spent: "minesSpent",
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
  const amount = stored[STORAGE.amount] ?? "";
  const budget = stored[STORAGE.budget] ?? "";
  const spent = Math.max(0, Number(stored[STORAGE.spent]) || 0);
  const remaining = MinesCycle.remainingBudget(budget, spent);
  return {
    amount,
    budget,
    spent: Math.round(spent * 100) / 100,
    remaining,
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
  if (patch.budget != null) next[STORAGE.budget] = String(patch.budget);
  if (patch.spent != null) next[STORAGE.spent] = Math.max(0, Math.round((Number(patch.spent) || 0) * 100) / 100);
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
  const amountOwner = board || list.find((s) => s.amountField) || null;
  const amountField = amountOwner?.amountField
    ? { ...amountOwner.amountField, frameId: amountOwner.frameId }
    : null;
  const apostaOwner = board || list.find((s) => s.apostaBtn) || null;
  const apostaBtn = apostaOwner?.apostaBtn
    ? { ...apostaOwner.apostaBtn, frameId: apostaOwner.frameId }
    : null;
  const cashoutOwner = board || list.find((s) => s.cashoutBtn) || null;
  const cashoutBtn = cashoutOwner?.cashoutBtn
    ? { ...cashoutOwner.cashoutBtn, frameId: cashoutOwner.frameId }
    : null;
  const numpadOwner = list.find((s) => s.numpad) || null;
  const numpad = numpadOwner?.numpad
    ? { ...numpadOwner.numpad, frameId: numpadOwner.frameId }
    : null;
  const presetOwner = list.find((s) => s.stakePresets) || null;
  const stakePresets = presetOwner?.stakePresets
    ? { ...presetOwner.stakePresets, frameId: presetOwner.frameId }
    : null;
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
    stakePresets,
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
  const result = injected[0]?.result ?? null;
  if (result) result.frameId = frameId;
  return result;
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

function walkFrameTree(node, acc) {
  if (!node?.frame) return acc;
  acc.push({ node, frame: node.frame });
  for (const child of node.childFrames || []) walkFrameTree(child, acc);
  return acc;
}

function findFramePath(node, href, path) {
  const url = String(node?.frame?.url || "").toLowerCase();
  const wanted = String(href || "").toLowerCase();
  if (wanted && url && (url === wanted || url.startsWith(wanted) || wanted.startsWith(url))) {
    return [...path, node];
  }
  for (const child of node?.childFrames || []) {
    const found = findFramePath(child, href, [...path, node]);
    if (found) return found;
  }
  return null;
}

async function measureFrameOffsetViaCdp(tabId, frameHref) {
  if (!frameHref) return null;
  try {
    await chrome.debugger.sendCommand({ tabId }, "DOM.enable");
    await chrome.debugger.sendCommand({ tabId }, "Page.enable");
    const tree = await chrome.debugger.sendCommand({ tabId }, "Page.getFrameTree");
    const root = tree?.frameTree;
    if (!root) return null;
    let path = findFramePath(root, frameHref, []);
    if (!path) {
      const frames = walkFrameTree(root, []);
      const match = frames.find((item) => /spribe|mines/i.test(item.frame.url || ""));
      if (match) path = findFramePath(root, match.frame.url, []);
    }
    if (!path || path.length <= 1) return null;

    let left = 0;
    let top = 0;
    for (let i = 1; i < path.length; i++) {
      const owner = await chrome.debugger.sendCommand({ tabId }, "DOM.getFrameOwner", {
        frameId: path[i].frame.id,
      });
      const box = await chrome.debugger.sendCommand({ tabId }, "DOM.getBoxModel", {
        backendNodeId: owner.backendNodeId,
      });
      const quad = box?.model?.content;
      if (!Array.isArray(quad) || quad.length < 2) return null;
      left += Number(quad[0]) || 0;
      top += Number(quad[1]) || 0;
    }
    return { left, top };
  } catch {
    return null;
  }
}

async function computeTabAbsCoords(tabId, localX, localY, frameHref, isTop) {
  const lx = Number(localX);
  const ly = Number(localY);
  if (!Number.isFinite(lx) || !Number.isFinite(ly)) {
    return { ok: false, detail: "Coordenada do clique inválida." };
  }

  let host = "";
  try {
    host = new URL(frameHref || "https://local/").hostname.toLowerCase();
  } catch {
    host = "";
  }

  if (isTop === true) {
    return { ok: true, x: lx, y: ly, left: 0, top: 0 };
  }

  const cdpOff = await measureFrameOffsetViaCdp(tabId, frameHref);
  if (cdpOff) {
    return { ok: true, x: lx + cdpOff.left, y: ly + cdpOff.top, left: cdpOff.left, top: cdpOff.top };
  }

  const topOff = await measureGameIframeOffsetFromTop(tabId, frameHref);
  if (topOff) {
    return { ok: true, x: lx + topOff.left, y: ly + topOff.top, left: topOff.left, top: topOff.top };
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
    if (full) return { ok: true, x: full.x, y: full.y, left: full.x - lx, top: full.y - ly };
  } catch {
    /* sem conversão pelo frameElement */
  }

  return {
    ok: false,
    detail: "Não foi possível medir o iframe do jogo. O clique não usou a coordenada local como se fosse a da aba.",
  };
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
  const attach = await ensureCdpAttached(tabId);
  if (!attach.ok) {
    return { ok: false, detail: `Debugger: ${attach.detail} (feche DevTools nessa aba)` };
  }
  const abs = await computeTabAbsCoords(tabId, target.x, target.y, target.href || "", target.isTop);
  if (!abs?.ok) {
    return { ok: false, detail: abs?.detail || "Não foi possível converter a coordenada do iframe." };
  }
  const clicked = await cdpViewportClick(tabId, abs.x, abs.y);
  if (!clicked.ok) return clicked;
  const tabHit = await hitTestTab(tabId, abs.x, abs.y);
  return {
    ok: true,
    x: abs.x,
    y: abs.y,
    localX: target.x,
    localY: target.y,
    offsetLeft: abs.left ?? 0,
    offsetTop: abs.top ?? 0,
    tabHit,
    detail: `Clique real · ${target.kind || target.text || "alvo"} · tab(${Math.round(abs.x)},${Math.round(abs.y)})`,
  };
}

async function hitTestTab(tabId, x, y) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: (px, py) => {
        const el = document.elementFromPoint(Number(px), Number(py));
        if (!el) return { ok: false, detail: "nada nesse ponto da aba" };
        return {
          ok: true,
          tag: el.tagName,
          text: String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40),
          id: el.id || "",
        };
      },
      args: [x, y],
    });
    return results[0]?.result ?? { ok: false, detail: "ponto da aba sem leitura" };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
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
    await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
    });
    await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

async function runInAmountFrame(tabId, amountField, func, args = []) {
  const frameId = amountField?.frameId;
  const target = frameId != null ? { tabId, frameIds: [frameId] } : { tabId, allFrames: true };
  try {
    await chrome.scripting.executeScript({
      target: frameId != null ? { tabId, frameIds: [frameId] } : { tabId },
      files: ["content-scan.js"],
    });
  } catch {
    /* o frame pode já ter o script */
  }
  try {
    const results = await chrome.scripting.executeScript({
      target,
      func,
      args,
    });
    const hit = (results || []).map((r) => r.result).find((r) => r && r.ok);
    return hit || results?.[0]?.result || { ok: false };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

async function focusAmountOnTab(tabId, amountField) {
  return runInAmountFrame(tabId, amountField, () => window.__minesFocusAmount?.() ?? { ok: false });
}

async function writeAmountOnTab(tabId, amountField, formatted) {
  return runInAmountFrame(
    tabId,
    amountField,
    (value) => window.__minesWriteAmount?.(value) ?? { ok: false },
    [formatted],
  );
}

async function typeAmountKeys(tabId, formatted) {
  const attach = await ensureCdpAttached(tabId);
  if (!attach.ok) return { ok: false, detail: `Debugger: ${attach.detail}` };
  try {
    for (let i = 0; i < 12; i++) {
      await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
        type: "keyDown",
        key: "Backspace",
        code: "Backspace",
        windowsVirtualKeyCode: 8,
      });
      await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Backspace",
        code: "Backspace",
        windowsVirtualKeyCode: 8,
      });
    }
    for (const ch of formatted) {
      await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
        type: "keyDown",
        key: ch,
        text: ch,
        unmodifiedText: ch,
      });
      await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
        type: "keyUp",
        key: ch,
      });
      await sleep(40);
    }
    await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
    });
    await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

async function confirmAmount(tabId, formatted) {
  const snap = await scanTab(tabId);
  return {
    ok: MinesCycle.amountsEqual(snap.amountValue, formatted),
    snap,
  };
}

async function fillWithNumpad(tabId, formatted) {
  let snap = await scanTab(tabId);
  if (snap.numpad?.back) {
    for (let i = 0; i < 10; i++) {
      const cleared = await scanTab(tabId);
      if (!cleared.amountValue) break;
      await clickTarget(tabId, {
        ...(cleared.numpad?.back || snap.numpad.back),
        kind: "numpad",
        href: cleared.numpad?.back?.href || snap.amountField?.href,
        isTop: cleared.numpad?.back?.isTop ?? snap.amountField?.isTop,
      });
      await sleep(60);
    }
  }

  const missing = [...new Set(formatted.split(""))].filter((ch) => !snap.numpad?.digits?.[ch]);
  if (missing.length) {
    return {
      ok: false,
      detail: `O teclado não tem a tecla em falta: ${missing.map((key) => (key === "." ? "ponto" : key)).join(", ")}. APOSTA não foi clicada.`,
    };
  }

  for (const ch of formatted) {
    snap = await scanTab(tabId);
    const key = snap.numpad?.digits?.[ch];
    if (!key) {
      return { ok: false, detail: `O teclado não tem a tecla em falta: ${ch === "." ? "ponto" : ch}. APOSTA não foi clicada.` };
    }
    const typed = await clickTarget(tabId, {
      ...key,
      kind: "numpad",
      href: key.href || snap.amountField?.href,
      isTop: key.isTop ?? snap.amountField?.isTop,
    });
    if (!typed.ok) return typed;
    await sleep(70);
  }

  snap = await scanTab(tabId);
  if (snap.numpad?.done) {
    const confirmed = await clickTarget(tabId, {
      ...snap.numpad.done,
      kind: "numpad-done",
      href: snap.numpad.done.href || snap.amountField?.href,
      isTop: snap.numpad.done.isTop ?? snap.amountField?.isTop,
    });
    if (!confirmed.ok) return confirmed;
    await sleep(250);
  }
  return { ok: true };
}

async function hitTestAmount(tabId, amountField) {
  if (!amountField) return null;
  return runInAmountFrame(
    tabId,
    amountField,
    (x, y) => window.__minesHitTest?.(x, y) ?? { ok: false },
    [amountField.x, amountField.y],
  );
}

function fillFailureDetail(snap, formatted, meta) {
  const list = meta.listOpened ? "abriu" : "não abriu";
  const shown = Array.isArray(meta.values) && meta.values.length ? meta.values.join(", ") : "nenhum";
  const click = meta.click
    ? `aba(${Math.round(meta.click.x)},${Math.round(meta.click.y)}) iframe(${Math.round(meta.click.localX)},${Math.round(meta.click.localY)})`
    : "sem clique";
  const frameHit = meta.hit?.ok
    ? `${meta.hit.tag || "?"} «${meta.hit.text || ""}»`
    : meta.hit?.detail || "desconhecido";
  const tabHit = meta.click?.tabHit?.ok
    ? `${meta.click.tabHit.tag || "?"} «${meta.click.tabHit.text || meta.click.tabHit.id || ""}»`
    : meta.click?.tabHit?.detail || "desconhecido";
  return `O valor da aposta não entrou no jogo (campo em ${snap.amountValue ?? "vazio"}, definido ${formatted}). Lista de valores: ${list}. Valores mostrados: ${shown}. Clique no valor: ${click}. No ponto da aba: ${tabHit}. No ponto do iframe: ${frameHit}. APOSTA não foi clicada.`;
}

async function waitForStakeEntry(tabId) {
  for (let i = 0; i < 8; i++) {
    const snap = await scanTab(tabId);
    if (snap.numpad) return snap;
    if (snap.stakePresets?.values?.length) return snap;
    await sleep(150);
  }
  return scanTab(tabId);
}

async function fillAmountOnTab(tabId, amount) {
  const formatted = MinesCycle.formatAmount(amount);
  if (!formatted) return { ok: false, detail: "Valor da aposta inválido" };

  const attach = await ensureCdpAttached(tabId);
  if (!attach.ok) {
    return { ok: false, detail: `Debugger: ${attach.detail} (feche DevTools nessa aba)` };
  }

  let snap = await scanTab(tabId);
  if (MinesCycle.amountsEqual(snap.amountValue, formatted)) {
    return { ok: true, skipped: true };
  }
  if (!snap.amountField) {
    return { ok: false, detail: `Campo da aposta não encontrado. Nada foi clicado. ${MinesCycle.formatScanDiagnostic(snap)}` };
  }

  const meta = { listOpened: false, values: [], click: null, hit: null };
  snap = await scanTab(tabId);
  meta.hit = await hitTestAmount(tabId, snap.amountField);
  const openList = await clickTarget(tabId, { ...snap.amountField, kind: "amount" });
  if (!openList.ok) return openList;
  meta.click = openList;

  snap = await waitForStakeEntry(tabId);
  if (!snap.numpad && !snap.stakePresets && snap.amountField) {
    const retry = await clickTarget(tabId, { ...snap.amountField, kind: "amount" });
    if (!retry.ok) return retry;
    meta.click = retry;
    snap = await waitForStakeEntry(tabId);
  }

  if (snap.numpad) {
    const padded = await fillWithNumpad(tabId, formatted);
    if (!padded.ok) return padded;
    const checked = await confirmAmount(tabId, formatted);
    if (checked.ok) return { ok: true };
    snap = checked.snap;
    return { ok: false, detail: fillFailureDetail(snap, formatted, meta) };
  }

  if (snap.stakePresets?.values?.length) {
    meta.listOpened = true;
    meta.values = snap.stakePresets.values;
    const choice = snap.stakePresets.options?.[formatted];
    if (!choice) {
      return {
        ok: false,
        detail: `O valor ${formatted} não está na lista do jogo. Valores mostrados: ${meta.values.join(", ")}. APOSTA não foi clicada.`,
      };
    }
    const picked = await clickTarget(tabId, {
      ...choice,
      kind: "stake-preset",
      href: choice.href || snap.stakePresets.href || snap.amountField?.href,
      isTop: choice.isTop ?? snap.stakePresets.isTop ?? snap.amountField?.isTop,
    });
    if (!picked.ok) return picked;
    await sleep(300);
    const checked = await confirmAmount(tabId, formatted);
    if (checked.ok) return { ok: true };
    snap = checked.snap;
    return { ok: false, detail: fillFailureDetail(snap, formatted, meta) };
  }

  return {
    ok: false,
    detail: fillFailureDetail(snap, formatted, meta),
  };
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
    async getBudget() {
      return (await readState()).budget;
    },
    async getSpent() {
      return (await readState()).spent;
    },
    async setSpent(value) {
      await writeState({ spent: value });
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
      await ensureCdpAttached(tabId);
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
  void chrome.storage.local.get([STORAGE.counter, STORAGE.amount, STORAGE.budget, STORAGE.spent]).then((stored) => {
    const patch = { [STORAGE.enabled]: false, [STORAGE.status]: MinesCycle.STATUS.idle };
    if (stored[STORAGE.counter] == null) patch[STORAGE.counter] = 0;
    if (stored[STORAGE.amount] == null) patch[STORAGE.amount] = "";
    if (stored[STORAGE.budget] == null) patch[STORAGE.budget] = "";
    if (stored[STORAGE.spent] == null) patch[STORAGE.spent] = 0;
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

  if (message.kind === "mines-set-budget") {
    const parsed = MinesCycle.parseAmount(message.budget);
    const storedBudget = parsed == null ? String(message.budget ?? "").trim() : MinesCycle.formatAmount(parsed);
    void writeState({ budget: storedBudget }).then((state) =>
      sendResponse({
        ok: parsed != null,
        ...state,
        error: parsed == null ? "Defina o montante a ser apostado antes de apostar." : "",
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
      if (MinesCycle.parseAmount(state.budget) == null) {
        const next = await writeState({
          enabled: false,
          phase: "error",
          status: MinesCycle.STATUS.error,
          error: "Defina o montante a ser apostado antes de apostar.",
        });
        sendResponse({ ok: false, ...next });
        return;
      }
      if (!MinesCycle.canPlaceBet(state.amount, state.budget, 0)) {
        const next = await writeState({
          enabled: false,
          phase: "error",
          status: MinesCycle.STATUS.error,
          error: "O valor da aposta é maior do que o montante a ser apostado.",
        });
        sendResponse({ ok: false, ...next });
        return;
      }
      await writeState({
        enabled: true,
        spent: 0,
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
