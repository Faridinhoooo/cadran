import { expect, it } from "vitest";
import { cameraLayout } from "../src/lib/camera-layout";
import { phoneShape } from "../src/lib/phone-shape";
import { drawingSizes } from "../src/lib/drawing-sizes";

const shape = (id: string) => phoneShape(id, cameraLayout(id));

it("associe chaque jeu de dimensions à une fiche et à un profil de dessin", () => {
  for (const [id, drawing] of Object.entries(drawingSizes)) {
    expect(drawing?.source).toMatch(/^https:\/\//);
    expect(drawing?.mm.every(x => Number.isFinite(x) && x>0)).toBe(true);
    expect(shape(id).supported, id).toBe(true);
    expect(shape(id).size).toEqual(drawing?.mm);
  }
});

it("utilise les dimensions ouvertes et distingue les charnières des familles", () => {
  expect(shape("samsung-galaxy-z-fold7").size).toEqual([158.4,143.2,4.2]);
  expect(shape("google-pixel-9-pro-fold").size).toEqual([155.2,150.2,5.1]);
  expect(shape("xiaomi-mix-flip").camera.arrange).toBe("column");
  expect(shape("samsung-galaxy-z-flip6").camera.arrange).toBe("row");
});

it("évite de confondre une dimension de dessin avec un profil iPhone", () => {
  expect(shape("xiaomi-15-ultra").camera.island).toBe("circle");
  expect(shape("sony-xperia-10-viii").camera.arrange).toBe("row");
  expect(shape("google-pixel-7").camera.island).toBe("bar");
  expect(shape("samsung-galaxy-xcover7").camera.rings).toBe(1);
  expect(shape("samsung-galaxy-xcover7-pro").camera.rings).toBe(2);
});

it("distingue les générations et les variantes de l’iPhone", () => {
  expect(shape("apple-iphone-13-pro")).toMatchObject({
    size: [146.7, 71.5, 7.65, 111871], notch: true, camera: { arrange: "triangle", rings: 3 },
  });
  expect(shape("apple-iphone-14-pro").notch).toBe(false);
  expect(shape("apple-iphone-15")).toMatchObject({ diagonal: true, notch: false, camera: { rings: 2 } });
  expect(shape("apple-iphone-16").diagonal).toBe(false);
  expect(shape("apple-iphone-se-2022").se).toBe(true);
});

it("évite les maquettes génériques et respecte les variantes Android", () => {
  expect(shape("modele-inconnu").supported).toBe(false);
  expect(shape("google-pixel-9").camera.rings).toBe(2);
  expect(shape("google-pixel-9-pro").camera.rings).toBe(3);
  expect(shape("samsung-galaxy-s24-ultra").camera.arrange).toBe("column-plus");
  expect(shape("samsung-galaxy-s25-edge").camera.rings).toBe(2);
});
