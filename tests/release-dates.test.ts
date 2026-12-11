import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { releaseEntryProblem, type ReleaseEntry } from "../scripts/official";
import { evaluate } from "../src/lib/validation";

const two = [{ name: "A", url: "https://a.example/x", says: "x" }, { name: "B", url: "https://b.example/y", says: "y" }];

describe("dates de lancement documentées", () => {
  it("accepte une période corroborée par deux sources indépendantes, française ou européenne", () => {
    expect(releaseEntryProblem({ date: "2026-09", scope: "ue", level: "corrobore", sources: two })).toBeNull();
  });
  it("refuse une seule source, deux pages du même site, une portée mondiale ou une source exclue", () => {
    expect(releaseEntryProblem({ date: "2026-09", scope: "ue", level: "corrobore", sources: [two[0]] })).toMatch(/deux/);
    expect(releaseEntryProblem({ date: "2026-09", scope: "ue", level: "corrobore", sources: [two[0], { ...two[0], url: "https://www.a.example/z" }] })).toMatch(/deux/);
    expect(releaseEntryProblem({ date: "2026-09", scope: "monde", level: "corrobore", sources: two })).toMatch(/européenne/);
    expect(releaseEntryProblem({ date: "2026-09", scope: "fr", level: "corrobore", sources: [two[0], { name: "F", url: "https://www.01net.com/x", says: "" }] })).toMatch(/exclue/);
  });
  it("refuse une date mal formée et une date officielle sans citation", () => {
    expect(releaseEntryProblem({ date: "sept. 2026", scope: "fr", quote: "q", url: "https://x" })).toMatch(/mal formée/);
    expect(releaseEntryProblem({ date: "2026", scope: "fr", url: "https://x" } as ReleaseEntry)).toMatch(/citation/);
  });
  it("toutes les entrées versionnées sont valides", () => {
    const j = JSON.parse(fs.readFileSync("data/sources/release-dates.json", "utf8"));
    for (const [id, r] of Object.entries(j.models)) expect([id, releaseEntryProblem(r as ReleaseEntry)]).toEqual([id, null]);
  });
});

describe("règle de date de la validation", () => {
  const base = () => ({
    id: "x", name: "X", brand_id: "x", brand_name: "X", release_date: "2026-09", release_level: "corrobore", release_source: "s",
    audit: { decision: "publiée", reason: null, net5g: "oui", fr_kind: "boutique", fr_url: "https://x" }, officialName: null,
    specs: {}, configs: [], storageTraced: true, support: null, media: [], offers: [],
  });
  it("une période corroborée (mois seul) n'est pas bloquante", () => {
    expect(evaluate(base() as never, undefined, "2026-12-03").issues.some((i) => i.code === "date")).toBe(false);
  });
  it("une date communautaire reste à confirmer", () => {
    expect(evaluate({ ...base(), release_level: "communautaire" } as never, undefined, "2026-12-03").issues.find((i) => i.code === "date")?.nature).toBe("non_verifie");
  });
});

describe("Sources de presse admises de nouveau", () => {
  it("Frandroid et Les Numériques ne sont plus refusés, 01net et Numerama le restent", () => {
    const two = (u: string) => [{ name: "A", url: "https://www.a.example/x", says: "" }, { name: "B", url: u, says: "" }];
    expect(releaseEntryProblem({ date: "2026-09", scope: "fr", level: "corrobore", sources: two("https://www.frandroid.com/x") })).toBeNull();
    expect(releaseEntryProblem({ date: "2026-09", scope: "fr", level: "corrobore", sources: two("https://www.lesnumeriques.com/x") })).toBeNull();
    expect(releaseEntryProblem({ date: "2026-09", scope: "fr", level: "corrobore", sources: two("https://www.numerama.com/x") })).toMatch(/exclue/);
  });
});
