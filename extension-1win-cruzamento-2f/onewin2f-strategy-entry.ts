/**
 * Bundle entry — motor 1win cor/paridade para extensão Chrome.
 */
import { doisFatoresFactorLabel } from "../src/lib/roulette/doisFatoresStrategy";
import { pragmaticExteriorBetKeyFromFactor } from "../src/lib/roulette/pragmaticExteriorBetMap";
import {
  canPlaceOneWinCpBet,
  comboLabel,
  defaultOneWinCpMachineState,
  emptyOneWinCpStats,
  formatOneWinCpWatchLabel,
  ONEWIN_CP_BET_DELAY_MS,
  ONEWIN_CP_COMBOS,
  ONEWIN_CP_MAX_RECOVERY,
  oneWinCpBetDelayMs,
  oneWinCpDoubleClicks,
  oneWinCpStakeUnits,
  parseOneWinCpStats,
  primeOneWinCpMachineFromHistory,
  tickOneWinCpPlacar,
  type OneWinCpActive,
  type OneWinCpComboId,
  type OneWinCpCyclePhase,
  type OneWinCpMachineState,
  type OneWinCpStats,
} from "./onewin-cor-paridade-strategy";

export const ONEWIN2F_TABLE_ID = 237;
export const ONEWIN2F_MESA_URL =
  "https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette";
export const ONEWIN2F_MAX_GALES = ONEWIN_CP_MAX_RECOVERY;
export const ROTATING_ROOM_MESA_FIRST_CLICK_SETTLE_MS = ONEWIN_CP_BET_DELAY_MS;
export const ROTATING_ROOM_CROSSING_BET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;
export const ICE_2F_BET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;
export const ICE_2F_FIRST_BET_SETTLE_MS = ONEWIN_CP_BET_DELAY_MS;
export const ICE_2F_IMMEDIATE_REBET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;
export const ICE_2F_MAX_RECOVERY = ONEWIN_CP_MAX_RECOVERY;
export const ICE_2F_RECOVERY_BET_DELAY_MS = ONEWIN_CP_BET_DELAY_MS;

const BASE_STAKE = 0.5;
const COMBO_IDS = new Set<OneWinCpComboId>(["preto-impar", "vermelho-par"]);

export type OneWin2fPersistedMachine = {
  lastSpinHead?: string | null;
  recovery?: number;
  phase?: OneWinCpCyclePhase | null;
  combo?: OneWinCpComboId | null;
  pendingRecovery?: number;
  triggerNumbers?: readonly [number, number] | null;
};

export type CreateOneWin2fEngineOptions = {
  maxRecovery?: number;
  initialStats?: OneWinCpStats | null;
  initialMachine?: OneWin2fPersistedMachine | null;
};

function clampMaxRecovery(value: unknown, fallback = ONEWIN_CP_MAX_RECOVERY): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return Math.max(0, Math.floor(fallback));
  return Math.min(ONEWIN_CP_MAX_RECOVERY, Math.max(0, Math.floor(n)));
}

function parseCombo(value: unknown): OneWinCpComboId | null {
  return typeof value === "string" && COMBO_IDS.has(value as OneWinCpComboId)
    ? (value as OneWinCpComboId)
    : null;
}

export type OneWin2fEngineSpinResult = {
  active: OneWinCpActive | null;
  recovery: number;
  machine: OneWinCpMachineState;
  stats: OneWinCpStats;
  flash: ReturnType<typeof tickOneWinCpPlacar>["flash"];
  missedBetWindow?: boolean;
};

export function createOneWin2fEngine(options: CreateOneWin2fEngineOptions = {}) {
  const maxRecovery = clampMaxRecovery(options.maxRecovery);
  let machine = defaultOneWinCpMachineState();
  let pendingRestore: OneWin2fPersistedMachine | null = options.initialMachine ?? null;
  if (options.initialMachine) {
    const saved = options.initialMachine;
    machine = {
      ...machine,
      lastSpinHead: saved.lastSpinHead ?? null,
      combo: parseCombo(saved.combo),
      recovery:
        typeof saved.recovery === "number" && Number.isFinite(saved.recovery)
          ? Math.max(0, Math.floor(saved.recovery))
          : 0,
      pendingRecovery:
        typeof saved.pendingRecovery === "number" && Number.isFinite(saved.pendingRecovery)
          ? Math.max(0, Math.floor(saved.pendingRecovery))
          : 0,
    };
  }
  let stats =
    options.initialStats != null
      ? parseOneWinCpStats(options.initialStats, maxRecovery)
      : emptyOneWinCpStats(maxRecovery);
  let history: number[] = [];
  let lastGameId: string | null = null;
  let spinBaselined = false;
  let liveSpinSeen = false;
  let lastLiveSpinAt: number | null = null;

  function runTick(): OneWin2fEngineSpinResult {
    const tick = tickOneWinCpPlacar(history, machine, stats, maxRecovery);
    machine = tick.machine;
    stats = tick.stats;
    return {
      active: tick.globalActive,
      recovery: tick.globalRecovery,
      machine: tick.machine,
      stats: tick.stats,
      flash: tick.flash,
      missedBetWindow: tick.missedBetWindow === true,
    };
  }

  function ingestHistorySnapshot(spins: { number: number; gameId: string }[]) {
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
      recovery:
        typeof restored?.pendingRecovery === "number"
          ? restored.pendingRecovery
          : typeof restored?.recovery === "number"
            ? restored.recovery
            : machine.recovery,
      pendingRecovery:
        typeof restored?.pendingRecovery === "number"
          ? restored.pendingRecovery
          : machine.pendingRecovery,
    });
    lastLiveSpinAt = Date.now();
    return {
      active: machine.cycle?.phase === "awaiting_bet" ? machine.cycle.active : null,
      recovery: machine.cycle?.recovery ?? machine.recovery,
      machine,
      stats,
      flash: null,
      missedBetWindow: false,
    };
  }

  function ingestSpin(number: number, gameId: string, replay = false) {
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

  function canPlaceBet(nowMs = Date.now()): boolean {
    if (!machine.cycle || machine.cycle.phase !== "awaiting_bet") return false;
    return canPlaceOneWinCpBet(machine.cycle.recovery, lastLiveSpinAt, nowMs);
  }

  function beginBetCommit() {
    if (!machine.cycle || machine.cycle.phase !== "awaiting_bet") return false;
    machine = {
      ...machine,
      betCommitInFlight: true,
      betCommitArmedHead: machine.cycle.armedHead,
    };
    return true;
  }

  function abortBetCommit() {
    if (!machine.betCommitInFlight && machine.betCommitArmedHead == null) return;
    machine = {
      ...machine,
      betCommitInFlight: false,
      betCommitArmedHead: null,
    };
  }

  function markBetPlaced() {
    if (!machine.cycle || machine.cycle.phase !== "awaiting_bet") {
      machine = {
        ...machine,
        betCommitInFlight: false,
        betCommitArmedHead: null,
      };
      return false;
    }
    if (
      machine.betCommitArmedHead != null &&
      machine.cycle.armedHead !== machine.betCommitArmedHead
    ) {
      machine = {
        ...machine,
        betCommitInFlight: false,
        betCommitArmedHead: null,
      };
      return false;
    }
    machine = {
      ...machine,
      betCommitInFlight: false,
      betCommitArmedHead: null,
      cycle: { ...machine.cycle, phase: "awaiting_result", immediateBet: false },
    };
    return true;
  }

  function buildBridgePayload(mesaEmbedUrl: string | null = ONEWIN2F_MESA_URL) {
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
    const galeSuffix = recovery > 0 ? ` · gale ${recovery}` : " · entrada";

    const actions: Array<{
      kind: "click";
      target: "factor-1" | "factor-2" | "repeat-bet";
      label: string;
      reason: string;
    }> = [
      {
        kind: "click",
        target: "factor-1",
        label: f1Label,
        reason: `1win cor/paridade · ${f1Label}${galeSuffix}`,
      },
      {
        kind: "click",
        target: "factor-2",
        label: f2Label,
        reason: `1win cor/paridade · ${f2Label}${galeSuffix}`,
      },
    ];
    for (let i = 0; i < doubles; i++) {
      actions.push({
        kind: "click",
        target: "repeat-bet",
        label: "Dobrar",
        reason: `1win cor/paridade · Dobrar ${i + 1}/${doubles}${galeSuffix}`,
      });
    }

    return {
      type: "game-odds-glow/rotating-room-extension" as const,
      version: 1 as const,
      fingerprint: signalId,
      actions,
      context: {
        sessionMode: "active" as const,
        prepareTableId: null,
        currentTableId: ONEWIN2F_TABLE_ID,
        mesaEmbedUrl: mesaEmbedUrl ?? ONEWIN2F_MESA_URL,
        mesaProvider: "outro" as const,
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
        strategy: "onewin2fcruzamento" as const,
        rotativaTrigger: "critical" as const,
        betDelayUntilMs,
        mesaCatalog: [],
      },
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
      maxRecovery,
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
    },
  };
}

function ice2fBetDelayUntilMs(
  _recovery: number,
  lastSpinAt: number | null,
  _immediate = false,
): number {
  return (lastSpinAt ?? Date.now()) + ONEWIN_CP_BET_DELAY_MS;
}

function emptyIce2fStats(maxRecovery = ONEWIN_CP_MAX_RECOVERY) {
  return emptyOneWinCpStats(maxRecovery);
}

function ice2fWatchLabelForMachine(machine: OneWinCpMachineState) {
  return formatOneWinCpWatchLabel(machine);
}

function formatIce2fWatchLabel(machineOrWatch: unknown) {
  if (machineOrWatch && typeof machineOrWatch === "object" && "combo" in (machineOrWatch as object)) {
    return formatOneWinCpWatchLabel(machineOrWatch as OneWinCpMachineState);
  }
  return "Aguarda gatilho cor/paridade";
}

const KNOWN_COMBOS = [
  { id: "preto-impar", label: ONEWIN_CP_COMBOS["preto-impar"].label, positions: [1, 2] as const },
  { id: "vermelho-par", label: ONEWIN_CP_COMBOS["vermelho-par"].label, positions: [1, 2] as const },
];

const api = {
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
  ice2fPairLabel: (id: string) => comboLabel(parseCombo(id)),
  applyIce2fEnabledPairIds: () => undefined,
  createOneWin2fEngine,
};

export {
  emptyIce2fStats,
  formatIce2fWatchLabel,
  ice2fWatchLabelForMachine,
  ice2fBetDelayUntilMs,
};

if (typeof globalThis !== "undefined") {
  (globalThis as unknown as { SinglestakeOneWin2f?: typeof api }).SinglestakeOneWin2f = api;
}

export default api;
