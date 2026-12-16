import type { DiffRow } from "@/components/DiffTable";
import { NR, specText, storageLabel } from "./format";

const KEYS: [string, string, string][] = [
  ["Écran", "screen_in", "Diagonale"], ["Écran", "screen_tech", "Technologie"], ["Écran", "resolution", "Résolution"], ["Écran", "refresh_hz", "Fréquence"], ["Écran", "ppi", "Densité de pixels"], ["Écran", "peak_nits", "Luminosité max."],
  ["Format", "height_mm", "Hauteur"], ["Format", "width_mm", "Largeur"], ["Format", "thickness_mm", "Épaisseur"], ["Format", "weight_g", "Poids"],
  ["Performances", "chip", "Processeur"], ["Performances", "gpu", "Puce graphique"], ["Performances", "ram_gb", "RAM"], ["Performances", "storage_ufs", "Stockage (type)"], ["Performances", "expandable", "Extension microSD"],
  ["Photo et vidéo", "cameras", "Appareils photo"], ["Photo et vidéo", "ois", "Stabilisation optique"], ["Photo et vidéo", "optical_zoom", "Zoom optique"], ["Photo et vidéo", "video", "Vidéo"],
  ["Batterie", "battery_mah", "Capacité"], ["Batterie", "charge_w", "Charge filaire"], ["Batterie", "wireless", "Sans fil"], ["Batterie", "wireless_w", "Sans fil (puissance)"],
  ["Connectivité", "five_g", "5G"], ["Connectivité", "esim", "eSIM"], ["Connectivité", "nfc", "NFC"], ["Connectivité", "ip", "Indice de protection"],
];


const main = "L’essentiel";
const first: [string,string,string][] = [
  [main,"screen_in","Écran"], [main,"chip","Processeur"],
  [main,"ram_gb","Mémoire vive"], [main,"storage","Stockage"],
  [main,"battery_mah","Batterie"], [main,"five_g","5G"],
  [main,"ois","Stabilisation optique"], [main,"weight_g","Poids"],
];
const columns = [...first, ...KEYS.filter(([,key])=>key!=="screen_tech" && !first.some(([,k])=>k===key))];

export function comparisonSpecs(phones:Record<string,unknown>[]):DiffRow[] {
  return columns.map(([group,key,label])=>({
    group,key,label,values:phones.map(s=>{
      if(key==="screen_in") return [s.screen_tech, s.screen_in ? specText(key,s.screen_in):null].filter(Boolean).join(" · ") || NR;
      if(key==="storage" && Array.isArray(s.storage)) return s.storage.filter(n=>typeof n==="number" && n>0).map(storageLabel).join(" / ") || NR;
      if(key==="refresh_hz" && s.refresh_game_hz && s.refresh_hz) return specText(key,s.refresh_hz)+" max. · "+specText(key,s.refresh_game_hz)+" en jeu";
      if(key==="ip" && s.ip==null && s.ip_aucun===true) return "Aucun indice IP déclaré";
      return specText(key,s[key]);
    })
  })).filter(row=>row.group===main || row.values.some(v=>v!==NR));
}

export function networkValue(value:unknown, audit?:{net5g:string;net5g_url:string|null}){
  if(typeof value==="boolean" || !audit?.net5g_url) return value;
  return audit.net5g==="oui" ? true : audit.net5g==="non" ? false : value;
}
