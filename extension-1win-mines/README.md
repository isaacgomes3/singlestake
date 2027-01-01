# stake37 — 1win Mines (entrada)

Extensão Chrome para o Mines da 1win / Spribe.

URL: https://1wldzp.life/pt/casino/play/v_spribe:mines

## O que faz

1. Depois de abrir ou actualizar a página, espera o ecrã **Moeda de saldo do jogo** e clica em **Jogar**. Não clica em **Modo demo**.
2. Se o tabuleiro já estiver aberto e **Jogar** não aparecer, segue o ciclo.
3. Preenche o campo **Aposta USD** com o **Valor da aposta** definido no painel.
4. Clica no botão verde **APOSTA**.
5. Não clica nas casas da grelha nem em **ALEATÓRIO**.
6. Espera o fim da ronda / saque automático.
7. Soma 1 ao contador só quando a aposta foi aceite.
8. Actualiza a página e repete.

O painel fica fixo na página, com:

- campo editável **Valor da aposta**
- contador de apostas
- **Ligar** e **Parar**
- estado actual

O valor da aposta e o contador ficam em `chrome.storage`. Actualizar a página não os apaga. Sem um valor válido, a extensão não aposta e mostra isso no painel.

**Parar** interrompe o ciclo e não faz nova aposta.

## Saque automático

No Mines da Spribe, **Levantar** só fica activo depois de abrir pelo menos uma casa. Sem abrir casas, o botão mostra `0.00`. A extensão não abre casas para forçar o saque.

No demo Spribe (`turbo.spribegaming.com/mines`), depois de **APOSTA** e sem clicar na grelha, a ronda fechou sozinha ao fim de cerca de 35 segundos e o saldo demo voltou. A extensão espera esse fim. Se a ronda não terminar, o ciclo pára e o painel mostra o erro.

## Instalação

1. Chrome → `chrome://extensions` → Modo de programador → Carregar sem compactação
2. Escolher a pasta `extension-1win-mines/`
3. Abrir https://1wldzp.life/pt/casino/play/v_spribe:mines
4. Definir o **Valor da aposta** no painel e clicar **Ligar**
5. Depois de recarregar a extensão, prima F5 na página do jogo

Os cliques reais usam `chrome.debugger` (CDP), inclusive quando o botão está no iframe Spribe. Feche o DevTools dessa aba se o Chrome pedir.

## Teste

```bash
npm run test:1win-mines
```
