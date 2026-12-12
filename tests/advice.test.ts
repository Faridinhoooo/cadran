import { expect, it } from "vitest";
import { budgetOptions, previousAnswers, rankProfiles, securityNote, unchangedNotice } from "../src/lib/advice";
import type { Answers } from "../src/lib/engine";
import { model, offer, phoneA, TODAY } from "./fixtures";

const a: Answers = { budget: 200, priorities: ["jeux", "autonomie"], conditions: ["neuf"], os: "any" };
function phone(id: string, price: number, chip: number, battery = 4000) {
  return model({ id, specs: { chip_score: chip, battery_mah: battery },
    configs: [{ id, ram_gb: 8, storage_gb: 128, offers: [offer({ id, price })] }] });
}
const cheap = phone("simple", 180, 15, 6000);
const faster = phone("rapide", 245, 60);
const fastest = phone("pro", 299, 90);

it("reconstitue le classement précédent uniquement après une permutation valide", () => {
  expect(previousAnswers(a, undefined)).toBeNull();
  expect(previousAnswers(a, "3")).toBeNull();
  expect(previousAnswers(a, "2")?.priorities).toEqual(["autonomie","jeux"]);
  expect(previousAnswers({ ...a, priorities: ["jeux","photo","video"] }, "3")?.priorities).toEqual(["photo","video","jeux"]);
});

it("explique une égalité photo seulement si le podium reste identique", () => {
  const ask: Answers = { ...a, priorities: ["photo","jeux"] };
  const current = [cheap,faster,fastest].map((m,i) => ({ id:m.id, norms:{photo:1, jeux:i/2} }));
  expect(unchangedNotice(ask, current, current)).toContain("données photo");
  expect(unchangedNotice(ask, current, [...current].reverse())).toBeUndefined();
  expect(unchangedNotice(ask, current, current.slice(1))).toBeUndefined();
});

it("inverse le classement technique sans utiliser les tarifs", () => {
  const pool = [cheap, faster];
  expect(rankProfiles(pool, a, TODAY)[0].id).toBe("rapide");
  expect(rankProfiles(pool, { ...a, priorities: ["autonomie","jeux"] }, TODAY)[0].id).toBe("simple");
  expect(rankProfiles(pool, { ...a, priorities: ["prix"] }, TODAY)[0].norms.prix).toBeNull();
});
it("calcule les deux paliers sans changer les réponses et signale les pertes", () => {
  const result = budgetOptions(a, [cheap, faster, fastest], TODAY)!;
  expect(result.options.map(x => x.budget)).toEqual([250,300]);
  expect(result.options[0].gains).toEqual(["jeux"]);
  expect(result.options[0].losses).toEqual(["autonomie"]);
  expect(a.budget).toBe(200);
});
it("ne suggère ni doublon, ni gain de prix fictif, ni offre hors critères", () => {
  expect(budgetOptions(a, [cheap,faster], TODAY)?.options).toHaveLength(1);
  expect(budgetOptions(a, [cheap,phone("idem",240,15,6000)], TODAY)?.options).toHaveLength(0);
  expect(budgetOptions({ ...a, need5g:true }, [cheap,faster], TODAY)).toBeNull();
  expect(budgetOptions({ ...a, budget:5000 }, [cheap,faster], TODAY)).toBeNull();
});
it("écarte les frais inconnus et les offres trop anciennes", () => {
  const x = phone("inconnu", 210, 80);
  x.configs[0].offers[0].shipping = null;
  const y = phone("ancien", 230, 80);
  y.configs[0].offers[0].checked_at = "2024-01-01";
  expect(budgetOptions(a,[x,y],TODAY)).toBeNull();
});
it("distingue le manque de données de la durée insuffisante", () => {
  const ask = { ...a, keepYears:6 };
  expect(securityNote(cheap,ask,TODAY)?.ok).toBeNull();
  expect(securityNote(phoneA,ask,TODAY)?.ok).toBe(false);
});
