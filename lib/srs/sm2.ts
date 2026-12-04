/**
 * Repetição espaçada (SM-2 adaptado para 4 respostas, como no Anki).
 *   Errei   → volta daqui a 1 minuto, facilidade cai.
 *   Difícil → intervalo cresce pouco, facilidade cai um pouco.
 *   Bom     → 1 dia, depois 3 dias, depois intervalo × facilidade.
 *   Fácil   → salta mais longe e a facilidade sobe.
 * Funções puras: a data de agora entra por parâmetro (testável).
 */

export type Rating = "again" | "hard" | "good" | "easy";
export const RATINGS: readonly Rating[] = ["again", "hard", "good", "easy"];

export type CardState = {
  /** Facilidade (SM-2), de 1,3 a 5,0. */
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
};

export type Scheduled = CardState & { dueAt: Date };

export const NEW_CARD: CardState = { ease: 2.5, intervalDays: 0, reps: 0, lapses: 0 };

const MIN_EASE = 1.3;
const MAX_EASE = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const AGAIN_MS = 60 * 1000;
/** Teto de intervalo: um ano. */
const MAX_INTERVAL = 365;

const clampEase = (e: number) => Math.round(Math.min(MAX_EASE, Math.max(MIN_EASE, e)) * 100) / 100;
const clampDays = (d: number) => Math.min(MAX_INTERVAL, Math.max(1, Math.round(d)));

/** Próximo estado do cartão depois da resposta do aluno. */
export function schedule(state: CardState, rating: Rating, now: Date): Scheduled {
  if (rating === "again") {
    return {
      ease: clampEase(state.ease - 0.2),
      intervalDays: 0,
      reps: 0,
      lapses: state.lapses + 1,
      dueAt: new Date(now.getTime() + AGAIN_MS),
    };
  }

  const good =
    state.reps === 0 ? 1 : state.reps === 1 ? 3 : clampDays(state.intervalDays * state.ease);
  let days: number;
  let ease = state.ease;
  if (rating === "hard") {
    days = state.reps === 0 ? 1 : clampDays(Math.max(state.intervalDays * 1.2, 1));
    ease -= 0.15;
  } else if (rating === "good") {
    days = good;
  } else {
    days = state.reps === 0 ? 4 : clampDays(Math.max(good * 1.3, good + 1));
    ease += 0.15;
  }
  days = clampDays(days);
  return {
    ease: clampEase(ease),
    intervalDays: days,
    reps: state.reps + 1,
    lapses: state.lapses,
    dueAt: new Date(now.getTime() + days * DAY_MS),
  };
}

/** Intervalo previsto de cada botão (para mostrar "em 3 dias"). */
export function previewIntervals(state: CardState, now: Date): Record<Rating, Scheduled> {
  return {
    again: schedule(state, "again", now),
    hard: schedule(state, "hard", now),
    good: schedule(state, "good", now),
    easy: schedule(state, "easy", now),
  };
}

/** Texto curto do intervalo: "de novo, 1 min", "em 1 dia", "em 2 meses". */
export function intervalLabel(s: Pick<Scheduled, "intervalDays">): string {
  const d = s.intervalDays;
  if (d === 0) return "de novo, 1 min";
  if (d === 1) return "em 1 dia";
  if (d < 30) return `em ${d} dias`;
  const months = Math.round(d / 30);
  if (d < 365) return months === 1 ? "em 1 mês" : `em ${months} meses`;
  return "em 1 ano";
}
