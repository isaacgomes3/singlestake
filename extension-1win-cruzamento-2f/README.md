# stake37 — 1win Cruzamento 2 Fatores

Extensão Chrome para **1win** (mesa **237** · 1win Portuguese Roulette).

URL: https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette

## Estratégia (idêntica à ICE Cruzamento 2F)

- Gatilho **2×4** — indica no match
- Empate fecha indicação; chave **sem gale** e **sem clique** (observação)
- Contadores OK/ERR no painel de configuração

## Painel

O painel de configuração (`popup.html`) fica **fixo no canto superior direito** da página da roleta, visível sem clicar no ícone. Não fecha ao clicar na mesa. Pode ser minimizado; o ícone da extensão volta a mostrá-lo.

Não há painel flutuante de estatísticas nem janela popup separada.

## Instalação

1. Gerar o motor: `npm run extension:1win2f:build`
2. Chrome → `chrome://extensions` → Modo de programador → Carregar sem compactação
3. Escolher a pasta `extension-1win-cruzamento-2f/`
4. Abrir https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette — o painel de configuração aparece na mesa
5. Depois de recarregar a extensão, prima F5 na roleta

## Build

```bash
npm run extension:2f:sync
npm run extension:1win2f:build
```
