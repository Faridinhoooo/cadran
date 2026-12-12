import {it,expect} from "vitest";
import {runInNewContext} from "node:vm";
import {themeInitScript} from "../src/lib/theme";

it.each([null,"dark","light","inconnu","bloqué"])("thème initial avec stockage %s", value => {
  const root={dataset:{theme:"dark"}};
  const document={documentElement:root,querySelector:()=>null};
  const localStorage={getItem:()=>{if(value==="bloqué")throw Error("bloqué");return value;}};
  runInNewContext(themeInitScript,{document,localStorage});
  expect(root.dataset.theme).toBe(value==="light"?"light":"dark");
});
