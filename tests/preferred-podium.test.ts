import { expect, it } from "vitest";
import { topChoices, type Answers } from "../src/lib/engine";
import { model, offer, TODAY } from "./fixtures";

const a: Answers = { budget: 500, priorities: ["jeux"], conditions: ["neuf"], os: "ios" };
const phones = [95, 92, 90, 30, 20].map((chip_score, i) => {
  const id = String(i);
  return model({ id, os: i < 3 ? "android" : "ios", specs: { chip_score },
    configs: [{ id, storage_gb: 128, ram_gb: 8, offers: [offer({ id, price: i < 3 ? 300 : 450 })] }] });
});

it("ne complète jamais un podium iPhone avec des Android, même à petit budget", () => {
  expect(topChoices(a, phones, TODAY).map(x => x.model.id)).toEqual(["3", "4"]);
  expect(topChoices({ ...a, budget: 400 }, phones, TODAY)).toEqual([]);
  expect(topChoices({ ...a, os: "android" }, phones, TODAY).map(x => x.model.os)).toEqual(["android", "android", "android"]);
  expect(new Set(topChoices({ ...a, os: "any" }, phones, TODAY).map(x => x.model.os))).toEqual(new Set(["ios", "android"]));
});

it("cherche aussi les iPhone reconditionnés dans la limite du budget", () => {
  const refurbished = model({ id: "refurb", os: "ios", configs: [
    { id: "128", storage_gb: 128, ram_gb: 6, offers: [offer({ id: "used", condition: "reconditionne", price: 250 })] },
  ] });
  const result = topChoices({ ...a, budget: 300, conditions: ["neuf", "reconditionne", "occasion"] }, [...phones, refurbished], TODAY);
  expect(result.map(x => x.model.id)).toEqual(["refurb"]);
});
