import {it,expect} from "vitest";
import {radarValues} from "../src/lib/radar";

it("conserve le rapport entre les capacités, même avec trois téléphones",()=>{
  const [pro,standard,large]=radarValues([3274,3349,6500]);
  expect(large).toBe(100);
  expect(pro).toBeCloseTo(50.37);
  expect(pro/standard).toBeCloseTo(3274/3349,8);
  expect(radarValues([120,120])).toEqual([100,100]);
  expect(radarValues([150,200],false)).toEqual([100,75]);
});
