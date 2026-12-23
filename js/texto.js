/* Entender lo que se escribe: "2 libras de pollo (sin piel)" → nombre, cantidad y nota,
   y adivinar en qué pasillo está. */
export const PASILLOS = [
  { id: "frutas", icono: "🥬", nombre: "Frutas y verduras" },
  { id: "carnes", icono: "🥩", nombre: "Carnes y mariscos" },
  { id: "lacteos", icono: "🧀", nombre: "Lácteos y huevos" },
  { id: "pan", icono: "🥖", nombre: "Panadería" },
  { id: "abarrotes", icono: "🥫", nombre: "Abarrotes" },
  { id: "bebidas", icono: "🍷", nombre: "Bebidas y licores" },
  { id: "congelados", icono: "🧊", nombre: "Congelados" },
  { id: "limpieza", icono: "🧼", nombre: "Limpieza y hogar" },
  { id: "personal", icono: "🧴", nombre: "Cuidado personal" },
  { id: "otros", icono: "📦", nombre: "Otros" }
];

/* El orden importa: gana la primera regla que coincide ("jugo de naranja" es bebida, no fruta). */
const REGLAS = [
  ["personal", "shampoo|champu|jabon de bano|(pasta|crema|hilo) dental|cepillo de dientes|desodorante|toallas sanitarias|crema corporal|rasuradora"],
  ["limpieza", "detergente|jabon|lejia|cloro|papel|servilleta|esponja|bolsas? (de|para) basura|desinfectante|suavizante|aluminio|platos? desechables?|vasos? desechables?|mascon"],
  ["congelados", "hielo|helado|congelad"],
  ["abarrotes", "salsa|pasta|consome|cubitos?|enlatad|lata de|aceite|vinagre|en polvo|aderezo|mermelada|pure de|leche de coco|leche condensada|leche evaporada|mantequilla de mani|crutones?"],
  ["bebidas", "vino|jugo|nectar|agua|soda|gaseosa|coca|cerveza|ron|vodka|whisky|tequila|brandy|licor|champan|champagne|refresco|sidra|ginger|sprite|te helado"],
  ["lacteos", "leche|quesos?|quesillo|crema|mantequilla|yogurt?|huevos?|parmesano|mozzarella"],
  ["carnes", "carne|pollo|res|cerdo|jamon|tocino|salchicha|chorizo|pavo|pescado|camaron(es)?|atun|salmon|costilla|lomo|pechuga|molida|embutidos?"],
  ["pan", "pan|panes|baguette|tortillas?|bollos?|pastel|semita"],
  ["frutas", "lechuga|tomates?|cebollas?|cebollin|zanahorias?|papas?|chiles?|cilantro|perejil|ajos?|limon(es)?|naranjas?|manzanas?|fresas?|uvas?|pinas?|bananos?|guineos?|platanos?|aguacates?|pepinos?|apio|brocoli|coliflor|espinacas?|repollo|rabanos?|albahaca|hierbabuena|menta|melon|sandia|peras?|duraznos?|kiwis?|moras?|arandanos?|jengibre|elotes?|guisquil|ejotes?|pipian|frutas?|verduras?|ensalada"],
  ["abarrotes", "arroz|frijol(es)?|azucar|sal|harina|pimienta|canela|especias?|cafe|cereal|avena|galletas?|mayonesa|mostaza|ketchup|miel|nuez|nueces|almendras?|pasas|mani|maiz|aceitunas?|alcaparras?|espagueti|fideos|dulces?|chocolates?|boquitas?|churros?"]
].map(([id, r]) => [id, new RegExp("(^|[^a-z])(" + r + ")(?![a-z])")]);

export const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
export function pasilloDe(nombre) {
  const t = norm(nombre);
  // "congelad" es prefijo: congelado, congelada, congelados…
  if (/congelad/.test(t)) return "congelados";
  const r = REGLAS.find(([, re]) => re.test(t));
  return r ? r[0] : "otros";
}

const NUM = "(?:\\d+(?:[.,]\\d+)?(?:\\s*\\/\\s*\\d+)?|\\d+\\s+\\d\\/\\d|[½¼¾]|medi[oa]|una?)";
const UNI = "(?:libras?|lbs?|kilos?|kg|gramos?|grs?|g|onzas?|oz|litros?|lts?|l|ml|galon(?:es)?|galón|botellas?|latas?|bolsas?|paquetes?|cajas?|tazas?|cucharadas?|cucharaditas?|cdas?|cdtas?|unidad(?:es)?|docenas?|manojos?|rajas?|dientes?|barras?|bandejas?|frascos?|cartones|cartón|sobres?|rebanadas?|ramas?|rollos?|six ?packs?)";
const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);

export function entender(renglon) {
  let t = renglon.replace(/^\s*[-*]?\s*\[[ xX]?\]/, "").replace(/^[\s\-–—•*·▪✓✔☐○]+/, "").replace(/^\d+[.)]\s+/, "").replace(/\s+/g, " ").trim();
  let nota = "", cant = "", m;
  if ((m = t.match(/\(([^)]+)\)/)) && t.replace(m[0], "").trim()) { nota = m[1].trim(); t = t.replace(m[0], " ").replace(/\s+/g, " ").trim(); }
  if ((m = t.match(new RegExp("^(" + NUM + "\\s*" + UNI + "\\.?)\\s+(?:de\\s+)?(\\S.*)$", "i")))) { cant = m[1]; t = m[2]; }
  else if ((m = t.match(/^(\d+(?:[.,]\d+)?|\d+\/\d+|[½¼¾])\s+(?:x\s+)?(\S.*)$/i))) { cant = m[1]; t = m[2]; }
  else if ((m = t.match(/^una?\s+(\S.*)$/i))) { cant = "1"; t = m[1]; }
  else if ((m = t.match(new RegExp("^(.+?)[\\s,:–-]+(" + NUM + "\\s*" + UNI + ")\\.?$", "i")))) { t = m[1]; cant = m[2]; }
  else if ((m = t.match(/^(.+?)(?:\s+x\s*|\s*[,:]\s*|\s+)(\d+(?:\/\d+)?)$/i))) { t = m[1]; cant = m[2]; }
  t = t.replace(/[\s,:;–-]+$/, "");
  return t ? { nombre: mayus(t), cant: cant.trim(), nota, pasillo: pasilloDe(t) } : null;
}
