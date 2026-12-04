import { describe, expect, it } from "vitest";
import { CATALOG_TOPICS, CATALOG_TRACKS } from "./topics";

describe("catálogo de aulas", () => {
  it("tem cerca de 60 temas, com slug único e válido", () => {
    expect(CATALOG_TOPICS.length).toBeGreaterThanOrEqual(55);
    const slugs = CATALOG_TOPICS.map((x) => x.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]{2,60}$/);
  });

  it("toda trilha tem tema e todo tema tem trilha", () => {
    const tracks = new Set(CATALOG_TOPICS.map((x) => x.track));
    for (const tr of CATALOG_TRACKS) expect(tracks.has(tr.slug), tr.slug).toBe(true);
  });

  it("títulos e pedidos cabem nos limites", () => {
    for (const x of CATALOG_TOPICS) {
      expect(x.title.length).toBeLessThanOrEqual(120);
      expect(x.request.length).toBeLessThanOrEqual(200);
    }
  });
});
