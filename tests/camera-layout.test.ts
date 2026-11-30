// Disposition du bloc photo de la maquette 3D : règles vérifiées sur les photos officielles (30/11/2026).
import { describe, expect, it } from "vitest";
import { cameraLayout } from "../src/lib/camera-layout";

describe("Bloc photo des maquettes 3D", () => {
  it.each([
    ["poco-x8-pro", "none", "column", 2],
    ["poco-x8", "pill-v", "column", 2],
    ["redmi-note-15-pro-5g", "square", "grid", 3],
    ["redmi-note-15-pro-plus-5g", "square", "grid", 3],
    ["redmi-15c", "square", "column", 2],
    ["redmi-a7-pro", "pill-v", "column", 2],
    ["redmi-15-5g", "pill-v", "column", 3],
    ["poco-f9-ultra", "square", "grid", 4],
  ])("%s : îlot %s, objectifs en %s, %i visibles", (id, island, arrange, rings) => {
    const l = cameraLayout(id);
    expect([l.island, l.arrange, l.rings]).toEqual([island, arrange, rings]);
    expect(l.verified).toMatch(/^https:\/\/www\.mi\.com\/fr\/product\//);
  });
  it("une disposition générique n'est jamais présentée comme vérifiée", () => {
    expect(cameraLayout("redmi-note-17-pro-max-5g").verified).toBeNull();
    expect(cameraLayout("modele-inconnu").verified).toBeNull();
  });
});
