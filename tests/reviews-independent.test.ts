import { expect, it } from "vitest";
import { summarize } from "../src/lib/reviews";

it("compte les rédactions indépendantes pour chaque critère", () => {
  const result = summarize([
    { source: "DXOMARK", url: "https://a.test/camera", video: "correct", photo: "correct" },
    { source: "DXOMARK · Autonomie", url: "https://a.test/battery", video: "correct", autonomie: "correct" },
    { source: "Reprise", url: "https://a.test/camera/#video", video: "correct" },
    { source: "B", url: "https://b.test/test", photo: "correct", autonomie: "correct" },
  ]);
  expect(result.video).toBeUndefined();
  expect(result.photo?.count).toBe(2);
  expect(result.autonomie?.count).toBe(2);
});
