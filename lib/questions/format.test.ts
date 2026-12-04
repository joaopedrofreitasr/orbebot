import { describe, expect, it } from "vitest";
import { formatDuration, masteryByTopic, mistakeCard } from "./format";

describe("formatDuration", () => {
  it("formata segundos e minutos", () => {
    expect(formatDuration(35_000)).toBe("35 s");
    expect(formatDuration(100_000)).toBe("1 min 40 s");
    expect(formatDuration(120_000)).toBe("2 min");
  });
});

describe("masteryByTopic", () => {
  it("calcula o acerto por tema, juntando maiúsculas", () => {
    expect(
      masteryByTopic([
        { topic: "Fatoração", isCorrect: true },
        { topic: "fatoração", isCorrect: false },
        { topic: "Pitágoras", isCorrect: true },
      ]),
    ).toEqual([
      { topic: "Fatoração", percent: 50, answered: 2 },
      { topic: "Pitágoras", percent: 100, answered: 1 },
    ]);
  });
});

describe("mistakeCard", () => {
  it("põe a resposta certa e a explicação no verso", () => {
    const card = mistakeCard({
      statement: "Quanto é $2 + 2$?",
      options: ["3", "4"],
      correct_index: 1,
      explanation: "$2 + 2 = 4$",
    });
    expect(card).toEqual({ front: "Quanto é $2 + 2$?", back: "Resposta: 4\n\n$2 + 2 = 4$" });
  });
});
