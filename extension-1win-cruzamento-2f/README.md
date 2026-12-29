# stake37 — 1win Cruzamento 2 Fatores

Extensão Chrome para **1win** (mesa **237** · 1win Portuguese Roulette).

URL: https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette

## Estratégia (idêntica à ICE Cruzamento 2F)

- Gatilho **2×4** — indica no match
- Empate fecha indicação; chave **sem gale** e **sem clique** (observação)
- Gráfico run-up / drawdown; contadores OK/ERR

## Instalação

1. Gerar o motor: `npm run extension:1win2f:build`
2. Chrome → `chrome://extensions` → Modo de programador → Carregar sem compactação
3. Escolher a pasta `extension-1win-cruzamento-2f/`
4. Abrir https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette e usar o painel / popup

## Build

```bash
npm run extension:2f:sync
npm run extension:1win2f:build
```
