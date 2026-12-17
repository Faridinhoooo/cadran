/** Distance au centre proportionnelle à la mesure. Légèreté = inverse du poids. */
export function radarValues(values:number[],up=true){
  const reference=up?Math.max(...values):Math.min(...values);
  return values.map(v=>100*(up?v/reference:reference/v));
}
