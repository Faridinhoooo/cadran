import { describe, expect, it } from "vitest";
import { oppoConfigMerges, oppoInventory } from "../scripts/oppo";

const models = [
  { slug: "series-reno/reno14-f-5g", name: "OPPO Reno14 F", series: "Reno" },
  { slug: "series-reno/reno14-fs-5g", name: "OPPO Reno14 FS 5G", series: "Reno" },
];
const merge = { from: "series-reno/reno14-f-5g", into: "series-reno/reno14-fs-5g", cph: "CPH2743" };

describe("rattachement de configurations OPPO (même code CPH)", () => {
  it("rattache la configuration du nom secondaire à la fiche retenue", () => {
    const pages = new Map([
      [merge.from, { cph: ["CPH2743"], configs: [{ storage: 256, ram: 8 }] }],
      [merge.into, { cph: ["CPH2743"], configs: [{ storage: 512, ram: 12 }] }],
    ]);
    const r = oppoConfigMerges({ models, config_merges: [merge] }, pages);
    expect(r.merges).toEqual([{ intoName: "OPPO Reno14 FS 5G", configs: [{ storage: 256, ram: 8 }] }]);
    expect(r.notes).toEqual([]);
  });

  it("refuse le rattachement si les codes diffèrent ou si une page manque", () => {
    const diff = new Map([
      [merge.from, { cph: ["CPH2799"], configs: [{ storage: 256, ram: 8 }] }],
      [merge.into, { cph: ["CPH2743"], configs: [] }],
    ]);
    expect(oppoConfigMerges({ models, config_merges: [merge] }, diff).merges).toEqual([]);
    expect(oppoConfigMerges({ models, config_merges: [merge] }, new Map()).notes).toHaveLength(1);
  });

  it("l'inventaire déclare le rattachement Reno14 F → FS", () => {
    expect(oppoInventory().config_merges).toContainEqual(expect.objectContaining(merge));
  });
});
