/**
 * Cria/actualiza extension-1win-aviator-cruzamento-2f a partir da Bet365 24D.
 * Estratégia: aviatorCruzamento2fStrategy · histórico no iframe Spribe.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const srcDir = path.join(root, "extension-bet365-24d-cruzamento-2f");
const outDir = path.join(root, "extension-1win-aviator-cruzamento-2f");
const VERSION = "1.0.0";

const FILES_COPY = [
  "shared.js",
  "calibrate-bets.js",
  "calibration-relay.js",
  "content-casino.js",
  "popup.html",
  "popup.js",
  "background.js",
  "bet36524d2f-signal-runner.js",
  "content-bet36524d2f-panel.js",
  "bet36524d2f-strategy-entry.ts",
];

function rewrite(s) {
  return s
    .replaceAll("SinglestakeBet36524d2f", "SinglestakeAviator2f")
    .replaceAll("createBet36524d2fEngine", "createAviator2fEngine")
    .replaceAll("STORAGE_BET36524D2F_", "STORAGE_AVIATOR2F_")
    .replaceAll("gogBet36524d2f", "gogAviator2f")
    .replaceAll("BET36524D2F_DEFAULTS", "AVIATOR2F_DEFAULTS")
    .replaceAll("readBet36524d2f", "readAviator2f")
    .replaceAll("persistBet36524d2f", "persistAviator2f")
    .replaceAll("clearBet36524d2f", "clearAviator2f")
    .replaceAll("writeBet36524d2f", "writeAviator2f")
    .replaceAll("getBet36524d2f", "getAviator2f")
    .replaceAll("setBet36524d2f", "setAviator2f")
    .replaceAll("resetBet36524d2f", "resetAviator2f")
    .replaceAll("startBet36524d2f", "startAviator2f")
    .replaceAll("stopBet36524d2f", "stopAviator2f")
    .replaceAll("initBet36524d2f", "initAviator2f")
    .replaceAll("SinglestakeBet36524d2fSignalRunner", "SinglestakeAviator2fSignalRunner")
    .replaceAll("__singlestakeBet36524d2fBridgeHandler", "__singlestakeAviator2fBridgeHandler")
    .replaceAll("bet36524d2f-engine.js", "aviator2f-engine.js")
    .replaceAll("bet36524d2f-signal-runner.js", "aviator2f-signal-runner.js")
    .replaceAll("content-bet36524d2f-panel.js", "content-aviator2f-panel.js")
    .replaceAll("bet36524d2f-strategy-entry.ts", "aviator2f-strategy-entry.ts")
    .replaceAll("npm run extension:bet36524d2f:build", "npm run extension:aviator2f:build")
    .replaceAll("`bet36524d2f:", "`aviator2f:")
    .replaceAll("bet36524d2f:", "aviator2f:")
    .replaceAll("BET36524D2F_TABLE_ID", "AVIATOR2F_TABLE_ID")
    .replaceAll("BET36524D2F_MESA_URL", "AVIATOR2F_MESA_URL")
    .replaceAll("BET36524D2F_MAX_GALES", "AVIATOR2F_MAX_GALES")
    .replaceAll("BET36524D2F_DEFAULT_TABLE_ID", "AVIATOR2F_DEFAULT_TABLE_ID")
    .replaceAll("BET36524D_CALIB_SITE_KEY", "AVIATOR_CALIB_SITE_KEY")
    .replaceAll("bet365.bet.br|pragmatic-24d-spin", "1wldzp.life|spribe-aviator")
    .replaceAll("isBet36524d2fGameUrl", "isAviator2fGameUrl")
    .replaceAll("ensureBet36524d2fPanel", "ensureAviator2fPanel")
    .replaceAll("bet36524d2f-panel-ping", "aviator2f-panel-ping")
    .replaceAll("isBet36524d2fSignal", "isAviator2fSignal")
    .replaceAll("bet36524d2fAutopilot", "aviator2fAutopilot")
    .replaceAll("bet36524d2fConfig", "aviator2fConfig")
    .replaceAll("setBet36524d2fAutopilotEnabled", "setAviator2fAutopilotEnabled")
    .replaceAll("getBet36524d2fAutopilotStatus", "getAviator2fAutopilotStatus")
    .replaceAll("resetBet36524d2fStats", "resetAviator2fStats")
    .replaceAll("getBet36524d2fConfigForPopup", "getAviator2fConfigForPopup")
    .replaceAll("setBet36524d2fConfigFromPopup", "setAviator2fConfigFromPopup")
    .replaceAll("initBet36524d2fSignalRunner", "initAviator2fSignalRunner")
    .replaceAll("bet36524d2fPanelWindowId", "aviator2fPanelWindowId")
    .replaceAll("openOrFocusBet36524d2fPanel", "openOrFocusAviator2fPanel")
    .replaceAll("isBet36524d2fCrossingContext", "isAviator2fCrossingContext")
    .replaceAll("bet36524d2fcruzamento", "aviator2fcruzamento")
    .replaceAll("bet36524d2fPadFactorPlacementMs", "aviator2fPadFactorPlacementMs")
    .replaceAll("https://casino.bet365.bet.br/play/24DSpin", "https://1wldzp.life/pt/casino/play/v_spribe:aviator")
    .replaceAll("casino.bet365.bet.br/play/24DSpin", "1wldzp.life/pt/casino/play/v_spribe:aviator")
    .replaceAll("Bet365 24D Cruzamento 2F", "1win Aviator Cruzamento 2F")
    .replaceAll("Bet365 24D", "1win Aviator")
    .replaceAll("24D Spin Cruzamento 2F (3426)", "Aviator Cruzamento 2F")
    .replaceAll("24D Spin", "Aviator")
    .replaceAll("24D 2F", "Aviator 2F")
    .replaceAll("mesa 3426", "Aviator")
    .replaceAll("3426", "1")
    .replaceAll("Baixo 1–12 / Alto 13–24", "Azul <2x / Colorido ≥2x · Baixo <10x / Alto ≥10x")
    .replaceAll("dga-hub.js", "aviator-hub.js")
    .replaceAll("SinglestakeDgaHub", "SinglestakeAviatorHub")
    .replaceAll("createDgaHub", "createAviatorHub");
}

fs.mkdirSync(outDir, { recursive: true });

for (const file of FILES_COPY) {
  const raw = fs.readFileSync(path.join(srcDir, file), "utf8");
  let next = rewrite(raw);
  let dest = file
    .replace("bet36524d2f-signal-runner.js", "aviator2f-signal-runner.js")
    .replace("content-bet36524d2f-panel.js", "content-aviator2f-panel.js")
    .replace("bet36524d2f-strategy-entry.ts", "aviator2f-strategy-entry.ts");
  fs.writeFileSync(path.join(outDir, dest), next);
}

// Strategy entry: factores Aviator + uma só acção de Bet.
{
  const entryPath = path.join(outDir, "aviator2f-strategy-entry.ts");
  let entry = fs.readFileSync(entryPath, "utf8");
  entry = entry
    .replace(
      'import { spin24dFactorLabel } from "../src/lib/roulette/spin24dFactors";\nimport { pragmaticExteriorBetKeyFromFactor } from "../src/lib/roulette/pragmaticExteriorBetMap";\n',
      'import { aviatorCashoutTargetFromFactors, aviatorFactorLabel } from "../src/lib/roulette/aviatorFactors";\n',
    )
    .replaceAll("../src/lib/roulette/spin24dCruzamento2fStrategy", "../src/lib/roulette/aviatorCruzamento2fStrategy")
    .replaceAll("spin24dFactorLabel", "aviatorFactorLabel")
    .replace("const BASE_STAKE = 0.5;", "const BASE_STAKE = 1;")
    .replace(
      `    const f1Key = pragmaticExteriorBetKeyFromFactor(active.factor1);
    const f2Key = pragmaticExteriorBetKeyFromFactor(active.factor2);`,
      `    const f1Key = "aviator-bet";
    const f2Key = "aviator-bet";
    const cashoutTarget = aviatorCashoutTargetFromFactors(active.factor1, active.factor2);`,
    )
    .replace(
      `    const actions: Array<{
      kind: "click";
      target: "factor-1" | "factor-2" | "repeat-bet";
      label: string;
      reason: string;
    }> = [
      {
        kind: "click",
        target: "factor-1",
        label: f1Label,
        reason: \`Aviator 2F · \${f1Label}\${galeSuffix}\`,
      },
      {
        kind: "click",
        target: "factor-2",
        label: f2Label,
        reason: \`Aviator 2F · \${f2Label}\${galeSuffix}\`,
      },
    ];
    for (let i = 0; i < doubles; i++) {
      actions.push({
        kind: "click",
        target: "repeat-bet",
        label: "Dobrar",
        reason: \`Aviator 2F · Dobrar \${i + 1}/\${doubles}\${galeSuffix}\`,
      });
    }`,
      `    const actions: Array<{
      kind: "click";
      target: "factor-1" | "factor-2" | "repeat-bet";
      label: string;
      reason: string;
    }> = [
      {
        kind: "click",
        target: "factor-1",
        label: \`Bet · cash-out \${cashoutTarget.toFixed(2)}x\`,
        reason: \`Aviator 2F · \${f1Label} · \${f2Label}\${galeSuffix} · cash-out \${cashoutTarget.toFixed(2)}x\`,
      },
    ];`,
    )
    .replace("        useDoubleGale: true,", "        useDoubleGale: false,")
    .replace("        doubleClicks: doubles,", "        doubleClicks: 0,\n        cashoutTarget,");
  fs.writeFileSync(entryPath, entry);
}

// Background: URLs 1win/Spribe, inject stake, exterior Aviator.
{
  const bgPath = path.join(outDir, "background.js");
  let bg = fs.readFileSync(bgPath, "utf8");
  bg = bg.replace(
    'importScripts("shared.js", "aviator2f-engine.js", "aviator-hub.js", "aviator2f-signal-runner.js");',
    'importScripts("shared.js", "aviator2f-engine.js", "aviator-hub.js", "aviator2f-signal-runner.js");',
  );
  bg = bg.replace(
    /function isAviator2fGameUrl\(url\) \{[\s\S]*?\n\}/,
    `function isAviator2fGameUrl(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const path = \`\${u.pathname}\${u.search}\${u.hash}\`.toLowerCase();
    if (host === "1wldzp.life" || host.endsWith(".1wldzp.life")) {
      return /aviator|spribe|casino\\/play/.test(path);
    }
    if (/spribe|aviator/.test(host) || /spribe|aviator/.test(path)) return true;
    return false;
  } catch {
    return /1wldzp\\.life|spribe|aviator/i.test(url);
  }
}`,
  );
  bg = bg.replaceAll('files: ["exterior-bets.js"]', 'files: ["aviator-bets.js"]');
  bg = bg.replace(
    `    const chip = await getSavedChipForTab(tabId);`,
    `    try {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: (stake, cashout) => {
          window.__gogAviatorBet = { stake, cashout };
        },
        args: [
          typeof context?.stakeAmount === "number" ? context.stakeAmount : 1,
          typeof context?.cashoutTarget === "number" ? context.cashoutTarget : 2,
        ],
      });
    } catch {
      /* iframe ainda a carregar */
    }

    const chip = await getSavedChipForTab(tabId);`,
  );
  bg = bg.replace(
    `  if (href.includes("pragmaticplaylive.net")) bonus += 100;
  else if (href.includes("playtech")) bonus += 80;
  else if (/\\/play\\/(pragmatic|playtech)\\//.test(href)) bonus += 20;
  else if (href.includes("br4.bet.br")) bonus -= 50;`,
    `  if (/spribe|aviator/.test(href)) bonus += 120;
  else if (href.includes("1wldzp.life")) bonus += 20;
  else if (href.includes("pragmaticplaylive.net")) bonus += 100;
  else if (href.includes("playtech")) bonus += 80;
  else if (/\\/play\\/(pragmatic|playtech)\\//.test(href)) bonus += 20;
  else if (href.includes("br4.bet.br")) bonus -= 50;`,
  );
  bg = bg.replace(
    /function siteKeyFromUrl\(url\) \{[\s\S]*?\n\}/,
    `function siteKeyFromUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\\./i, "").toLowerCase();
    if (host === "1wldzp.life" || host.endsWith(".1wldzp.life") || /spribe|aviator/.test(host)) {
      return AVIATOR_CALIB_SITE_KEY;
    }
    const path = u.pathname.replace(/\\/+$/, "") || "/";
    return \`\${host}|\${path}\`;
  } catch {
    return "unknown";
  }
}`,
  );
  fs.writeFileSync(bgPath, bg);
}

// Painel: só na página 1win Aviator.
{
  const panelPath = path.join(outDir, "content-aviator2f-panel.js");
  let panel = fs.readFileSync(panelPath, "utf8");
  panel = panel.replace(
    /function pageIs\w+\(\) \{[\s\S]*?\n  \}/,
    `function pageIsAviator2f() {
    const host = location.hostname.toLowerCase();
    const path = \`\${location.pathname}\${location.search}\${location.hash}\`.toLowerCase();
    if (host === "1wldzp.life" || host.endsWith(".1wldzp.life")) {
      return /aviator|spribe/.test(path);
    }
    return false;
  }`,
  );
  panel = panel.replace(/pageIsBet36524dSpin\(\)/g, "pageIsAviator2f()");
  panel = panel.replace(/pageIs\w+\(\)/g, (m) => (m.includes("pageIsAviator2f") ? m : "pageIsAviator2f()"));
  fs.writeFileSync(panelPath, panel);
}

{
  const popupPath = path.join(outDir, "popup.html");
  let popup = fs.readFileSync(popupPath, "utf8");
  popup = popup.replace(
    /<h2>Testar mesa \(aba activa\)<\/h2>[\s\S]*?<details>/,
    `<h2>Testar mesa (aba activa)</h2>
    <div class="row">
      <button type="button" data-bet="aviator-bet" data-label="Bet Aviator">Bet</button>
      <button type="button" id="refresh">Actualizar</button>
    </div>
    <pre id="out">A carregar…</pre>

    <h2>Calibrar Aviator</h2>
    <p id="calStatus" class="muted" style="margin-top:0">
      Abra o Aviator, aguarde o iframe carregar e use 📍 no botão Bet se o clique automático falhar.
    </p>
    <div class="row">
      <button type="button" class="cal" data-cal="aviator-bet" data-cal-label="Bet">📍 Bet</button>
      <button type="button" id="calClear">Apagar calibração</button>
    </div>

    <details>`,
  );
  popup = popup.replace("Configuração avançada (DGA)", "Configuração avançada");
  popup = popup.replace(
    "Azul <2x / Colorido ≥2x · Baixo <10x / Alto ≥10x · Aviator",
    "Azul &lt;2x / Colorido ≥2x · Baixo &lt;10x / Alto ≥10x",
  );
  fs.writeFileSync(popupPath, popup);
}

{
  const runnerPath = path.join(outDir, "aviator2f-signal-runner.js");
  let runner = fs.readFileSync(runnerPath, "utf8");
  runner = runner
    .replace(
      'wsUrl: SinglestakeAviatorHub?.DGA_DEFAULTS?.wsUrl ?? "wss://dga.pragmaticplaylive.net/ws"',
      'wsUrl: SinglestakeAviatorHub?.DGA_DEFAULTS?.wsUrl ?? ""',
    )
    .replace(
      'casinoId: SinglestakeAviatorHub?.DGA_DEFAULTS?.casinoId ?? "ppcdk00000005148"',
      'casinoId: SinglestakeAviatorHub?.DGA_DEFAULTS?.casinoId ?? ""',
    );
  fs.writeFileSync(runnerPath, runner);
}

fs.writeFileSync(
  path.join(outDir, "manifest.json"),

  JSON.stringify(
    {
      manifest_version: 3,
      name: "stake37 — 1win Aviator Cruzamento 2F",
      version: VERSION,
      description:
        "Aviator Spribe · gatilho 2×4 · Azul/Colorido · cash-out auto · 1wldzp.life.",
      permissions: ["tabs", "storage", "scripting", "debugger", "windows"],
      host_permissions: [
        "https://1wldzp.life/*",
        "https://*.1wldzp.life/*",
        "https://*.spribegaming.com/*",
        "https://*.spribe.io/*",
        "https://*.spribe.games/*",
        "https://*.spribe.co/*",
      ],
      background: { service_worker: "background.js" },
      content_scripts: [
        {
          matches: ["https://1wldzp.life/*", "https://*.1wldzp.life/*"],
          js: ["content-casino.js", "content-aviator2f-panel.js", "content-aviator-game.js"],
          all_frames: true,
          run_at: "document_idle",
        },
        {
          matches: [
            "https://*.spribegaming.com/*",
            "https://*.spribe.io/*",
            "https://*.spribe.games/*",
            "https://*.spribe.co/*",
          ],
          js: ["content-aviator-game.js", "aviator-bets.js"],
          all_frames: true,
          run_at: "document_idle",
        },
      ],
      action: { default_title: "stake37 1win Aviator 2F — clica para abrir painel" },
    },
    null,
    2,
  ) + "\n",
);

fs.writeFileSync(
  path.join(outDir, "README.md"),
  `# stake37 — 1win Aviator Cruzamento 2F

Extensão Chrome para **Spribe Aviator** em
[1wldzp.life](https://1wldzp.life/pt/casino/play/v_spribe:aviator).

Adapta o mecanismo **Cruzamento 2 Fatores** da roleta ao histórico de crashes.

## Estratégia

| Item | Aviator |
|------|---------|
| Gatilho | **2×4** (posições newest-first) |
| Cor | **Azul** < 2,00x · **Colorido** ≥ 2,00x |
| Altura | **Baixo** < 10,00x · **Alto** ≥ 10,00x |
| Paridade | centésimos pares / ímpares |
| Espera clique | **0,8s** após o crash (janela de aposta curta) |
| Gales | até **8** (stake ×1 · ×1 · ×2 · ×4 …) |
| Clique | 1 Bet com auto cash-out (2,00x; 10,00x se a indicação incluir Alto) |

O placar segue a regra 2F: vitória se os dois factores batem, empate se só um bate, derrota se nenhum bate.

## Instalação

\`\`\`bash
npm run extension:aviator2f:setup
npm run extension:aviator2f:build
\`\`\`

Chrome → \`chrome://extensions\` → Carregar \`extension-1win-aviator-cruzamento-2f/\`

1. Abra a mesa Aviator (modo demo ou conta)
2. Ligue a estratégia no painel ou no popup
3. Comece em **Demo** (destaca o Bet, não clica)
`,
);

execSync("npx --yes esbuild extension-1win-aviator-cruzamento-2f/aviator2f-strategy-entry.ts --bundle --format=iife --global-name=SinglestakeAviator2f --outfile=extension-1win-aviator-cruzamento-2f/aviator2f-engine.js --platform=browser --target=chrome110 --alias:@=./src", {
  cwd: root,
  stdio: "inherit",
});

console.log("ok — extension-1win-aviator-cruzamento-2f");
