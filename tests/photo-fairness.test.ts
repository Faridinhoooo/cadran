// Classement photo : une donnée non publiée chez un concurrent n'avantage pas celui qui l'a publiée.
import { describe, expect, it } from "vitest";
import { photoMask, rank, type Answers } from "../src/lib/engine";
import { parseXiaomiSpecs } from "../scripts/official";
import { model, offer, TODAY } from "./fixtures";

const answers: Answers = { budget: 400, conditions: ["neuf"], priorities: ["photo"], os: "any" };
const entry = (id: string, specs: Record<string, unknown>, price = 380) => {
  const m = model({ id, specs, configs: [{ id: `${id}-1`, storage_gb: 256, ram_gb: 8, offers: [offer({ id: `${id}-o`, price })] }] });
  return { model: m, config: m.configs[0], offer: m.configs[0].offers[0], total: price };
};
const cams = "principal 50 Mpx | ultra grand-angle 8 Mpx";

describe("Classement photo équitable", () => {
  it("la vidéo 4K 60 i/s ne compte pas si un concurrent n'a pas publié sa vidéo", () => {
    const a = entry("avec-video", { cameras: cams, ois: true, video: "4K à 30/60 fps", chip_tier: 3 });
    const b = entry("sans-video", { cameras: cams, ois: true, chip_tier: 3 });
    const r = rank(answers, [a, b], TODAY);
    expect(r[0].norms.photo).toBe(r[1].norms.photo);
  });
  it("la 4K 60 i/s différencie la vidéo sans modifier la note photo", () => {
    const a = entry("v60", { cameras: cams, ois: true, video: "4K à 30/60 fps", chip_tier: 3 });
    const b = entry("v30", { cameras: cams, ois: true, video: "4K à 30 fps", chip_tier: 3 });
    const photo = rank(answers, [a, b], TODAY);
    expect(photo[0].norms.photo).toBe(photo[1].norms.photo);
    expect(rank({ ...answers, priorities: ["video"] }, [b, a], TODAY)[0].e.model.id).toBe("v60");
  });
  it("une stabilisation publiée « non » reste comparable ; non publiée, elle ne l'est pas", () => {
    expect(photoMask([{ cameras: cams, ois: false }, { cameras: cams, ois: true }]).has("ois")).toBe(true);
    expect(photoMask([{ cameras: cams }, { cameras: cams, ois: true }]).has("ois")).toBe(false);
  });
});

describe("Type d'écran Xiaomi", () => {
  it("pas de « AMOLED de » tronqué", () => {
    const t = "| Écran | AMOLED de 6,83 pouces | Résolution : 2772 x 1280 |";
    const tech = parseXiaomiSpecs(t).specs.screen_tech;
    expect(tech === undefined || !/\bde$/.test(String(tech))).toBe(true);
  });
});

describe("Avis des tests publiés", async () => {
  const { verdictOf, summarize } = await import("../src/lib/reviews");
  const { pressLine } = await import("../src/lib/explain");
  it("au moins deux tests ; majorité ; à égalité le plus prudent ; très bon contre faible = avis partagés", () => {
    expect(verdictOf(["tres_bon"])).toBeNull();
    expect(verdictOf(["tres_bon", "tres_bon", "correct"])).toBe("tres_bon");
    expect(verdictOf(["tres_bon", "correct"])).toBe("correct");
    expect(verdictOf(["tres_bon", "faible"])).toBe("partage");
    expect(verdictOf(["tres_bon", "tres_bon", "correct", "faible"])).toBe("partage");
  });
  it("une photo jugée faible par les tests recule face à un équipement identique jugé très bon", () => {
    const rev = (l: "tres_bon" | "faible") => summarize([{ source: "A", url: "https://a.test", photo: l }, { source: "B", url: "https://b.test", photo: l }]);
    const a = entry("faible-aux-tests", { cameras: cams, ois: true, chip_tier: 4 });
    const b = entry("tres-bon-aux-tests", { cameras: cams, ois: true, chip_tier: 3 });
    a.model.reviews = rev("faible");
    b.model.reviews = rev("tres_bon");
    expect(rank(answers, [a, b], TODAY)[0].e.model.id).toBe("tres-bon-aux-tests");
  });
  it("sans test retenu : ni bonus ni pénalité, et la carte le dit", () => {
    const a = entry("sans-test", { cameras: cams, ois: true, chip_tier: 3 });
    const c = { model: a.model, config: a.config, offer: a.offer, total: 380, shown: 380, why: "" };
    expect(pressLine("photo", c)).toMatch(/Pas assez de tests publiés pour juger sa photo/);
  });
});
