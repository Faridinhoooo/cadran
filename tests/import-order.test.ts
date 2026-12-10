import fs from "node:fs";
import { describe, expect, it } from "vitest";

// Les fiches OPPO, HONOR et realme sont créées par leurs inventaires : une date de release-dates.json
// appliquée avant leur création serait perdue (cas constaté le 2026-12-10 sur 11 fiches).
describe("Ordre des étapes officielles de l'import", () => {
  it("les dates de commercialisation passent après les inventaires de marques", () => {
    const src = fs.readFileSync("scripts/import.ts", "utf8");
    const at = (fn: string) => src.indexOf(`", ${fn}]`);
    const dates = at("importOfficialReleaseDates");
    expect(dates).toBeGreaterThan(0);
    for (const fn of ["importOppo", "importHonor", "importRealme", "importAsus"]) {
      expect(at(fn)).toBeGreaterThan(0);
      expect(dates).toBeGreaterThan(at(fn));
    }
  });
});
