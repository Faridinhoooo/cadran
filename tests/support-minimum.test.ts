import { describe, expect, it } from "vitest";
import { keepYearsVerdict, securityDeadline, securityHeadline, untilPhrase, type SupportRow } from "../src/lib/support";

const today = new Date("2026-12-11T12:00:00Z");
const row = (end: string, minimum: boolean): SupportRow => ({ os_launch: null, os_latest_verified: null, upgrade_commitment: null, upgrade_count: null, upgrades_delivered: null,
  upgrade_end: null, upgrade_end_precision: null, security_years: null, security_end: end, security_end_precision: "jour", security_end_confirmed: 0, security_frequency: null,
  source_name: null, source_url: null, policy_url: null, checked_at: null, security_minimum: minimum });

describe("borne minimale UE (EPREL)", () => {
  it("affiche « au moins jusqu'au » seulement pour une borne EPREL", () => {
    expect(untilPhrase(securityDeadline(row("2030-12-17", true), today), true)).toBe("Au moins jusqu'au 17 décembre 2030");
    expect(untilPhrase(securityDeadline(row("2032-01-31", false), today), true)).toBe("Jusqu'au 31 janvier 2032");
    expect(securityHeadline(securityDeadline(row("2030-11-13", true), today))).toMatch(/^Correctifs garantis au moins jusqu'au 13 novembre 2030/);
  });
  it("ne conclut pas à une fin de suivi quand la borne minimale est dépassée par la durée souhaitée", () => {
    const v = keepYearsVerdict(5, securityDeadline(row("2030-12-17", true), today));
    expect(v.ok).toBeNull();
    expect(v.text).toMatch(/au moins 4 ans/);
    expect(keepYearsVerdict(5, securityDeadline(row("2030-12-17", false), today)).ok).toBe(false);
  });
});
