/** Autopilot 1win — Cruzamento 2F (237) · cruzamento sequencial 2 fatores. */
const STORAGE_ONEWIN2F_AUTOPLAY = "gogOneWin2fAutopilotEnabled";
const STORAGE_ONEWIN2F_CONFIG = "gogOneWin2fConfig";
const STORAGE_ONEWIN2F_STATUS = "gogOneWin2fAutopilotStatus";
const STORAGE_ONEWIN2F_STATS = "gogOneWin2fAutopilotSessionStats";
const STORAGE_ONEWIN2F_MACHINE = "gogOneWin2fMachineState";

const DEFAULT_MAX_GALES = 8;
const BET_RETRY_MS = 1500;

/** @type {ReturnType<import('./dga-hub.js').createDgaHub>|null} */
let dgaHub = null;
/** @type {ReturnType<SinglestakeOneWin2f['createOneWin2fEngine']>|null} */
let engine = null;
let lastEmittedSignalId = null;
/** @type {((payload: unknown, tabId: number|null) => Promise<unknown>)|null} */
let bridgeHandler = null;
/** @type {Map<string, ReturnType<typeof setTimeout>>} */
let pendingBetTimers = new Map();
/** Evita corridas: dois giros a escrever status/placar fora de ordem. */
let engineResultTail = Promise.resolve();

function enqueueEngineResult(task) {
  engineResultTail = engineResultTail.then(task, task).catch(() => {});
  return engineResultTail;
}

const ONEWIN2F_DEFAULTS = {
  tableId: SinglestakeOneWin2f?.ONEWIN2F_TABLE_ID ?? 237,
  mesaUrl:
    SinglestakeOneWin2f?.ONEWIN2F_MESA_URL ??
    "https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette",
  wsUrl: SinglestakeDgaHub?.DGA_DEFAULTS?.wsUrl ?? "wss://dga.pragmaticplaylive.net/ws",
  casinoId: SinglestakeDgaHub?.DGA_DEFAULTS?.casinoId ?? "ppcdk00000005148",
  currency: SinglestakeDgaHub?.DGA_DEFAULTS?.currency ?? "BRL",
  maxRecovery: DEFAULT_MAX_GALES,
  noGale: false,
  observeOnly: false,
  enabledPairIds: ["2x4"],
};

function knownPairIds() {
  const known = SinglestakeOneWin2f?.ICE_2F_KNOWN_COMPARE_PAIRS;
  if (Array.isArray(known) && known.length > 0) {
    return known.map((p) => p.id).filter((id) => typeof id === "string");
  }
  return ["2x4"];
}

function defaultEnabledPairIds() {
  const ids = SinglestakeOneWin2f?.ICE_2F_DEFAULT_ENABLED_PAIR_IDS;
  if (Array.isArray(ids) && ids.length > 0) return ids.map(String);
  return ["2x4"];
}

function normalizeEnabledPairIds(raw) {
  const known = new Set(knownPairIds());
  const fallback = defaultEnabledPairIds().filter((id) => known.has(id));
  if (!Array.isArray(raw)) return fallback.length > 0 ? fallback : ["2x4"];
  const next = [];
  for (const item of raw) {
    const id = typeof item === "string" ? item.trim() : "";
    if (!id || !known.has(id) || next.includes(id)) continue;
    next.push(id);
  }
  return next.length > 0 ? next : fallback.length > 0 ? fallback : ["2x4"];
}

function applyEnabledPairsFromConfig(cfg) {
  const ids = normalizeEnabledPairIds(cfg?.enabledPairIds);
  const api =
    typeof SinglestakeOneWin2f !== "undefined"
      ? SinglestakeOneWin2f.applyIce2fEnabledPairIds
        ? SinglestakeOneWin2f
        : SinglestakeOneWin2f.default
      : null;
  if (typeof api?.applyIce2fEnabledPairIds === "function") {
    api.applyIce2fEnabledPairIds(ids);
  }
  // Ciclo activo de gatilho desligado → cancelar e limpar status.
  if (typeof engine?.dropCycleIfPairDisabled === "function") {
    const dropped = engine.dropCycleIfPairDisabled(ids);
    if (dropped) {
      clearPendingBetTimers();
      lastEmittedSignalId = null;
      void writeOneWin2fStatus({
        active: false,
        label: null,
        waitingBet: false,
        waitingReference: false,
        reason: `Gatilho desactivado — activos: ${ids.map((id) => String(id).replace(/x/gi, "×")).join(" · ")}`,
        criticalPosition: null,
        matchPosition: null,
        triggerNumber: null,
        matchNumber: null,
        pairId: null,
      });
    }
  }
  return ids;
}

function mergePairIndicationForUi(pairIndication) {
  const map =
    pairIndication && typeof pairIndication === "object" && !Array.isArray(pairIndication)
      ? { ...pairIndication }
      : {};
  for (const id of knownPairIds()) {
    if (!map[id]) map[id] = { wins: 0, losses: 0 };
  }
  return map;
}

function clampMaxGales(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_MAX_GALES;
  return Math.min(8, Math.max(0, Math.floor(n)));
}

function clearPendingBetTimers() {
  for (const timer of pendingBetTimers.values()) {
    clearTimeout(timer);
  }
  pendingBetTimers.clear();
}

async function readOneWin2fAutopilotEnabled() {
  const data = await chrome.storage.local.get([STORAGE_ONEWIN2F_AUTOPLAY]);
  return data[STORAGE_ONEWIN2F_AUTOPLAY] === true;
}

async function readOneWin2fConfig() {
  const data = await chrome.storage.local.get([STORAGE_ONEWIN2F_CONFIG]);
  const stored = data[STORAGE_ONEWIN2F_CONFIG];
  if (!stored || typeof stored !== "object") {
    return {
      ...ONEWIN2F_DEFAULTS,
      maxRecoveryPreference: ONEWIN2F_DEFAULTS.maxRecovery,
      enabledPairIds: defaultEnabledPairIds(),
    };
  }
  const legacyWrong =
    (typeof stored.tableId === "number" && stored.tableId !== 237) ||
    (typeof stored.mesaUrl === "string" &&
      stored.mesaUrl.trim() !== "" &&
      !stored.mesaUrl.toLowerCase().includes("1wldzp.life"));
  const noGale = stored.noGale === true;
  const maxRecoveryPreference = clampMaxGales(
    stored.maxRecovery ?? ONEWIN2F_DEFAULTS.maxRecovery,
  );
  return {
    tableId:
      legacyWrong
        ? ONEWIN2F_DEFAULTS.tableId
        : typeof stored.tableId === "number" && stored.tableId > 0
          ? stored.tableId
          : ONEWIN2F_DEFAULTS.tableId,
    mesaUrl: legacyWrong
      ? ONEWIN2F_DEFAULTS.mesaUrl
      : typeof stored.mesaUrl === "string" && stored.mesaUrl.trim()
        ? stored.mesaUrl.trim()
        : ONEWIN2F_DEFAULTS.mesaUrl,
    wsUrl:
      typeof stored.wsUrl === "string" && stored.wsUrl.trim() ? stored.wsUrl.trim() : ONEWIN2F_DEFAULTS.wsUrl,
    casinoId:
      typeof stored.casinoId === "string" && stored.casinoId.trim()
        ? stored.casinoId.trim()
        : ONEWIN2F_DEFAULTS.casinoId,
    currency:
      typeof stored.currency === "string" && stored.currency.trim()
        ? stored.currency.trim()
        : ONEWIN2F_DEFAULTS.currency,
    noGale,
    maxRecoveryPreference,
    /** Efectivo no motor: 0 = stake única, W/L sem recuperação. */
    maxRecovery: noGale ? 0 : maxRecoveryPreference,
    observeOnly: stored.observeOnly === true,
    enabledPairIds: normalizeEnabledPairIds(stored.enabledPairIds),
  };
}

async function readOneWin2fMachineState() {
  const data = await chrome.storage.local.get([STORAGE_ONEWIN2F_MACHINE]);
  const raw = data[STORAGE_ONEWIN2F_MACHINE];
  if (!raw || typeof raw !== "object") return null;
  const recovery =
    typeof raw.recovery === "number" && Number.isFinite(raw.recovery)
      ? Math.max(0, Math.floor(raw.recovery))
      : 0;
  const lastSpinHead =
    typeof raw.lastSpinHead === "string" && raw.lastSpinHead.trim()
      ? raw.lastSpinHead.trim()
      : null;
  const phase =
    raw.phase === "awaiting_bet" ||
    raw.phase === "awaiting_result" ||
    raw.phase === "awaiting_reference"
      ? raw.phase
      : null;
  const criticalPosition =
    typeof raw.criticalPosition === "number" && Number.isFinite(raw.criticalPosition)
      ? Math.floor(raw.criticalPosition)
      : null;
  const lockedPosition =
    typeof raw.lockedPosition === "number" && Number.isFinite(raw.lockedPosition)
      ? Math.floor(raw.lockedPosition)
      : null;
  const pendingRecovery =
    typeof raw.pendingRecovery === "number" && Number.isFinite(raw.pendingRecovery)
      ? Math.max(0, Math.floor(raw.pendingRecovery))
      : 0;
  const axis =
    raw.axis === "cor-altura" ||
    raw.axis === "altura-paridade" ||
    raw.axis === "cor-paridade"
      ? raw.axis
      : null;
  const nextEntryAxis =
    raw.nextEntryAxis === "cor-altura" ||
    raw.nextEntryAxis === "altura-paridade" ||
    raw.nextEntryAxis === "cor-paridade"
      ? raw.nextEntryAxis
      : null;
  const relaxedEntry = raw.relaxedEntry === true;
  const gatePairId =
    typeof raw.gatePairId === "string" && raw.gatePairId.trim()
      ? raw.gatePairId.trim()
      : null;
  const watch =
    raw.watch && typeof raw.watch === "object" && !Array.isArray(raw.watch)
      ? raw.watch
      : null;
  return {
    recovery,
    lastSpinHead,
    phase,
    criticalPosition,
    axis,
    nextEntryAxis,
    lockedPosition,
    pendingRecovery,
    relaxedEntry,
    gatePairId,
    watch,
  };
}

async function persistOneWin2fMachineState(machine) {
  if (!machine || typeof machine !== "object") return;
  const cycle = machine.cycle;
  const cycleRecovery = cycle?.recovery;
  const watchOut = {};
  if (machine.watch && typeof machine.watch === "object") {
    for (const [id, slot] of Object.entries(machine.watch)) {
      const f = slot?.failures;
      if (typeof f === "number" && Number.isFinite(f)) {
        watchOut[id] = { failures: Math.max(0, Math.floor(f)) };
      }
    }
  }
  await chrome.storage.local.set({
    [STORAGE_ONEWIN2F_MACHINE]: {
      recovery:
        typeof cycleRecovery === "number" && Number.isFinite(cycleRecovery)
          ? Math.max(0, Math.floor(cycleRecovery))
          : typeof machine.pendingRecovery === "number"
            ? Math.max(0, Math.floor(machine.pendingRecovery))
            : 0,
      lastSpinHead:
        typeof machine.lastSpinHead === "string" ? machine.lastSpinHead : null,
      phase: cycle?.phase ?? null,
      criticalPosition: cycle?.active?.criticalPosition ?? null,
      axis: cycle?.active?.axis ?? null,
      nextEntryAxis: machine.nextEntryAxis ?? "cor-altura",
      lockedPosition: machine.lockedPosition ?? cycle?.active?.criticalPosition ?? null,
      pendingRecovery:
        typeof machine.pendingRecovery === "number" ? machine.pendingRecovery : 0,
      relaxedEntry: cycle?.relaxedEntry === true,
      gatePairId: typeof machine.gatePairId === "string" ? machine.gatePairId : null,
      watch: watchOut,
      updatedAt: new Date().toISOString(),
    },
  });
}

async function clearOneWin2fMachineState() {
  await chrome.storage.local.remove([STORAGE_ONEWIN2F_MACHINE]);
}

async function readOneWin2fStats(maxRecovery) {
  const data = await chrome.storage.local.get([STORAGE_ONEWIN2F_STATS]);
  const raw = data[STORAGE_ONEWIN2F_STATS];
  if (!raw?.stats || typeof raw.stats !== "object") return null;
  return { stats: raw.stats, maxRecovery: clampMaxGales(raw.maxRecovery ?? maxRecovery) };
}

async function persistOneWin2fStats(stats, maxRecovery) {
  const mr = clampMaxGales(maxRecovery);
  await chrome.storage.local.set({
    [STORAGE_ONEWIN2F_STATS]: { stats, maxRecovery: mr, updatedAt: new Date().toISOString() },
  });
  await writeOneWin2fStatus({
    wins: stats.wins ?? 0,
    losses: stats.losses ?? 0,
    pairIndication: stats.pairIndication ?? {},
    maxRecovery: mr,
  });
}

async function resetOneWin2fStats() {
  const cfg = await readOneWin2fConfig();
  const empty =
    globalThis.SinglestakeOneWin2f?.emptyIce2fStats?.(cfg.maxRecovery) ?? {
      wins: 0,
      losses: 0,
      winsAtRecovery: [],
      lossesAtRecovery: [],
      pairIndication: {
        "2x4": { wins: 0, losses: 0 },
      },
    };
  await persistOneWin2fStats(empty, cfg.maxRecovery);
  await clearOneWin2fMachineState();
  if (engine?.resetStats) engine.resetStats();
  if (engine?.reset) engine.reset();
  return {
    ok: true,
    wins: 0,
    losses: 0,
    pairIndication: empty.pairIndication ?? {},
    maxRecovery: cfg.maxRecovery,
  };
}

async function getOneWin2fConfigForPopup() {
  return readOneWin2fConfig();
}

async function setOneWin2fConfigFromPopup(config) {
  const data = await chrome.storage.local.get([STORAGE_ONEWIN2F_CONFIG]);
  const stored =
    data[STORAGE_ONEWIN2F_CONFIG] && typeof data[STORAGE_ONEWIN2F_CONFIG] === "object"
      ? data[STORAGE_ONEWIN2F_CONFIG]
      : {};
  const prev = await readOneWin2fConfig();
  const patch = config && typeof config === "object" ? config : {};
  const noGale =
    patch.noGale === true ? true : patch.noGale === false ? false : stored.noGale === true;
  const observeOnly =
    patch.observeOnly === true
      ? true
      : patch.observeOnly === false
        ? false
        : stored.observeOnly === true;

  let maxRecoveryPreference = prev.maxRecoveryPreference ?? DEFAULT_MAX_GALES;
  if (patch.maxRecoveryPreference != null) {
    maxRecoveryPreference = clampMaxGales(patch.maxRecoveryPreference);
  } else if (patch.maxRecovery != null) {
    const requested = clampMaxGales(patch.maxRecovery);
    // Evitar gravar 0 efectivo do modo sem gale por cima da preferência.
    if (!(noGale && requested === 0 && (prev.maxRecoveryPreference ?? 0) > 0)) {
      maxRecoveryPreference = requested;
    }
  }

  const enabledPairIds =
    patch.enabledPairIds != null
      ? normalizeEnabledPairIds(patch.enabledPairIds)
      : normalizeEnabledPairIds(prev.enabledPairIds);

  const next = {
    ...ONEWIN2F_DEFAULTS,
    ...stored,
    tableId: patch.tableId ?? prev.tableId,
    mesaUrl: patch.mesaUrl ?? prev.mesaUrl,
    wsUrl: patch.wsUrl ?? prev.wsUrl,
    casinoId: patch.casinoId ?? prev.casinoId,
    currency: patch.currency ?? prev.currency,
    maxRecovery: maxRecoveryPreference,
    noGale,
    observeOnly,
    enabledPairIds,
  };
  await chrome.storage.local.set({ [STORAGE_ONEWIN2F_CONFIG]: next });
  applyEnabledPairsFromConfig(next);
  if (noGale) {
    await clearOneWin2fMachineState();
    await writeOneWin2fStatus({ recovery: 0, waitingReference: false });
  }
  return { ok: true, ...(await readOneWin2fConfig()) };
}

async function writeOneWin2fStatus(patch) {
  const data = await chrome.storage.local.get([STORAGE_ONEWIN2F_STATUS]);
  const prev = data[STORAGE_ONEWIN2F_STATUS] ?? {};
  const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };
  await chrome.storage.local.set({ [STORAGE_ONEWIN2F_STATUS]: next });
  return next;
}

function summarizeBridgeBetResults(results) {
  const clicks = (results ?? []).filter(
    (r) => r?.target === "factor-1" || r?.target === "factor-2",
  );
  const doubles = (results ?? []).filter((r) => r?.target === "repeat-bet");
  const f1 = clicks.find((r) => r?.target === "factor-1");
  const f2 = clicks.find((r) => r?.target === "factor-2");
  const ok = (r) => r?.ok === true && r?.skipped !== true;
  const doublesOk = doubles.length === 0 || doubles.every(ok);
  const placed = ok(f1) && ok(f2) && doublesOk;
  const detail = [...clicks, ...doubles]
    .map((r) => `${r.target}: ${r.ok ? "ok" : "falhou"}${r.skipped ? " (ignorado)" : ""} — ${r.detail ?? ""}`)
    .join(" | ");
  return { placed, detail, f1, f2 };
}

function formatActiveLabel(active, recovery) {
  if (!active) return null;
  const f1 = active.factor1?.value ?? "";
  const f2 = active.factor2?.value ?? "";
  const axis =
    active.axis === "cor-altura"
      ? "c/a"
      : active.axis === "altura-paridade"
        ? "p/a"
        : active.axis === "cor-paridade"
          ? "c/p"
          : (active.axis ?? "");
  const gale = recovery > 0 ? ` · gale ${recovery}` : "";
  const posA = active?.criticalPosition;
  const posB = active?.matchPosition;
  const pair =
    active?.pairId ??
    (posA != null && posB != null ? `${posA}x${posB}` : "pos?");
  const pairLabel = String(pair).replace(/x/gi, "×");
  const n1 = active?.triggerNumber ?? active?.referenceNumber;
  const n2 = active?.matchNumber;
  const nums =
    n1 != null && n2 != null && Number.isFinite(n1) && Number.isFinite(n2)
      ? ` · nº${n1}·${n2}`
      : "";
  return `${f1} · ${f2}${gale} · ${pairLabel}${nums} ${axis}`.trim();
}

function axisFromActive(active) {
  return active?.axis === "cor-altura" ||
    active?.axis === "altura-paridade" ||
    active?.axis === "cor-paridade"
    ? active.axis
    : null;
}

function positionFieldsFromActive(active) {
  if (!active) {
    return {
      criticalPosition: null,
      matchPosition: null,
      triggerNumber: null,
      matchNumber: null,
      pairId: null,
    };
  }
  return {
    criticalPosition:
      typeof active.criticalPosition === "number" ? active.criticalPosition : null,
    matchPosition: typeof active.matchPosition === "number" ? active.matchPosition : null,
    triggerNumber:
      typeof active.triggerNumber === "number"
        ? active.triggerNumber
        : typeof active.referenceNumber === "number"
          ? active.referenceNumber
          : null,
    matchNumber: typeof active.matchNumber === "number" ? active.matchNumber : null,
    pairId: typeof active.pairId === "string" ? active.pairId : null,
  };
}

function idleRecoveryFromResult(result, engine) {
  const cycle = cycleFromResult(result);
  if (result.flash?.kind === "win" && !cycle) return 0;
  return cycle?.recovery ?? result.recovery ?? engine?.getState?.()?.machine?.cycle?.recovery ?? 0;
}

function resolvedRecoveryForStatus(result, engine) {
  const cycle = cycleFromResult(result);
  if (result?.flash?.kind === "win" && !cycle) return 0;
  if (cycle) return cycle.recovery ?? 0;
  if (result?.active) return result.recovery ?? 0;
  return idleRecoveryFromResult(result, engine);
}

function cycleFromResult(result) {
  return result?.machine?.cycle ?? engine?.getState?.()?.machine?.cycle ?? null;
}

function isAwaitingReference(cycle) {
  return cycle?.phase === "awaiting_reference";
}

function referencePauseLabel(cycle) {
  const pos = cycle?.active?.criticalPosition ?? "?";
  const recovery = cycle?.recovery ?? 0;
  const gale = recovery > 0 ? ` · gale ${recovery}` : "";
  return `Aguarda referência na pos${pos}${gale}`;
}

function liveAwaitingBetCycle() {
  const cycle = engine?.getState?.()?.machine?.cycle ?? null;
  if (!cycle || cycle.phase !== "awaiting_bet") return null;
  return cycle;
}

function payloadMatchesEngine(payload) {
  const cycle = liveAwaitingBetCycle();
  if (!cycle) return false;
  const expected = payload?.context?.currentRecovery ?? 0;
  if ((cycle.recovery ?? 0) !== expected) return false;
  const payloadHead = payload?.context?.armedHead;
  if (typeof payloadHead === "string" && payloadHead.length > 0) {
    if (cycle.armedHead !== payloadHead) return false;
  }
  const payloadPair = payload?.context?.pairId;
  if (typeof payloadPair === "string" && payloadPair.length > 0) {
    if ((cycle.active?.pairId ?? null) !== payloadPair) return false;
  }
  return true;
}

function liveRecoveryForStatus() {
  const cycle = engine?.getState?.()?.machine?.cycle ?? null;
  if (!cycle) return 0;
  if (
    cycle.phase === "awaiting_bet" ||
    cycle.phase === "awaiting_result" ||
    cycle.phase === "awaiting_reference"
  ) {
    return cycle.recovery ?? 0;
  }
  return 0;
}

async function executeBridgePayload(payload, mesaUrl) {
  if (!bridgeHandler || !payload?.context?.signalId) return;
  if (payload.context.signalId === lastEmittedSignalId) return;
  if (!payloadMatchesEngine(payload)) return;

  const cfg = await readOneWin2fConfig();
  const observeOnly = cfg.observeOnly === true;

  const committedSignalId = payload.context.signalId;
  lastEmittedSignalId = committedSignalId;
  const cycle = liveAwaitingBetCycle();
  const recovery = cycle?.recovery ?? 0;
  const active = cycle?.active;
  const label =
    payload.context.factor1Label && payload.context.factor2Label
      ? `${payload.context.factor1Label} · ${payload.context.factor2Label}${
          recovery > 0 ? ` · gale ${recovery}` : ""
        } · ${
          active?.pairId ??
          (active?.criticalPosition != null
            ? `pos${active.criticalPosition}/${active.matchPosition ?? "?"}`
            : "?")
        } ${
          active?.axis === "cor-altura"
            ? "c/a"
            : active?.axis === "altura-paridade"
              ? "p/a"
              : active?.axis === "cor-paridade"
                ? "c/p"
                : ""
        }`.trim()
      : formatActiveLabel(active, recovery);

  await writeOneWin2fStatus({
    active: true,
    tableId: payload.context.currentTableId,
    label,
    axis: axisFromActive(active),
    signalId: payload.context.signalId,
    recovery,
    waitingBet: false,
    observeOnly,
    lastError: null,
    lastBetDetail: null,
  });

  engine?.beginBetCommit?.();
  const commitArmedHead = cycle?.armedHead ?? null;

  if (observeOnly) {
    const confirmed = engine?.markBetPlaced?.();
    if (confirmed === false) {
      engine?.abortBetCommit?.();
      if (lastEmittedSignalId === committedSignalId) lastEmittedSignalId = null;
      await writeOneWin2fStatus({
        lastError: "Observação — histórico mudou antes de confirmar",
        waitingBet: true,
      });
      return;
    }
    const live = engine?.getState?.();
    if (live?.machine) await persistOneWin2fMachineState(live.machine);
    await writeOneWin2fStatus({
      lastBetDetail: "Sem clique — só observação (aposta virtual)",
      lastError: null,
      observeOnly: true,
      recovery: liveRecoveryForStatus(),
    });
    return;
  }

  try {
    const bridgeResult = await bridgeHandler(payload, null);
    const { placed, detail } = summarizeBridgeBetResults(bridgeResult?.results);
    if (placed && engine?.markBetPlaced) {
      const liveCycle = engine?.getState?.()?.machine?.cycle ?? null;
      if (
        !liveCycle ||
        liveCycle.phase !== "awaiting_bet" ||
        (liveCycle.recovery ?? 0) !== recovery ||
        (commitArmedHead != null && liveCycle.armedHead !== commitArmedHead)
      ) {
        engine?.abortBetCommit?.();
        if (lastEmittedSignalId === committedSignalId) lastEmittedSignalId = null;
        await writeOneWin2fStatus({
          lastError: "Janela de aposta expirou — giro novo antes dos cliques confirmados",
          lastBetDetail: detail || null,
          waitingBet: true,
        });
        return;
      }
      const confirmed = engine.markBetPlaced();
      if (confirmed === false) {
        engine?.abortBetCommit?.();
        if (lastEmittedSignalId === committedSignalId) lastEmittedSignalId = null;
        await writeOneWin2fStatus({
          lastError: "Aposta não confirmada — histórico mudou durante os cliques",
          lastBetDetail: detail || null,
          waitingBet: true,
        });
        return;
      }
      const live = engine.getState?.();
      if (live?.machine) await persistOneWin2fMachineState(live.machine);
      await writeOneWin2fStatus({
        lastBetDetail: detail || "Aposta enviada (factor-1 + factor-2 + dobrar)",
        lastError: null,
        recovery: liveRecoveryForStatus(),
      });
    } else {
      engine?.abortBetCommit?.();
      lastEmittedSignalId = null;
      if (!liveAwaitingBetCycle()) return;
      const errDetail = detail || "Cliques não confirmados — calibre Preto/Vermelho/Par/Ímpar na mesa";
      await writeOneWin2fStatus({
        lastError: errDetail,
        lastBetDetail: detail || null,
      });
      const cfg = await readOneWin2fConfig();
      const retry = engine.runTick();
      const waitMs = Math.max(BET_RETRY_MS, betDelayRemainingMs(retry));
      const signalKey = `retry:${payload.context.signalId}`;
      if (!pendingBetTimers.has(signalKey)) {
        const timer = setTimeout(() => {
          pendingBetTimers.delete(signalKey);
          if (!engine || !liveAwaitingBetCycle()) return;
          scheduleBetAttempt(engine.runTick(), mesaUrl, cfg);
        }, waitMs);
        pendingBetTimers.set(signalKey, timer);
      }
    }
  } catch (e) {
    engine?.abortBetCommit?.();
    lastEmittedSignalId = null;
    if (!liveAwaitingBetCycle()) return;
    const msg = e instanceof Error ? e.message : String(e);
    await writeOneWin2fStatus({
      lastError: msg,
    });
    const cfg = await readOneWin2fConfig();
    scheduleBetAttempt(engine.runTick(), mesaUrl, cfg);
  }
}

function betDelayRemainingMs(result) {
  const state = engine?.getState?.();
  const cycle = state?.machine?.cycle ?? result?.machine?.cycle ?? null;
  const recovery = result?.recovery ?? cycle?.recovery ?? 0;
  const at = state?.lastLiveSpinAt;
  const immediate = cycle?.immediateBet === true;
  if (at == null) return immediate ? 0 : BET_RETRY_MS;

  const settleMs =
    typeof SinglestakeOneWin2f?.ice2fBetDelayMs === "function"
      ? SinglestakeOneWin2f.ice2fBetDelayMs(recovery, immediate)
      : immediate
        ? (SinglestakeOneWin2f?.ICE_2F_IMMEDIATE_REBET_DELAY_MS ?? 6000)
        : (SinglestakeOneWin2f?.ROTATING_ROOM_CROSSING_BET_DELAY_MS ??
          SinglestakeOneWin2f?.ICE_2F_RECOVERY_BET_DELAY_MS ?? 6000);
  const remaining = settleMs - (Date.now() - at);
  if (immediate) return Math.max(0, remaining);
  return Math.max(BET_RETRY_MS, remaining);
}

async function syncReferencePauseStatus(result, cfg) {
  const cycle = cycleFromResult(result);
  if (!isAwaitingReference(cycle)) return false;
  clearPendingBetTimers();
  lastEmittedSignalId = null;
  engine?.abortBetCommit?.();
  await writeOneWin2fStatus({
    active: true,
    tableId: cfg.tableId,
    label: referencePauseLabel(cycle),
    recovery: cycle?.recovery ?? 0,
    waitingBet: true,
    waitingReference: true,
    lastError: null,
    lastBetDetail: null,
    reason: `Gale ${cycle?.recovery ?? 0} mantido — aguarda referência na posição crítica`,
  });
  return true;
}

async function scheduleBetAttempt(result, mesaUrl, cfg) {
  const cycle = cycleFromResult(result);
  if (!engine) return;

  if (isAwaitingReference(cycle)) {
    await syncReferencePauseStatus(result, cfg);
    return;
  }

  // Ciclo aberto à espera do resultado da aposta — não ir para idle.
  if (cycle?.phase === "awaiting_result") {
    await writeOneWin2fStatus({
      active: true,
      tableId: cfg.tableId,
      recovery: cycle.recovery ?? 0,
      waitingBet: false,
      waitingReference: false,
      lastError: null,
    });
    return;
  }

  const active = result?.active ?? (cycle?.phase === "awaiting_bet" ? cycle.active : null);
  if (!active) {
    // Só idle quando o ciclo realmente terminou (não confundir empate/pausa com fim).
    if (cycle) {
      await writeOneWin2fStatus({
        active: true,
        tableId: cfg.tableId,
        recovery: cycle.recovery ?? 0,
        waitingBet: cycle.phase === "awaiting_bet",
        waitingReference: false,
        lastError: null,
      });
      return;
    }
    clearPendingBetTimers();
    lastEmittedSignalId = null;
    await writeOneWin2fStatus({
      active: false,
      tableId: null,
      label: null,
      signalId: null,
      waitingBet: false,
      waitingReference: false,
      recovery: resolvedRecoveryForStatus(result, engine),
    });
    return;
  }

  // Garante result.active para o resto do fluxo (empate pode ter active só no cycle).
  if (!result.active) {
    result = { ...result, active, recovery: cycle?.recovery ?? result.recovery ?? 0 };
  }

  const payload = engine.buildBridgePayload(mesaUrl);
  if (!payload?.context?.signalId) {
    const remaining = betDelayRemainingMs(result);
    const tableId = cfg.tableId;
    const active = result.active;
    const label = formatActiveLabel(active, result.recovery ?? 0);

    void writeOneWin2fStatus({
      active: true,
      tableId,
      label,
      axis: axisFromActive(active),
      waitingBet: true,
      waitingReference: false,
      waitRemainingSec: Math.ceil(remaining / 1000),
      recovery: result.recovery,
      lastError: null,
      ...positionFieldsFromActive(active),
    });

    const signalKey = `onewin2f:pos${active?.criticalPosition ?? "?"}:${active?.axis ?? "?"}:${result.recovery}`;
    if (pendingBetTimers.has(signalKey)) return;

    const timer = setTimeout(() => {
      pendingBetTimers.delete(signalKey);
      if (!engine) return;
      scheduleBetAttempt(engine.runTick(), mesaUrl, cfg);
    }, remaining);
    pendingBetTimers.set(signalKey, timer);
    return;
  }

  clearPendingBetTimers();
  void executeBridgePayload(payload, mesaUrl);
}

async function processEngineResult(result, mesaUrl, cfg) {
  return enqueueEngineResult(() => processEngineResultLocked(result, mesaUrl, cfg));
}

async function processEngineResultLocked(result, mesaUrl, cfg) {
  if (!result || !engine) return;
  if (result.machine) {
    await persistOneWin2fMachineState(result.machine);
  }
  if (result.stats) {
    await persistOneWin2fStats(result.stats, cfg.maxRecovery);
  }

  if (result.missedBetWindow) {
    lastEmittedSignalId = null;
    engine.abortBetCommit?.();
    clearPendingBetTimers();
    // Limpa o painel; se o mesmo tick rearma (match novo), o bloco
    // `result.active` volta a activar. Sem isso o status ficava
    // "ligado" sem ciclo até ao giro seguinte.
    await writeOneWin2fStatus({
      active: false,
      tableId: cfg.tableId,
      label: null,
      lastTrigger: null,
      signalId: null,
      axis: null,
      recovery: result.recovery ?? idleRecoveryFromResult(result, engine),
      waitingBet: false,
      waitingReference: false,
      lastError: "Giro novo antes da aposta — não contou",
      reason: "Janela de aposta perdida (sem cliques confirmados)",
      ...positionFieldsFromActive(null),
    });
  }

  if (isAwaitingReference(cycleFromResult(result)) && !result.flash) {
    await syncReferencePauseStatus(result, cfg);
  }

  if (result.flash) {
    const flashKind = result.flash.kind;
    const pausedCycle = cycleFromResult(result);
    const cycleOpen = pausedCycle != null;
    // result.active só existe em awaiting_bet — empate/vitória parcial podem
    // ficar em awaiting_reference com ciclo aberto; não tratar como fim de ciclo.
    const cycleClosed = !cycleOpen;
    clearPendingBetTimers();
    lastEmittedSignalId = null;
    const idleRecovery = idleRecoveryFromResult(result, engine);
    const idleReason = cycleClosed
      ? flashKind === "tie"
        ? idleRecovery > 0
          ? `Empate — indicação única fechada · insiste no gatilho · gale ${idleRecovery}`
          : "Empate — indicação única fechada · insiste no gatilho"
        : flashKind === "loss"
          ? idleRecovery > 0
            ? `Aguarda novo gatilho · próxima entrada gale ${idleRecovery}`
            : idleRecovery === 0 && (result.stats?.losses ?? 0) > 0
              ? "Derrota final — aguarda novo gatilho"
              : "Aguarda novo gatilho"
          : flashKind === "win"
            ? "Vitória — aguarda novo gatilho"
            : idleRecovery > 0
              ? `Aguarda novo gatilho · próxima entrada gale ${idleRecovery}`
              : "Aguarda novo gatilho"
      : isAwaitingReference(pausedCycle)
        ? `Aguarda referência na pos${pausedCycle.active?.criticalPosition ?? "?"} · gale ${pausedCycle.recovery ?? 0}`
        : flashKind === "win"
          ? "Vitória — liquidado"
          : flashKind === "loss"
            ? "Derrota — liquidado"
            : flashKind === "tie"
              ? "Empate — liquidado"
              : "Liquidado";

    // Sempre limpa a indicação liquidada. Se o mesmo giro rearma,
    // `result.active` (ou pausa de referência) volta a activar a seguir.
    await writeOneWin2fStatus({
      lastFlash: flashKind,
      lastResult: result.flash.resultNumber,
      active: false,
      label: null,
      lastTrigger: null,
      signalId: null,
      axis: null,
      waitingBet: false,
      waitingReference: false,
      lastBetDetail: null,
      lastError: null,
      reason: idleReason,
      ...positionFieldsFromActive(null),
      ...(flashKind === "win" && cycleClosed ? { recovery: 0 } : {}),
      ...(cycleOpen && pausedCycle
        ? { recovery: pausedCycle.recovery ?? result.recovery ?? 0 }
        : {}),
      ...(cycleClosed
        ? { recovery: flashKind === "win" ? 0 : idleRecovery }
        : {}),
      ...(cycleOpen && pausedCycle && isAwaitingReference(pausedCycle)
        ? {
            active: true,
            label: referencePauseLabel(pausedCycle),
            waitingBet: true,
            waitingReference: true,
          }
        : {}),
    });
  }

  if (result.active) {
    if (result.flash) {
      clearPendingBetTimers();
      lastEmittedSignalId = null;
    }
    const label = formatActiveLabel(result.active, result.recovery ?? 0);
    const displayRecovery = result.recovery ?? 0;
    await writeOneWin2fStatus({
      active: true,
      label,
      axis: axisFromActive(result.active),
      recovery: displayRecovery,
      lastTrigger: result.active.triggerNumbers ?? null,
      tableId: cfg.tableId,
      reason: null,
      waitingBet: false,
      waitingReference: false,
      lastError: null,
      ...positionFieldsFromActive(result.active),
    });
  }

  const machineState =
    result.machine ?? engine?.getState?.()?.machine ?? null;
  if (machineState?.watch) {
    const watchLabelFn =
      SinglestakeOneWin2f?.ice2fWatchLabelForMachine ??
      SinglestakeOneWin2f?.formatIce2fWatchLabel;
    if (typeof watchLabelFn === "function") {
      await writeOneWin2fStatus({
        watchLabel: watchLabelFn(
          SinglestakeOneWin2f?.ice2fWatchLabelForMachine ? machineState : machineState.watch,
        ),
        inactiveSpins: machineState.inactiveSpinsWithoutEntry ?? 0,
        relaxedEntry: machineState.cycle?.relaxedEntry === true,
        zeroDebt: machineState.zeroDebtUnits ?? 0,
        zeroRecovered: machineState.zeroRecoveredUnits ?? 0,
        zeroShift: machineState.zeroShift ?? 0,
      });
    }
  }

  await scheduleBetAttempt(result, mesaUrl, cfg);
}

async function startOneWin2fAutopilot(handleBridgePayload) {
  if (typeof handleBridgePayload === "function") {
    bridgeHandler = handleBridgePayload;
    globalThis.__singlestakeOneWin2fBridgeHandler = handleBridgePayload;
  }
  const enabled = await readOneWin2fAutopilotEnabled();
  if (!enabled) {
    await writeOneWin2fStatus({ running: false, reason: "autopilot 1win 2F desligado" });
    return;
  }

  if (!globalThis.SinglestakeOneWin2f?.createOneWin2fEngine) {
    await writeOneWin2fStatus({
      running: false,
      reason: "onewin2f-engine.js em falta — corra npm run extension:1win2f:build",
    });
    return;
  }

  stopOneWin2fAutopilot();

  const cfg = await readOneWin2fConfig();
  applyEnabledPairsFromConfig(cfg);
  const saved = await readOneWin2fStats(cfg.maxRecovery);
  const savedMachine = await readOneWin2fMachineState();
  engine = SinglestakeOneWin2f.createOneWin2fEngine({
    maxRecovery: cfg.maxRecovery,
    initialStats: saved?.stats ?? null,
    initialMachine: savedMachine,
  });
  lastEmittedSignalId = null;
  clearPendingBetTimers();

  dgaHub = SinglestakeDgaHub.createDgaHub({
    tableIds: [cfg.tableId],
    config: {
      wsUrl: cfg.wsUrl,
      casinoId: cfg.casinoId,
      currency: cfg.currency,
    },
    onLog: (msg) => void writeOneWin2fStatus({ log: msg }),
    onStatus: (status) => void writeOneWin2fStatus({ dga: status }),
    onHistorySnapshot: async (_tableId, spins) => {
      if (!engine) return;
      const result = engine.ingestHistorySnapshot(spins);
      const cfgNow = await readOneWin2fConfig();
      void processEngineResult(result, cfgNow.mesaUrl, cfgNow);
    },
    onSpin: (_tableId, spin) => {
      if (!engine) return;
      const result = engine.ingestSpin(spin.number, spin.gameId);
      if (!result) return;
      void readOneWin2fConfig().then((cfgNow) =>
        processEngineResult(result, cfgNow.mesaUrl, cfgNow),
      );
    },
  });

  dgaHub.start();
  await writeOneWin2fStatus({
    running: true,
    reason: null,
    tableId: cfg.tableId,
    mesaUrl: cfg.mesaUrl,
    maxRecovery: cfg.maxRecovery,
    noGale: cfg.noGale === true,
    observeOnly: cfg.observeOnly === true,
    wins: saved?.stats?.wins ?? 0,
    losses: saved?.stats?.losses ?? 0,
    pairIndication: saved?.stats?.pairIndication ?? {},
  });
}

function stopOneWin2fAutopilot() {
  clearPendingBetTimers();
  dgaHub?.stop();
  dgaHub = null;
  engine = null;
  lastEmittedSignalId = null;
  void writeOneWin2fStatus({ running: false, active: false, waitingBet: false });
}

async function setOneWin2fAutopilotEnabled(enabled) {
  await chrome.storage.local.set({ [STORAGE_ONEWIN2F_AUTOPLAY]: enabled === true });
  if (enabled) {
    await startOneWin2fAutopilot(bridgeHandler ?? globalThis.__singlestakeOneWin2fBridgeHandler ?? null);
    if (!bridgeHandler && !globalThis.__singlestakeOneWin2fBridgeHandler) {
      await writeOneWin2fStatus({
        running: false,
        reason: "Extensão a iniciar — clique Parado/Activo outra vez",
      });
    }
  } else {
    stopOneWin2fAutopilot();
    await writeOneWin2fStatus({ running: false, reason: "autopilot 1win 2F desligado" });
  }
  return getOneWin2fAutopilotStatus();
}

async function getOneWin2fAutopilotStatus() {
  const data = await chrome.storage.local.get([STORAGE_ONEWIN2F_STATUS, STORAGE_ONEWIN2F_AUTOPLAY, STORAGE_ONEWIN2F_STATS]);
  const statsPack = data[STORAGE_ONEWIN2F_STATS];
  const live = engine?.getState?.();
  const wins = live?.stats?.wins ?? statsPack?.stats?.wins ?? data[STORAGE_ONEWIN2F_STATUS]?.wins ?? 0;
  const losses = live?.stats?.losses ?? statsPack?.stats?.losses ?? data[STORAGE_ONEWIN2F_STATUS]?.losses ?? 0;
  const pairIndication = mergePairIndicationForUi(
    live?.stats?.pairIndication ??
      statsPack?.stats?.pairIndication ??
      data[STORAGE_ONEWIN2F_STATUS]?.pairIndication ??
      {},
  );
  const stored = data[STORAGE_ONEWIN2F_STATUS] ?? {};
  const liveCycle = live?.machine?.cycle ?? null;
  let pendingRecovery = liveCycle?.recovery ?? 0;
  if (stored.lastFlash === "win") {
    pendingRecovery = liveCycle?.recovery ?? 0;
  } else if (!liveCycle) {
    if (stored.waitingReference && typeof stored.recovery === "number") {
      pendingRecovery = stored.recovery;
    } else {
      pendingRecovery =
        typeof stored.recovery === "number"
          ? stored.recovery
          : (await readOneWin2fMachineState())?.recovery ?? 0;
    }
  }
  const maxRecovery =
    live?.maxRecovery ?? statsPack?.maxRecovery ?? data[STORAGE_ONEWIN2F_STATUS]?.maxRecovery ?? DEFAULT_MAX_GALES;
  const cfg = await readOneWin2fConfig();
  const streak =
    globalThis.SinglestakeOneWin2f?.buildIce2fStreakChartMetrics?.(
      live?.stats ?? statsPack?.stats ?? { wins, losses, outcomeHistory: [] },
    ) ?? null;
  const knownPairs = knownPairIds().map((id) => ({
    id,
    label:
      typeof SinglestakeOneWin2f?.ice2fPairLabel === "function"
        ? SinglestakeOneWin2f.ice2fPairLabel(id)
        : String(id).replace(/x/gi, "×"),
  }));
  const enabledPairIds = normalizeEnabledPairIds(cfg.enabledPairIds);
  return {
    enabled: data[STORAGE_ONEWIN2F_AUTOPLAY] === true,
    status: {
      ...(data[STORAGE_ONEWIN2F_STATUS] ?? { running: false }),
      wins,
      losses,
      pairIndication,
      knownPairs,
      enabledPairIds,
      outcomeHistory:
        live?.stats?.outcomeHistory ??
        statsPack?.stats?.outcomeHistory ??
        [],
      indicationOutcomeHistory:
        live?.stats?.indicationOutcomeHistory ??
        statsPack?.stats?.indicationOutcomeHistory ??
        [],
      streak,
      maxRecovery,
      noGale: cfg.noGale === true,
      observeOnly: cfg.observeOnly === true,
      recovery: pendingRecovery,
      extensionVersion: chrome.runtime.getManifest().version,
    },
  };
}

function initOneWin2fSignalRunner(handleBridgePayload) {
  bridgeHandler = handleBridgePayload;
  globalThis.__singlestakeOneWin2fBridgeHandler = handleBridgePayload;
  void readOneWin2fConfig().then((cfg) => applyEnabledPairsFromConfig(cfg));
  void readOneWin2fAutopilotEnabled().then((on) => {
    if (on) void startOneWin2fAutopilot(handleBridgePayload);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[STORAGE_ONEWIN2F_AUTOPLAY] && bridgeHandler) {
      if (changes[STORAGE_ONEWIN2F_AUTOPLAY].newValue === true) {
        void startOneWin2fAutopilot(bridgeHandler);
      } else {
        stopOneWin2fAutopilot();
      }
    }
    if (changes[STORAGE_ONEWIN2F_CONFIG] && bridgeHandler) {
      void readOneWin2fConfig().then((cfg) => {
        applyEnabledPairsFromConfig(cfg);
        return readOneWin2fAutopilotEnabled().then((on) => {
          if (on) void startOneWin2fAutopilot(bridgeHandler);
        });
      });
    }
  });
}

if (typeof globalThis !== "undefined") {
  globalThis.SinglestakeOneWin2fSignalRunner = {
    initOneWin2fSignalRunner,
    startOneWin2fAutopilot,
    stopOneWin2fAutopilot,
    setOneWin2fAutopilotEnabled,
    getOneWin2fAutopilotStatus,
    getOneWin2fConfigForPopup,
    setOneWin2fConfigFromPopup,
    resetOneWin2fStats,
    STORAGE_ONEWIN2F_AUTOPLAY,
    STORAGE_ONEWIN2F_CONFIG,
  };
}
