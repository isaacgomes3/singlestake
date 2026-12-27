/**
 * Cliques no Aviator (Spribe): stake, auto cash-out e botão Bet.
 * Expõe a mesma API `__gogExecuteExteriorBet` das extensões de roleta.
 */
(function () {
  const BANNER_ID = "gog-aviator-banner";

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function visible(el) {
    if (!el || !(el instanceof Element)) return false;
    const st = window.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }

  function textOf(el) {
    return String(el?.innerText || el?.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function clearVisualArtifacts() {
    document.getElementById(BANNER_ID)?.remove();
    document.querySelectorAll("[data-gog-aviator-flash]").forEach((el) => {
      el.style.outline = "";
      el.removeAttribute("data-gog-aviator-flash");
    });
  }

  function showBanner(title, detail, dryRun) {
    clearVisualArtifacts();
    const box = document.createElement("div");
    box.id = BANNER_ID;
    box.style.cssText =
      "position:fixed;z-index:2147483646;right:12px;bottom:12px;max-width:280px;" +
      "padding:10px 12px;border-radius:10px;font:12px/1.4 system-ui,sans-serif;" +
      "background:#06120e;color:#e2e8f0;border:1px solid #334155;box-shadow:0 8px 24px rgba(0,0,0,.35)";
    box.innerHTML = `<strong>${title}</strong><div style="margin-top:4px;color:#94a3b8">${detail}${
      dryRun ? " · DEMO" : " · REAL"
    }</div>`;
    document.documentElement.appendChild(box);
    setTimeout(() => box.remove(), 2500);
  }

  function flash(el) {
    if (!el) return;
    el.setAttribute("data-gog-aviator-flash", "1");
    el.style.outline = "3px solid #38bdf8";
    el.style.outlineOffset = "2px";
  }

  function firstBetControl() {
    const controls = [...document.querySelectorAll("app-bet-control, .bet-control, .controls")];
    return controls.find(visible) || document.body;
  }

  function findBetButton(root) {
    const buttons = [...root.querySelectorAll("button")].filter(visible);
    const scored = buttons
      .map((btn) => {
        const t = textOf(btn);
        let score = 0;
        if (/\bbet\b|aposta|apostar/.test(t)) score += 50;
        if (btn.classList.contains("btn-success") || /success/.test(btn.className)) score += 20;
        if (/cash\s*out|retirar|levantar/.test(t)) score -= 80;
        if (/cancel/.test(t)) score -= 40;
        return { btn, score, t };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    return scored[0]?.btn ?? null;
  }

  function findStakeInput(root) {
    const inputs = [...root.querySelectorAll("input")].filter(visible);
    return (
      inputs.find((el) => el.classList.contains("roboto-font-b")) ||
      inputs.find((el) => /stake|amount|aposta|valor/i.test(`${el.name} ${el.placeholder} ${el.className}`)) ||
      inputs.find((el) => el.type === "text" || el.type === "number" || el.inputMode === "decimal") ||
      null
    );
  }

  function findAutoCashoutToggle(root) {
    const nodes = [...root.querySelectorAll("label, button, span, div")].filter(visible);
    return (
      nodes.find((el) => /auto\s*cash\s*out|auto\s*retirada|saque\s*autom/i.test(textOf(el))) || null
    );
  }

  function findAutoCashoutInput(root) {
    const inputs = [...root.querySelectorAll("input")].filter(visible);
    const stake = findStakeInput(root);
    return inputs.find((el) => el !== stake) || null;
  }

  function setNativeValue(input, value) {
    const proto = input instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    desc?.set?.call(input, String(value));
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function isAviatorFrame() {
    const href = location.href.toLowerCase();
    if (/spribe|aviator/.test(href)) return true;
    return !!document.querySelector("app-bet-control, .payouts-block, app-game, .bet-control");
  }

  async function execute(betKey, label, dryRun) {
    if (!isAviatorFrame()) {
      return {
        ok: false,
        skipped: true,
        betKey,
        detail: "Frame sem Aviator",
        href: location.href,
        isTop: window === window.top,
        dryRun,
      };
    }

    const key = String(betKey || "");
    if (key && key !== "aviator-bet" && key !== "factor-1") {
      return {
        ok: true,
        skipped: true,
        betKey,
        detail: `Aviator ignora chave ${key}`,
        href: location.href,
        isTop: window === window.top,
        dryRun,
      };
    }

    const pending = window.__gogAviatorBet || {};
    const stake = Number(pending.stake);
    const cashout = Number(pending.cashout);
    const root = firstBetControl();
    const betBtn = findBetButton(root);
    if (!betBtn) {
      return {
        ok: false,
        betKey,
        detail: "Botão Bet do Aviator não encontrado — abra o jogo e aguarde a ronda",
        href: location.href,
        isTop: window === window.top,
        dryRun,
      };
    }

    flash(betBtn);
    const stakeInput = findStakeInput(root);
    if (stakeInput && Number.isFinite(stake) && stake > 0) {
      flash(stakeInput);
      if (!dryRun) setNativeValue(stakeInput, stake.toFixed(2));
    }

    if (Number.isFinite(cashout) && cashout >= 1.01) {
      const toggle = findAutoCashoutToggle(root);
      if (toggle && !dryRun) toggle.click();
      await sleep(80);
      const cashInput = findAutoCashoutInput(root);
      if (cashInput && !dryRun) setNativeValue(cashInput, cashout.toFixed(2));
    }

    const detail = `Aviator · stake ${Number.isFinite(stake) ? stake.toFixed(2) : "?"} · cash-out ${
      Number.isFinite(cashout) ? cashout.toFixed(2) : "2.00"
    }x · ${label || "Bet"}`;
    showBanner(dryRun ? "DEMO · Bet" : "REAL · Bet", detail, dryRun);
    if (!dryRun) betBtn.click();

    return {
      ok: true,
      betKey: "aviator-bet",
      method: "aviator-dom",
      detail,
      href: location.href,
      score: 100,
      isTop: window === window.top,
      dryRun,
    };
  }

  window.__gogExecuteExteriorBet = execute;
  window.__gogExecutePragmaticFactorClick = execute;
  window.__gogClearVisualArtifacts = clearVisualArtifacts;
  window.__gogScanExteriorBets = function () {
    const root = firstBetControl();
    const betBtn = findBetButton(root);
    return {
      frame: location.href,
      isTop: window === window.top,
      aviator: isAviatorFrame(),
      report: {
        "aviator-bet": betBtn
          ? { ok: true, score: 100, via: "aviator-bet", method: "aviator-dom" }
          : { ok: false, detail: "Bet não encontrado" },
      },
    };
  };
  window.__gogScanPragmaticExteriorBets = window.__gogScanExteriorBets;
})();
