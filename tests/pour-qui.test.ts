// Question « Pour qui ? » : préférence de classement, n'exclut aucun modèle.
import { describe, expect, it } from "vitest";
import { rank, waterDigit, type Answers } from "../src/lib/engine";
import { model, offer, TODAY } from "./fixtures";

const entry = (id: string, specs: Record<string, unknown>, price = 300) => {
  const m = model({ id, specs, configs: [{ id: `${id}-1`, storage_gb: 128, ram_gb: 6, offers: [offer({ id: `${id}-o`, price })] }] });
  return { model: m, config: m.configs[0], offer: m.configs[0].offers[0], total: price };
};
const base: Answers = { budget: 400, conditions: ["neuf"], priorities: ["autonomie"], os: "any" };

describe("Pour qui ?", () => {
  it("lit le chiffre d'étanchéité de l'indice IP", () => {
    expect([waterDigit("IP68"), waterDigit("IPX8"), waterDigit("IP66/IP68"), waterDigit("IP54"), waterDigit(undefined)]).toEqual([8, 8, 8, 4, null]);
  });
  it("pour un enfant, le modèle étanche passe devant à batterie égale", () => {
    const a = entry("sans-ip", { battery_mah: 5000, ip: "IP54" });
    const b = entry("etanche", { battery_mah: 5000, ip: "IP68" });
    expect(rank(base, [a, b], TODAY).map((x) => x.e.model.id)).toEqual(["sans-ip", "etanche"]);
    expect(rank({ ...base, forWho: "enfant" }, [a, b], TODAY)[0].e.model.id).toBe("etanche");
  });
  it("pour un proche âgé, le grand écran passe devant à batterie égale, sans exclure le petit", () => {
    const a = entry("petit", { battery_mah: 5000, screen_in: 6.1 });
    const b = entry("grand", { battery_mah: 5000, screen_in: 6.7 });
    const r = rank({ ...base, forWho: "senior" }, [a, b], TODAY);
    expect(r.map((x) => x.e.model.id)).toEqual(["grand", "petit"]);
  });
});
