import { describe, expect, it } from "vitest";
import {
  achievements,
  bestCorrectRun,
  dayKey,
  defaultTrack,
  formatStudyTime,
  orbeHint,
  statsByTopic,
  studyStreak,
  topicSlugFor,
  trackProgress,
  weekTime,
} from "./compute";

const topics = [
  { slug: "eq1", track: "algebra", grade: 1 as const, title: "Equação do 1º grau" },
  { slug: "eq2", track: "algebra", grade: 1 as const, title: "Equação do 2º grau" },
  { slug: "fat", track: "algebra", grade: 1 as const, title: "Fatoração" },
  { slug: "afim", track: "funcoes", grade: 1 as const, title: "Função afim" },
];

// 2026-12-04 15:00 em São Paulo (UTC-3).
const now = new Date("2026-12-04T18:00:00Z");

describe("dias no fuso do Brasil", () => {
  it("23h em São Paulo ainda é o mesmo dia", () => {
    expect(dayKey(new Date("2026-12-05T02:00:00Z"))).toBe("2026-12-04");
  });

  it("semana termina hoje e soma por dia", () => {
    const week = weekTime(
      [
        { startedAt: new Date("2026-12-04T12:00:00Z"), seconds: 600 },
        { startedAt: new Date("2026-12-04T13:00:00Z"), seconds: 300 },
        { startedAt: new Date("2026-11-28T12:00:00Z"), seconds: 120 },
        { startedAt: new Date("2026-11-20T12:00:00Z"), seconds: 999 },
      ],
      now,
    );
    expect(week).toHaveLength(7);
    expect(week[6]).toMatchObject({ key: "2026-12-04", seconds: 900, today: true });
    expect(week[0]).toMatchObject({ key: "2026-11-28", seconds: 120 });
    expect(week.reduce((a, d) => a + d.seconds, 0)).toBe(1020);
  });

  it("sequência conta até hoje ou até ontem", () => {
    const d = (s: string) => new Date(`${s}T15:00:00Z`);
    expect(studyStreak([d("2026-12-04"), d("2026-12-03"), d("2026-12-02")], now)).toBe(3);
    expect(studyStreak([d("2026-12-03"), d("2026-12-02"), d("2026-11-30")], now)).toBe(2);
    expect(studyStreak([d("2026-12-01")], now)).toBe(0);
  });
});

describe("trilha", () => {
  it("liga tema livre ao tópico do catálogo", () => {
    expect(topicSlugFor("equação do 2º grau", topics)).toBe("eq2");
    expect(topicSlugFor("Equação do 2º grau (Bhaskara)", topics)).toBe("eq2");
    expect(topicSlugFor("Monte Carlo", topics)).toBeNull();
  });

  it("concluído com 70% em 4 questões; atual é o primeiro começado", () => {
    const answers = [
      ...Array.from({ length: 4 }, (_, i) => ({ topic: "Equação do 1º grau", isCorrect: i < 3 })),
      { topic: "fatoração", isCorrect: false },
    ];
    const stats = statsByTopic(answers, topics);
    const track = trackProgress(topics.slice(0, 3), stats, new Set());
    expect(track.map((t) => t.status)).toEqual(["done", "todo", "current"]);
    expect(track[0]?.percent).toBe(75);
    expect(track[1]?.percent).toBeNull();
  });

  it("sem atividade: atual é o primeiro e a dica é começar", () => {
    const track = trackProgress(topics.slice(0, 3), new Map(), new Set());
    expect(track[0]?.status).toBe("current");
    expect(orbeHint(track)).toMatchObject({ kind: "start", topic: { slug: "eq1" } });
  });

  it("dica sugere revisar o tópico fraco", () => {
    const stats = statsByTopic(
      [
        { topic: "Equação do 1º grau", isCorrect: true },
        { topic: "Fatoração", isCorrect: false },
        { topic: "Fatoração", isCorrect: false },
      ],
      topics,
    );
    const hint = orbeHint(trackProgress(topics.slice(0, 3), stats, new Set(["eq1"])));
    expect(hint).toMatchObject({ kind: "continue", missing: 3, review: { slug: "fat" } });
  });

  it("trilha padrão é a mais praticada", () => {
    const stats = statsByTopic([{ topic: "Função afim", isCorrect: true }], topics);
    expect(defaultTrack(topics, stats, 1)).toBe("funcoes");
    expect(defaultTrack(topics, new Map(), 1)).toBe("algebra");
  });
});

describe("conquistas", () => {
  it("maior sequência de acertos", () => {
    expect(bestCorrectRun([true, true, false, true, true, true])).toBe(3);
    expect(bestCorrectRun([])).toBe(0);
  });

  it("ganha a maior de cada família e mostra a próxima mais perto", () => {
    const r = achievements({ streak: 8, answered: 12, run: 0, cards: 0, topics: 0 });
    expect(r.earned.map((a) => a.id)).toEqual(["streak-7", "answered-10"]);
    expect(r.next?.id).toBe("streak-15");
  });
});

describe("formatStudyTime", () => {
  it("formata minutos e horas", () => {
    expect(formatStudyTime(0)).toBe("0 min");
    expect(formatStudyTime(45 * 60)).toBe("45 min");
    expect(formatStudyTime(400 * 60)).toBe("6 h 40 min");
    expect(formatStudyTime(70 * 60, true)).toBe("1 h 10");
    expect(formatStudyTime(65 * 60, true)).toBe("1 h 05");
    expect(formatStudyTime(120 * 60)).toBe("2 h");
  });
});
