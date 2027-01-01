/**
 * Lê o ecrã 1win (Jogar) e o tabuleiro Mines no iframe Spribe.
 * Não clica. Expõe window.__minesScan para o background.
 */
(function () {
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
      .trim();
  }

  function boxOf(el) {
    const r = el.getBoundingClientRect();
    return {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      w: r.width,
      h: r.height,
    };
  }

  function targetOf(el, kind, text) {
    if (!el || !visible(el)) return null;
    return {
      kind,
      text: text ?? textOf(el),
      href: location.href,
      isTop: window === window.top,
      ...boxOf(el),
    };
  }

  function allClickable() {
    return [...document.querySelectorAll("button, a, [role='button'], div, span")].filter(visible);
  }

  function findExactButton(label) {
    const wanted = label.toLowerCase();
    const nodes = [...document.querySelectorAll("button, a, [role='button']")].filter(visible);
    const exact = nodes.find((el) => textOf(el).toLowerCase() === wanted);
    if (exact) return exact;
    return (
      allClickable().find((el) => {
        const t = textOf(el).toLowerCase();
        return t === wanted && el.children.length <= 3;
      }) || null
    );
  }

  function findJogar() {
    const body = textOf(document.body).toLowerCase();
    const jogar = findExactButton("jogar");
    if (!jogar) return null;
    const t = textOf(jogar).toLowerCase();
    if (t !== "jogar") return null;
    if (/demo/.test(t)) return null;
    const nearCurrency = /moeda de saldo do jogo/.test(body);
    return {
      ...targetOf(jogar, "jogar", "Jogar"),
      nearCurrency,
    };
  }

  function findModoDemo() {
    const el = findExactButton("modo demo");
    return el ? targetOf(el, "demo", "Modo demo") : null;
  }

  function findAmountField() {
    const input =
      document.querySelector(".bet-spinner .input") ||
      document.querySelector(".input.roboto-font-b") ||
      document.querySelector(".bet-input .input");
    if (!input || !visible(input)) return null;
    const wrap =
      input.closest(".bet-spinner") ||
      input.closest(".bet-input") ||
      input.closest(".input-wrapper") ||
      input;
    const label = textOf(wrap);
    return {
      ...targetOf(wrap, "amount", label),
      value: textOf(input),
    };
  }

  function findButtonByText(regex, kind) {
    const buttons = [...document.querySelectorAll("button")].filter(visible);
    const hit = buttons.find((btn) => regex.test(textOf(btn)));
    return hit ? targetOf(hit, kind, textOf(hit)) : null;
  }

  function findNumpad() {
    const root = document.querySelector("app-numpad");
    if (!root || !visible(root)) return null;
    const buttons = [...root.querySelectorAll("button")].filter(visible);
    if (buttons.length < 10) return null;
    const digits = {};
    let back = null;
    let done = null;
    for (const btn of buttons) {
      const t = textOf(btn);
      const target = targetOf(btn, "numpad", t);
      if (/^[0-9.]$/.test(t)) digits[t] = target;
      else if (btn.classList.contains("btn-done")) done = { ...target, kind: "numpad-done" };
      else if (!t) back = { ...target, kind: "numpad-back" };
    }
    if (!digits["0"] || !digits["1"] || !done) return null;
    return { digits, back, done, href: location.href };
  }

  function scan() {
    const body = textOf(document.body);
    const jogar = findJogar();
    const modoDemo = findModoDemo();
    const amountField = findAmountField();
    const apostaBtn = findButtonByText(/^aposta$/i, "aposta");
    const cashoutBtn = findButtonByText(/^(levantar|cash\s*out)/i, "cashout");
    const randomBtn = findButtonByText(/^aleat[oó]rio$/i, "random");
    const numpad = findNumpad();
    const boardReady = Boolean(amountField && (apostaBtn || cashoutBtn));
    const betAccepted = Boolean(cashoutBtn) && !apostaBtn;
    const roundIdle = Boolean(apostaBtn) && !cashoutBtn;
    const currencyScreen = /moeda de saldo do jogo/i.test(body);

    return {
      href: location.href,
      host: location.hostname,
      isTop: window === window.top,
      bodyPreview: body.slice(0, 240),
      currencyScreen,
      jogar,
      modoDemo,
      amountField,
      amountValue: amountField?.value ?? null,
      apostaBtn,
      cashoutBtn,
      randomPresent: Boolean(randomBtn),
      numpad,
      boardReady,
      betAccepted,
      roundIdle,
    };
  }

  window.__minesScan = scan;
})();
