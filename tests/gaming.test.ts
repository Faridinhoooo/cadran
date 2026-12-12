import { expect, it } from "vitest";
import { gamingLevel, mostlyLight } from "../src/lib/gaming";

it("réserve les conseils sur les jeux légers à une majorité documentée", () => {
  const m = (chip_gaming?: number) => ({ specs: { chip_gaming } });
  expect(mostlyLight([m(9), m(8), m(90)])).toBe(true);
  expect(mostlyLight([m(9), m(), m(90)])).toBe(false);
  expect(mostlyLight([m(9),m(28)])).toBe(false);
});
it("n’attribue pas de niveau sans indice valide et distingue quatre niveaux", () => {
  expect(gamingLevel(null)).toBeNull();
  expect(gamingLevel(102)).toBeNull();
  expect(new Set([9,28,55,85].map(n => gamingLevel(n)?.label)).size).toBe(4);
});
