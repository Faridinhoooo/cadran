import {it,expect} from "vitest";
import {summary,type DuelPhone} from "../src/lib/duelSummary";
import {lineage} from "../src/lib/duelContext";

function phone(id:string,release:string,specs:Record<string,unknown>={}):DuelPhone{
  return {id,name:id,release,months:null,specs:{weight_g:200,...specs},price:null,storage:null,condition:null,reviews:{}};
}

it("reconnaît deux générations d’une même gamme",()=>{
  expect(lineage("samsung-galaxy-s26-ultra","samsung-galaxy-s25-ultra","2026-02-01","2025-02-01")).toMatchObject({newer:"a",years:1,steps:1,between:[]});
  expect(lineage("apple-iphone-17-pro","apple-iphone-18-pro","2025-09-01","2026-09-01")?.newer).toBe("b");
  expect(lineage("redmi-17","redmi-15","2026-06-01","2025-06-01")?.newer).toBe("a");
  expect(lineage("samsung-galaxy-s26-ultra","samsung-galaxy-s26")).toBeNull();
  expect(lineage("apple-iphone-17","apple-iphone-16e")).toBeNull();
});

it("relie les deux modèles et ne montre qu’une ligne d’autonomie",()=>{
  const a=phone("samsung-galaxy-s26-ultra","2026-02-01",{autonomy_h:55,chip_gaming:98});
  const b=phone("samsung-galaxy-s25-ultra","2025-02-01",{autonomy_h:45,chip_gaming:92});
  const result=summary(a,b,"general",false);
  expect(result.rows[0].lead).toBe(true);
  expect(result.rows[0].body).toContain("prend la relève");
  expect(result.rows.filter(r=>/Autonomie|streaming|Internet/.test(r.title))).toHaveLength(1);
  expect(result.advice).toMatch(/Successeur du|succède au/);
  expect(summary(a,b,"photo",false).rows.some(r=>r.title==="Une génération d’écart")).toBe(false);
});

it("décrit la progression sans test et repère un successeur en retrait",()=>{
  const a06=phone("samsung-galaxy-a06","2024-08-01",{chip:"Helio G85",chip_score:18,ram_gb:4,video:"1080p à 30 i/s"});
  const a07=phone("samsung-galaxy-a07","2025-08-01",{chip:"Helio G99",chip_score:34,ram_gb:4,video:"1080p à 30 ou 60 i/s"});
  const rows=summary(a06,a07,"general",false).rows;
  const photo=rows.find(r=>r.title==="Photo");
  expect(photo).toMatchObject({win:a07.name,label:"Légère avance"});
  expect(photo?.body).toContain("Helio G99 au lieu de Helio G85");
  expect(rows.find(r=>r.title==="Vidéo")?.body).toContain("1080p à 60");
  const r15=phone("redmi-15","2025-06-01",{chip:"Snapdragon 685",chip_score:28,ram_gb:8});
  const r17=phone("redmi-17","2026-06-01",{chip:"Helio G91-Ultra",chip_score:19,ram_gb:4});
  const retreat=summary(r15,r17,"general",false).rows;
  expect(retreat[0].title).toBe("Un successeur en retrait");
  expect(retreat[0].body).toContain("moins de mémoire vive");
  expect(retreat.find(r=>r.title==="Photo")?.win??"").toBe("");
  expect(lineage("samsung-galaxy-a15","samsung-galaxy-a16-5g","2023","2024")?.newer).toBe("b");
});

it("deux générations d'écart : nomme le modèle intermédiaire au lieu de parler de relève", () => {
  const l = lineage("samsung-galaxy-s26-ultra", "samsung-galaxy-s24-ultra", "2026-02-25", "2024-01-31");
  expect(l?.steps).toBe(2);
  expect(l?.between).toEqual([25]);
});
