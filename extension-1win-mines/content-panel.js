/**
 * Painel fixo na página Mines da 1win.
 * Campo do montante, contador, Ligar e Parar.
 */
(function () {
  if (window !== window.top) return;
  if (globalThis.__minesPanelBooted) return;
  globalThis.__minesPanelBooted = true;

  const ROOT_ID = "ss-mines-panel-root";
  const STYLE_ID = "ss-mines-panel-style";

  function pageIsMines() {
    if (!/1wldzp\.life$/i.test(location.hostname) && !/\.1wldzp\.life$/i.test(location.hostname)) {
      return false;
    }
    const path = `${location.pathname}${location.hash}${location.search}`.toLowerCase();
    return /v_spribe:mines/.test(path) || /\/mines(?:\/|$|\?)/.test(path);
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
        width: min(320px, calc(100vw - 24px));
        pointer-events: auto;
        font: 12px/1.4 system-ui, -apple-system, sans-serif;
        color: #e2e8f0;
        background: #06120e;
        border: 1px solid #1e293b;
        border-radius: 12px;
        box-shadow: 0 16px 40px rgba(0,0,0,0.45);
        overflow: hidden;
      }
      #${ROOT_ID} .hd {
        padding: 8px 10px;
        background: #0b1a14;
        color: #a7f3d0;
        font-weight: 700;
        font-size: 12px;
      }
      #${ROOT_ID} .bd { padding: 10px; display: grid; gap: 8px; }
      #${ROOT_ID} label { display: grid; gap: 4px; font-size: 11px; color: #94a3b8; }
      #${ROOT_ID} input {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid #334155;
        background: #0b1220;
        color: #f8fafc;
        border-radius: 8px;
        padding: 8px 10px;
        font-size: 16px;
        font-weight: 700;
      }
      #${ROOT_ID} .row { display: flex; gap: 8px; }
      #${ROOT_ID} button {
        flex: 1;
        border: 0;
        border-radius: 8px;
        padding: 8px 10px;
        font-weight: 700;
        cursor: pointer;
      }
      #${ROOT_ID} .on { background: #15803d; color: #dcfce7; }
      #${ROOT_ID} .off { background: #7f1d1d; color: #fecaca; }
      #${ROOT_ID} .stat {
        display: flex;
        justify-content: space-between;
        background: #0b1220;
        border: 1px solid #1e293b;
        border-radius: 8px;
        padding: 8px 10px;
      }
      #${ROOT_ID} .stat strong { font-size: 18px; color: #f8fafc; }
      #${ROOT_ID} .status { font-size: 11px; color: #cbd5e1; }
      #${ROOT_ID} .error { font-size: 11px; color: #fca5a5; min-height: 1.2em; }
      #${ROOT_ID} .note { font-size: 10px; color: #64748b; line-height: 1.4; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function send(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (resp) => {
          resolve(resp ?? { ok: false, detail: chrome.runtime.lastError?.message });
        });
      } catch (err) {
        resolve({ ok: false, detail: err instanceof Error ? err.message : String(err) });
      }
    });
  }

  function render(root, state) {
    const amount = root.querySelector("[data-amount]");
    const counter = root.querySelector("[data-counter]");
    const status = root.querySelector("[data-status]");
    const error = root.querySelector("[data-error]");
    if (document.activeElement !== amount) {
      amount.value = state.amount ?? "";
    }
    counter.textContent = String(state.counter ?? 0);
    status.textContent = state.status || "parado";
    error.textContent = state.error || "";
  }

  async function refresh(root) {
    const state = await send({ kind: "mines-get-state" });
    if (state?.ok) render(root, state);
  }

  function mount() {
    if (!pageIsMines()) {
      document.getElementById(ROOT_ID)?.remove();
      return;
    }
    if (document.getElementById(ROOT_ID)) return;
    const mountEl = document.body || document.documentElement;
    if (!mountEl) return;
    ensureStyle();

    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.innerHTML = `
      <div class="hd">Mines 1win · entrada</div>
      <div class="bd">
        <label>Valor da aposta
          <input data-amount type="text" inputmode="decimal" placeholder="100.00" aria-label="Valor da aposta" />
        </label>
        <div class="stat"><span>Apostas</span><strong data-counter>0</strong></div>
        <div class="row">
          <button type="button" class="on" data-start>Ligar</button>
          <button type="button" class="off" data-stop>Parar</button>
        </div>
        <div class="status">Estado: <span data-status>parado</span></div>
        <div class="error" data-error></div>
        <div class="note">
          Depois de actualizar, clica em Jogar (não em Modo demo), preenche o valor da aposta e clica em APOSTA.
          Não clica nas casas nem em ALEATÓRIO.
          O Mines da Spribe só activa Levantar depois de abrir pelo menos uma casa.
          Sem abrir casas, Levantar fica em 0.00. No demo Spribe a ronda fechou sozinha após cerca de 35s.
          Se a ronda não terminar, o ciclo pára e este painel mostra o erro.
        </div>
      </div>
    `;
    mountEl.appendChild(root);

    const amount = root.querySelector("[data-amount]");
    amount.addEventListener("change", () => {
      void send({ kind: "mines-set-amount", amount: amount.value }).then(() => refresh(root));
    });
    amount.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        amount.blur();
      }
    });
    root.querySelector("[data-start]").addEventListener("click", () => {
      void send({ kind: "mines-set-amount", amount: amount.value })
        .then(() => send({ kind: "mines-start" }))
        .then(() => refresh(root));
    });
    root.querySelector("[data-stop]").addEventListener("click", () => {
      void send({ kind: "mines-stop" }).then(() => refresh(root));
    });

    void refresh(root);
    setInterval(() => {
      if (document.getElementById(ROOT_ID)) void refresh(root);
    }, 700);
  }

  function sync() {
    if (pageIsMines()) mount();
    else document.getElementById(ROOT_ID)?.remove();
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.kind === "mines-panel-ping") {
      sendResponse({ ok: true, mounted: Boolean(document.getElementById(ROOT_ID)) });
      return true;
    }
    return false;
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", sync, { once: true });
  } else {
    sync();
  }

  let lastHref = location.href;
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      sync();
      return;
    }
    if (pageIsMines() && !document.getElementById(ROOT_ID)) mount();
  }, 1000);
})();
