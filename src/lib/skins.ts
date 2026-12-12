/**
 * Surcouche logicielle (interface) par marque : nom de l'interface que la marque installe sur Android.
 * Information de marque, pas de version : la version dépend des mises à jour reçues par chaque modèle.
 * Quand le nom a changé selon la génération, les deux noms sont donnés plutôt que d'en deviner un.
 */
const BRAND_SKIN: Record<string, string> = {
  apple: "iOS (système d'Apple, sans surcouche Android)",
  samsung: "One UI",
  google: "Android d'origine (interface Pixel)",
  xiaomi: "Xiaomi HyperOS (MIUI sur les modèles sortis avant fin 2023)",
  redmi: "Xiaomi HyperOS (MIUI sur les modèles sortis avant fin 2023)",
  poco: "Xiaomi HyperOS (MIUI sur les modèles sortis avant fin 2023)",
  oppo: "ColorOS",
  oneplus: "OxygenOS",
  realme: "realme UI",
  honor: "MagicOS",
  motorola: "Hello UI sur les modèles récents (My UX auparavant), proche d'Android d'origine",
  nothing: "Nothing OS",
  cmf: "Nothing OS",
  sony: "Android proche d'origine (sans surcouche nommée)",
  vivo: "Funtouch OS, remplacée par OriginOS sur les modèles récents",
  nokia: "Android d'origine",
  fairphone: "Android d'origine",
};

export function skinFor(brandId: string, modelName = ""): string | null {
  if (brandId === "asus") return /rog/i.test(modelName) ? "ROG UI" : "ZenUI";
  return BRAND_SKIN[brandId] ?? null;
}
