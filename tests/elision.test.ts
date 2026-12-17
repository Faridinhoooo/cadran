import { describe, expect, it } from "vitest";
import { elide } from "../src/lib/elide";

describe("élision devant un nom de modèle", () => {
  it("écrit l’iPhone, de l’OPPO et à l’Edge", () => {
    expect(elide("Le iPhone 17 pèse moins que le iPhone 16.")).toBe("L’iPhone 17 pèse moins que l’iPhone 16.");
    expect(elide("Capacité du OPPO Find X9")).toBe("Capacité de l’OPPO Find X9");
    expect(elide("Passer au Edge 60 a du sens.")).toBe("Passer à l’Edge 60 a du sens.");
  });
  it("ne touche pas aux noms qui commencent par une consonne", () => {
    expect(elide("Le Galaxy S25 et le Pixel 9 ; du Xiaomi au Redmi.")).toBe("Le Galaxy S25 et le Pixel 9 ; du Xiaomi au Redmi.");
  });
});
