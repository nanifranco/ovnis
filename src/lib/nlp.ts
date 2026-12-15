/** Reads styling requests in English or Spanish without a network. What it understood is always shown back as chips. */
import { familyOf } from './color'
import type { Request } from './engine'
import type { Reason } from './engine'
import type { Wardrobe } from './wardrobe'

export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 }
const n = (s: string) => NUM[s] ?? Number(s.replace(/[,.](?=\d{3})/g, ''))
export const SUB_WORDS: Record<string, string> = {
  tshirt: 't-?shirts?|tees?|playeras?|camisetas?', blouse: 'blouses?|blusas?', shirt: '(?<!t-)(?<!t )shirts?|camisas?', tank: 'tank tops?|tirantes', polo: 'polos?', bodysuit: 'bodysuits?|bodys?', knitwear: 'knits?|knitwear|tejidos?', sweater: 'sweaters?|jumpers?|sueters?', cardigan: 'cardigans?', sweatshirt: 'sweatshirts?|sudaderas?', hoodie: 'hoodies?',
  jeans: 'jeans|mezclilla|denim', tailored: 'tailored (?:pants|trousers)|pantalon(?:es)? de vestir', trousers: 'trousers|pants|pantalon(?:es)?', shorts: 'shorts', skirt: 'skirts?|faldas?', leggings: 'leggings|mallas', dress: 'dress(?:es)?(?! up| down)|vestidos?', jumpsuit: 'jumpsuits?|enterizos?', set: 'matching sets?|conjuntos?', suit: '\\bsuits?\\b|trajes?(?! de bano)',
  blazer: 'blazers?|sacos?', trench: 'trench(?: coats?)?|gabardinas?', coat: '(?<!trench )coats?|abrigos?', leather: 'leather jackets?|chamarras? de (?:piel|cuero)', jacket: '(?<!leather )jackets?|chamarras?(?! de)|chaquetas?', vest: 'vests?|chalecos?', rainwear: 'raincoats?|rainwear|impermeables?',
  sneakers: 'sneakers|tenis', loafers: 'loafers|mocasin(?:es)?', boots: 'boots?|botas?|botin(?:es)?', heels: 'heels?|tacon(?:es)?|zapatillas', flats: 'flats|flat shoes|balerinas|zapatos planos', sandals: 'sandals?|sandalias?', athletic: 'athletic shoes|running shoes|tenis deportivos',
  handbag: 'handbags?|bags?|purses?|bolsas?', backpack: 'backpacks?|mochilas?', beltacc: 'belts?|cintur(?:on|ones)', watch: 'watch(?:es)?|reloj(?:es)?', necklace: 'necklaces?|collar(?:es)?', earrings: 'earrings?|aretes?', ring: 'rings?|anillos?', bracelet: 'bracelets?|pulseras?', scarf: 'scar(?:f|ves)|bufandas?|mascadas?', hat: 'hats?|sombreros?|gorros?', sunglasses: 'sunglasses|lentes de sol', tie: 'ties?|corbatas?',
}
const COLOR_WORDS: Record<string, string> = { black: 'black|negr[oa]s?', white: 'white|blanc[oa]s?', cream: 'cream|ivory|crema|marfil', grey: 'gr[ae]y|gris(?:es)?', beige: 'beige|sand|camel', brown: 'brown|cafes?|marron', navy: 'navy|azul marino|marino', blue: 'blue|azul(?:es)?(?! marino)', green: 'green|verdes?', olive: 'olive|olivo?', yellow: 'yellow|amarill[oa]s?', orange: 'orange|naranjas?', red: '\\bred\\b|roj[oa]s?', burgundy: 'burgundy|vino|borgona|guinda', pink: 'pink|rosas?', purple: 'purple|morad[oa]s?' }
const OCC: [string, RegExp][] = [['presentation', /presentation|presentacion|exposicion/], ['university', /universit|college|campus|class\b|clases?\b|escuela|uni\b/], ['office', /office|work(?!out)|business|oficina|trabajo|junta|meeting|interview|entrevista/], ['date', /\bdate\b|\bcita\b/], ['dinner', /dinner|cena|restaurant/], ['formal', /gala|wedding|black tie|boda|formal (?:event|dinner)|evento formal/], ['evening', /evening|night out|party|fiesta|noche|going out|salir/], ['travel', /travel|trip|flight|airport|viaje|vuelo/], ['sport', /\bgym\b|workout|gimnasio|entrenar/], ['everyday', /everyday|casual day|diario|todos los dias|errands/]]
const has = (s: string, re: string) => new RegExp(`(?<![a-z])(?:${re})(?![a-z])`).test(s)
const neg = (re: string) => new RegExp(`(?:without|no|not|avoid|except|instead of|sin|excepto|evita(?:r)?|nada de)\\s+(?:adding\\s+|agregar\\s+|usar\\s+|wearing\\s+)?(?:an?\\s+|una?\\s+|any\\s+|the\\s+|my\\s+|mis?\\s+|las?\\s+|los\\s+|el\\s+)?(?:[a-z]+ or (?:an?\\s+)?|[a-z]+ [ou] (?:una?\\s+)?)?(?:${re})(?![a-z])`)
export function colorsIn(text: string) { const s = fold(text); return Object.entries(COLOR_WORDS).filter(([, re]) => has(s, re)).map(([k]) => k) }
export function subsIn(text: string) { const s = fold(text); return Object.entries(SUB_WORDS).filter(([, re]) => has(s, re)).map(([k]) => `sub-${k}`) }
/** Garments a phrase points to: by name first, then by colour + kind ("my black trousers"). */
export function findGarments(text: string, w: Wardrobe): string[] {
  const s = fold(text), act = w.active(); const byName = act.filter((g) => g.name.length > 3 && s.includes(fold(g.name))); if (byName.length) return byName.map((g) => g.id)
  const out: string[] = []
  for (const [k, re] of Object.entries(SUB_WORDS)) { const m = new RegExp(`(?:my|this|the|mis?|este|esta|estos|estas|el|la|las|los)\\s+((?:[a-z-]+\\s+){0,2})(?:${re})((?:\\s+[a-z]+){0,2})`).exec(s); if (!m || neg(re).test(s)) continue; const near = colorsIn(`${m[1]} ${m[2] ?? ''}`); const l = act.filter((g) => (g.subcategoryId === `sub-${k}` || (k === 'trousers' && g.subcategoryId === 'sub-tailored')) && (!near.length || near.includes(familyOf(g.primaryColor) ?? ''))); out.push(...l.map((g) => g.id)) }
  return [...new Set(out)]
}
export interface Parsed { request: Request; chips: Reason[]; day: number; lockOptions: string[]; weather: boolean }
export function parseRequest(text: string, w: Wardrobe): Parsed {
  const s = fold(text), r: Request = {}, chips: Reason[] = []; const chip = (key: string, vars?: Reason['vars']) => chips.push({ key, vars }); let m: RegExpExecArray | null
  const N = '(\\d[\\d.,]*|' + Object.keys(NUM).join('|') + ')'
  if ((m = new RegExp(`${N}\\s+(?:different\\s+|distint[oa]s\\s+|diferentes\\s+|new\\s+|nuevos\\s+)?(?:outfits?|looks?|ways|options|formas|maneras|opciones|atuendos?|conjuntos)`).exec(s))) { r.count = Math.min(10, Math.max(1, n(m[1]))); chip('{n} outfits', { n: r.count }) }
  if ((m = /(-?\d{1,2})\s*(?:and|y|to|a|-|–)\s*(-?\d{1,2})\s*(?:°|degrees|grados|c\b)/.exec(s))) { r.tempMin = +m[1]; r.tempMax = +m[2]; chip('{a}–{b}°', { a: m[1], b: m[2] }) } else if ((m = /(-?\d{1,3})\s*(°\s*f|degrees f|grados f)/.exec(s))) { r.temp = Math.round((+m[1] - 32) / 1.8); chip('{t}°', { t: r.temp }) } else if ((m = /(-?\d{1,2})\s*(?:°|degrees|grados|celsius)/.exec(s))) { r.temp = +m[1]; chip('{t}°', { t: r.temp }) }
  if (/\brain|lluvi|llover/.test(s)) { r.rain = true; chip('Rain') }
  for (const [k, re] of OCC) if (re.test(s)) { r.occasion = k; chip(`~${k}`); break }
  if ((m = /([\d.,]+)\s*k?\s*(?:steps|pasos)/.exec(s))) { r.steps = /\dk/.test(m[0]) ? n(m[1]) * 1000 : n(m[1]); r.comfort = 1; chip('{n} steps', { n: r.steps }) }
  const notOver = /overdressed|demasiado (?:formal|arreglad)|too formal/.test(s)
  if (/more formal|mas formal|elegant|sophisticated|sofisticad|polished|professional|profesional/.test(s) && !r.formality) { r.formality = notOver ? 3.3 : 3.8; chip('Polished') }
  if (/more casual|mas casual|\brelaxed\b|relajad/.test(s)) { r.formality = 2; chip('Casual') }
  if (/femini|femenin/.test(s)) { r.femininity = 1; chip('Feminine') } if (/masculin/.test(s)) { r.femininity = -1; chip('Masculine') }
  if (/comfort|comod/.test(s)) { r.comfort = 1; chip('Comfortable') } if (/experimental|daring|bold|atrevid|surprise|sorprend/.test(s)) { r.mode = 'surprise'; r.bold = 1; chip('Experimental') }
  if ((m = new RegExp(`(?:statement|protagonista|llamativ[oa])`).exec(s))) { const d = new RegExp(`${N}\\s*(days?|weeks?|months?|dias?|semanas?|mes(?:es)?)`).exec(s); const k = d ? n(d[1]) * (/^(w|s)/.test(d[2]) ? 7 : /^m/.test(d[2]) ? 30 : 1) : 0; r.statementUnwornDays = k; k ? chip('A statement piece unworn for {n} days', { n: k }) : chip('With a statement piece') }
  if (/forgotten|underused|haven.?t worn|not worn|olvidad|no he usado|poco usad/.test(s) && r.statementUnwornDays == null) { r.preferUnderused = true; chip('Underused pieces') }
  if (/favou?rit/.test(s)) { r.preferFavorites = true; chip('Favourites') }
  // "without a skirt or a dress"
  const exc = /(?:without|\bno\b|avoid|\bsin\b|evita|nada de)\s+(.+?)(?:[.;!?]|$| but | pero )/.exec(s)?.[1]; if (exc && !/^(?:looking|buying|comprar|verme|parecer)/.test(exc)) { const subs = subsIn(exc); if (subs.length) { r.excludeSubs = subs; for (const x of subs) chip('Without {x}', { x: `~${w.subcategory.get(x)?.name ?? x}` }) } if (/accessor|accesorio/.test(exc)) { r.accessories = false; chip('Without accessories') } }
  const body = exc ? s.replace(exc, '') : s
  const ids = findGarments(body, w); if (ids.length) { r.locked = [ids[0]]; chip('With {item}', { item: w.garment.get(ids[0])!.name }) }
  const cols = colorsIn(body).filter((c) => !ids.length || familyOf(w.garment.get(ids[0])!.primaryColor) !== c); if (cols.length) { r.colors = cols; for (const c of cols) chip(`~${c}`) }
  const labels = w.t.labels.filter((l) => l.name.length > 2 && new RegExp(`(?<![a-z])${fold(l.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`).test(s)); if (labels.length && /label|etiquet|tagged/.test(s)) { r.requireLabels = labels.map((l) => l.id); for (const l of labels) chip('Label: {x}', { x: l.name }) }
  const boards = w.t.boards.filter((b) => b.name.length > 2 && s.includes(fold(b.name))); if (/inspir|pinterest|board|tablero|aesthetic of|estetica/.test(s)) { const b = boards.length ? boards : []; if (b.length) { r.boardIds = b.map((x) => x.id); for (const x of b) chip('Inspired by {x}', { x: x.name }) } else if (w.t.analyses.length) { chip('Inspired by your boards'); r.boardIds = w.t.boards.filter((x) => !x.excluded).map((x) => x.id) } }
  const day = /tomorrow|manana(?! por)/.test(s) ? 1 : 0; if (day) chip('Tomorrow')
  return { request: r, chips, day, lockOptions: ids, weather: r.temp == null && r.tempMin == null }
}
