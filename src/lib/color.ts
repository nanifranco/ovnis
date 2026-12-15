import { clamp } from './id'
export type Lab = [number, number, number]
export const hexToRgb = (h: string): [number, number, number] => { const s = h.replace('#', ''); const f = s.length === 3 ? [...s].map((c) => c + c).join('') : s; const n = parseInt(f, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
export const rgbToHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('').toUpperCase()
export function rgbToLab(r: number, g: number, b: number): Lab {
  const f = (v: number) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92 }
  const R = f(r), G = f(g), B = f(b); const k = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = k((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047), y = k(R * 0.2126 + G * 0.7152 + B * 0.0722), z = k((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const cache = new Map<string, Lab>()
export const lab = (hex: string): Lab => { let v = cache.get(hex); if (!v) { v = rgbToLab(...hexToRgb(hex)); cache.set(hex, v) } return v }
export const deltaE = (a: string, b: string) => { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
export const chroma = (hex: string) => { const l = lab(hex); return Math.hypot(l[1], l[2]) }
export const hue = (hex: string) => { const l = lab(hex); return (Math.atan2(l[2], l[1]) * 180) / Math.PI + (Math.atan2(l[2], l[1]) < 0 ? 360 : 0) }
export const lightness = (hex: string) => lab(hex)[0]

/** Reference swatches: nearest one in Lab names the family. */
export const FAMILIES: Record<string, string[]> = {
  black: ['#121212', '#1E1E20'], white: ['#FFFFFF', '#F4F4F2'], cream: ['#F3EBDC', '#EADFC8'], grey: ['#808285', '#B5B7BA', '#55585C'],
  beige: ['#D3BFA0', '#C4A988', '#B89C7A'], brown: ['#6B4A33', '#4A3225', '#8A5F3F'], navy: ['#1B2540', '#222E4D', '#14203A'], blue: ['#2F5FA8', '#5B8BC9', '#A9C5E3', '#48688F', '#7A90A6', '#6C8296'],
  green: ['#2E6B45', '#5FA46F', '#A8CFAE', '#1E4532', '#3F4F46'], olive: ['#6C6B45', '#4E5136', '#8A8B64'], yellow: ['#E8C53A', '#F3E08A', '#B08F22', '#8F7418'], orange: ['#E07A2E', '#C8622B', '#F2AE78'],
  red: ['#B8232F', '#D9414A'], burgundy: ['#5A1F2D', '#712B3B'], pink: ['#EBB6C2', '#D9708F', '#F3D5DA'], purple: ['#6A4A8C', '#B49BCB', '#43305E'],
}
export const FAMILY_HEX = Object.fromEntries(Object.entries(FAMILIES).map(([k, v]) => [k, v[0]]))
export const NEUTRALS = new Set(['black', 'white', 'cream', 'grey', 'beige', 'brown', 'navy'])
export const familyOf = (hex?: string): string | undefined => {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return undefined
  const [L, a, b] = lab(hex), c = Math.hypot(a, b)
  // Very dark or nearly colourless fabric reads as black, grey or white whatever its exact hue.
  if (L < 24 && c < 11) return b < -5 ? 'navy' : 'black'
  if (c < 5.5) return L < 30 ? 'black' : L > 80 ? 'white' : 'grey'
  let best = 'grey', d = Infinity
  for (const [k, v] of Object.entries(FAMILIES)) for (const h of v) { const e = deltaE(hex, h); if (e < d) { d = e; best = k } }
  return best
}
export const isNeutral = (hex: string) => chroma(hex) < 7 || NEUTRALS.has(familyOf(hex)!)
export const undertoneOf = (hex: string) => { const l = lab(hex); if (chroma(hex) < 4) return 'neutral'; return l[2] > 3 ? 'warm' : l[2] < -3 ? 'cool' : 'neutral' }

export type HarmonyKind = 'tonal' | 'neutrals' | 'neutral_accent' | 'analogous' | 'complementary' | 'clash' | 'near_miss'
/** How two garment colours sit together. Returns a 0..1 score and the reason for it. */
export function harmony(a: string, b: string): { score: number; kind: HarmonyKind } {
  const na = isNeutral(a), nb = isNeutral(b), dE = deltaE(a, b), fa = familyOf(a), fb = familyOf(b)
  if (fa !== fb && [fa, fb].every((f) => f === 'black' || f === 'navy') ) return { score: 0.72, kind: 'neutrals' }
  if (na && nb) { if (fa === fb) return { score: 0.82, kind: 'tonal' }; return dE < 14 ? { score: 0.6, kind: 'near_miss' } : { score: 0.88, kind: 'neutrals' } }
  if (na || nb) return { score: 0.86, kind: 'neutral_accent' }
  if (fa === fb) return { score: Math.abs(lightness(a) - lightness(b)) > 12 || dE < 6 ? 0.82 : 0.62, kind: 'tonal' }
  const dh = Math.abs(hue(a) - hue(b)); const h = dh > 180 ? 360 - dh : dh; const loud = Math.min(1, Math.min(chroma(a), chroma(b)) / 60)
  if (h < 45) return { score: 0.76, kind: 'analogous' }
  if (h > 145) return { score: 0.68 - loud * 0.12, kind: 'complementary' }
  return { score: 0.52 - loud * 0.3, kind: 'clash' }
}
export function paletteScore(hexes: string[]): number { if (hexes.length < 2) return 0.8; let s = 0, n = 0, min = 1; for (let i = 0; i < hexes.length; i++) for (let j = i + 1; j < hexes.length; j++) { const h = harmony(hexes[i], hexes[j]).score; s += h; n++; min = Math.min(min, h) } return (s / n) * 0.6 + min * 0.4 }

/** k-means in Lab over RGBA pixels. Transparent pixels are ignored. */
export function dominantColors(px: Uint8ClampedArray, k = 5, skip?: (r: number, g: number, b: number) => boolean): { hex: string; share: number; spread: number }[] {
  const pts: [Lab, number, number, number][] = []; const step = Math.max(4, Math.floor(px.length / 4 / 6000) * 4)
  for (let i = 0; i < px.length; i += step) { if (px[i + 3] < 200 || skip?.(px[i], px[i + 1], px[i + 2])) continue; pts.push([rgbToLab(px[i], px[i + 1], px[i + 2]), px[i], px[i + 1], px[i + 2]]) }
  if (!pts.length) return []
  pts.sort((a, b) => a[0][0] - b[0][0])
  let c: Lab[] = Array.from({ length: Math.min(k, pts.length) }, (_, i) => [...pts[Math.floor(((i + 0.5) / k) * pts.length)][0]] as Lab)
  const lbl = new Int32Array(pts.length)
  for (let it = 0; it < 12; it++) {
    const acc = c.map(() => [0, 0, 0, 0])
    pts.forEach((p, i) => { let b = 0, d = Infinity; c.forEach((q, j) => { const e = (p[0][0] - q[0]) ** 2 * 0.6 + (p[0][1] - q[1]) ** 2 * 1.6 + (p[0][2] - q[2]) ** 2 * 1.6; if (e < d) { d = e; b = j } }); lbl[i] = b; const a = acc[b]; a[0] += p[0][0]; a[1] += p[0][1]; a[2] += p[0][2]; a[3]++ })
    c = c.map((q, j) => (acc[j][3] ? [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]] : q))
  }
  let groups = c.map((_, j) => { const m = pts.filter((_, i) => lbl[i] === j); const n = m.length || 1; const s = m.reduce((a, p) => [a[0] + p[1], a[1] + p[2], a[2] + p[3]], [0, 0, 0]); return { hex: rgbToHex(s[0] / n, s[1] / n, s[2] / n), share: m.length / pts.length, spread: 0 } }).filter((g) => g.share > 0.02).sort((a, b) => b.share - a.share)
  // Folds and shade of one fabric split into several clusters: merge colours that differ mainly in lightness.
  const out: typeof groups = []
  for (const g of groups) { const o = out.find((x) => { const p = lab(x.hex), q = lab(g.hex); return Math.hypot(p[1] - q[1], p[2] - q[2]) < 9 && Math.abs(p[0] - q[0]) < 24 }); if (o) { o.spread = Math.max(o.spread, deltaE(o.hex, g.hex)); o.share += g.share } else out.push({ ...g }) }
  return out.sort((a, b) => b.share - a.share)
}
