"use strict";
var SinglestakeOneWin2f = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // extension-1win-cruzamento-2f/onewin2f-strategy-entry.ts
  var onewin2f_strategy_entry_exports = {};
  __export(onewin2f_strategy_entry_exports, {
    ICE_2F_BET_DELAY_MS: () => ICE_2F_BET_DELAY_MS,
    ICE_2F_FIRST_BET_SETTLE_MS: () => ICE_2F_FIRST_BET_SETTLE_MS,
    ICE_2F_IMMEDIATE_REBET_DELAY_MS: () => ICE_2F_IMMEDIATE_REBET_DELAY_MS,
    ICE_2F_MAX_RECOVERY: () => ICE_2F_MAX_RECOVERY,
    ICE_2F_RECOVERY_BET_DELAY_MS: () => ICE_2F_RECOVERY_BET_DELAY_MS,
    ONEWIN2F_MAX_GALES: () => ONEWIN2F_MAX_GALES,
    ONEWIN2F_MESA_URL: () => ONEWIN2F_MESA_URL,
    ONEWIN2F_TABLE_ID: () => ONEWIN2F_TABLE_ID,
    ROTATING_ROOM_CROSSING_BET_DELAY_MS: () => ROTATING_ROOM_CROSSING_BET_DELAY_MS,
    ROTATING_ROOM_MESA_FIRST_CLICK_SETTLE_MS: () => ROTATING_ROOM_MESA_FIRST_CLICK_SETTLE_MS,
    createOneWin2fEngine: () => createOneWin2fEngine,
    default: () => onewin2f_strategy_entry_default,
    emptyIce2fStats: () => emptyIce2fStats,
    formatIce2fWatchLabel: () => formatIce2fWatchLabel,
    ice2fBetDelayUntilMs: () => ice2fBetDelayUntilMs,
    ice2fWatchLabelForMachine: () => ice2fWatchLabelForMachine
  });

  // src/lib/roulette/streetPairTrigger.ts
  var RED = /* @__PURE__ */ new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  function colorOf(n) {
    if (n === 0) return "Zero";
    return RED.has(n) ? "Vermelho" : "Preto";
  }
  function heightOf(n) {
    if (n === 0) return "Zero";
    return n <= 18 ? "Baixo" : "Alto";
  }
  function parityOf(n) {
    if (n === 0) return "Zero";
    return n % 2 === 0 ? "Par" : "Impar";
  }

  // src/lib/roulette/doisFatoresStrategy.ts
  var DOIS_FATORES_REFERENCE_INDEX = 4;
  var POST_DEFEAT_REARM_SPIN_COUNT = DOIS_FATORES_REFERENCE_INDEX + 1;
  function factorDisplayLabel(f) {
    switch (f.kind) {
      case "cor":
        return f.value === "Vermelho" ? "Vermelho" : "Preto";
      case "paridade":
        return f.value === "Par" ? "Par" : "\xCDmpar";
      case "altura":
        return f.value === "Baixo" ? "Baixo 1\u201318" : "Alto 19\u201336";
    }
  }
  function doisFatoresFactorLabel(f) {
    return factorDisplayLabel(f);
  }
  function doisFatoresExteriorCellKey(factor) {
    switch (factor.kind) {
      case "cor":
        return factor.value === "Vermelho" ? "red" : "black";
      case "paridade":
        return factor.value === "Par" ? "even" : "odd";
      case "altura":
        return factor.value === "Baixo" ? "low" : "high";
    }
  }

  // src/lib/roulette/pragmaticExteriorBetMap.ts
  function pragmaticExteriorBetKeyFromFactor(factor) {
    return doisFatoresExteriorCellKey(factor);
  }

  // extension-1win-cruzamento-2f/onewin-cor-paridade-strategy.ts
  var ONEWIN_CP_MAX_RECOVERY = 8;
  var ONEWIN_CP_BET_DELAY_MS = 6e3;
  var ONEWIN_CP_STAKE_UNITS = [1, 2, 4, 8, 16, 32, 64, 128, 256];
  var ONEWIN_CP_COMBOS = {
    "preto-impar": { id: "preto-impar", label: "Preto + \xCDmpar", color: "Preto", parity: "Impar" },
    "vermelho-par": { id: "vermelho-par", label: "Vermelho + Par", color: "Vermelho", parity: "Par" }
  };
  function defaultOneWinCpMachineState() {
    return {
      lastSpinHead: null,
      combo: null,
      recovery: 0,
      pendingRecovery: 0,
      triggerNumbers: null,
      cycle: null,
      betCommitInFlight: false,
      betCommitArmedHead: null
    };
  }
  function emptyRecoveryCounts(maxRecovery) {
    return Array.from({ length: Math.max(0, Math.floor(maxRecovery)) + 1 }, () => 0);
  }
  function emptyOneWinCpStats(maxRecovery = ONEWIN_CP_MAX_RECOVERY) {
    return {
      wins: 0,
      losses: 0,
      winsAtRecovery: emptyRecoveryCounts(maxRecovery),
      lossesAtRecovery: emptyRecoveryCounts(maxRecovery),
      pairIndication: {
        "preto-impar": { wins: 0, losses: 0 },
        "vermelho-par": { wins: 0, losses: 0 }
      },
      outcomeHistory: [],
      indicationOutcomeHistory: []
    };
  }
  function parseOneWinCpStats(raw, maxRecovery = ONEWIN_CP_MAX_RECOVERY) {
    const base = emptyOneWinCpStats(maxRecovery);
    if (!raw || typeof raw !== "object") return base;
    const o = raw;
    const wins = typeof o.wins === "number" && Number.isFinite(o.wins) ? Math.max(0, Math.floor(o.wins)) : 0;
    const losses = typeof o.losses === "number" && Number.isFinite(o.losses) ? Math.max(0, Math.floor(o.losses)) : 0;
    const pairIndication = { ...base.pairIndication };
    if (o.pairIndication && typeof o.pairIndication === "object") {
      for (const id of Object.keys(pairIndication)) {
        const slot = o.pairIndication[id];
        if (slot && typeof slot === "object") {
          pairIndication[id] = {
            wins: typeof slot.wins === "number" ? Math.max(0, Math.floor(slot.wins)) : 0,
            losses: typeof slot.losses === "number" ? Math.max(0, Math.floor(slot.losses)) : 0
          };
        }
      }
    }
    return {
      ...base,
      wins,
      losses,
      pairIndication,
      outcomeHistory: Array.isArray(o.outcomeHistory) ? o.outcomeHistory.filter((x) => x === "W" || x === "L").slice(-200) : [],
      indicationOutcomeHistory: Array.isArray(o.indicationOutcomeHistory) ? o.indicationOutcomeHistory.filter((x) => x === "W" || x === "L").slice(-200) : []
    };
  }
  function comboLabel(combo) {
    if (!combo) return "\u2014";
    return ONEWIN_CP_COMBOS[combo]?.label ?? combo;
  }
  function factorsForCombo(combo) {
    const meta = ONEWIN_CP_COMBOS[combo];
    return {
      factor1: { kind: "cor", value: meta.color },
      factor2: { kind: "paridade", value: meta.parity }
    };
  }
  function triggerComboFromLastTwo(a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    if (a === 0 || b === 0) return null;
    const colorA = colorOf(a);
    const colorB = colorOf(b);
    const heightA = heightOf(a);
    const heightB = heightOf(b);
    const parityA = parityOf(a);
    const parityB = parityOf(b);
    if (colorA === "Zero" || colorB === "Zero" || heightA === "Zero" || heightB === "Zero" || parityA === "Zero" || parityB === "Zero") {
      return null;
    }
    const sameColor = colorA === colorB;
    const sameHeight = heightA === heightB;
    const sameParity = parityA === parityB;
    const shared = Number(sameColor) + Number(sameHeight) + Number(sameParity);
    if (shared !== 1) return null;
    if (sameHeight) return null;
    if (sameParity) {
      return parityA === "Impar" ? "preto-impar" : "vermelho-par";
    }
    return colorA === "Preto" ? "preto-impar" : "vermelho-par";
  }
  function triggerComboFromHistory(historyNewestFirst) {
    if (historyNewestFirst.length < 2) return null;
    return triggerComboFromLastTwo(historyNewestFirst[0], historyNewestFirst[1]);
  }
  function factorHits(num, factor) {
    if (num === 0) return false;
    if (factor.kind === "cor") return colorOf(num) === factor.value;
    if (factor.kind === "paridade") return parityOf(num) === factor.value;
    return false;
  }
  function classifyComboRound(num, combo) {
    if (num === 0) return "L";
    const { factor1, factor2 } = factorsForCombo(combo);
    const hit1 = factorHits(num, factor1);
    const hit2 = factorHits(num, factor2);
    if (hit1 && hit2) return "W";
    if (!hit1 && !hit2) return "L";
    return "tie";
  }
  function oneWinCpStakeUnits(recovery) {
    const idx = Math.min(Math.max(0, Math.floor(recovery)), ONEWIN_CP_STAKE_UNITS.length - 1);
    return ONEWIN_CP_STAKE_UNITS[idx];
  }
  function oneWinCpDoubleClicks(recovery) {
    const idx = Math.min(Math.max(0, Math.floor(recovery)), ONEWIN_CP_STAKE_UNITS.length - 1);
    return idx;
  }
  function oneWinCpBetDelayMs(_recovery = 0, _immediate = false) {
    return ONEWIN_CP_BET_DELAY_MS;
  }
  function canPlaceOneWinCpBet(_recovery, lastLiveSpinAt, nowMs = Date.now()) {
    if (lastLiveSpinAt == null) return true;
    return nowMs - lastLiveSpinAt >= ONEWIN_CP_BET_DELAY_MS;
  }
  function spinHeadFromHistory(historyNewestFirst) {
    if (historyNewestFirst.length === 0) return "0";
    return `${historyNewestFirst.length}:${historyNewestFirst[0]}`;
  }
  function buildActiveFromCombo(combo, historyNewestFirst) {
    const newer = historyNewestFirst[0] ?? 0;
    const older = historyNewestFirst[1] ?? newer;
    const { factor1, factor2 } = factorsForCombo(combo);
    return {
      pairId: combo,
      axis: "cor-paridade",
      factor1,
      factor2,
      referenceNumber: newer,
      triggerNumber: newer,
      matchNumber: older,
      triggerNumbers: [newer, older],
      criticalPosition: 1,
      matchPosition: 2,
      armingDescription: `${comboLabel(combo)} \xB7 n\xBA${newer}\xB7${older}`
    };
  }
  function armCycle(machine, historyNewestFirst, head) {
    if (!machine.combo) {
      return { ...machine, cycle: null, lastSpinHead: head };
    }
    const recovery = Math.max(0, Math.floor(machine.recovery));
    return {
      ...machine,
      lastSpinHead: head,
      pendingRecovery: recovery,
      cycle: {
        active: buildActiveFromCombo(machine.combo, historyNewestFirst),
        armedHead: head,
        recovery,
        phase: "awaiting_bet",
        immediateBet: false
      },
      betCommitInFlight: false,
      betCommitArmedHead: null
    };
  }
  function applyTrigger(machine, historyNewestFirst) {
    const trigger = triggerComboFromHistory(historyNewestFirst);
    if (!trigger) return machine;
    const newer = historyNewestFirst[0];
    const older = historyNewestFirst[1];
    return {
      ...machine,
      combo: trigger,
      triggerNumbers: [newer, older]
    };
  }
  function bumpCount(counts, recovery, maxRecovery) {
    const next = counts.slice();
    while (next.length < maxRecovery + 1) next.push(0);
    const idx = Math.min(Math.max(0, Math.floor(recovery)), maxRecovery);
    next[idx] = (next[idx] ?? 0) + 1;
    return next;
  }
  function recordPair(stats, combo, kind) {
    const slot = stats.pairIndication[combo] ?? { wins: 0, losses: 0 };
    return {
      ...stats,
      pairIndication: {
        ...stats.pairIndication,
        [combo]: {
          wins: slot.wins + (kind === "win" ? 1 : 0),
          losses: slot.losses + (kind === "loss" ? 1 : 0)
        }
      }
    };
  }
  function primeOneWinCpMachineFromHistory(historyNewestFirst, restored) {
    const head = spinHeadFromHistory(historyNewestFirst);
    let machine = {
      ...defaultOneWinCpMachineState(),
      combo: restored?.combo ?? null,
      recovery: Math.max(0, Math.floor(restored?.recovery ?? restored?.pendingRecovery ?? 0)),
      pendingRecovery: Math.max(0, Math.floor(restored?.pendingRecovery ?? restored?.recovery ?? 0)),
      triggerNumbers: restored?.triggerNumbers ?? null
    };
    if (machine.recovery <= 0) {
      machine = applyTrigger(machine, historyNewestFirst);
    }
    if (machine.combo) {
      machine = armCycle(machine, historyNewestFirst, head);
    } else {
      machine = { ...machine, lastSpinHead: head, cycle: null };
    }
    return machine;
  }
  function tickOneWinCpPlacar(historyNewestFirst, machine, stats, maxRecovery = ONEWIN_CP_MAX_RECOVERY) {
    const cap = Math.max(0, Math.floor(maxRecovery));
    const head = spinHeadFromHistory(historyNewestFirst);
    let nextMachine = { ...machine };
    let nextStats = stats;
    let flash = null;
    let missedBetWindow = false;
    if (nextMachine.lastSpinHead === head) {
      if (nextMachine.combo && (!nextMachine.cycle || nextMachine.cycle.phase === "awaiting_bet")) {
        if (!nextMachine.cycle) {
          nextMachine = armCycle(nextMachine, historyNewestFirst, head);
        }
      }
      const active2 = nextMachine.cycle?.phase === "awaiting_bet" ? nextMachine.cycle.active : null;
      return {
        machine: nextMachine,
        stats: nextStats,
        globalActive: active2,
        globalRecovery: nextMachine.cycle?.recovery ?? nextMachine.recovery,
        flash: null,
        missedBetWindow: false
      };
    }
    const resultNumber = historyNewestFirst[0];
    if (nextMachine.cycle?.phase === "awaiting_bet" && nextMachine.cycle.armedHead !== head) {
      missedBetWindow = true;
      nextMachine = {
        ...nextMachine,
        cycle: null,
        betCommitInFlight: false,
        betCommitArmedHead: null
      };
    }
    if (nextMachine.cycle?.phase === "awaiting_result" && nextMachine.cycle.armedHead !== head && typeof resultNumber === "number") {
      const combo = nextMachine.cycle.active.pairId;
      const recovery = nextMachine.cycle.recovery;
      const outcome = classifyComboRound(resultNumber, combo);
      const { factor1, factor2 } = factorsForCombo(combo);
      if (outcome === "W") {
        nextStats = {
          ...nextStats,
          wins: nextStats.wins + 1,
          winsAtRecovery: bumpCount(nextStats.winsAtRecovery, recovery, cap),
          outcomeHistory: [...nextStats.outcomeHistory, "W"].slice(-200),
          indicationOutcomeHistory: [...nextStats.indicationOutcomeHistory, "W"].slice(-200)
        };
        nextStats = recordPair(nextStats, combo, "win");
        nextMachine = { ...nextMachine, recovery: 0, pendingRecovery: 0, cycle: null };
        flash = {
          resultNumber,
          won: true,
          kind: "win",
          recovery,
          factor1,
          factor2,
          pairId: combo
        };
      } else if (outcome === "tie") {
        nextMachine = { ...nextMachine, cycle: null };
        flash = {
          resultNumber,
          won: false,
          kind: "tie",
          recovery,
          factor1,
          factor2,
          pairId: combo
        };
      } else {
        const galeOn = cap > 0;
        const nextRecovery = galeOn ? recovery + 1 : 0;
        const finalLoss = !galeOn || nextRecovery > cap;
        nextStats = {
          ...nextStats,
          lossesAtRecovery: bumpCount(nextStats.lossesAtRecovery, recovery, cap),
          indicationOutcomeHistory: [...nextStats.indicationOutcomeHistory, "L"].slice(-200)
        };
        nextStats = recordPair(nextStats, combo, "loss");
        if (finalLoss) {
          nextStats = {
            ...nextStats,
            losses: nextStats.losses + 1,
            outcomeHistory: [...nextStats.outcomeHistory, "L"].slice(-200)
          };
          nextMachine = { ...nextMachine, recovery: 0, pendingRecovery: 0, cycle: null };
        } else {
          nextMachine = {
            ...nextMachine,
            recovery: nextRecovery,
            pendingRecovery: nextRecovery,
            cycle: null
          };
        }
        flash = {
          resultNumber,
          won: false,
          kind: "loss",
          recovery,
          factor1,
          factor2,
          pairId: combo
        };
      }
    }
    if (nextMachine.recovery <= 0) {
      nextMachine = applyTrigger(nextMachine, historyNewestFirst);
    }
    if (nextMachine.combo) {
      nextMachine = armCycle(nextMachine, historyNewestFirst, head);
    } else {
      nextMachine = {
        ...nextMachine,
        lastSpinHead: head,
        cycle: null,
        betCommitInFlight: false,
        betCommitArmedHead: null
      };
    }
    const active = nextMachine.cycle?.phase === "awaiting_bet" ? nextMachine.cycle.active : null;
    return {
      machine: nextMachine,
      stats: nextStats,
      globalActive: active,
      globalRecovery: nextMachine.cycle?.recovery ?? nextMachine.recovery,
      flash,
      missedBetWindow
    };
  }
  function formatOneWinCpWatchLabel(machine) {
    if (!machine?.combo) return "Aguarda gatilho cor/paridade";
    const nums = machine.triggerNumbers;
    const numHint = nums ? ` \xB7 n\xBA${nums[0]}\xB7${nums[1]}` : "";
    return `${comboLabel(machine.combo)}${numHint}`;
  }

  // extension-1win-cruzamento-2f/onewin2f-strategy-entry.ts
  var ONEWIN2F_TABLE_ID = 237;
  var ONEWIN2F_MESA_URL = "https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette";
  var ONEWIN2F_MAX_GALES = ONEWIN_CP_MAX_RECOVERY;
  var ROTATING_ROOM_MESA_FIRST_CLICK_SETTLE_MS = ONEWIN_CP_BET_DELAY_MS;
  var ROTATING_ROOM_CROSSING_BET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;
  var ICE_2F_BET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;
  var ICE_2F_FIRST_BET_SETTLE_MS = ONEWIN_CP_BET_DELAY_MS;
  var ICE_2F_IMMEDIATE_REBET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;
  var ICE_2F_MAX_RECOVERY = ONEWIN_CP_MAX_RECOVERY;
  var ICE_2F_RECOVERY_BET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;
  var BASE_STAKE = 0.5;
  var COMBO_IDS = /* @__PURE__ */ new Set(["preto-impar", "vermelho-par"]);
  function clampMaxRecovery(value, fallback = ONEWIN_CP_MAX_RECOVERY) {
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n)) return Math.max(0, Math.floor(fallback));
    return Math.min(ONEWIN_CP_MAX_RECOVERY, Math.max(0, Math.floor(n)));
  }
  function parseCombo(value) {
    return typeof value === "string" && COMBO_IDS.has(value) ? value : null;
  }
  function createOneWin2fEngine(options = {}) {
    const maxRecovery = clampMaxRecovery(options.maxRecovery);
    let machine = defaultOneWinCpMachineState();
    let pendingRestore = options.initialMachine ?? null;
    if (options.initialMachine) {
      const saved = options.initialMachine;
      machine = {
        ...machine,
        lastSpinHead: saved.lastSpinHead ?? null,
        combo: parseCombo(saved.combo),
        recovery: typeof saved.recovery === "number" && Number.isFinite(saved.recovery) ? Math.max(0, Math.floor(saved.recovery)) : 0,
        pendingRecovery: typeof saved.pendingRecovery === "number" && Number.isFinite(saved.pendingRecovery) ? Math.max(0, Math.floor(saved.pendingRecovery)) : 0
      };
    }
    let stats = options.initialStats != null ? parseOneWinCpStats(options.initialStats, maxRecovery) : emptyOneWinCpStats(maxRecovery);
    let history = [];
    let lastGameId = null;
    let spinBaselined = false;
    let liveSpinSeen = false;
    let lastLiveSpinAt = null;
    function runTick() {
      const tick = tickOneWinCpPlacar(history, machine, stats, maxRecovery);
      machine = tick.machine;
      stats = tick.stats;
      return {
        active: tick.globalActive,
        recovery: tick.globalRecovery,
        machine: tick.machine,
        stats: tick.stats,
        flash: tick.flash,
        missedBetWindow: tick.missedBetWindow === true
      };
    }
    function ingestHistorySnapshot(spins) {
      if (liveSpinSeen) return null;
      history = spins.map((s) => s.number);
      if (spins[0]) {
        lastGameId = spins[0].gameId;
        spinBaselined = true;
      }
      const restored = pendingRestore;
      pendingRestore = null;
      machine = primeOneWinCpMachineFromHistory(history, {
        combo: parseCombo(restored?.combo) ?? machine.combo,
        recovery: typeof restored?.pendingRecovery === "number" ? restored.pendingRecovery : typeof restored?.recovery === "number" ? restored.recovery : machine.recovery,
        pendingRecovery: typeof restored?.pendingRecovery === "number" ? restored.pendingRecovery : machine.pendingRecovery
      });
      lastLiveSpinAt = Date.now();
      return {
        active: machine.cycle?.phase === "awaiting_bet" ? machine.cycle.active : null,
        recovery: machine.cycle?.recovery ?? machine.recovery,
        machine,
        stats,
        flash: null,
        missedBetWindow: false
      };
    }
    function ingestSpin(number, gameId, replay = false) {
      if (!spinBaselined) {
        lastGameId = gameId;
        spinBaselined = true;
      }
      if (lastGameId === gameId && !replay) return null;
      lastGameId = gameId;
      liveSpinSeen = true;
      lastLiveSpinAt = Date.now();
      history.unshift(number);
      if (history.length > 40) history.length = 40;
      return runTick();
    }
    function canPlaceBet(nowMs = Date.now()) {
      if (!machine.cycle || machine.cycle.phase !== "awaiting_bet") return false;
      return canPlaceOneWinCpBet(machine.cycle.recovery, lastLiveSpinAt, nowMs);
    }
    function beginBetCommit() {
      if (!machine.cycle || machine.cycle.phase !== "awaiting_bet") return false;
      machine = {
        ...machine,
        betCommitInFlight: true,
        betCommitArmedHead: machine.cycle.armedHead
      };
      return true;
    }
    function abortBetCommit() {
      if (!machine.betCommitInFlight && machine.betCommitArmedHead == null) return;
      machine = {
        ...machine,
        betCommitInFlight: false,
        betCommitArmedHead: null
      };
    }
    function markBetPlaced() {
      if (!machine.cycle || machine.cycle.phase !== "awaiting_bet") {
        machine = {
          ...machine,
          betCommitInFlight: false,
          betCommitArmedHead: null
        };
        return false;
      }
      if (machine.betCommitArmedHead != null && machine.cycle.armedHead !== machine.betCommitArmedHead) {
        machine = {
          ...machine,
          betCommitInFlight: false,
          betCommitArmedHead: null
        };
        return false;
      }
      machine = {
        ...machine,
        betCommitInFlight: false,
        betCommitArmedHead: null,
        cycle: { ...machine.cycle, phase: "awaiting_result", immediateBet: false }
      };
      return true;
    }
    function buildBridgePayload(mesaEmbedUrl = ONEWIN2F_MESA_URL) {
      if (!machine.cycle || machine.cycle.phase !== "awaiting_bet") return null;
      if (!canPlaceBet()) return null;
      const { active, recovery } = machine.cycle;
      const units = oneWinCpStakeUnits(recovery);
      const doubles = oneWinCpDoubleClicks(recovery);
      const signalId = `onewin2f:${active.pairId}:r${recovery}:h${machine.cycle.armedHead}`;
      const f1Key = pragmaticExteriorBetKeyFromFactor(active.factor1);
      const f2Key = pragmaticExteriorBetKeyFromFactor(active.factor2);
      const f1Label = doisFatoresFactorLabel(active.factor1);
      const f2Label = doisFatoresFactorLabel(active.factor2);
      const stakeAmount = BASE_STAKE * units;
      const betDelayUntilMs = (lastLiveSpinAt ?? Date.now()) + ONEWIN_CP_BET_DELAY_MS;
      const galeSuffix = recovery > 0 ? ` \xB7 gale ${recovery}` : " \xB7 entrada";
      const actions = [
        {
          kind: "click",
          target: "factor-1",
          label: f1Label,
          reason: `1win cor/paridade \xB7 ${f1Label}${galeSuffix}`
        },
        {
          kind: "click",
          target: "factor-2",
          label: f2Label,
          reason: `1win cor/paridade \xB7 ${f2Label}${galeSuffix}`
        }
      ];
      for (let i = 0; i < doubles; i++) {
        actions.push({
          kind: "click",
          target: "repeat-bet",
          label: "Dobrar",
          reason: `1win cor/paridade \xB7 Dobrar ${i + 1}/${doubles}${galeSuffix}`
        });
      }
      return {
        type: "game-odds-glow/rotating-room-extension",
        version: 1,
        fingerprint: signalId,
        actions,
        context: {
          sessionMode: "active",
          prepareTableId: null,
          currentTableId: ONEWIN2F_TABLE_ID,
          mesaEmbedUrl: mesaEmbedUrl ?? ONEWIN2F_MESA_URL,
          mesaProvider: "outro",
          factor1Label: f1Label,
          factor2Label: f2Label,
          factor1BetKey: f1Key,
          factor2BetKey: f2Key,
          singleFactorMode: false,
          signalId,
          armedHead: machine.cycle.armedHead,
          pairId: active.pairId,
          stakeAmount,
          units,
          chipClicks: 1,
          useDoubleGale: true,
          doubleClicks: doubles,
          currentRecovery: recovery,
          baseStake: BASE_STAKE,
          maxRecovery,
          executionMode: null,
          strategy: "onewin2fcruzamento",
          rotativaTrigger: "critical",
          betDelayUntilMs,
          mesaCatalog: []
        }
      };
    }
    return {
      tableId: ONEWIN2F_TABLE_ID,
      ingestHistorySnapshot,
      ingestSpin,
      runTick,
      buildBridgePayload,
      canPlaceBet,
      beginBetCommit,
      abortBetCommit,
      markBetPlaced,
      dropCycleIfPairDisabled: () => false,
      getState: () => ({
        machine,
        stats,
        history,
        lastLiveSpinAt,
        maxRecovery
      }),
      resetStats() {
        stats = emptyOneWinCpStats(maxRecovery);
      },
      reset() {
        machine = defaultOneWinCpMachineState();
        stats = emptyOneWinCpStats(maxRecovery);
        history = [];
        lastGameId = null;
        spinBaselined = false;
        liveSpinSeen = false;
        lastLiveSpinAt = null;
        pendingRestore = null;
      }
    };
  }
  function ice2fBetDelayUntilMs(_recovery, lastSpinAt, _immediate = false) {
    return (lastSpinAt ?? Date.now()) + ONEWIN_CP_BET_DELAY_MS;
  }
  function emptyIce2fStats(maxRecovery = ONEWIN_CP_MAX_RECOVERY) {
    return emptyOneWinCpStats(maxRecovery);
  }
  function ice2fWatchLabelForMachine(machine) {
    return formatOneWinCpWatchLabel(machine);
  }
  function formatIce2fWatchLabel(machineOrWatch) {
    if (machineOrWatch && typeof machineOrWatch === "object" && "combo" in machineOrWatch) {
      return formatOneWinCpWatchLabel(machineOrWatch);
    }
    return "Aguarda gatilho cor/paridade";
  }
  var KNOWN_COMBOS = [
    { id: "preto-impar", label: ONEWIN_CP_COMBOS["preto-impar"].label, positions: [1, 2] },
    { id: "vermelho-par", label: ONEWIN_CP_COMBOS["vermelho-par"].label, positions: [1, 2] }
  ];
  var api = {
    ONEWIN2F_TABLE_ID,
    ONEWIN2F_MESA_URL,
    ONEWIN2F_MAX_GALES,
    ICE_2F_BET_DELAY_MS,
    ICE_2F_FIRST_BET_SETTLE_MS,
    ICE_2F_IMMEDIATE_REBET_DELAY_MS,
    ICE_2F_MAX_RECOVERY,
    ICE_2F_RECOVERY_BET_DELAY_MS,
    ROTATING_ROOM_MESA_FIRST_CLICK_SETTLE_MS,
    ROTATING_ROOM_CROSSING_BET_DELAY_MS,
    emptyIce2fStats,
    formatIce2fWatchLabel,
    ice2fWatchLabelForMachine,
    ice2fBetDelayMs: oneWinCpBetDelayMs,
    ice2fBetDelayUntilMs,
    ice2fDoubleClicks: oneWinCpDoubleClicks,
    ice2fStakeUnits: oneWinCpStakeUnits,
    ICE_2F_KNOWN_COMPARE_PAIRS: KNOWN_COMBOS,
    ICE_2F_DEFAULT_ENABLED_PAIR_IDS: ["preto-impar", "vermelho-par"],
    ice2fPairLabel: (id) => comboLabel(parseCombo(id)),
    applyIce2fEnabledPairIds: () => void 0,
    createOneWin2fEngine
  };
  if (typeof globalThis !== "undefined") {
    globalThis.SinglestakeOneWin2f = api;
  }
  var onewin2f_strategy_entry_default = api;
  return __toCommonJS(onewin2f_strategy_entry_exports);
})();
