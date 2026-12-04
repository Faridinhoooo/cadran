// Corrections du 04-12-2026 de l'analyseur des fiches mi.com/fr (parseXiaomiSpecs).
// Les extraits reprennent les libellés réels des pages françaises, relus le 04-12-2026 (voir data/sources/xiaomi-archive-corrections.json).
// Règle : en cas de doute, aucune valeur plutôt qu'une valeur fausse.
import { describe, expect, it } from "vitest";
import { parseXiaomiSpecs } from "../scripts/official";

const cams = (t: string) => parseXiaomiSpecs(t).specs.cameras;

describe("Caméras : le capteur principal n'est plus perdu", () => {
  it.each([
    ["POCO X7 (« Appareil photo principal de 50 MP »)",
      "| Caméra arrière | Appareil photo principal de 50 MP avec OIS | OIS | f/1.5 | Objectif ultra-grand-angle 8 MP | f/2.2 | Objectif macro 2 MP | f/2.4 | Caméra avant | Caméra avant 20 MP |",
      "50 Mpx principal, 8 Mpx ultra grand-angle, 2 Mpx macro"],
    ["POCO X5 Pro 5G (« Caméra grand-angle 108 MP » = principal)",
      "| Caméra | Caméra grand-angle 108 MP | f/1,9 | Caméra ultra grand-angle 8 MP | f/2,2 | Objectif macro 2 MP | f/2,4 | Caméra avant 16 MP |",
      "108 Mpx principal, 8 Mpx ultra grand-angle, 2 Mpx macro"],
    ["POCO X5 5G (résumé « 48 MP、EIS »)",
      "| Caméra arrière | Caméra principale 48 MP、EIS | Caméra ultra grand-angle 8 MP | Objectif macro 2 MP | Caméra avant | Caméra avant 13 MP |",
      "48 Mpx principal, 8 Mpx ultra grand-angle, 2 Mpx macro"],
    ["POCO F5 Pro (« Triple caméra 64 MP + 8 MP + 2 MP »)",
      "| Caméra arrière | Triple caméra 64 MP + 8 MP + 2 MP | OV64B | f/1.79 | Caméra ultra grand-angle 8 MP | f/2.2 | Objectif macro de 2 MP | f/2.4 | Caméra avant | Caméra avant 16 MP |",
      "64 Mpx principal, 8 Mpx ultra grand-angle, 2 Mpx macro"],
    ["Xiaomi 15T (blocs Leica, valeur dans la cellule suivante)",
      "| Appareil photo arrière | Appareil photo principal Leica 23 mm | 50 MP | f/1.7 | Téléobjectif Leica 46 mm | 50 MP | f/1.9 | Appareil photo ultra grand-angle Leica 15 mm | 12 MP | f/2.2 | Caméra avant | Caméra avant 32 MP |",
      "50 Mpx principal, 50 Mpx téléobjectif, 12 Mpx ultra grand-angle"],
    ["Xiaomi 15 Ultra (téléobjectif flottant)",
      "| Caméra arrière | Appareil photo principal Leica 23 mm | 50 MP | Téléobjectif Leica 200 MP | 200 MP | Téléobjectif flottant Leica 70 mm | 50 MP | Objectif ultra grand-angle Leica | 50 MP | Caméra avant | Caméra avant 32 MP |",
      "50 Mpx principal, 200 Mpx téléobjectif, 50 Mpx téléobjectif, 50 Mpx ultra grand-angle"],
  ])("%s", (_name, text, expected) => {
    expect(cams(text)).toBe(expected);
  });

  it("sans capteur principal identifiable : aucune valeur (jamais une liste de capteurs secondaires)", () => {
    expect(cams("| Caméra arrière | Capteur 1 pouce | Caméra ultra grand-angle 8 MP | Objectif macro 2 MP | Caméra avant | Caméra avant 16 MP |")).toBeUndefined();
  });

  it("formats déjà gérés inchangés", () => {
    expect(cams("| Caméra arrière | Caméra principale 50 MP | 50 MP | f/1,8 | Caméra ultra grand-angle 8 MP | f/2,2 | Objectif macro 2 MP | Caméra avant | Caméra avant 13 MP |"))
      .toBe("50 Mpx principal, 8 Mpx ultra grand-angle, 2 Mpx macro");
    expect(cams("| Caméra arrière | Caméra 50 MP | Objectif auxiliaire | Caméra avant | Caméra avant 8 MP |")).toBe("50 Mpx principal");
  });
});

describe("Type d'écran : uniquement une technologie", () => {
  it.each([
    ["| Écran | Écran Dot Drop 6,9\" | Résolution : 1600 x 720 |", undefined],
    ["| Écran | DotDisplay 6,9\" FHD+ | Résolution : 2340 × 1080 |", undefined],
    ["| Écran | Écran de 6,9 pouces | Résolution : 1600 x 720 |", undefined],
    ["| Écran | Écran ultra-large de 6,74 pouces avec protection des yeux | Résolution : 1600 x 720 |", undefined],
    ["| Écran | Écran Xiaomi Privacy Display de 6,4 pouces | 2436 x 1120 | Écran arrière | AMOLED de 2,7 pouces |", undefined],
    ["| Écran | Écran CrystalRes AMOLED 6,67\" | Résolution : 1,5 K (2 712 × 1 220) |", "CrystalRes AMOLED"],
    ["| Écran | Écran Dot Drop 6,74\" | 1600 x 720 | Composition de l'écran | LCD |", "LCD"],
  ])("%s", (text, expected) => {
    expect(parseXiaomiSpecs(text).specs.screen_tech).toBe(expected);
  });
});

describe("Puce : un slogan n'est pas une puce", () => {
  it("POCO X6 5G : « Puissant processeur Snapdragon 7s Gen 2 »", () => {
    expect(parseXiaomiSpecs("| Processeur | Puissant processeur Snapdragon® 7s Gen 2 | Processeur 4 nm avancé |").specs.chip).toBe("Snapdragon 7s Gen 2");
  });
  it("cellule sans famille de puce reconnue : aucune valeur", () => {
    expect(parseXiaomiSpecs("| Processeur | Puissant | Technologie |").specs.chip).toBeUndefined();
  });
});

describe("Indice IP : IP5x lu", () => {
  it("IP54 et IP68", () => {
    expect(parseXiaomiSpecs("| Résistance à l'eau et à la poussière | IP54 |").specs.ip).toBe("IP54");
    expect(parseXiaomiSpecs("| IP66, IP68 |").specs.ip).toBe("IP66/IP68");
  });
});

describe("Garde-fou à l'import (toutes marques)", async () => {
  const { isSuspectSpec } = await import("../scripts/spec-guard");
  it.each([
    ["screen_tech", "Dot Drop", true], ["screen_tech", "de", true], ["screen_tech", "LCD", false], ["screen_tech", "pOLED", false],
    ["screen_tech", "TFTLCD", false], ["screen_tech", "Super Retina XDR", false],
    ["chip", "Puissant", true], ["chip", "Kryo 685 CPU@2.8GHz", true], ["chip", "Snapdragon", true], ["chip", "MT6765H", false],
    ["chip", "Snapdragon 7s Gen 2", false], ["chip", "MediaTek Dimensity 6300", false], ["chip", "Apple A18 Pro", false], ["chip", "Google Tensor G4", false], ["chip", "Tensor", false], ["chip", "MediaTek Dimensité 7050", true],
    ["cameras", "8 Mpx ultra grand-angle, 2 Mpx macro", true], ["cameras", "50 Mpx ultra grand-angle, 50 Mpx ultra grand-angle, 64 Mpx téléobjectif", true],
    ["cameras", "50 Mpx principal, 8 Mpx ultra grand-angle", false], ["cameras", "48 Mpx Fusion, 12 Mpx ultra grand-angle", false], ["cameras", "50 Mpx + 10 Mpx + 12 Mpx", false],
  ])("%s = %s → suspect : %s", (key, value, suspect) => {
    expect(isSuspectSpec(key as string, value)).toBe(suspect);
  });
});

describe("Charge : la charge propriétaire prime sur la compatibilité PPS", () => {
  it("Xiaomi 17T : « 67 W HyperCharge | Prend en charge 50 W PPS »", () => {
    expect(parseXiaomiSpecs("| Batterie et charge | Batterie au silicium-carbone de 6 500 mAh (typ) | 67 W HyperCharge | Prend en charge 50 W PPS | Prend en charge la charge filaire inversée de 22,5 W |").specs.charge_w).toBe(67);
  });
  it("format sans HyperCharge inchangé", () => {
    expect(parseXiaomiSpecs("| Batterie | 5 000 mAh (type) | Charge | Charge rapide de 33 W |").specs.charge_w).toBe(33);
  });
});
