/**
 * Máquina de estados do ciclo Mines 1win.
 * Sem DOM e sem Chrome — o runner injecta scan/click/fill/reload.
 */
(function (root) {
  const STATUS = {
    idle: "parado",
    waiting_launch: "a aguardar Jogar",
    clicking_jogar: "a clicar Jogar",
    waiting_board: "a aguardar tabuleiro",
    filling: "a preencher",
    betting: "a apostar",
    waiting_cashout: "a aguardar saque",
    refreshing: "a actualizar",
    error: "erro",
  };

  const FORBIDDEN_CLICKS = ["tile", "random", "aleatorio", "demo", "modo-demo", "grid"];

  function parseAmount(raw) {
    if (raw == null) return null;
    const text = String(raw).trim().replace(/\s+/g, " ").replace(",", ".");
    if (!text || /^-/.test(text)) return null;
    const match = text.match(/(\d+(?:\.\d+)?)/);
    if (!match) return null;
    const value = Number(match[1]);
    if (!Number.isFinite(value) || value <= 0) return null;
    return Math.round(value * 100) / 100;
  }

  function formatAmount(value) {
    const n = parseAmount(value);
    if (n == null) return null;
    return n.toFixed(2);
  }

  function amountsEqual(a, b) {
    const left = parseAmount(a);
    const right = parseAmount(b);
    return left != null && right != null && left === right;
  }

  function isForbiddenClick(kind) {
    const key = String(kind || "").toLowerCase();
    return FORBIDDEN_CLICKS.includes(key);
  }

  function sleepDefault(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function formatScanDiagnostic(snap) {
    const jogar = snap?.jogar ? "sim" : "não";
    const campo = snap?.amountField ? "sim" : "não";
    const aposta = snap?.apostaBtn ? "sim" : "não";
    const levantar = snap?.cashoutBtn ? "sim" : "não";
    const frames = Array.isArray(snap?.frames) && snap.frames.length
      ? snap.frames.slice(0, 8).join(" | ")
      : "nenhum";
    return `Visto: Jogar=${jogar}; campo=${campo}; APOSTA=${aposta}; LEVANTAR=${levantar}; frames=${frames}`;
  }

  async function waitUntil(io, predicate, timeoutMs, intervalMs) {
    const start = io.now();
    while (io.now() - start < timeoutMs) {
      if (!(await io.isEnabled())) return { ok: false, stopped: true };
      const snap = await io.scan();
      const hit = predicate(snap);
      if (hit) return { ok: true, snap, hit };
      await io.sleep(intervalMs);
    }
    return { ok: false, timeout: true, snap: await io.scan() };
  }

  /**
   * Uma ronda: Jogar (se preciso) → preencher → APOSTA → esperar fim → refresh.
   * Não incrementa o contador se a aposta não for aceite.
   */
  async function runMinesRound(io) {
    const amount = parseAmount(await io.getAmount());
    if (amount == null) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: "Defina o valor da aposta antes de apostar.",
      });
      return { ok: false, reason: "invalid-amount", counted: false };
    }

    if (!(await io.isEnabled())) {
      return { ok: false, reason: "stopped", counted: false };
    }

    await io.setUi({ phase: "waiting_launch", status: STATUS.waiting_launch, error: "" });

    const launch = await waitUntil(
      io,
      (snap) => {
        if (snap?.jogar) return "jogar";
        if (snap?.boardReady) return "board";
        return null;
      },
      io.timeouts.launch,
      io.timeouts.poll,
    );

    if (launch.stopped) return { ok: false, reason: "stopped", counted: false };
    if (!launch.ok) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: `Ecrã Jogar e tabuleiro do Mines não apareceram. Nada foi clicado. ${formatScanDiagnostic(launch.snap)}`,
      });
      return { ok: false, reason: "launch-missing", counted: false };
    }

    if (launch.hit === "jogar") {
      if (!(await io.isEnabled())) return { ok: false, reason: "stopped", counted: false };
      await io.setUi({ phase: "clicking_jogar", status: STATUS.clicking_jogar, error: "" });
      const jogar = launch.snap.jogar;
      if (!jogar || isForbiddenClick(jogar.kind) || /demo/i.test(jogar.text || "")) {
        await io.setUi({
          phase: "error",
          status: STATUS.error,
          error: "Botão Jogar inválido. Modo demo não é clicado.",
        });
        return { ok: false, reason: "jogar-invalid", counted: false };
      }
      const clicked = await io.click({ ...jogar, kind: "jogar" });
      if (!clicked?.ok) {
        await io.setUi({
          phase: "error",
          status: STATUS.error,
          error: clicked?.detail || "Falha ao clicar em Jogar.",
        });
        return { ok: false, reason: "jogar-click-failed", counted: false };
      }

      await io.setUi({ phase: "waiting_board", status: STATUS.waiting_board, error: "" });
      const boardWait = await waitUntil(
        io,
        (snap) => (snap?.boardReady ? "board" : null),
        io.timeouts.board,
        io.timeouts.poll,
      );
      if (boardWait.stopped) return { ok: false, reason: "stopped", counted: false };
      if (!boardWait.ok) {
        await io.setUi({
          phase: "error",
          status: STATUS.error,
          error: `Tabuleiro do Mines não carregou depois de Jogar. Campo da aposta ou APOSTA em falta. ${formatScanDiagnostic(boardWait.snap)}`,
        });
        return { ok: false, reason: "board-missing", counted: false };
      }
    }

    if (!(await io.isEnabled())) return { ok: false, reason: "stopped", counted: false };

    let snap = await io.scan();
    if (!snap?.amountField) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: `Campo da aposta não encontrado. Nada foi clicado. ${formatScanDiagnostic(snap)}`,
      });
      return { ok: false, reason: "amount-missing", counted: false };
    }
    if (!snap?.apostaBtn) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: `Botão APOSTA não encontrado. Nada foi clicado. ${formatScanDiagnostic(snap)}`,
      });
      return { ok: false, reason: "aposta-missing", counted: false };
    }

    await io.setUi({ phase: "filling", status: STATUS.filling, error: "" });
    const filled = await io.fillAmount(amount, snap);
    if (!filled?.ok) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: filled?.detail || "Não foi possível preencher o valor da aposta.",
      });
      return { ok: false, reason: "fill-failed", counted: false };
    }

    if (!(await io.isEnabled())) return { ok: false, reason: "stopped", counted: false };

    snap = await io.scan();
    if (!snap?.apostaBtn) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: "Botão APOSTA desapareceu antes do clique. Nada foi apostado.",
      });
      return { ok: false, reason: "aposta-missing", counted: false };
    }
    if (!amountsEqual(snap.amountValue, amount)) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: `Valor no jogo (${snap.amountValue ?? "?"}) diferente do definido (${formatAmount(amount)}). APOSTA não foi clicada.`,
      });
      return { ok: false, reason: "amount-mismatch", counted: false };
    }

    await io.setUi({ phase: "betting", status: STATUS.betting, error: "" });
    const betClick = await io.click({ ...snap.apostaBtn, kind: "aposta" });
    if (!betClick?.ok) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: betClick?.detail || "Falha ao clicar em APOSTA.",
      });
      return { ok: false, reason: "aposta-click-failed", counted: false };
    }

    const accepted = await waitUntil(
      io,
      (s) => (s?.betAccepted ? "accepted" : null),
      io.timeouts.accept,
      io.timeouts.poll,
    );
    if (accepted.stopped) return { ok: false, reason: "stopped", counted: false };
    if (!accepted.ok) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error: "A aposta não foi aceite. O contador não subiu.",
      });
      return { ok: false, reason: "bet-not-accepted", counted: false };
    }

    const nextCount = (Number(await io.getCounter()) || 0) + 1;
    await io.setCounter(nextCount);

    await io.setUi({ phase: "waiting_cashout", status: STATUS.waiting_cashout, error: "" });
    const settled = await waitUntil(
      io,
      (s) => (s?.roundIdle ? "idle" : null),
      io.timeouts.cashout,
      io.timeouts.poll,
    );
    if (settled.stopped) return { ok: false, reason: "stopped", counted: true, counter: nextCount };
    if (!settled.ok) {
      await io.setUi({
        phase: "error",
        status: STATUS.error,
        error:
          "A ronda não terminou sozinha. O Mines da Spribe só activa Levantar depois de abrir casas; a extensão não clica na grelha nem em ALEATÓRIO.",
      });
      return { ok: false, reason: "cashout-timeout", counted: true, counter: nextCount };
    }

    if (!(await io.isEnabled())) {
      return { ok: false, reason: "stopped", counted: true, counter: nextCount };
    }

    await io.setUi({ phase: "refreshing", status: STATUS.refreshing, error: "" });
    await io.reload();
    return { ok: true, counted: true, counter: nextCount };
  }

  async function runMinesLoop(io) {
    const rounds = [];
    while (await io.isEnabled()) {
      const result = await runMinesRound(io);
      rounds.push(result);
      if (!result.ok) {
        if (result.reason === "stopped") break;
        await io.setEnabled(false);
        break;
      }
    }
    if (!(await io.isEnabled())) {
      const current = await io.getUi?.();
      if (!current || current.phase !== "error") {
        await io.setUi({ phase: "idle", status: STATUS.idle, error: current?.error || "" });
      }
    }
    return rounds;
  }

  const api = {
    STATUS,
    FORBIDDEN_CLICKS,
    parseAmount,
    formatAmount,
    amountsEqual,
    isForbiddenClick,
    formatScanDiagnostic,
    runMinesRound,
    runMinesLoop,
    defaultTimeouts: {
      poll: 300,
      launch: 45000,
      board: 40000,
      accept: 8000,
      cashout: 60000,
    },
    sleepDefault,
  };

  root.MinesCycle = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
