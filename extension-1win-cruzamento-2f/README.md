# stake37 — 1win cor/paridade

Extensão Chrome para **1win** (mesa **237** · 1win Portuguese Roulette).

URL: https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette

## Estratégia

Usa só duas combinações: **Preto + Ímpar** e **Vermelho + Par**.

Gatilho: olhar os **dois últimos números**. Só cor e paridade entram; altura não.

- Só Ímpar em comum → Preto + Ímpar. Ex.: 23 e 17
- Só Preto em comum → Preto + Ímpar. Ex.: 6 e 31
- Só Par em comum → Vermelho + Par
- Só Vermelho em comum → Vermelho + Par
- Cor e paridade em comum, ou nenhum factor em comum → o padrão não muda
- Zero num dos dois últimos números → não forma gatilho novo

Depois da entrada, segue a mesma combinação até o padrão mudar (gatilho da outra combinação). Um gatilho da mesma combinação mantém a entrada.

Resultado, com os dois factores da combinação activa:

- Vitória: os dois factores acertam. Fecha o gale e volta à stake base. A combinação continua.
- Derrota: os dois factores falham. Com gale, mantém a entrada e sobe o gale. Sem gale, stake única e a mesma entrada.
- Zero: tratado como derrota.
- Empate (um factor acerta e o outro falha): não sobe gale; mantém entrada e stake.

**Modo sem gale** no painel: stake única, sem recuperação. Com gale ligado, usa a progressão e o botão Dobrar.

## Painel

O painel de configuração (`popup.html`) fica **fixo no canto superior direito** da página da roleta, visível sem clicar no ícone. Não fecha ao clicar na mesa. Pode ser minimizado; o ícone da extensão volta a mostrá-lo.

Mantém Demo/Real, Ligar/Parar, Sem clique, calibração do tapete e máximo de gales.

## Instalação

1. Gerar o motor: `npm run extension:1win2f:build`
2. Chrome → `chrome://extensions` → Modo de programador → Carregar sem compactação
3. Escolher a pasta `extension-1win-cruzamento-2f/`
4. Abrir https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette — o painel de configuração aparece na mesa
5. Depois de recarregar a extensão, prima F5 na roleta

## Build e teste

```bash
npm run extension:1win2f:build
npm run test:1win-cor-paridade
```
