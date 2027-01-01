/**
 * Lê o ecrã 1win (Jogar) e o tabuleiro Mines.
 * Procura pelo texto visível, não só pelas classes do demo.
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
      tag: el.tagName,
      ...boxOf(el),
    };
  }

  function collectElements(root, acc) {
    if (!root) return acc;
    const nodes = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const el of nodes) {
      acc.push(el);
      if (el.shadowRoot) collectElements(el.shadowRoot, acc);
    }
    return acc;
  }

  function allElements() {
    return collectElements(document, []);
  }

  function clickableScore(el) {
    const tag = el.tagName;
    if (tag === "BUTTON" || tag === "A") return 3;
    if (el.getAttribute("role") === "button") return 3;
    const st = window.getComputedStyle(el);
    if (st.cursor === "pointer") return 2;
    return 1;
  }

  function findByExactText(regex) {
    const hits = [];
    for (const el of allElements()) {
      if (!visible(el)) continue;
      const t = textOf(el);
      if (!t || t.length > 40) continue;
      if (!regex.test(t)) continue;
      hits.push(el);
    }
    hits.sort((a, b) => {
      const score = clickableScore(b) - clickableScore(a);
      if (score) return score;
      const areaA = a.getBoundingClientRect();
      const areaB = b.getBoundingClientRect();
      return areaA.width * areaA.height - areaB.width * areaB.height;
    });
    const best = hits[0] || null;
    if (!best) return null;
    let cur = best;
    for (let i = 0; i < 4; i++) {
      const parent = cur.parentElement;
      if (!parent || !visible(parent)) break;
      if (textOf(parent) !== textOf(best)) break;
      if (clickableScore(parent) >= clickableScore(cur)) cur = parent;
      else break;
    }
    return cur;
  }

  function findJogar() {
    const body = textOf(document.body).toLowerCase();
    const jogar = findByExactText(/^jogar$/i);
    if (!jogar) return null;
    const t = textOf(jogar);
    if (/demo/i.test(t)) return null;
    return {
      ...targetOf(jogar, "jogar", "Jogar"),
      nearCurrency: /moeda de saldo do jogo/.test(body),
    };
  }

  function findModoDemo() {
    const el = findByExactText(/^modo demo$/i);
    return el ? targetOf(el, "demo", "Modo demo") : null;
  }

  function parseAmountValue(raw) {
    const text = String(raw || "")
      .replace(/\s+/g, "")
      .replace(",", ".");
    const match = text.match(/(\d+(?:\.\d{1,2})?)/);
    return match ? match[1] : null;
  }

  function findAmountField() {
    const classInput =
      document.querySelector(".bet-spinner .input") ||
      document.querySelector(".input.roboto-font-b") ||
      document.querySelector(".bet-input .input");
    if (classInput && visible(classInput)) {
      const wrap =
        classInput.closest(".bet-spinner") ||
        classInput.closest(".bet-input") ||
        classInput.closest(".input-wrapper") ||
        classInput;
      return {
        ...targetOf(classInput, "amount", textOf(wrap)),
        value: parseAmountValue(textOf(classInput)) || textOf(classInput),
        inputKind: classInput instanceof HTMLInputElement ? "input" : "demo",
      };
    }

    const inputs = [...document.querySelectorAll("input")].filter(visible);
    const labeledInput = inputs.find((el) => {
      const blob = `${el.name} ${el.placeholder} ${el.getAttribute("aria-label") || ""} ${el.className}`.toLowerCase();
      return /aposta|bet|amount|valor|stake/.test(blob);
    });
    if (labeledInput) {
      return {
        ...targetOf(labeledInput, "amount", labeledInput.value || textOf(labeledInput)),
        value: labeledInput.value,
        inputKind: "input",
      };
    }

    const labelEl = allElements().find((el) => {
      if (!visible(el)) return false;
      const t = textOf(el);
      return t.length <= 32 && /^(aposta(\s+usd)?|bet(\s+usd)?|valor da aposta)$/i.test(t);
    });
    if (labelEl) {
      const wrap =
        labelEl.closest("[class*='bet']") ||
        labelEl.closest("[class*='input']") ||
        labelEl.parentElement ||
        labelEl;
      const nestedInput = wrap.querySelector?.("input");
      const value =
        (nestedInput && nestedInput.value) ||
        parseAmountValue(textOf(wrap)) ||
        parseAmountValue(textOf(labelEl.parentElement || wrap));
      const clickEl = nestedInput && visible(nestedInput) ? nestedInput : wrap;
      return {
        ...targetOf(clickEl, "amount", textOf(wrap) || textOf(labelEl)),
        value,
        inputKind: nestedInput ? "input" : "text",
      };
    }

    return null;
  }

  function findActionByText(regex, kind) {
    const el = findByExactText(regex);
    return el ? targetOf(el, kind, textOf(el)) : null;
  }

  function findNumpad() {
    const root =
      document.querySelector("app-numpad") ||
      allElements().find((el) => /numpad/i.test(String(el.className || "")));
    const scope = root && visible(root) ? root : document;
    const buttons = [...scope.querySelectorAll("button, [role='button'], div, span")].filter(visible);
    const digits = {};
    let back = null;
    let done = null;
    for (const btn of buttons) {
      const t = textOf(btn);
      if (/^[0-9.]$/.test(t) && !digits[t]) digits[t] = targetOf(btn, "numpad", t);
      if (btn.classList?.contains("btn-done") || t === "✓" || /^ok$/i.test(t)) {
        done = { ...targetOf(btn, "numpad-done", t), kind: "numpad-done" };
      }
    }
    if (!digits["0"] || !digits["1"]) return null;
    const backBtn = buttons.find((btn) => {
      const t = textOf(btn);
      return (!t || /⌫|back|apagar/i.test(t)) && btn.getBoundingClientRect().width > 8;
    });
    if (backBtn) back = { ...targetOf(backBtn, "numpad-back", textOf(backBtn)), kind: "numpad-back" };
    if (!done) {
      const doneBtn = buttons.find((btn) => btn.classList?.contains("btn-done"));
      if (doneBtn) done = { ...targetOf(doneBtn, "numpad-done", ""), kind: "numpad-done" };
    }
    if (!done) return null;
    return { digits, back, done, href: location.href };
  }

  function scan() {
    const body = textOf(document.body);
    const jogar = findJogar();
    const modoDemo = findModoDemo();
    const amountField = findAmountField();
    const apostaBtn = findActionByText(/^aposta$/i, "aposta");
    const cashoutBtn =
      findActionByText(/^levantar\b/i, "cashout") || findActionByText(/^cash\s*out\b/i, "cashout");
    const randomBtn = findActionByText(/^aleat[oó]rio$/i, "random");
    const numpad = findNumpad();
    const boardReady = Boolean(amountField && (apostaBtn || cashoutBtn));
    const betAccepted = Boolean(cashoutBtn) && !apostaBtn;
    const roundIdle = Boolean(apostaBtn) && !cashoutBtn;
    const currencyScreen = /moeda de saldo do jogo/i.test(body);
    const iframes = [...document.querySelectorAll("iframe")].map((frame) => ({
      src: frame.src || frame.getAttribute("src") || "",
      w: Math.round(frame.getBoundingClientRect().width),
      h: Math.round(frame.getBoundingClientRect().height),
    }));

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
      iframes,
    };
  }

  function findAmountElement() {
    return (
      document.querySelector(".bet-spinner .input") ||
      document.querySelector(".input.roboto-font-b") ||
      document.querySelector(".bet-input .input") ||
      [...document.querySelectorAll("input")].find((el) => {
        if (!visible(el)) return false;
        const blob = `${el.name} ${el.placeholder} ${el.getAttribute("aria-label") || ""} ${el.className}`.toLowerCase();
        return /aposta|bet|amount|valor|stake/.test(blob);
      }) ||
      null
    );
  }

  function focusAmount() {
    const el = findAmountElement();
    if (!el) return { ok: false };
    try {
      el.focus?.();
      if (el instanceof HTMLInputElement) {
        el.select?.();
      }
    } catch {
      /* ignore */
    }
    const snap = scan();
    return { ok: true, value: snap.amountValue, inputKind: snap.amountField?.inputKind || null };
  }

  function writeAmount(raw) {
    const formatted = String(raw || "").trim();
    const el = findAmountElement();
    if (!el) return { ok: false, detail: "campo em falta" };
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, "value");
      desc?.set?.call(el, formatted);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return { ok: true, value: el.value, method: "input" };
    }
    if (el.isContentEditable) {
      el.textContent = formatted;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return { ok: true, value: textOf(el), method: "editable" };
    }
    return { ok: false, detail: "campo não editável por script", value: scan().amountValue };
  }

  window.__minesScan = scan;
  window.__minesFocusAmount = focusAmount;
  window.__minesWriteAmount = writeAmount;
})();
