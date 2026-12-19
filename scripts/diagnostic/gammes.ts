// Contrôle de la classification de gamme (rangeEvidence) sur le catalogue figé. Usage : npx tsx scripts/diagnostic/gammes.ts
import { rangeEvidence } from "../../src/lib/engine";
import { segmentOf } from "../../src/lib/chips";
import { FIGE, catalogueFige } from "../../tests/fixtures/classement/profils";

const rows = catalogueFige().map((m) => ({ m, r: rangeEvidence(m, FIGE), seg: segmentOf(m.specs) }));
const count = (f: (x: typeof rows[number]) => boolean) => rows.filter(f).length;
console.log(`haut ${count((x) => x.r.level === "haut")} · incertain ${count((x) => x.r.level === "incertain")} · non ${count((x) => x.r.level === "non")} (sur ${rows.length})`);
console.log(`Ancienne gamme « haut » d'après la seule puce (chips.ts segmentOf) : ${count((x) => x.seg === "haut")} ; dont non confirmés ici : ${count((x) => x.seg === "haut" && x.r.level !== "haut")}`);
const show = (lvl: string, n = 400) => rows.filter((x) => x.r.level === lvl).slice(0, n).map((x) => `${x.m.name} [${x.r.strengths.join(", ")}] (${x.r.known}/6)`);
const arg = process.argv[2] ?? "haut";
console.log(show(arg).join("\n"));
