import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { codeKey } from "../scripts/eprel";

const read = (f: string) => JSON.parse(fs.readFileSync(path.join("data", "sources", f), "utf8"));

describe("correspondances EPREL vérifiées", () => {
  const file = read("eprel-codes-verifies.json") as { models: Record<string, { codes: string[]; eprel: string; proof: string }> };

  it("chaque code a une preuve officielle et un numéro EPREL, et n'appartient qu'à une fiche", () => {
    const seen = new Map<string, string>();
    for (const [id, e] of Object.entries(file.models)) {
      expect(e.proof.length).toBeGreaterThan(10);
      expect(e.eprel).toMatch(/^\d{6,8}$/);
      for (const c of e.codes) {
        expect(seen.get(codeKey(c)), `${c} partagé par ${seen.get(codeKey(c))} et ${id}`).toBeUndefined();
        seen.set(codeKey(c), id);
      }
    }
  });

  it("n'utilise aucun code partagé par plusieurs fiches dans les autres fichiers de codes", () => {
    const others = ["xiaomi-eprel-codes.json", "google-eprel-codes.json"].flatMap((f) =>
      Object.values((read(f).models ?? {}) as Record<string, { codes: string[] }>).flatMap((e) => e.codes.map(codeKey)));
    for (const e of Object.values(file.models)) for (const c of e.codes) expect(others).not.toContain(codeKey(c));
    // OPPO : CPH2801 (Reno15 F / FS) et CPH2859 (Reno16 F / FS) sont ambigus, jamais retenus.
    const all = Object.values(file.models).flatMap((e) => e.codes);
    expect(all).not.toContain("CPH2801");
    expect(all).not.toContain("CPH2859");
  });
});

describe("code réglementaire déclaré entre parenthèses", () => {
  it("extrait le code d'un identifiant « nom (code) »", async () => {
    const { innerCode } = await import("../scripts/eprel");
    expect(innerCode("edge 70 (XT2601-2)")).toBe("XT2601-2");
    expect(innerCode("g57 power  (XT2537-5)")).toBe("XT2537-5");
    expect(innerCode("SM-A566B/DS")).toBeNull();
  });
});
