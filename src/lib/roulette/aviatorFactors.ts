/**
 * Classificação de multiplicadores do Spribe **Aviator**.
 *
 * O histórico da extensão guarda o crash em **centésimos** (1,23x → 123),
 * para reutilizar o motor Cruzamento 2F com números inteiros.
 *
 * Cores Spribe:
 * - Azul: < 2,00x
 * - Colorido (roxo/rosa): ≥ 2,00x
 *
 * Altura:
 * - Baixo: < 10,00x
 * - Alto: ≥ 10,00x
 *
 * Paridade: centésimos pares / ímpares (2,00x = 200 → Par).
 */

import type { CrossingAxisKind } from "@/lib/roulette/liveTableColdStats";
import type { DoisFatoresFactor } from "@/lib/roulette/doisFatoresStrategy";

export type AviatorColor = "Vermelho" | "Preto";
export type AviatorHeight = "Baixo" | "Alto";
export type AviatorParity = "Par" | "Impar";

export const AVIATOR_MIN_CENTS = 100;
export const AVIATOR_MAX_CENTS = 100_000_000;
export const AVIATOR_COLORIDO_CENTS = 200;
export const AVIATOR_ALTO_CENTS = 1_000;

export function isAviatorCents(n: number): boolean {
  return Number.isInteger(n) && n >= AVIATOR_MIN_CENTS && n <= AVIATOR_MAX_CENTS;
}

/** Converte 1.23 / "1,23x" / "2x" para centésimos. */
export function aviatorMultiplierToCents(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const cents = Math.round(raw * 100);
    return isAviatorCents(cents) ? cents : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/x$/i, "")
    .replace(/\s+/g, "")
    .replace(",", ".");
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  const cents = Math.round(value * 100);
  return isAviatorCents(cents) ? cents : null;
}

export function aviatorCentsToMultiplier(cents: number): number | null {
  if (!isAviatorCents(cents)) return null;
  return cents / 100;
}

export function aviatorColorOf(cents: number): AviatorColor | null {
  if (!isAviatorCents(cents)) return null;
  return cents >= AVIATOR_COLORIDO_CENTS ? "Vermelho" : "Preto";
}

export function aviatorHeightOf(cents: number): AviatorHeight | null {
  if (!isAviatorCents(cents)) return null;
  return cents >= AVIATOR_ALTO_CENTS ? "Alto" : "Baixo";
}

export function aviatorParityOf(cents: number): AviatorParity | null {
  if (!isAviatorCents(cents)) return null;
  return cents % 2 === 0 ? "Par" : "Impar";
}

export function factorsForAviatorCentsOnAxis(
  cents: number,
  axis: CrossingAxisKind,
): readonly [DoisFatoresFactor, DoisFatoresFactor] | null {
  const col = aviatorColorOf(cents);
  const alt = aviatorHeightOf(cents);
  const par = aviatorParityOf(cents);
  if (!col || !alt || !par) return null;
  if (axis === "cor-altura") {
    return [{ kind: "cor", value: col }, { kind: "altura", value: alt }] as const;
  }
  if (axis === "cor-paridade") {
    return [{ kind: "cor", value: col }, { kind: "paridade", value: par }] as const;
  }
  if (axis === "altura-paridade") {
    return [{ kind: "altura", value: alt }, { kind: "paridade", value: par }] as const;
  }
  return null;
}

export function aviatorFactorLabel(f: DoisFatoresFactor): string {
  switch (f.kind) {
    case "cor":
      return f.value === "Vermelho" ? "Colorido ≥2x" : "Azul <2x";
    case "paridade":
      return f.value === "Par" ? "Par" : "Ímpar";
    case "altura":
      return f.value === "Baixo" ? "Baixo <10x" : "Alto ≥10x";
  }
}

export function aviatorFactorWins(cents: number, factor: DoisFatoresFactor): boolean {
  switch (factor.kind) {
    case "cor":
      return aviatorColorOf(cents) === factor.value;
    case "paridade":
      return aviatorParityOf(cents) === factor.value;
    case "altura":
      return aviatorHeightOf(cents) === factor.value;
  }
}

export function aviatorTripleFactors(cents: number): DoisFatoresFactor[] | null {
  const col = aviatorColorOf(cents);
  const alt = aviatorHeightOf(cents);
  const par = aviatorParityOf(cents);
  if (!col || !alt || !par) return null;
  return [
    { kind: "cor", value: col },
    { kind: "altura", value: alt },
    { kind: "paridade", value: par },
  ];
}

export function aviatorSharedFactorsBetween(a: number, b: number): DoisFatoresFactor[] {
  const triple = aviatorTripleFactors(a);
  if (!triple) return [];
  return triple.filter((f) => aviatorFactorWins(b, f));
}

export function aviatorTriggerMatchCount(a: number, b: number): number {
  return aviatorSharedFactorsBetween(a, b).length;
}

/** Mesma regra do tapete 2F: W (2), L (0), continue/empate (1). */
export function aviatorEvaluateRound(
  cents: number,
  factor1: DoisFatoresFactor,
  factor2: DoisFatoresFactor,
): "W" | "L" | "continue" {
  if (!isAviatorCents(cents)) return "L";
  const f1Win = aviatorFactorWins(cents, factor1);
  const f2Win = aviatorFactorWins(cents, factor2);
  if (f1Win && f2Win) return "W";
  if (!f1Win && !f2Win) return "L";
  return "continue";
}

/**
 * Alvo de auto cash-out no Aviator.
 * Colorido pede ≥2x; Alto pede ≥10x. Azul/Baixo/Paridade não têm cash-out próprio —
 * nesses casos o alvo mínimo continua 2,00x.
 */
export function aviatorCashoutTargetFromFactors(
  factor1: DoisFatoresFactor,
  factor2: DoisFatoresFactor,
): number {
  let target = 2;
  for (const factor of [factor1, factor2]) {
    if (factor.kind === "altura" && factor.value === "Alto") target = Math.max(target, 10);
    if (factor.kind === "cor" && factor.value === "Vermelho") target = Math.max(target, 2);
  }
  return target;
}
