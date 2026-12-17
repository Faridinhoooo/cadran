import { expect, test } from "vitest";
import { clearPhotoEdges } from "../src/lib/range-photo";

test("le détourage conserve le blanc intérieur et les bords du téléphone", () => {
  const data = new Uint8ClampedArray(5*5*4).fill(255);
  for (const i of [6,7,8,11,13,16,17,18]) data[i*4] = 210;
  expect(clearPhotoEdges({width:5,height:5,data})).toBe(16);
  expect(data[3]).toBe(0);
  expect(data[12*4+3]).toBe(255);
  expect(data[11*4+3]).toBe(255);
});
