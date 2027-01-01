/**
 * Máquina de estados Mines: refresh → Jogar → montante → APOSTA → espera → conta → refresh → repetir → parar.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const cycleSource = fs.readFileSync(new URL("../extension-1win-mines/mines-cycle.js", import.meta.url), "utf8");
vm.runInThisContext(cycleSource);
const MinesCycle = globalThis.MinesCycle;

function makeWorld(options = {}) {
  const clicks = [];
  let enabled = options.enabled !== false;
  let amount = options.amount ?? "100.00";
  let counter = options.counter ?? 0;
  let ui = { phase: "idle", status: "parado", error: "" };
  let clock = 0;
  let screen = options.startScreen ?? "launch";
  let fieldValue = "0.30";
  let accepted = false;
  let idle = true;
  let reloads = 0;
  let roundsUntilStop = options.roundsUntilStop ?? Infinity;
  let completedRounds = 0;
  const missing = options.missing ?? null;

  const io = {
    timeouts: { poll: 1, launch: 20, board: 20, accept: 20, cashout: 20 },
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
      if (screen === "waiting-cashout" && clock >= (options.cashoutAt ?? 8)) {
        screen = "board";
        accepted = false;
        idle = true;
        fieldValue = MinesCycle.formatAmount(amount) || fieldValue;
      }
    },
    isEnabled: async () => enabled,
    setEnabled: async (value) => {
      enabled = value === true;
    },
    getAmount: async () => amount,
    getCounter: async () => counter,
    setCounter: async (value) => {
      counter = value;
    },
    getUi: async () => ui,
    setUi: async (next) => {
      ui = { ...ui, ...next };
    },
    scan: async () => {
      if (missing === "jogar" && screen === "launch") {
        return { jogar: null, boardReady: false };
      }
      if (screen === "launch") {
        return {
          jogar: { kind: "jogar", text: "Jogar", x: 10, y: 10, href: "https://1wldzp.life/" },
          boardReady: false,
        };
      }
      if (missing === "amount" && screen === "board") {
        return { boardReady: false, amountField: null, apostaBtn: { kind: "aposta", x: 2, y: 2 } };
      }
      if (missing === "aposta" && screen === "board") {
        return {
          boardReady: true,
          amountField: { kind: "amount", x: 1, y: 1, href: "https://turbo.spribegaming.com/mines" },
          amountValue: fieldValue,
          apostaBtn: null,
        };
      }
      if (screen === "board") {
        return {
          boardReady: true,
          amountField: { kind: "amount", x: 1, y: 1, href: "https://turbo.spribegaming.com/mines" },
          amountValue: fieldValue,
          apostaBtn: idle ? { kind: "aposta", text: "APOSTA", x: 3, y: 3 } : null,
          cashoutBtn: accepted ? { kind: "cashout", text: "LEVANTAR", x: 4, y: 4 } : null,
          betAccepted: accepted,
          roundIdle: idle,
        };
      }
      if (screen === "waiting-cashout") {
        return {
          boardReady: true,
          amountField: { kind: "amount", x: 1, y: 1 },
          amountValue: fieldValue,
          apostaBtn: null,
          cashoutBtn: { kind: "cashout", text: "LEVANTAR", x: 4, y: 4 },
          betAccepted: true,
          roundIdle: false,
        };
      }
      return { boardReady: false };
    },
    click: async (target) => {
      clicks.push(target.kind);
      if (MinesCycle.isForbiddenClick(target.kind)) {
        return { ok: false, detail: "clique proibido" };
      }
      if (target.kind === "jogar") {
        screen = "board";
        idle = true;
        accepted = false;
        return { ok: true };
      }
      if (target.kind === "aposta") {
        if (options.rejectBet) return { ok: true };
        screen = "waiting-cashout";
        accepted = true;
        idle = false;
        clock = 0;
        return { ok: true };
      }
      return { ok: true };
    },
    fillAmount: async (value) => {
      clicks.push("fill");
      fieldValue = MinesCycle.formatAmount(value);
      return { ok: true };
    },
    reload: async () => {
      reloads += 1;
      completedRounds += 1;
      screen = options.boardAlreadyOpenAfterReload ? "board" : "launch";
      accepted = false;
      idle = true;
      fieldValue = "0.30";
      if (completedRounds >= roundsUntilStop) enabled = false;
    },
  };

  return {
    io,
    clicks,
    get counter() {
      return counter;
    },
    get reloads() {
      return reloads;
    },
    get ui() {
      return ui;
    },
    stop: () => {
      enabled = false;
    },
    setAmount: (value) => {
      amount = value;
    },
  };
}

assert.equal(MinesCycle.parseAmount("100.00"), 100);
assert.equal(MinesCycle.parseAmount("100,50"), 100.5);
assert.equal(MinesCycle.parseAmount(""), null);
assert.equal(MinesCycle.parseAmount("0"), null);
assert.equal(MinesCycle.parseAmount("-3"), null);
assert.equal(MinesCycle.formatAmount(100), "100.00");
assert.equal(MinesCycle.isForbiddenClick("random"), true);
assert.equal(MinesCycle.isForbiddenClick("tile"), true);
assert.equal(MinesCycle.isForbiddenClick("jogar"), false);

{
  const world = makeWorld({ roundsUntilStop: 1 });
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, true);
  assert.deepEqual(world.clicks, ["jogar", "fill", "aposta"]);
  assert.equal(world.counter, 1);
  assert.equal(world.reloads, 1);
  assert.equal(world.ui.phase, "refreshing");
}

{
  const world = makeWorld({ roundsUntilStop: 2 });
  const rounds = await MinesCycle.runMinesLoop(world.io);
  assert.equal(rounds.filter((r) => r.ok).length, 2);
  assert.deepEqual(world.clicks, ["jogar", "fill", "aposta", "jogar", "fill", "aposta"]);
  assert.equal(world.counter, 2);
  assert.equal(world.reloads, 2);
}

{
  const world = makeWorld({ boardAlreadyOpenAfterReload: true, roundsUntilStop: 2 });
  await MinesCycle.runMinesLoop(world.io);
  assert.deepEqual(world.clicks, ["jogar", "fill", "aposta", "fill", "aposta"]);
  assert.equal(world.counter, 2);
}

{
  const world = makeWorld({ amount: "" });
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "invalid-amount");
  assert.deepEqual(world.clicks, []);
  assert.equal(world.counter, 0);
  assert.match(world.ui.error, /valor da aposta/i);
}

{
  const world = makeWorld({ missing: "aposta" });
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "aposta-missing");
  assert.equal(world.clicks.includes("aposta"), false);
  assert.equal(world.counter, 0);
}

{
  const world = makeWorld({ missing: "amount" });
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, false);
  assert.equal(world.clicks.includes("aposta"), false);
  assert.equal(world.counter, 0);
}

{
  const world = makeWorld({ rejectBet: true });
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "bet-not-accepted");
  assert.equal(world.counter, 0);
}

{
  const world = makeWorld({ cashoutAt: 10_000, roundsUntilStop: 1 });
  world.io.timeouts.cashout = 20;
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "cashout-timeout");
  assert.equal(result.counted, true);
  assert.equal(world.counter, 1);
  assert.equal(world.clicks.includes("tile"), false);
  assert.equal(world.clicks.includes("random"), false);
  assert.match(world.ui.error, /não clica na grelha/i);
}

{
  const world = makeWorld({ roundsUntilStop: 99 });
  const loop = MinesCycle.runMinesLoop(world.io);
  await new Promise((r) => setTimeout(r, 5));
  world.stop();
  const rounds = await loop;
  assert.equal(world.clicks.includes("tile"), false);
  assert.equal(world.clicks.includes("random"), false);
  assert.ok(rounds.length >= 1);
}

{
  const world = makeWorld({ startScreen: "board", roundsUntilStop: 1 });
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, true);
  assert.deepEqual(world.clicks, ["fill", "aposta"]);
}

{
  const world = makeWorld({ missing: "jogar" });
  const result = await MinesCycle.runMinesRound(world.io);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "launch-missing");
  assert.match(world.ui.error, /Visto: Jogar=/);
  assert.match(world.ui.error, /frames=/);
  assert.deepEqual(world.clicks, []);
}

assert.match(
  MinesCycle.formatScanDiagnostic({
    jogar: { text: "Jogar" },
    amountField: null,
    apostaBtn: null,
    cashoutBtn: null,
    frames: ["0:https://1wldzp.life/ ok", "iframe:https://turbo.spribegaming.com/mines 800x600"],
  }),
  /Jogar=sim; campo=não; APOSTA=não/,
);

console.log("ok: ciclo Mines refresh → Jogar → valor da aposta → APOSTA → espera → conta → refresh → parar");
