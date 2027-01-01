# stake37 — 1win Mines (entrada)

Extensão Chrome para o Mines da 1win / Spribe.

URL: https://1wldzp.life/pt/casino/play/v_spribe:mines

## O que faz

1. Depois de abrir ou actualizar a página, espera o ecrã **Moeda de saldo do jogo** e clica em **Jogar**. Não clica em **Modo demo**.
2. Se o tabuleiro já estiver aberto e **Jogar** não aparecer, segue o ciclo.
3. Preenche o campo **Aposta USD** com o **Valor da aposta** definido no painel.
4. Clica no número do campo **Aposta USD**. O clique soma a posição do iframe na página. Se abrirem teclas 0-9, a extensão trata isso como teclado e digita o **Valor da aposta**. As teclas 1 a 9 não são valores prontos da aposta. Se o teclado não tiver alguma tecla, não clica em **APOSTA** e diz qual tecla faltou. Se abrir uma lista de valores com casas decimais, clica no valor igual ao **Valor da aposta**. Só clica em **APOSTA** quando o campo mostrar esse valor. Se nada abrir, o painel diz a coordenada da aba e a do iframe.
5. Não clica nas casas da grelha nem em **ALEATÓRIO**.
6. Espera 2 segundos, actualiza a página e repete. Não espera o fim da ronda, o saque automático nem o botão **LEVANTAR**.
7. Soma o **Valor da aposta** depois de um clique em **APOSTA** feito com o valor certo.
8. Pára quando a soma chega ao **Montante a ser apostado**. Não começa outra ronda se a próxima aposta passar do que falta.

O painel fica fixo na página, com:

- campo editável **Valor da aposta**
- campo editável **Montante a ser apostado**
- **Já apostado** e **Falta**
- contador de apostas
- **Ligar** e **Parar**
- estado actual

Os dois valores, o já apostado e o contador ficam em `chrome.storage`. Actualizar a página durante o ciclo não os apaga. **Ligar** começa uma sessão nova e zera o já apostado. Sem um valor da aposta ou um montante válidos, a extensão não aposta e mostra isso no painel.

**Parar** interrompe o ciclo e não faz nova aposta.

## Instalação

1. Chrome → `chrome://extensions` → Modo de programador → Carregar sem compactação
2. Escolher a pasta `extension-1win-mines/`
3. Abrir https://1wldzp.life/pt/casino/play/v_spribe:mines
4. Definir o **Valor da aposta** e o **Montante a ser apostado** no painel e clicar **Ligar**
5. Depois de recarregar a extensão, prima F5 na página do jogo

Os cliques reais usam `chrome.debugger` (CDP), inclusive quando o botão está no iframe Spribe. Feche o DevTools dessa aba se o Chrome pedir.

## Teste

```bash
npm run test:1win-mines
```
