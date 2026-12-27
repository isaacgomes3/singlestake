/**
 * Smoke: Aviator Cruzamento 2F — classificação do crash + gatilho 2×4.
 */
import assert from "node:assert/strict";
import {
  aviatorCashoutTargetFromFactors,
  aviatorColorOf,
  aviatorEvaluateRound,
  aviatorHeightOf,
  aviatorMultiplierToCents,
  aviatorParityOf,
  aviatorTriggerMatchCount,
  factorsForAviatorCentsOnAxis,
} from "../src/lib/roulette/aviatorFactors.ts";
import {
  configureIce2fDefaultComparePairs,
  defaultIce2fMachineState,
  emptyIce2fStats,
  ice2fFindHitForPair,
  tickIce2fPlacar,
  tryArmCycleFromWatch,
  ICE_2F_ROULETTE_TABLE_ID,
  ICE_2F_MIN_HISTORY,
  ICE_2F_RECOVERY_BET_DELAY_MS,
} from "../src/lib/roulette/aviatorCruzamento2fStrategy.ts";

assert.equal(ICE_2F_ROULETTE_TABLE_ID, 1);
assert.equal(ICE_2F_RECOVERY_BET_DELAY_MS, 800);

assert.equal(aviatorMultiplierToCents("1,23x"), 123);
assert.equal(aviatorMultiplierToCents("2x"), 200);
assert.equal(aviatorMultiplierToCents(10.5), 1050);

assert.equal(aviatorColorOf(199), "Preto");
assert.equal(aviatorColorOf(200), "Vermelho");
assert.equal(aviatorHeightOf(999), "Baixo");
assert.equal(aviatorHeightOf(1000), "Alto");
assert.equal(aviatorParityOf(200), "Par");
assert.equal(aviatorParityOf(123), "Impar");

// 1,50x e 1,81x: ambos Azul + Baixo; paridades diferentes → 2 factores
assert.equal(aviatorTriggerMatchCount(150, 181), 2);
const factors = factorsForAviatorCentsOnAxis(150, "cor-altura");
assert.ok(factors);
assert.equal(factors![0].value, "Preto");
assert.equal(factors![1].value, "Baixo");

assert.equal(
  aviatorEvaluateRound(170, { kind: "cor", value: "Preto" }, { kind: "altura", value: "Baixo" }),
  "W",
);
assert.equal(
  aviatorEvaluateRound(250, { kind: "cor", value: "Preto" }, { kind: "altura", value: "Baixo" }),
  "continue",
);
assert.equal(
  aviatorEvaluateRound(1200, { kind: "cor", value: "Preto" }, { kind: "altura", value: "Baixo" }),
  "L",
);

assert.equal(
  aviatorCashoutTargetFromFactors(
    { kind: "cor", value: "Vermelho" },
    { kind: "altura", value: "Alto" },
  ),
  10,
);
assert.equal(
  aviatorCashoutTargetFromFactors(
    { kind: "cor", value: "Preto" },
    { kind: "altura", value: "Baixo" },
  ),
  2,
);

configureIce2fDefaultComparePairs();

function histWithPair(n2: number, n4: number): number[] {
  const h = Array.from({ length: Math.max(ICE_2F_MIN_HISTORY, 8) }, (_, i) => 110 + i * 3);
  h[1] = n2;
  h[3] = n4;
  return h;
}

{
  const hist = histWithPair(150, 181);
  const hit = ice2fFindHitForPair(hist, 2, 4);
  assert.ok(hit, "1,50×1,81 partilham 2F no Aviator");
  assert.equal(hit!.axis, "cor-altura");
  const m = tryArmCycleFromWatch(defaultIce2fMachineState(), hist, "18:aviator");
  assert.ok(m.cycle);
  assert.equal(m.cycle!.active.pairId, "2x4");
}

{
  const base = histWithPair(150, 181);
  let m = tryArmCycleFromWatch(defaultIce2fMachineState(), base, "h0");
  assert.ok(m.cycle);
  m = {
    ...m,
    lastSpinHead: "h0",
    cycle: { ...m.cycle!, phase: "awaiting_result" as const },
  };
  const tick = tickIce2fPlacar([170, ...base], m, emptyIce2fStats(5), 5);
  assert.equal(tick.flash?.kind, "win");
  assert.equal(tick.machine.cycle, null, "não rearma no giro do liquidar");
  assert.equal(tick.globalActive, null);
}

console.log("ok — aviator factors + cruzamento 2×4");
console.log("ok — sem rearm no liquidar (anti fantasma)");
