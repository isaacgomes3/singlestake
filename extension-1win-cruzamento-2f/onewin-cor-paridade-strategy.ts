/**
 * 1win Portuguese Roulette — combinação persistente cor + paridade.
 *
 * Combinações: Preto+Ímpar e Vermelho+Par.
 * Gatilho: os dois últimos números partilham exactamente um factor (cor, altura ou paridade).
 * Só altura em comum não abre combinação nova. Zero num dos dois últimos não forma gatilho.
 * Com gale pendente, derrota e zero mantêm a combinação; a troca de padrão
 * só ocorre quando não há gale pendente.
 */

import { colorOf, heightOf, parityOf } from "../src/lib/roulette/streetPairTrigger";
import type { DoisFatoresFactor } from "../src/lib/roulette/doisFatoresStrategy";

export const ONEWIN_CP_MAX_RECOVERY = 8;
export const ONEWIN_CP_BET_DELAY_MS = 6_000;
/** Entrada 1u; cada gale dobra: 2, 4, 8, …, 256. Cliques em Dobrar = recovery. */
export const ONEWIN_CP_STAKE_UNITS = [1, 2, 4, 8, 16, 32, 64, 128, 256] as const;

export type OneWinCpComboId = "preto-impar" | "vermelho-par";
export type OneWinCpCyclePhase = "awaiting_bet" | "awaiting_result";
export type OneWinCpOutcome = "W" | "L" | "tie";

export type OneWinCpActive = {
  pairId: OneWinCpComboId;
  axis: "cor-paridade";
  factor1: DoisFatoresFactor;
  factor2: DoisFatoresFactor;
  referenceNumber: number;
  triggerNumber: number;
  matchNumber: number;
  triggerNumbers: readonly [number, number];
  criticalPosition: number;
  matchPosition: number;
  armingDescription: string;
};

export type OneWinCpCycle = {
  active: OneWinCpActive;
  armedHead: string;
  recovery: number;
  phase: OneWinCpCyclePhase;
  immediateBet?: boolean;
};

export type OneWinCpMachineState = {
  lastSpinHead: string | null;
  combo: OneWinCpComboId | null;
  recovery: number;
  pendingRecovery: number;
  triggerNumbers: readonly [number, number] | null;
  cycle: OneWinCpCycle | null;
  betCommitInFlight: boolean;
  betCommitArmedHead: string | null;
};

export type OneWinCpPairSlot = { wins: number; losses: number };

export type OneWinCpStats = {
  wins: number;
  losses: number;
  winsAtRecovery: number[];
  lossesAtRecovery: number[];
  pairIndication: Record<OneWinCpComboId, OneWinCpPairSlot>;
  outcomeHistory: Array<"W" | "L">;
  indicationOutcomeHistory: Array<"W" | "L">;
};

export type OneWinCpFlash = {
  resultNumber: number;
  won: boolean;
  kind: "win" | "loss" | "tie";
  recovery: number;
  factor1: DoisFatoresFactor;
  factor2: DoisFatoresFactor;
  pairId: OneWinCpComboId;
};

export const ONEWIN_CP_COMBOS: Record<
  OneWinCpComboId,
  { id: OneWinCpComboId; label: string; color: "Preto" | "Vermelho"; parity: "Impar" | "Par" }
> = {
  "preto-impar": { id: "preto-impar", label: "Preto + Ímpar", color: "Preto", parity: "Impar" },
  "vermelho-par": { id: "vermelho-par", label: "Vermelho + Par", color: "Vermelho", parity: "Par" },
};

export function defaultOneWinCpMachineState(): OneWinCpMachineState {
  return {
    lastSpinHead: null,
    combo: null,
    recovery: 0,
    pendingRecovery: 0,
    triggerNumbers: null,
    cycle: null,
    betCommitInFlight: false,
    betCommitArmedHead: null,
  };
}

function emptyRecoveryCounts(maxRecovery: number): number[] {
  return Array.from({ length: Math.max(0, Math.floor(maxRecovery)) + 1 }, () => 0);
}

export function emptyOneWinCpStats(maxRecovery = ONEWIN_CP_MAX_RECOVERY): OneWinCpStats {
  return {
    wins: 0,
    losses: 0,
    winsAtRecovery: emptyRecoveryCounts(maxRecovery),
    lossesAtRecovery: emptyRecoveryCounts(maxRecovery),
    pairIndication: {
      "preto-impar": { wins: 0, losses: 0 },
      "vermelho-par": { wins: 0, losses: 0 },
    },
    outcomeHistory: [],
    indicationOutcomeHistory: [],
  };
}

export function parseOneWinCpStats(raw: unknown, maxRecovery = ONEWIN_CP_MAX_RECOVERY): OneWinCpStats {
  const base = emptyOneWinCpStats(maxRecovery);
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Partial<OneWinCpStats>;
  const wins = typeof o.wins === "number" && Number.isFinite(o.wins) ? Math.max(0, Math.floor(o.wins)) : 0;
  const losses =
    typeof o.losses === "number" && Number.isFinite(o.losses) ? Math.max(0, Math.floor(o.losses)) : 0;
  const pairIndication = { ...base.pairIndication };
  if (o.pairIndication && typeof o.pairIndication === "object") {
    for (const id of Object.keys(pairIndication) as OneWinCpComboId[]) {
      const slot = o.pairIndication[id];
      if (slot && typeof slot === "object") {
        pairIndication[id] = {
          wins: typeof slot.wins === "number" ? Math.max(0, Math.floor(slot.wins)) : 0,
          losses: typeof slot.losses === "number" ? Math.max(0, Math.floor(slot.losses)) : 0,
        };
      }
    }
  }
  return {
    ...base,
    wins,
    losses,
    pairIndication,
    outcomeHistory: Array.isArray(o.outcomeHistory)
      ? o.outcomeHistory.filter((x): x is "W" | "L" => x === "W" || x === "L").slice(-200)
      : [],
    indicationOutcomeHistory: Array.isArray(o.indicationOutcomeHistory)
      ? o.indicationOutcomeHistory.filter((x): x is "W" | "L" => x === "W" || x === "L").slice(-200)
      : [],
  };
}

export function comboLabel(combo: OneWinCpComboId | null | undefined): string {
  if (!combo) return "—";
  return ONEWIN_CP_COMBOS[combo]?.label ?? combo;
}

export function factorsForCombo(combo: OneWinCpComboId): {
  factor1: DoisFatoresFactor;
  factor2: DoisFatoresFactor;
} {
  const meta = ONEWIN_CP_COMBOS[combo];
  return {
    factor1: { kind: "cor", value: meta.color },
    factor2: { kind: "paridade", value: meta.parity },
  };
}

/**
 * Os dois últimos números (qualquer ordem). Devolve a combinação do gatilho
 * só quando partilham exactamente um factor entre cor, altura e paridade.
 * Só baixo ou só alto não abre combinação: a altura sozinha não define
 * Preto+Ímpar nem Vermelho+Par.
 */
export function triggerComboFromLastTwo(a: number, b: number): OneWinCpComboId | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === 0 || b === 0) return null;
  const colorA = colorOf(a);
  const colorB = colorOf(b);
  const heightA = heightOf(a);
  const heightB = heightOf(b);
  const parityA = parityOf(a);
  const parityB = parityOf(b);
  if (
    colorA === "Zero" ||
    colorB === "Zero" ||
    heightA === "Zero" ||
    heightB === "Zero" ||
    parityA === "Zero" ||
    parityB === "Zero"
  ) {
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

export function triggerComboFromHistory(historyNewestFirst: readonly number[]): OneWinCpComboId | null {
  if (historyNewestFirst.length < 2) return null;
  return triggerComboFromLastTwo(historyNewestFirst[0]!, historyNewestFirst[1]!);
}

function factorHits(num: number, factor: DoisFatoresFactor): boolean {
  if (num === 0) return false;
  if (factor.kind === "cor") return colorOf(num) === factor.value;
  if (factor.kind === "paridade") return parityOf(num) === factor.value;
  return false;
}

export function classifyComboRound(num: number, combo: OneWinCpComboId): OneWinCpOutcome {
  if (num === 0) return "L";
  const { factor1, factor2 } = factorsForCombo(combo);
  const hit1 = factorHits(num, factor1);
  const hit2 = factorHits(num, factor2);
  if (hit1 && hit2) return "W";
  if (!hit1 && !hit2) return "L";
  return "tie";
}

export function oneWinCpStakeUnits(recovery: number): number {
  const idx = Math.min(Math.max(0, Math.floor(recovery)), ONEWIN_CP_STAKE_UNITS.length - 1);
  return ONEWIN_CP_STAKE_UNITS[idx]!;
}

export function oneWinCpDoubleClicks(recovery: number): number {
  const idx = Math.min(Math.max(0, Math.floor(recovery)), ONEWIN_CP_STAKE_UNITS.length - 1);
  return idx;
}

export function oneWinCpBetDelayMs(_recovery = 0, _immediate = false): number {
  return ONEWIN_CP_BET_DELAY_MS;
}

export function canPlaceOneWinCpBet(
  _recovery: number,
  lastLiveSpinAt: number | null,
  nowMs = Date.now(),
): boolean {
  if (lastLiveSpinAt == null) return true;
  return nowMs - lastLiveSpinAt >= ONEWIN_CP_BET_DELAY_MS;
}

export function spinHeadFromHistory(historyNewestFirst: readonly number[]): string {
  if (historyNewestFirst.length === 0) return "0";
  return `${historyNewestFirst.length}:${historyNewestFirst[0]}`;
}

export function buildActiveFromCombo(
  combo: OneWinCpComboId,
  historyNewestFirst: readonly number[],
): OneWinCpActive {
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
    armingDescription: `${comboLabel(combo)} · nº${newer}·${older}`,
  };
}

function armCycle(
  machine: OneWinCpMachineState,
  historyNewestFirst: readonly number[],
  head: string,
): OneWinCpMachineState {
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
      immediateBet: false,
    },
    betCommitInFlight: false,
    betCommitArmedHead: null,
  };
}

function applyTrigger(
  machine: OneWinCpMachineState,
  historyNewestFirst: readonly number[],
): OneWinCpMachineState {
  const trigger = triggerComboFromHistory(historyNewestFirst);
  if (!trigger) return machine;
  const newer = historyNewestFirst[0]!;
  const older = historyNewestFirst[1]!;
  return {
    ...machine,
    combo: trigger,
    triggerNumbers: [newer, older],
  };
}

function bumpCount(counts: number[], recovery: number, maxRecovery: number): number[] {
  const next = counts.slice();
  while (next.length < maxRecovery + 1) next.push(0);
  const idx = Math.min(Math.max(0, Math.floor(recovery)), maxRecovery);
  next[idx] = (next[idx] ?? 0) + 1;
  return next;
}

function recordPair(
  stats: OneWinCpStats,
  combo: OneWinCpComboId,
  kind: "win" | "loss",
): OneWinCpStats {
  const slot = stats.pairIndication[combo] ?? { wins: 0, losses: 0 };
  return {
    ...stats,
    pairIndication: {
      ...stats.pairIndication,
      [combo]: {
        wins: slot.wins + (kind === "win" ? 1 : 0),
        losses: slot.losses + (kind === "loss" ? 1 : 0),
      },
    },
  };
}

export type OneWinCpTickResult = {
  machine: OneWinCpMachineState;
  stats: OneWinCpStats;
  globalActive: OneWinCpActive | null;
  globalRecovery: number;
  flash: OneWinCpFlash | null;
  missedBetWindow: boolean;
};

export function primeOneWinCpMachineFromHistory(
  historyNewestFirst: readonly number[],
  restored?: Partial<OneWinCpMachineState> | null,
): OneWinCpMachineState {
  const head = spinHeadFromHistory(historyNewestFirst);
  let machine: OneWinCpMachineState = {
    ...defaultOneWinCpMachineState(),
    combo: restored?.combo ?? null,
    recovery: Math.max(0, Math.floor(restored?.recovery ?? restored?.pendingRecovery ?? 0)),
    pendingRecovery: Math.max(0, Math.floor(restored?.pendingRecovery ?? restored?.recovery ?? 0)),
    triggerNumbers: restored?.triggerNumbers ?? null,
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

export function tickOneWinCpPlacar(
  historyNewestFirst: readonly number[],
  machine: OneWinCpMachineState,
  stats: OneWinCpStats,
  maxRecovery = ONEWIN_CP_MAX_RECOVERY,
): OneWinCpTickResult {
  const cap = Math.max(0, Math.floor(maxRecovery));
  const head = spinHeadFromHistory(historyNewestFirst);
  let nextMachine = { ...machine };
  let nextStats = stats;
  let flash: OneWinCpFlash | null = null;
  let missedBetWindow = false;

  if (nextMachine.lastSpinHead === head) {
    if (nextMachine.combo && (!nextMachine.cycle || nextMachine.cycle.phase === "awaiting_bet")) {
      if (!nextMachine.cycle) {
        nextMachine = armCycle(nextMachine, historyNewestFirst, head);
      }
    }
    const active =
      nextMachine.cycle?.phase === "awaiting_bet" ? nextMachine.cycle.active : null;
    return {
      machine: nextMachine,
      stats: nextStats,
      globalActive: active,
      globalRecovery: nextMachine.cycle?.recovery ?? nextMachine.recovery,
      flash: null,
      missedBetWindow: false,
    };
  }

  const resultNumber = historyNewestFirst[0];

  if (
    nextMachine.cycle?.phase === "awaiting_bet" &&
    nextMachine.cycle.armedHead !== head
  ) {
    missedBetWindow = true;
    nextMachine = {
      ...nextMachine,
      cycle: null,
      betCommitInFlight: false,
      betCommitArmedHead: null,
    };
  }

  if (
    nextMachine.cycle?.phase === "awaiting_result" &&
    nextMachine.cycle.armedHead !== head &&
    typeof resultNumber === "number"
  ) {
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
        indicationOutcomeHistory: [...nextStats.indicationOutcomeHistory, "W"].slice(-200),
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
        pairId: combo,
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
        pairId: combo,
      };
    } else {
      const galeOn = cap > 0;
      const nextRecovery = galeOn ? recovery + 1 : 0;
      const finalLoss = !galeOn || nextRecovery > cap;
      nextStats = {
        ...nextStats,
        lossesAtRecovery: bumpCount(nextStats.lossesAtRecovery, recovery, cap),
        indicationOutcomeHistory: [...nextStats.indicationOutcomeHistory, "L"].slice(-200),
      };
      nextStats = recordPair(nextStats, combo, "loss");
      if (finalLoss) {
        nextStats = {
          ...nextStats,
          losses: nextStats.losses + 1,
          outcomeHistory: [...nextStats.outcomeHistory, "L"].slice(-200),
        };
        nextMachine = { ...nextMachine, recovery: 0, pendingRecovery: 0, cycle: null };
      } else {
        nextMachine = {
          ...nextMachine,
          recovery: nextRecovery,
          pendingRecovery: nextRecovery,
          cycle: null,
        };
      }
      flash = {
        resultNumber,
        won: false,
        kind: "loss",
        recovery,
        factor1,
        factor2,
        pairId: combo,
      };
    }
  }

  // Gale pendente trava a combinação: derrota/zero não trocam o padrão.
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
      betCommitArmedHead: null,
    };
  }

  const active = nextMachine.cycle?.phase === "awaiting_bet" ? nextMachine.cycle.active : null;
  return {
    machine: nextMachine,
    stats: nextStats,
    globalActive: active,
    globalRecovery: nextMachine.cycle?.recovery ?? nextMachine.recovery,
    flash,
    missedBetWindow,
  };
}

export function formatOneWinCpWatchLabel(machine: OneWinCpMachineState | null | undefined): string {
  if (!machine?.combo) return "Aguarda gatilho cor/paridade";
  const nums = machine.triggerNumbers;
  const numHint = nums ? ` · nº${nums[0]}·${nums[1]}` : "";
  return `${comboLabel(machine.combo)}${numHint}`;
}
