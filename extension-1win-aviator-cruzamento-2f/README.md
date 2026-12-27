# stake37 — 1win Aviator Cruzamento 2F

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

```bash
npm run extension:aviator2f:setup
npm run extension:aviator2f:build
```

Chrome → `chrome://extensions` → Carregar `extension-1win-aviator-cruzamento-2f/`

1. Abra a mesa Aviator (modo demo ou conta)
2. Ligue a estratégia no painel ou no popup
3. Comece em **Demo** (destaca o Bet, não clica)
