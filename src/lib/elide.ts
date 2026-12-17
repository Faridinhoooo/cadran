/** Élision devant un nom qui commence par une voyelle : « Le iPhone » → « L’iPhone », « du OPPO » → « de l’OPPO ». */
export function elide(text: string): string {
  return text
    .replace(/\b([Ll])e (?=[aeiouàâéèêîôûAEIOUÉÈÊ])/g, "$1’")
    .replace(/\b([Dd])u (?=[aeiouàâéèêîôûAEIOUÉÈÊ])/g, "$1e l’")
    .replace(/\b([Aa])u (?=[aeiouàâéèêîôûAEIOUÉÈÊ])/g, (_, a: string) => (a === "A" ? "À" : "à") + " l’");
}
