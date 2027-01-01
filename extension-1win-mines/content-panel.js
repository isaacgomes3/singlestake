/**
 * Painel fixo na página Mines da 1win.
 * Valor da aposta, montante a ser apostado, já apostado, falta, Ligar e Parar.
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

  function moneyText(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return n.toFixed(2);
  }

  function render(root, state) {
    const amount = root.querySelector("[data-amount]");
    const budget = root.querySelector("[data-budget]");
    const counter = root.querySelector("[data-counter]");
    const spent = root.querySelector("[data-spent]");
    const remaining = root.querySelector("[data-remaining]");
    const status = root.querySelector("[data-status]");
    const error = root.querySelector("[data-error]");
    if (document.activeElement !== amount) {
      amount.value = state.amount ?? "";
    }
    if (document.activeElement !== budget) {
      budget.value = state.budget ?? "";
    }
    counter.textContent = String(state.counter ?? 0);
    spent.textContent = moneyText(state.spent ?? 0);
    remaining.textContent = state.remaining == null ? "—" : moneyText(state.remaining);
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
        <label>Montante a ser apostado
          <input data-budget type="text" inputmode="decimal" placeholder="500.00" aria-label="Montante a ser apostado" />
        </label>
        <div class="stat"><span>Já apostado</span><strong data-spent>0.00</strong></div>
        <div class="stat"><span>Falta</span><strong data-remaining>—</strong></div>
        <div class="stat"><span>Apostas</span><strong data-counter>0</strong></div>
        <div class="row">
          <button type="button" class="on" data-start>Ligar</button>
          <button type="button" class="off" data-stop>Parar</button>
        </div>
        <div class="status">Estado: <span data-status>parado</span></div>
        <div class="error" data-error></div>
        <div class="note">
          Valor da aposta é o valor de cada ronda. A extensão abre a lista de Aposta USD e clica nesse valor.
          Montante a ser apostado é o total. A extensão soma cada clique em APOSTA feito com o valor certo
          e pára quando essa soma chega ao montante. Não começa outra ronda se a próxima aposta passar do que falta.
          Depois de APOSTA espera 2 segundos, actualiza e repete. Não espera o fim da ronda.
          Depois de actualizar, clica em Jogar (não em Modo demo). Não clica nas casas nem em ALEATÓRIO.
        </div>
      </div>
    `;
    mountEl.appendChild(root);

    const amount = root.querySelector("[data-amount]");
    const budget = root.querySelector("[data-budget]");
    const saveFields = () =>
      send({ kind: "mines-set-amount", amount: amount.value }).then(() =>
        send({ kind: "mines-set-budget", budget: budget.value }),
      );
    amount.addEventListener("change", () => {
      void saveFields().then(() => refresh(root));
    });
    budget.addEventListener("change", () => {
      void saveFields().then(() => refresh(root));
    });
    for (const field of [amount, budget]) {
      field.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          field.blur();
        }
      });
    }
    root.querySelector("[data-start]").addEventListener("click", () => {
      void saveFields()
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
