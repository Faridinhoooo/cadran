import { describe, expect, it } from "vitest";
import { offerRel } from "../src/lib/site-config";

describe("liens vers une offre marchande", () => {
  it("signalés « sponsored » seulement quand l'affiliation est active", () => {
    expect(offerRel(true)).toBe("sponsored noopener noreferrer");
    expect(offerRel(false)).toBe("noopener noreferrer");
  });
});

describe("mentions légales et affiliation", () => {
  it("l'affiliation active retire le régime anonyme du particulier non professionnel", async () => {
    const { siteConfig } = await import("../src/lib/site-config");
    const prev = { a: process.env.AFFILIATION_ACTIVE, n: process.env.EDITEUR_NOM };
    try {
      delete process.env.EDITEUR_NOM;
      process.env.AFFILIATION_ACTIVE = "0";
      expect(siteConfig().nonProfessional).toBe(true);
      process.env.AFFILIATION_ACTIVE = "1";
      expect(siteConfig().nonProfessional).toBe(false);
      expect(siteConfig().affiliate).toBe(true);
    } finally {
      if (prev.a === undefined) delete process.env.AFFILIATION_ACTIVE; else process.env.AFFILIATION_ACTIVE = prev.a;
      if (prev.n !== undefined) process.env.EDITEUR_NOM = prev.n;
    }
  });
});
