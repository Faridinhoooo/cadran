// Repères éditoriaux sur l'indice graphique, sans prédiction d'images par seconde.
export function gamingLevel(score: unknown) {
  if (typeof score !== "number" || !Number.isFinite(score) || score < 1 || score > 100) return null;
  if (score >= 85) return { score, label: "Très à l’aise sur les jeux exigeants", light: false };
  if (score >= 55) return { score, label: "Adapté à la plupart des jeux", light: false };
  if (score >= 28) return { score, label: "Jeux occasionnels et 3D avec réglages réduits", light: false };
  return { score, label: "Jeux légers surtout · 3D limitée", light: true };
}

export function mostlyLight(models: { specs: Record<string, unknown> }[]) {
  return models.filter(m => gamingLevel(m.specs.chip_gaming)?.light).length > models.length / 2;
}
