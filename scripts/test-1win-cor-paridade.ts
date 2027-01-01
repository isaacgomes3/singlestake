/**
 * Testes da estratégia 1win cor/paridade.
 */
import {
  classifyComboRound,
  emptyOneWinCpStats,
  oneWinCpDoubleClicks,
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
assert(triggerComboFromLastTwo(2, 30) === "vermelho-par", "só Par em comum → Vermelho + Par");
assert(triggerComboFromLastTwo(1, 30) === "vermelho-par", "só Vermelho em comum → Vermelho + Par");
assert(triggerComboFromLastTwo(30, 5) === "vermelho-par", "30 e 5 partilham só vermelho → Vermelho + Par");
assert(
  triggerComboFromLastTwo(17, 31) === null,
  "cor e paridade em comum → não muda o padrão",
);
assert(
  triggerComboFromLastTwo(11, 9) === null,
  "11 e 9 partilham baixo e ímpar → não arma por esse par",
);
assert(
  triggerComboFromLastTwo(11, 12) === null,
  "só altura em comum → não abre combinação",
);
assert(triggerComboFromLastTwo(0, 17) === null, "zero num dos dois últimos não forma gatilho");

assert(oneWinCpStakeUnits(0) === 1, "recovery 0 → 1 unidade");
assert(oneWinCpDoubleClicks(0) === 0, "recovery 0 → 0 Dobrar");
assert(oneWinCpStakeUnits(1) === 2, "recovery 1 → 2 unidades");
assert(oneWinCpDoubleClicks(1) === 1, "recovery 1 → 1 Dobrar");
assert(oneWinCpStakeUnits(2) === 4, "recovery 2 → 4 unidades");
assert(oneWinCpDoubleClicks(2) === 2, "recovery 2 → 2 Dobrar");
assert(oneWinCpStakeUnits(8) === 256, "recovery 8 → 256 unidades");
assert(oneWinCpDoubleClicks(8) === 8, "recovery 8 → 8 Dobrar");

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
  assert(oneWinCpStakeUnits(loss.tick.machine.recovery) === 2, "primeira perda dobra a stake");
  assert(oneWinCpDoubleClicks(loss.tick.machine.recovery) === 1, "primeira perda clica Dobrar uma vez");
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
  assert(oneWinCpDoubleClicks(loss.tick.machine.recovery) === 0, "modo sem gale não clica Dobrar");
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
  assert(oneWinCpStakeUnits(win.tick.machine.recovery) === 1, "vitória volta a 1 unidade");
  assert(oneWinCpDoubleClicks(win.tick.machine.recovery) === 0, "vitória volta a 0 Dobrar");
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
  const first = placeAndSpin(history, machine, stats, 1, 8);
  machine = first.tick.machine;
  stats = first.tick.stats;
  history = first.history;
  assert(first.tick.flash?.kind === "tie", "1 vermelho ímpar é empate contra Preto + Ímpar");
  assert(
    machine.combo === "preto-impar",
    "após empate 1 e 17 partilham baixo e ímpar → mantém Preto + Ímpar",
  );
  assert(machine.recovery === 0, "empate não deixa gale pendente");
  const second = placeAndSpin(history, machine, stats, 12, 8);
  assert(second.tick.flash?.kind === "loss", "12 vermelho par é derrota de Preto + Ímpar");
  assert(
    second.tick.machine.combo === "preto-impar",
    "12 e 1 partilham vermelho e baixo → sem gatilho novo; mantém Preto + Ímpar",
  );
  assert(second.tick.machine.recovery === 1, "Preto+Ímpar, 1, depois 12 → recovery 1");
}

{
  let machine = primeOneWinCpMachineFromHistory([17, 23]);
  let stats = emptyOneWinCpStats(8);
  let history = [17, 23];
  const first = placeAndSpin(history, machine, stats, 20, 8);
  machine = first.tick.machine;
  stats = first.tick.stats;
  history = first.history;
  assert(first.tick.flash?.kind === "tie", "20 preto par é empate contra Preto + Ímpar");
  assert(machine.combo === "preto-impar", "20 e 17 só preto → mantém Preto + Ímpar");
  const second = placeAndSpin(history, machine, stats, 12, 8);
  assert(second.tick.flash?.kind === "loss", "12 após 20 é derrota de Preto + Ímpar");
  assert(
    second.tick.machine.combo === "vermelho-par",
    "Preto+Ímpar, perda, 12 e 20 só par → combinação Vermelho + Par",
  );
  assert(second.tick.machine.recovery === 1, "gale pendente continua na combinação actualizada");
  assert(
    second.tick.machine.cycle?.active.pairId === "vermelho-par",
    "próxima entrada sai em Vermelho + Par",
  );
  assert(second.tick.machine.cycle?.recovery === 1, "próxima aposta sai em gale 1 no padrão novo");
}

{
  let machine = primeOneWinCpMachineFromHistory([17, 23]);
  let stats = emptyOneWinCpStats(8);
  let history = [17, 23];
  const first = placeAndSpin(history, machine, stats, 5, 8);
  machine = first.tick.machine;
  stats = first.tick.stats;
  history = first.history;
  assert(first.tick.flash?.kind === "tie", "5 vermelho ímpar é empate contra Preto + Ímpar");
  const second = placeAndSpin(history, machine, stats, 30, 8);
  assert(second.tick.flash?.kind === "loss", "30 vermelho par é derrota de Preto + Ímpar");
  assert(
    second.tick.machine.combo === "vermelho-par",
    "30 e 5 só vermelho → muda para Vermelho + Par mesmo com gale pendente",
  );
  assert(second.tick.machine.recovery === 1, "gale 1 segue em Vermelho + Par");
  assert(
    second.tick.machine.cycle?.active.pairId === "vermelho-par",
    "entrada seguinte é Vermelho + Par",
  );
}

{
  let machine = primeOneWinCpMachineFromHistory([17, 23]);
  let stats = emptyOneWinCpStats(0);
  let history = [17, 23];
  const first = placeAndSpin(history, machine, stats, 20, 0);
  machine = first.tick.machine;
  stats = first.tick.stats;
  history = first.history;
  const second = placeAndSpin(history, machine, stats, 12, 0);
  assert(second.tick.flash?.kind === "loss", "sem gale: 12 após 20 é derrota");
  assert(second.tick.machine.recovery === 0, "sem gale: derrota não sobe a stake");
  assert(
    second.tick.machine.combo === "vermelho-par",
    "sem gale: 12 e 20 só par → padrão pode mudar para Vermelho + Par",
  );
}

{
  let machine = primeOneWinCpMachineFromHistory([17, 23]);
  const stats = emptyOneWinCpStats(8);
  const zero = placeAndSpin([17, 23], machine, stats, 0, 8);
  machine = zero.tick.machine;
  assert(zero.tick.flash?.kind === "loss", "zero com gale ligado conta como derrota");
  assert(machine.combo === "preto-impar", "zero com gale ligado mantém a combinação");
  assert(machine.recovery === 1, "zero com gale ligado sobe o gale");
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
  assert(oneWinCpStakeUnits(afterLoss?.recovery ?? -1) === 2, "motor: primeira perda → 2 unidades");
  assert(oneWinCpDoubleClicks(afterLoss?.recovery ?? -1) === 1, "motor: primeira perda → 1 Dobrar");
  engine.markBetPlaced();
  const afterSecondLoss = engine.ingestSpin(12, "g3");
  assert(afterSecondLoss?.recovery === 2, "motor: segunda perda sobe gale 2");
  assert(oneWinCpStakeUnits(afterSecondLoss?.recovery ?? -1) === 4, "motor: gale 2 → 4 unidades");
  assert(oneWinCpDoubleClicks(afterSecondLoss?.recovery ?? -1) === 2, "motor: gale 2 → 2 Dobrar");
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
  assert(oneWinCpStakeUnits(loss?.recovery ?? -1) === 1, "motor sem gale: continua 1 unidade depois da perda");
  assert(oneWinCpDoubleClicks(loss?.recovery ?? -1) === 0, "motor sem gale: sem Dobrar depois da perda");
  engine.markBetPlaced();
  const zero = engine.ingestSpin(0, "g3");
  assert(zero?.flash?.kind === "loss", "motor: zero = derrota");
  assert(zero?.recovery === 0, "motor sem gale: zero não sobe stake");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 30, gameId: "g1" },
    { number: 2, gameId: "g0" },
  ]);
  assert(engine.getState().machine.combo === "vermelho-par", "motor: só Par → Vermelho + Par");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 30, gameId: "g1" },
    { number: 1, gameId: "g0" },
  ]);
  assert(engine.getState().machine.combo === "vermelho-par", "motor: só Vermelho → Vermelho + Par");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  const snap = engine.ingestHistorySnapshot([
    { number: 9, gameId: "g1" },
    { number: 11, gameId: "g0" },
  ]);
  assert(engine.getState().machine.combo === null, "motor: 11 e 9 não armam");
  assert(snap?.active == null, "motor: 11 e 9 não abrem entrada");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 12, gameId: "g1" },
    { number: 11, gameId: "g0" },
  ]);
  assert(engine.getState().machine.combo === null, "motor: só altura não arma");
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

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 17, gameId: "g1" },
    { number: 23, gameId: "g0" },
  ]);
  engine.markBetPlaced();
  const tie = engine.ingestSpin(1, "g2");
  assert(tie?.flash?.kind === "tie", "motor: 1 é empate");
  assert(tie?.machine.combo === "preto-impar", "motor: empate mantém Preto + Ímpar");
  engine.markBetPlaced();
  const loss = engine.ingestSpin(12, "g3");
  assert(loss?.flash?.kind === "loss", "motor: 12 após 1 é derrota");
  assert(
    loss?.machine.combo === "preto-impar",
    "motor: 12 e 1 sem gatilho novo; mantém Preto + Ímpar",
  );
  assert(loss?.recovery === 1, "motor: gale sobe para 1 na mesma combinação");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 17, gameId: "g1" },
    { number: 23, gameId: "g0" },
  ]);
  engine.markBetPlaced();
  const tie = engine.ingestSpin(20, "g2");
  assert(tie?.flash?.kind === "tie", "motor: 20 é empate");
  engine.markBetPlaced();
  const loss = engine.ingestSpin(12, "g3");
  assert(loss?.flash?.kind === "loss", "motor: 12 após 20 é derrota");
  assert(
    loss?.machine.combo === "vermelho-par",
    "motor: Preto+Ímpar, perda, 12 e 20 só par → Vermelho + Par",
  );
  assert(loss?.recovery === 1, "motor: gale 1 continua no padrão novo");
  assert(loss?.active?.pairId === "vermelho-par", "motor: próxima entrada Vermelho + Par");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 17, gameId: "g1" },
    { number: 23, gameId: "g0" },
  ]);
  engine.markBetPlaced();
  const tie = engine.ingestSpin(5, "g2");
  assert(tie?.flash?.kind === "tie", "motor: 5 é empate");
  engine.markBetPlaced();
  const loss = engine.ingestSpin(30, "g3");
  assert(loss?.flash?.kind === "loss", "motor: 30 após 5 é derrota");
  assert(
    loss?.machine.combo === "vermelho-par",
    "motor: 30 e 5 só vermelho → Vermelho + Par com gale pendente",
  );
  assert(loss?.recovery === 1, "motor: gale 1 no padrão novo após 30 e 5");
  assert(loss?.active?.pairId === "vermelho-par", "motor: entrada seguinte Vermelho + Par");
}

{
  const engine = createOneWin2fEngine({ maxRecovery: 8 });
  engine.ingestHistorySnapshot([
    { number: 17, gameId: "g1" },
    { number: 23, gameId: "g0" },
  ]);
  engine.markBetPlaced();
  const zero = engine.ingestSpin(0, "g2");
  assert(zero?.flash?.kind === "loss", "motor: zero com gale = derrota");
  assert(zero?.machine.combo === "preto-impar", "motor: zero com gale mantém a combinação");
  assert(zero?.recovery === 1, "motor: zero com gale sobe recovery");
}

if (failed > 0) {
  console.error(`\n${failed} falha(s)`);
  process.exit(1);
}
console.log("\nok — 1win cor/paridade");
