/**
 * Testes da estratégia 1win cor/paridade.
 */
import {
  classifyComboRound,
  emptyOneWinCpStats,
  oneWinCpStakeUnits,
  primeOneWinCpMachineFromHistory,
  tickOneWinCpPlacar,
  triggerComboFromLastTwo,
  type OneWinCpMachineState,
  type OneWinCpStats,
} from "../extension-1win-cruzamento-2f/onewin-cor-paridade-strategy.ts";
import { createOneWin2fEngine } from "../extension-1win-cruzamento-2f/onewin2f-strategy-entry.ts";

let failed = 0;

function assert(cond: unknown, msg: string) {
  if (!cond) {
    failed += 1;
    console.error(`FAIL: ${msg}`);
  } else {
    console.log(`ok: ${msg}`);
  }
}

assert(triggerComboFromLastTwo(23, 17) === "preto-impar", "23 e 17 → Preto + Ímpar");
assert(triggerComboFromLastTwo(6, 31) === "preto-impar", "6 e 31 → Preto + Ímpar");
assert(triggerComboFromLastTwo(2, 12) === "vermelho-par", "só Par em comum → Vermelho + Par");
assert(triggerComboFromLastTwo(1, 12) === "vermelho-par", "só Vermelho em comum → Vermelho + Par");
assert(
  triggerComboFromLastTwo(17, 31) === null,
  "cor e paridade em comum → não muda o padrão",
);
assert(triggerComboFromLastTwo(0, 17) === null, "zero num dos dois últimos não forma gatilho");

assert(classifyComboRound(17, "preto-impar") === "W", "17 preto ímpar vence Preto + Ímpar");
assert(classifyComboRound(12, "preto-impar") === "L", "12 vermelho par perde Preto + Ímpar");
assert(classifyComboRound(0, "preto-impar") === "L", "zero conta como derrota");
assert(classifyComboRound(8, "preto-impar") === "tie", "8 preto par é empate");

function placeAndSpin(
  historyNewestFirst: number[],
  machine: OneWinCpMachineState,
  stats: OneWinCpStats,
  next: number,
  maxRecovery: number,
) {
  const placed: OneWinCpMachineState = {
    ...machine,
    cycle: machine.cycle ? { ...machine.cycle, phase: "awaiting_result" } : machine.cycle,
  };
  const nextHistory = [next, ...historyNewestFirst];
  return {
    history: nextHistory,
    tick: tickOneWinCpPlacar(nextHistory, placed, stats, maxRecovery),
  };
}

{
  const history = [17, 23];
  const machine = primeOneWinCpMachineFromHistory(history);
  const stats = emptyOneWinCpStats(8);
  assert(machine.combo === "preto-impar", "snapshot 17,23 arma Preto + Ímpar");

  const persist = placeAndSpin(history, machine, stats, 8, 8);
  assert(persist.tick.flash?.kind === "tie", "8 contra Preto + Ímpar é empate");
  assert(
    persist.tick.machine.combo === "preto-impar",
    "persistência da combinação no giro seguinte sem novo gatilho da outra combinação",
  );
  assert(persist.tick.machine.recovery === 0, "empate não sobe gale");
  assert(
    persist.tick.machine.cycle?.active.pairId === "preto-impar",
    "entrada seguinte continua Preto + Ímpar",
  );
}

{
  const history = [17, 23];
  const machine = primeOneWinCpMachineFromHistory(history);
  const stats = emptyOneWinCpStats(8);
  const loss = placeAndSpin(history, machine, stats, 12, 8);
  assert(loss.tick.flash?.kind === "loss", "12 vermelho par é derrota de Preto + Ímpar");
  assert(loss.tick.machine.combo === "preto-impar", "derrota mantém a entrada");
  assert(loss.tick.machine.recovery === 1, "derrota mantém a entrada e sobe gale");
  assert(loss.tick.machine.cycle?.recovery === 1, "próxima aposta sai em gale 1");
}

{
  const history = [17, 23];
  const machine = primeOneWinCpMachineFromHistory(history);
  const stats = emptyOneWinCpStats(8);
  const zero = placeAndSpin(history, machine, stats, 0, 8);
  assert(zero.tick.flash?.kind === "loss", "zero conta como derrota");
  assert(zero.tick.machine.combo === "preto-impar", "zero mantém a entrada");
  assert(zero.tick.machine.recovery === 1, "zero com gale sobe o gale");
}

{
  const history = [17, 23];
  const machine = primeOneWinCpMachineFromHistory(history);
  const stats = emptyOneWinCpStats(0);
  const loss = placeAndSpin(history, machine, stats, 12, 0);
  assert(loss.tick.flash?.kind === "loss", "sem gale: 12 é derrota");
  assert(loss.tick.machine.recovery === 0, "modo sem gale não sobe a stake");
  assert(oneWinCpStakeUnits(loss.tick.machine.recovery) === 1, "modo sem gale fica na stake única");
  assert(loss.tick.machine.combo === "preto-impar", "sem gale mantém a mesma entrada");
}

{
  const history = [17, 23];
  const machine = primeOneWinCpMachineFromHistory(history);
  const stats = emptyOneWinCpStats(8);
  const win = placeAndSpin(history, machine, stats, 17, 8);
  assert(win.tick.flash?.kind === "win", "vitória dos dois factores");
  assert(win.tick.stats.wins === 1, "vitória conta no placar");
  assert(win.tick.machine.recovery === 0, "vitória fecha o gale e volta à stake base");
  assert(win.tick.machine.combo === "preto-impar", "após vitória a combinação continua");
}

{
  const history = [17, 23];
  const machine = primeOneWinCpMachineFromHistory(history);
  const stats = emptyOneWinCpStats(8);
  const both = placeAndSpin(history, machine, stats, 31, 8);
  assert(both.tick.flash?.kind === "win", "31 preto ímpar vence Preto + Ímpar");
  assert(
    both.tick.machine.combo === "preto-impar",
    "31 e 17 partilham cor e paridade → não muda o padrão",
  );
}

{
  let machine = primeOneWinCpMachineFromHistory([17, 23]);
  let stats = emptyOneWinCpStats(8);
  let history = [17, 23];
  const first = placeAndSpin(history, machine, stats, 12, 8);
  machine = first.tick.machine;
  stats = first.tick.stats;
  history = first.history;
  assert(machine.combo === "preto-impar", "12 e 17 sem factor em comum → mantém Preto + Ímpar");
  const second = placeAndSpin(history, machine, stats, 2, 8);
  assert(second.tick.flash?.kind === "tie", "2 preto par é empate contra Preto + Ímpar");
  assert(
    second.tick.machine.combo === "vermelho-par",
    "2 e 12 só par → padrão muda para Vermelho + Par",
  );
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  const snap = engine.ingestHistorySnapshot([
    { number: 17, gameId: "g1" },
    { number: 23, gameId: "g0" },
  ]);
  assert(snap?.active?.pairId === "preto-impar", "motor: 23 e 17 → Preto + Ímpar");
  assert(engine.markBetPlaced() === true, "motor: marca aposta");
  const afterLoss = engine.ingestSpin(12, "g2");
  assert(afterLoss?.flash?.kind === "loss", "motor: derrota");
  assert(afterLoss?.machine.combo === "preto-impar", "motor: derrota mantém entrada");
  assert(afterLoss?.recovery === 1, "motor: derrota sobe gale");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 0 });
  engine.ingestHistorySnapshot([
    { number: 31, gameId: "g1" },
    { number: 6, gameId: "g0" },
  ]);
  assert(engine.getState().machine.combo === "preto-impar", "motor: 6 e 31 → Preto + Ímpar");
  engine.markBetPlaced();
  const loss = engine.ingestSpin(12, "g2");
  assert(loss?.recovery === 0, "motor sem gale: derrota não sobe gale");
  engine.markBetPlaced();
  const zero = engine.ingestSpin(0, "g3");
  assert(zero?.flash?.kind === "loss", "motor: zero = derrota");
  assert(zero?.recovery === 0, "motor sem gale: zero não sobe stake");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 12, gameId: "g1" },
    { number: 2, gameId: "g0" },
  ]);
  assert(engine.getState().machine.combo === "vermelho-par", "motor: só Par → Vermelho + Par");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 12, gameId: "g1" },
    { number: 1, gameId: "g0" },
  ]);
  assert(engine.getState().machine.combo === "vermelho-par", "motor: só Vermelho → Vermelho + Par");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 17, gameId: "g1" },
    { number: 23, gameId: "g0" },
  ]);
  engine.markBetPlaced();
  const win = engine.ingestSpin(29, "g2");
  assert(win?.flash?.kind === "win", "motor: vitória dos dois factores");
  assert(win?.recovery === 0, "motor: vitória volta à stake base");
  assert(win?.machine.combo === "preto-impar", "motor: combinação persiste após vitória");
}

if (failed > 0) {
  console.error(`\n${failed} falha(s)`);
  process.exit(1);
}
console.log("\nok — 1win cor/paridade");
