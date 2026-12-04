import { describe, expect, it } from "vitest";
import { CLOSING_LINES, closingPath, closingsVersion } from "./closings";

describe("frases de encerramento", () => {
  it("são 10, curtas e citam o material preparado", () => {
    expect(CLOSING_LINES).toHaveLength(10);
    for (const line of CLOSING_LINES) {
      expect(line.length).toBeLessThan(200);
      expect(line).toMatch(/flashcards/);
      expect(line).toMatch(/questões/);
      expect(line).toMatch(/resumo/);
    }
  });

  it("versão muda quando o texto muda e o caminho usa a versão", () => {
    expect(closingsVersion(["a"])).not.toBe(closingsVersion(["b"]));
    expect(closingPath(3)).toBe(`encerramento/${closingsVersion()}/3.mp3`);
  });
});
