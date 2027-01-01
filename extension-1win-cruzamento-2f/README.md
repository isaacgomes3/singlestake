# stake37 — 1win cor/paridade

Extensão Chrome para **1win** (mesa **237** · 1win Portuguese Roulette).

URL: https://1wldzp.life/pt/casino/play/v_pragmatic:1winportugueseroulette

## Estratégia

Usa só duas combinações: **Preto + Ímpar** e **Vermelho + Par**.

Gatilho: olhar os **dois últimos números**. Contam cor, altura (baixo 1–18 / alto 19–36) e paridade. O gatilho só vale com **exactamente um** factor em comum.

- Só Ímpar em comum → Preto + Ímpar. Ex.: 23 e 17
- Só Preto em comum → Preto + Ímpar. Ex.: 6 e 31
- Só Par em comum → Vermelho + Par
- Só Vermelho em comum → Vermelho + Par
- Só Baixo ou só Alto em comum → não abre combinação nova
- Dois ou três factores em comum → não é gatilho e o padrão não muda. Ex.: 11 e 9 partilham baixo e ímpar
- Nenhum factor em comum → o padrão não muda
- Zero num dos dois últimos números → não forma gatilho novo

Depois da entrada, segue a mesma combinação até o padrão mudar (gatilho da outra combinação). Um gatilho da mesma combinação mantém a entrada.

Resultado, com os dois factores da combinação activa:

- Vitória: os dois factores acertam. Fecha o gale e volta à stake base. A combinação continua.
- Derrota: os dois factores falham. Com gale, mantém a **mesma combinação** e sobe o gale, mesmo que os dois últimos números formem gatilho da outra combinação. Sem gale, stake única; o padrão pode mudar se houver gatilho da outra combinação.
- Zero: tratado como derrota, com a mesma regra de gale.
- Empate (um factor acerta e o outro falha): não sobe gale; mantém entrada e stake. Se não houver gale pendente, o padrão pode mudar.

A troca de padrão só acontece quando **não há gale pendente**: após vitória, empate, ou derrota/zero no modo sem gale.

**Modo sem gale** no painel: stake única, sem Dobrar, mesmo depois de perder.

Com gale ligado, a stake dobra a cada perda e a extensão clica **Dobrar** uma vez por gale:

- Entrada (recovery 0): 1 unidade, sem Dobrar
- Gale 1, primeira perda: 2 unidades, 1 Dobrar
- Gale 2: 4 unidades, 2 Dobrar
- Gale 3: 8 unidades, 3 Dobrar
- e assim até 256 unidades no gale 8

Vitória volta à stake base (1 unidade, sem Dobrar).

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
