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

  function isAmountText(raw) {
    const text = String(raw || "")
      .replace(/\s+/g, "")
      .replace(",", ".");
    return /^\d+(?:\.\d{1,2})?$/.test(text);
  }

  function amountLabelEl() {
    const presets = findStakePresets();
    return (
      allElements().find((el) => {
        if (!visible(el)) return false;
        if (presets?.root && presets.root.contains(el)) return false;
        const t = textOf(el);
        return t.length <= 32 && /^(aposta(\s+usd)?|bet(\s+usd)?|valor da aposta)$/i.test(t);
      }) || null
    );
  }

  function smallestAmountNode(root) {
    const scope = root && root.querySelectorAll ? [root, ...root.querySelectorAll("*")] : allElements();
    const hits = [];
    for (const el of scope) {
      if (!visible(el)) continue;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        if (isAmountText(el.value) || /aposta|bet|amount|valor|stake/i.test(`${el.name} ${el.className}`)) {
          hits.push(el);
        }
        continue;
      }
      if (isKeypadKeyElement(el)) continue;
      const own = textOf(el);
      if (!isAmountText(own)) continue;
      const childHasSame = [...el.children].some((child) => visible(child) && textOf(child) === own);
      if (childHasSame) continue;
      hits.push(el);
    }
    hits.sort((a, b) => {
      const areaA = a.getBoundingClientRect();
      const areaB = b.getBoundingClientRect();
      return areaA.width * areaA.height - areaB.width * areaB.height;
    });
    return hits[0] || null;
  }

  function amountKey(raw) {
    const text = String(raw || "")
      .replace(/\s+/g, "")
      .replace(",", ".");
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
    const value = Number(text);
    if (!Number.isFinite(value) || value <= 0) return null;
    return value.toFixed(2);
  }

  function keypadKeyText(raw) {
    const text = String(raw || "").replace(/\s+/g, "");
    if (/^[0-9]$/.test(text) || text === "." || text === ",") return text;
    return null;
  }

  function isKeypadKeyElement(el) {
    if (!el || !visible(el)) return false;
    const key = keypadKeyText(el instanceof HTMLInputElement ? el.value : textOf(el));
    if (!key) return false;
    const childSame = [...el.children].some((child) => visible(child) && keypadKeyText(textOf(child)) === key);
    return !childSame;
  }

  function leafAmountNodes() {
    const hits = [];
    for (const el of allElements()) {
      if (!visible(el)) continue;
      if (isKeypadKeyElement(el)) continue;
      const raw = el instanceof HTMLInputElement ? el.value : textOf(el);
      if (!/[.,]/.test(String(raw || ""))) continue;
      const key = amountKey(raw);
      if (!key) continue;
      const childSame = [...el.children].some((child) => {
        if (!visible(child)) return false;
        const childKey = amountKey(child instanceof HTMLInputElement ? child.value : textOf(child));
        return childKey === key;
      });
      if (childSame) continue;
      hits.push({ el, key });
    }
    return hits;
  }

  function findStakePresets() {
    const leaves = leafAmountNodes();
    if (leaves.length < 5) return null;
    let best = null;
    for (const hit of leaves) {
      let node = hit.el.parentElement;
      for (let depth = 0; depth < 8 && node; depth++) {
        const inside = leaves.filter((item) => node.contains(item.el));
        const distinct = new Set(inside.map((item) => item.key));
        const heading = [...node.querySelectorAll("*")].some((el) => {
          if (!visible(el)) return false;
          const t = textOf(el);
          return t.length <= 24 && /^(aposta(\s+usd)?|bet(\s+usd)?)$/i.test(t);
        });
        if (distinct.size >= 5 && heading) {
          const box = node.getBoundingClientRect();
          const area = box.width * box.height;
          if (area > 0 && (!best || area < best.area)) best = { node, inside, area };
          break;
        }
        node = node.parentElement;
      }
    }
    if (!best) return null;
    const options = {};
    for (const hit of best.inside) {
      if (!options[hit.key]) options[hit.key] = targetOf(hit.el, "stake-preset", hit.key);
    }
    const values = Object.keys(options).sort((a, b) => Number(a) - Number(b));
    if (values.length < 5) return null;
    return {
      title: "Aposta USD",
      values,
      options,
      href: location.href,
      isTop: window === window.top,
      root: best.node,
    };
  }

  function findAmountElement() {
    const presets = findStakePresets();
    const classInput =
      document.querySelector(".bet-spinner .input") ||
      document.querySelector(".input.roboto-font-b") ||
      document.querySelector(".bet-input .input") ||
      document.querySelector(".bet-spinner input") ||
      document.querySelector("[class*='bet'] .input");
    if (classInput && visible(classInput) && !(presets?.root && presets.root.contains(classInput))) {
      return classInput;
    }

    const inputs = [...document.querySelectorAll("input, textarea")].filter(visible);
    const labeledInput = inputs.find((el) => {
      const blob = `${el.name} ${el.placeholder} ${el.getAttribute("aria-label") || ""} ${el.className}`.toLowerCase();
      return /aposta|bet|amount|valor|stake/.test(blob);
    });
    if (labeledInput) return labeledInput;

    const labelEl = amountLabelEl();
    if (labelEl) {
      const wrap =
        labelEl.closest(".bet-spinner") ||
        labelEl.closest(".bet-input") ||
        labelEl.closest("[class*='bet']") ||
        labelEl.closest("[class*='input']") ||
        labelEl.parentElement ||
        labelEl;
      const nested = smallestAmountNode(wrap) || smallestAmountNode(labelEl.parentElement);
      if (nested && !(presets?.root && presets.root.contains(nested))) return nested;
    }

    const aposta = findByExactText(/^aposta$/i);
    if (aposta) {
      const near = smallestAmountNode(aposta.parentElement) || smallestAmountNode(aposta.closest("[class*='bet']"));
      if (near && !(presets?.root && presets.root.contains(near))) return near;
    }

    const fieldLabel = amountLabelEl();
    if (fieldLabel) {
      const fieldGuess = leafAmountNodes()
        .filter((hit) => !(presets?.root && presets.root.contains(hit.el)))
        .sort((a, b) => {
          const labelBox = fieldLabel.getBoundingClientRect();
          const da = Math.hypot(a.el.getBoundingClientRect().left - labelBox.left, a.el.getBoundingClientRect().top - labelBox.top);
          const db = Math.hypot(b.el.getBoundingClientRect().left - labelBox.left, b.el.getBoundingClientRect().top - labelBox.top);
          return da - db;
        })[0];
      if (fieldGuess) return fieldGuess.el;
    }

    return null;
  }

  function findAmountField() {
    const valueEl = findAmountElement();
    if (!valueEl || !visible(valueEl)) return null;
    const wrap =
      valueEl.closest?.(".bet-spinner") ||
      valueEl.closest?.(".bet-input") ||
      valueEl.closest?.("[class*='bet']") ||
      valueEl.parentElement ||
      valueEl;
    const value =
      (valueEl instanceof HTMLInputElement || valueEl instanceof HTMLTextAreaElement
        ? valueEl.value
        : parseAmountValue(textOf(valueEl))) || parseAmountValue(textOf(wrap));
    const target = targetOf(valueEl, "amount", textOf(valueEl) || textOf(wrap));
    if (!target) return null;
    return {
      ...target,
      value,
      inputKind:
        valueEl instanceof HTMLInputElement || valueEl instanceof HTMLTextAreaElement
          ? "input"
          : valueEl.isContentEditable
            ? "editable"
            : "div",
      label: amountLabelEl() ? textOf(amountLabelEl()) : "",
    };
  }

  function findActionByText(regex, kind) {
    const el = findByExactText(regex);
    return el ? targetOf(el, kind, textOf(el)) : null;
  }

  function findNumpad() {
    const digits = {};
    for (const el of allElements()) {
      if (!isKeypadKeyElement(el)) continue;
      const key = keypadKeyText(textOf(el));
      if (!key || digits[key]) continue;
      digits[key] = targetOf(el, "numpad", key);
    }
    if (!digits["."] && digits[","]) digits["."] = digits[","];
    const digitCount = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].filter((key) => digits[key]).length;
    if (digitCount < 8) return null;

    let back = null;
    let done = null;
    for (const el of allElements()) {
      if (!visible(el)) continue;
      const t = textOf(el);
      const label = `${t} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`;
      if (!back && (/^(⌫|←|×|x)$/i.test(t) || /backspace|apagar|limpar|delete/i.test(label))) {
        back = { ...targetOf(el, "numpad-back", t || "apagar"), kind: "numpad-back" };
      }
      if (!done && (el.classList?.contains("btn-done") || t === "✓" || /^(ok|confirmar|done)$/i.test(t))) {
        done = { ...targetOf(el, "numpad-done", t), kind: "numpad-done" };
      }
    }
    return {
      digits,
      back,
      done,
      href: location.href,
      isTop: window === window.top,
      keys: Object.keys(digits).sort(),
    };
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
    const stakePresets = findStakePresets();
    if (stakePresets) delete stakePresets.root;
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
      stakePresets,
      boardReady,
      betAccepted,
      roundIdle,
      iframes,
    };
  }

  function focusAmount() {
    const el = findAmountElement();
    if (!el) return { ok: false, detail: "campo em falta" };
    try {
      el.focus?.();
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        el.select?.();
      } else {
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    } catch {
      /* ignore */
    }
    const snap = scan();
    return {
      ok: true,
      value: snap.amountValue,
      inputKind: snap.amountField?.inputKind || null,
      tag: el.tagName,
    };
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
      el.dispatchEvent(new Event("blur", { bubbles: true }));
      return { ok: true, value: el.value, method: "input", tag: el.tagName };
    }
    el.textContent = formatted;
    el.dispatchEvent(new InputEvent("input", { bubbles: true, data: formatted, inputType: "insertText" }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
    const wrap = el.closest?.(".bet-spinner") || el.parentElement;
    wrap?.dispatchEvent?.(new Event("input", { bubbles: true }));
    wrap?.dispatchEvent?.(new Event("change", { bubbles: true }));
    return { ok: true, value: textOf(el), method: el.isContentEditable ? "editable" : "div", tag: el.tagName };
  }

  function hitTest(x, y) {
    const el = document.elementFromPoint(Number(x), Number(y));
    if (!el) return { ok: false, detail: "nada nesse ponto" };
    return {
      ok: true,
      tag: el.tagName,
      text: textOf(el).slice(0, 40),
      className: String(el.className || "").slice(0, 80),
    };
  }

  window.__minesScan = scan;
  window.__minesFocusAmount = focusAmount;
  window.__minesWriteAmount = writeAmount;
  window.__minesHitTest = hitTest;
})();
