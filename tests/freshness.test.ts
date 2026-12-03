// Fraîcheur des offres : au-delà de 72 heures sans nouveau relevé, une offre sort des recommandations.
import { describe, expect, it } from "vitest";
import { isFresh, OFFER_MAX_AGE_DAYS } from "../src/lib/engine";
import { catalogPolicy, reliableOfferSql } from "../src/lib/catalog-policy";

const now = new Date("2026-12-03T05:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600e3).toISOString();

describe("offres de plus de 72 heures", () => {
  it("la règle du moteur et celle du catalogue valent 3 jours", () => {
    expect(OFFER_MAX_AGE_DAYS).toBe(3);
    expect(catalogPolicy().maxOfferAgeDays).toBe(3);
  });

  it("moteur : 71 h gardée, 73 h écartée", () => {
    expect(isFresh({ available: 1, checked_at: hoursAgo(71) } as never, now)).toBe(true);
    expect(isFresh({ available: 1, checked_at: hoursAgo(73) } as never, now)).toBe(false);
  });

  it("catalogue (SQL) : la date limite est exactement 72 h avant maintenant", () => {
    expect(reliableOfferSql(catalogPolicy(), now)).toContain(`o.checked_at >= '${hoursAgo(72)}'`);
  });
});
