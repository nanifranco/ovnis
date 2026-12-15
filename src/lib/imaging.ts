/** Pure pixel routines, shared by the worker and the tests. Nothing here touches the DOM. */
import { dominantColors, hexToRgb, rgbToLab } from './color'
import { clamp } from './id'
export interface Raster { data: Uint8ClampedArray; width: number; height: number }
export interface Adjust {
  threshold: number   // 0..1 how sure the model must be that a pixel is garment
  edge: number        // -6..6 px, shrink or grow the outline
  feather: number     // 0..4 px
  light: number       // 0..1 exposure correction, luminance only
  whiteBalance: number// 0..1 uses the removed background as neutral reference
  creases: number     // 0..1 softens mid-scale shading
  denoise: number     // 0..1
  rotate: number      // degrees
  align: boolean      // straighten using symmetry
  margin: number      // 0..0.3 of canvas
  largestOnly: boolean// drop surrounding objects
  hanger: boolean     // drop thin structures above the garment
  attached: boolean   // add joined parts the model left out, such as contrasting sleeves
}
export const QUICK: Adjust = { threshold: 0.5, edge: 0, feather: 1, light: 0.5, whiteBalance: 0, creases: 0, denoise: 0, rotate: 0, align: true, margin: 0.08, largestOnly: true, hanger: false, attached: false }

export function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r < 1) return src.slice()
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += src[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)] } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x] } }
  return out
}
export function luma(img: Raster): Float32Array { const n = img.width * img.height, o = new Float32Array(n), d = img.data; for (let i = 0; i < n; i++) o[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255; return o }

/** Guided filter: snaps a coarse mask to the real edges of the photo. */
export function guided(I: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const mul = (a: Float32Array, b: Float32Array) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * b[i]; return o }
  const mI = boxBlur(I, w, h, r), mp = boxBlur(p, w, h, r), cIp = boxBlur(mul(I, p), w, h, r), cII = boxBlur(mul(I, I), w, h, r)
  const a = new Float32Array(I.length), b = new Float32Array(I.length)
  for (let i = 0; i < I.length; i++) { a[i] = (cIp[i] - mI[i] * mp[i]) / (cII[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i] }
  const ma = boxBlur(a, w, h, r), mb = boxBlur(b, w, h, r), o = new Float32Array(I.length)
  for (let i = 0; i < I.length; i++) o[i] = clamp(ma[i] * I[i] + mb[i])
  return o
}
export function resizeMask(m: Float32Array, w: number, h: number, W: number, H: number): Float32Array {
  const o = new Float32Array(W * H)
  for (let y = 0; y < H; y++) { const fy = clamp(((y + 0.5) * h) / H - 0.5, 0, h - 1), y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), v = fy - y0; for (let x = 0; x < W; x++) { const fx = clamp(((x + 0.5) * w) / W - 0.5, 0, w - 1), x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), u = fx - x0; o[y * W + x] = (m[y0 * w + x0] * (1 - u) + m[y0 * w + x1] * u) * (1 - v) + (m[y1 * w + x0] * (1 - u) + m[y1 * w + x1] * u) * v } }
  return o
}
/** Labels connected regions; returns sizes sorted by area. */
export function components(mask: Float32Array, w: number, h: number, t = 0.5): { labels: Int32Array; sizes: { id: number; n: number }[] } {
  const L = new Int32Array(w * h), st: number[] = [], sizes: { id: number; n: number }[] = []; let id = 0
  for (let i = 0; i < L.length; i++) { if (L[i] || mask[i] < t) continue; id++; let n = 0; st.push(i); L[i] = id; while (st.length) { const p = st.pop()!; n++; const x = p % w; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < L.length && !L[q] && mask[q] >= t) { L[q] = id; st.push(q) } } sizes.push({ id, n }) }
  return { labels: L, sizes: sizes.sort((a, b) => b.n - a.n) }
}
export function refineMask(raw: Float32Array, a: Pick<Adjust, 'threshold' | 'edge' | 'feather' | 'largestOnly'> & Partial<Pick<Adjust, 'hanger' | 'attached'>>, w: number, h: number, extra?: Float32Array): Float32Array {
  let m = raw.slice()
  if (a.attached && extra) for (let i = 0; i < m.length; i++) m[i] = Math.max(m[i], extra[i])
  if (a.hanger) m = new Float32Array(dropThinTop(m, w, h))
  if (a.largestOnly) { const { labels, sizes } = components(m, w, h, 0.35); const keep = new Set(sizes.filter((s) => s.n >= (sizes[0]?.n ?? 0) * 0.35).map((s) => s.id)); for (let i = 0; i < m.length; i++) if (labels[i] && !keep.has(labels[i])) m[i] = 0 }
  if (a.edge) { const b = boxBlur(m, w, h, Math.ceil(Math.abs(a.edge))); const t = a.edge > 0 ? 0.5 - 0.45 * Math.min(1, a.edge / 6) : 0.5 + 0.45 * Math.min(1, -a.edge / 6); for (let i = 0; i < m.length; i++) m[i] = clamp((b[i] - t) * 6 + 0.5) }
  for (let i = 0; i < m.length; i++) m[i] = clamp((m[i] - a.threshold) * 4 + 0.5)
  return a.feather ? boxBlur(m, w, h, Math.round(a.feather)) : m
}
/** Parts that touch the garment, differ clearly from the background and were left out of the mask. */
export function attachedParts(img: Raster, mask: Float32Array): { extra: Float32Array; share: number } {
  const { data: d, width: w, height: h } = img, n = w * h, extra = new Float32Array(n), px: number[] = []
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const i = y * w + x; if (mask[i] < 0.02 && (x < w * 0.07 || x > w * 0.93 || y < h * 0.07 || y > h * 0.93)) px.push(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], 255) }
  if (px.length < 400) return { extra, share: 0 }
  const bg = dominantColors(new Uint8ClampedArray(px), 4).filter((c, i) => !i || c.share > 0.14).map((c) => rgbToLab(...hexToRgb(c.hex))); const far = new Float32Array(n)
  for (let i = 0; i < n; i++) { if (mask[i] >= 0.5) continue; const L = rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); let m = Infinity; for (const b of bg) m = Math.min(m, Math.hypot((L[0] - b[0]) * 0.8, L[1] - b[1], L[2] - b[2])); far[i] = m > 34 ? 1 : 0 }
  const solid = boxBlur(far, w, h, 2); for (let i = 0; i < n; i++) solid[i] = solid[i] > 0.6 ? 1 : 0
  const { labels, sizes } = components(solid, w, h), near = boxBlur(mask, w, h, Math.max(3, Math.round(Math.min(w, h) / 110))); let area = 0; for (const v of mask) if (v > 0.5) area++
  const touch = new Map<number, number>(); for (let i = 0; i < n; i++) if (labels[i] && near[i] > 0.15) touch.set(labels[i], (touch.get(labels[i]) ?? 0) + 1)
  const ok = new Set(sizes.filter((s) => s.n > area * 0.02 && s.n < area * 0.8 && (touch.get(s.id) ?? 0) > 20).map((s) => s.id)); let add = 0
  for (let i = 0; i < n; i++) if (ok.has(labels[i])) { extra[i] = 1; add++ }
  return { extra: boxBlur(extra, w, h, 1), share: area ? add / area : 0 }
}
/** Removes hanger hooks and bars: whatever is thinner than a garment in the upper part of the outline. */
export function dropThinTop(m: Float32Array, w: number, h: number): Float32Array {
  const bb = bbox(m, w, h, 0.5); if (!bb) return m; const r = Math.max(4, Math.round(Math.min(bb.w, bb.h) / 16)); const bin = m.map((v) => (v > 0.5 ? 1 : 0)), er = boxBlur(bin, w, h, r).map((v) => (v > 0.985 ? 1 : 0)), grow = boxBlur(er, w, h, r + 2); const o = m.slice(), limit = bb.y + bb.h * 0.3
  for (let y = 0; y < limit; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (grow[i] < 0.004) o[i] = 0 } return o
}
export function maskReview(raw: Float32Array, w: number, h: number): string[] {
  const r: string[] = []; let on = 0, soft = 0, border = 0
  for (let i = 0; i < raw.length; i++) { if (raw[i] > 0.5) on++; if (raw[i] > 0.2 && raw[i] < 0.8) soft++ }
  for (let x = 0; x < w; x++) { if (raw[x] > 0.5) border++; if (raw[(h - 1) * w + x] > 0.5) border++ }
  for (let y = 0; y < h; y++) { if (raw[y * w] > 0.5) border++; if (raw[y * w + w - 1] > 0.5) border++ }
  if (on / raw.length < 0.03) r.push('almost_nothing'); if (border / (2 * (w + h)) > 0.12) r.push('cut_by_frame'); if (soft > on * 0.35) r.push('unsure_edges')
  const { sizes } = components(raw, w, h); if (sizes[2] && sizes[2].n > sizes[0].n * 0.3) r.push('several_objects')
  return r
}
/** Luminance-only corrections, so hue and pattern are left as photographed. */
export function correct(img: Raster, mask: Float32Array, a: Pick<Adjust, 'light' | 'whiteBalance' | 'creases' | 'denoise'>): void {
  const { data: d, width: w, height: h } = img, n = w * h
  if (a.whiteBalance) {
    let s = [0, 0, 0], c = 0
    for (let i = 0; i < n; i++) if (mask[i] < 0.05) { const L = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]; if (L > 330 && L < 750) { s[0] += d[i * 4]; s[1] += d[i * 4 + 1]; s[2] += d[i * 4 + 2]; c++ } }
    if (c > n * 0.05) { const m = (s[0] + s[1] + s[2]) / 3; const g = s.map((v) => 1 + clamp(m / v - 1, -0.18, 0.18) * a.whiteBalance); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] *= g[k] }
  }
  if (a.denoise || a.creases) {
    const Y = luma(img); const R = Math.max(2, Math.round(Math.min(w, h) / 22)), r = Math.max(1, Math.round(Math.min(w, h) / 160))
    // normalised blur inside the garment so background never bleeds in
    const nb = (src: Float32Array, k: number) => { const q = new Float32Array(n); for (let i = 0; i < n; i++) q[i] = src[i] * mask[i]; const x = boxBlur(boxBlur(q, w, h, k), w, h, k), y = boxBlur(boxBlur(mask, w, h, k), w, h, k); for (let i = 0; i < n; i++) q[i] = y[i] > 0.02 ? x[i] / y[i] : src[i]; return q }
    const fine = nb(Y, r), base = a.creases ? nb(Y, R) : fine
    for (let i = 0; i < n; i++) { if (mask[i] < 0.02) continue; const mid = fine[i] - base[i], det = Y[i] - fine[i]; const soft = Math.abs(mid) < 0.16 ? 1 : 0.16 / Math.abs(mid) // strong steps are pattern or seams, not creases
      const t = Y[i] - mid * a.creases * 0.85 * soft - det * a.denoise * (Math.abs(det) < 0.05 ? 0.8 : 0); const g = Y[i] > 0.01 ? clamp(t / Y[i], 0.4, 2.2) : 1; for (let k = 0; k < 3; k++) d[i * 4 + k] *= g }
  }
  if (a.light) {
    const Y = luma(img), v: number[] = []; for (let i = 0; i < n; i += 7) if (mask[i] > 0.9) v.push(Y[i]); if (v.length < 50) return
    v.sort((x, y) => x - y); const hi = v[Math.floor(v.length * 0.98)], med = v[v.length >> 1]
    // Lift only underexposed photos: a dark garment has dark median but its highlights tell how the light was.
    const g = 1 + clamp((hi < 0.75 && med > 0.12 ? Math.min(0.82 / Math.max(hi, 0.2), 1.35) : 1) - 1, 0, 0.35) * a.light
    if (g > 1.005) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = 255 * (1 - (1 - clamp(d[i * 4 + k] / 255)) ** g)
  }
}
export function bbox(mask: Float32Array, w: number, h: number, t = 0.3) { let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x] > t) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } }
/** Small-angle straightening: the rotation (±15°) at which the outline mirrors itself best. */
export function symmetryAngle(mask: Float32Array, w: number, h: number): number {
  const S = 96, s = resizeMask(mask, w, h, S, Math.max(8, Math.round((S * h) / w))), H = s.length / S
  let mx = 0, my = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) if (s[y * S + x] > 0.5) { mx += x; my += y; n++ }
  if (n < 30) return 0; mx /= n; my /= n
  const score = (deg: number) => { const c = Math.cos((deg * Math.PI) / 180), q = Math.sin((deg * Math.PI) / 180); let best = 0; for (let off = -4; off <= 4; off += 2) { let hit = 0; for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) if (s[y * S + x] > 0.5) { const dx = x - mx, dy = y - my; const u = dx * c - dy * q, v = dx * q + dy * c; const u2 = 2 * off - u; const X = Math.round(u2 * c + v * q + mx), Y = Math.round(-u2 * q + v * c + my); if (X >= 0 && X < S && Y >= 0 && Y < H && s[Y * S + X] > 0.5) hit++ } best = Math.max(best, hit) } return best / n }
  const zero = score(0); let ang = 0, top = zero; for (let d = -15; d <= 15; d += 1) { const v = score(d); if (v > top) { top = v; ang = d } }
  return top > 0.82 && top - zero > 0.015 ? ang : 0
}
export function dHash(px: Uint8ClampedArray): string { let bits = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const g = (i: number) => px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114; bits += g((y * 9 + x) * 4) < g((y * 9 + x + 1) * 4) ? '1' : '0' } return BigInt('0b' + bits).toString(16).padStart(16, '0') }
export const hamming = (a: string, b: string) => { let x = BigInt('0x' + a) ^ BigInt('0x' + b), n = 0; while (x) { n += Number(x & 1n); x >>= 1n } return n }
