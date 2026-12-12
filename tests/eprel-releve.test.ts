// Relevé EPREL versionné : une réponse incomplète ne supprime jamais une valeur officielle déjà vérifiée ;
// une nouvelle valeur officielle peut corriger l'ancienne.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/lib/db";
import { applyEprelReleve, eprelValues, mergeEprelReleve, type EprelReleve, type EprelRecord } from "../scripts/eprel";

const prev: EprelReleve = { _about: "", checked_at: "2026-11-20", models: {
  "samsung-galaxy-a57-5g": { registration: "2526633", checked_at: "2026-11-20", values: { autonomy_h: 52, eu_repairability: "C", ip: "IP68" } },
  "apple-iphone-16": { registration: "2251146", checked_at: "2026-11-20", values: { autonomy_h: 37 } },
} };
const stats = () => ({ added: 0, updated: 0, notes: [] as string[] });

describe("fusion du relevé EPREL", () => {
  it("valeur absente de la réponse du jour : conservée avec sa date", () => {
    const { file } = mergeEprelReleve(prev, { "samsung-galaxy-a57-5g": { registration: "2526633", checked_at: "2026-12-04", values: { autonomy_h: 52, eu_repairability: "C" } } });
    expect(file.models["samsung-galaxy-a57-5g"]).toEqual({ registration: "2526633", checked_at: "2026-12-04", values: { autonomy_h: 52, eu_repairability: "C" },
      conserves: { ip: { value: "IP68", releve_le: "2026-11-20" } } });
  });
  it("modèle absent de la réponse du jour : entrée précédente conservée", () => {
    const { file } = mergeEprelReleve(prev, {});
    expect(file.models["apple-iphone-16"]).toEqual(prev.models["apple-iphone-16"]);
  });
  it("nouvelle valeur officielle : corrige l'ancienne et la valeur conservée", () => {
    const once = mergeEprelReleve(prev, { "samsung-galaxy-a57-5g": { registration: "2526633", checked_at: "2026-12-04", values: { autonomy_h: 52 } } }).file;
    const { file, corrected } = mergeEprelReleve(once, { "samsung-galaxy-a57-5g": { registration: "2526633", checked_at: "2026-12-10", values: { autonomy_h: 54, eu_repairability: "B", ip: "IP67" } } });
    expect(file.models["samsung-galaxy-a57-5g"]).toEqual({ registration: "2526633", checked_at: "2026-12-10", values: { autonomy_h: 54, eu_repairability: "B", ip: "IP67" } });
    expect(corrected).toBe(3);
  });
  it("nouvelle fiche EPREL (autre numéro d'enregistrement) : remplace l'ancienne, sans en mélanger les valeurs", () => {
    const { file } = mergeEprelReleve(prev, { "samsung-galaxy-a57-5g": { registration: "2600000", checked_at: "2026-12-04", values: { autonomy_h: 50 } } });
    expect(file.models["samsung-galaxy-a57-5g"]).toEqual({ registration: "2600000", checked_at: "2026-12-04", values: { autonomy_h: 50 } });
  });
  it("valeurs absentes de la fiche EPREL : omises, jamais converties en zéro", () => {
    const r = { batteryEndurancePerCycleInHours: 40, ratedBatteryCapacity: null, batteryEnduranceInCycles: 10, repairabilityClass: null, repeatedFreeFallReliabilityClass: "A",
      minYearsSoftwareUpdates: null, energyClass: "A", ingressProtectionRating: null } as unknown as EprelRecord;
    expect(eprelValues(r)).toEqual({ autonomy_h: 40, eu_battery_cycles: 1000, eu_drop_class: "A", eu_energy_class: "A" });
  });
});

describe("application du relevé versionné (sans clé API)", () => {
  const setup = (rel: EprelReleve) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "pickjust-eprel-"));
    fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
    fs.writeFileSync(path.join(root, "data", "sources", "eprel-releve.json"), JSON.stringify(rel));
    const db = openDb(":memory:");
    db.exec(`INSERT INTO brands (id, name) VALUES ('samsung','Samsung');
      INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES ('samsung-galaxy-a57-5g','samsung','Galaxy A57 5G','monde','a_verifier','x','x',0)`);
    return { root, db };
  };
  const ip = (db: ReturnType<typeof openDb>) => db.prepare("SELECT value, checked_at FROM specs WHERE key='ip'").get();
  it("une valeur conservée récente est appliquée avec sa date", () => {
    const { root, db } = setup(mergeEprelReleve(prev, { "samsung-galaxy-a57-5g": { registration: "2526633", checked_at: "2026-12-04", values: { autonomy_h: 52 } } }).file);
    applyEprelReleve(db, stats(), root, new Date("2026-12-05"));
    expect(ip(db)).toEqual({ value: '"IP68"', checked_at: "2026-11-20" });
  });
  it("une valeur conservée de plus de 60 jours n'est plus appliquée (sans être supprimée du fichier)", () => {
    const { root, db } = setup(mergeEprelReleve(prev, { "samsung-galaxy-a57-5g": { registration: "2526633", checked_at: "2027-01-25", values: { autonomy_h: 52 } } }).file);
    applyEprelReleve(db, stats(), root, new Date("2027-01-26"));
    expect(ip(db)).toBeUndefined();
    expect((JSON.parse(fs.readFileSync(path.join(root, "data", "sources", "eprel-releve.json"), "utf8")) as EprelReleve).models["samsung-galaxy-a57-5g"].conserves?.ip).toBeDefined();
  });
});

it("compare la capacité nominale du GT 7T à la tension de référence documentée", () => {
  const gt7t = {
    eprelRegistrationNumber: "2304601", modelIdentifier: "RMX5085", supplierOrTrademark: "realme", ratedBatteryCapacity: 3425,
  } as EprelRecord;
  expect(eprelValues(gt7t).battery_mah).toBe(6850);
  expect(eprelValues({ ...gt7t, eprelRegistrationNumber: "2304602" }).battery_mah).toBe(3425);
});
