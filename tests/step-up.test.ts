import { describe, expect, it } from "vitest";
import { stepUpModel } from "../src/lib/step-up";

const m = (id: string, release = "2024-01-01") => ({ id, brand_id: id.split("-")[0], name: id, release_date: release });
const today = new Date("2026-12-17");

describe("occasion : viser la gamme au-dessus du N°1", () => {
  const catalog = [m("samsung-galaxy-s24"), m("samsung-galaxy-s25", "2025-02-01"), m("samsung-galaxy-s24-ultra"), m("samsung-galaxy-s24-fe"), m("apple-iphone-15")];
  it("propose la génération suivante plutôt que le même modèle", () => {
    expect(stepUpModel(m("samsung-galaxy-s24"), catalog, new Set(["samsung-galaxy-s24"]), today)).toMatchObject({ model: { id: "samsung-galaxy-s25" }, why: "suivante" });
  });
  it("sinon la version supérieure de la même génération", () => {
    const shown = new Set(["samsung-galaxy-s24", "samsung-galaxy-s25"]);
    expect(stepUpModel(m("samsung-galaxy-s24"), catalog, shown, today)).toMatchObject({ model: { id: "samsung-galaxy-s24-ultra" }, why: "superieure" });
  });
  it("jamais un modèle déjà proposé ni pas encore sorti, rien si aucun modèle au-dessus", () => {
    expect(stepUpModel(m("samsung-galaxy-s24"), [m("samsung-galaxy-s25", "2027-02-01")], new Set(), today)).toBeNull();
    expect(stepUpModel(m("apple-iphone-15"), catalog, new Set(), today)).toBeNull();
  });
});
