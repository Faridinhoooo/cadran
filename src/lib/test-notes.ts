import type { Priority } from "./engine";

type Observation = { topic: Priority; text: string; url: string; source: string };
function camera(id: string, topic: Priority, text: string): Observation {
  return { topic, text, source: "DXOMARK", url: "https://www.dxomark.com/" + id + "-camera-test" + (id === "apple-iphone-14-pro" ? "-results" : "") + "/" };
}

// Indications de lecture uniquement. Une mesure isolée ne modifie pas le classement.
const observations: Record<string, Observation[]> = {
  "google-pixel-8-pro": [
    camera("google-pixel-8-pro", "photo", "La mise au point rapide aide à saisir un sujet en mouvement. Les tons de peau restent fidèles sous différents éclairages."),
    camera("google-pixel-8-pro", "video", "La stabilisation est efficace dans la plupart des scènes. Sur un plan fixe, de légers mouvements peuvent subsister."),
  ],
  "apple-iphone-14-pro": [
    camera("apple-iphone-14-pro", "photo", "Les portraits conservent de beaux détails sur les visages. Du bruit peut apparaître en intérieur."),
    camera("apple-iphone-14-pro", "video", "La mise au point suit bien le sujet et change en douceur. La stabilisation est un point fort."),
    { topic: "video", text: "Le micro gère bien les concerts. Dans une rue bruyante, les voix peuvent se perdre dans l’ambiance.", source: "DXOMARK Audio", url: "https://www.dxomark.com/apple-iphone-14-pro-audio-test/" },
  ],
  "samsung-galaxy-s23-ultra": [
    camera("samsung-galaxy-s23-ultra", "photo", "Le zoom conserve bien les détails à de nombreuses focales. En intérieur ou de nuit, le bruit reste visible."),
    camera("samsung-galaxy-s23-ultra", "video", "La stabilisation limite efficacement les secousses et la mise au point est précise."),
  ],
  "xiaomi-14-ultra": [
    camera("xiaomi-14-ultra", "photo", "Le téléobjectif restitue beaucoup de détails. Pour une scène rapide, le délai de déclenchement peut faire manquer l’instant."),
    camera("xiaomi-14-ultra", "video", "La stabilisation donne des images fluides à main levée."),
  ],
};

const apple = "https://www.notebookcheck.net/Apple-iPhone-14-Pro-review-The-Apple-smartphone-is-ready-for-the-island.659550.0.html";
const galaxy = "https://www.notebookcheck.net/Samsung-Galaxy-S23-Ultra-review-The-smartphone-with-galactic-power-and-a-200-MP-camera.698336.0.html";
const stability: Record<string, [number, string]> = {
  "apple-iphone-14-pro": [82, apple],
  "samsung-galaxy-s23-ultra": [69, galaxy],
  "apple-iphone-14-pro-max": [80.1, galaxy],
  "xiaomi-13-pro": [83.1, galaxy],
  "vivo-x90-pro": [74.1, galaxy],
};

export function testNotes(id: string, priorities: Priority[]): Observation[] {
  return priorities.flatMap(p => {
    const test = stability[id];
    if (p === "jeux" && test) return [{
      topic: p, source: "Notebookcheck", url: test[1],
      text: "Sous charge prolongée, le score graphique le plus bas atteint " + test[0].toLocaleString("fr-FR") + " % du meilleur score dans le test 3DMark Wild Life Stress Test. La fluidité en jeu dépend aussi de la puissance de départ.",
    }];
    return (observations[id] ?? []).filter(o => o.topic === p);
  });
}
