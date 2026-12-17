import sharp from "sharp";
import { studioWebp } from "../scripts/photos-webp";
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

test.each(["s", "l"] as const)("la photo WebP %s garde un fond transparent et un écran blanc", async size => {
  const input = Buffer.from('<svg width="600" height="800"><rect width="600" height="800" fill="white"/><rect x="130" y="50" width="340" height="700" fill="white" stroke="black" stroke-width="20"/></svg>');
  const { data, info } = await sharp(await studioWebp(input, size)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(info.height).toBe(size === "s" ? 480 : 800);
  expect(data[3]).toBe(0);
  expect(data[(info.height/2*info.width + info.width/2)*4+3]).toBe(255);
});
