import * as ort from 'onnxruntime-web/wasm'
import { guided, luma, resizeMask, type Raster } from './imaging'
const base = import.meta.env.BASE_URL
ort.env.wasm.wasmPaths = { wasm: new URL(`${base}ort/ort-wasm-simd-threaded.wasm`, self.location.origin).href, mjs: new URL(`${base}ort/ort-wasm-simd-threaded.mjs`, self.location.origin).href }
ort.env.wasm.numThreads = 1
let session: Promise<ort.InferenceSession> | undefined
const load = () => (session ??= fetch(`${base}models/u2netp.onnx`).then((r) => { if (!r.ok) throw new Error('model'); return r.arrayBuffer() }).then((b) => ort.InferenceSession.create(b, { executionProviders: ['wasm'] })).catch((e) => { session = undefined; throw e }))

self.onmessage = async ({ data: { id, small, img } }: MessageEvent<{ id: number; small: Raster; img: Raster }>) => {
  try {
    const s = await load(); const S = 320, t = new Float32Array(3 * S * S); let max = 1
    for (let i = 0; i < small.data.length; i++) if (i % 4 < 3 && small.data[i] > max) max = small.data[i]
    const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225]
    for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) t[c * S * S + i] = (small.data[i * 4 + c] / max - mean[c]) / std[c]
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, S, S]) })
    const m = Float32Array.from(out[s.outputNames[0]].data as Float32Array); let lo = Infinity, hi = -Infinity; for (const v of m) { if (v < lo) lo = v; if (v > hi) hi = v }
    for (let i = 0; i < m.length; i++) m[i] = hi > lo ? (m[i] - lo) / (hi - lo) : 0
    const { width: w, height: h } = img; const big = resizeMask(m, S, S, w, h); const fine = guided(luma(img), big, w, h, Math.max(3, Math.round(Math.min(w, h) / 90)), 2e-4)
    // keep the model's certainty away from edges; use the guided result around them
    for (let i = 0; i < fine.length; i++) fine[i] = big[i] > 0.97 ? Math.max(fine[i], 0.97) : big[i] < 0.02 ? 0 : fine[i]
    ;(self as any).postMessage({ id, mask: fine }, [fine.buffer])
  } catch (e) { self.postMessage({ id, error: String((e as Error)?.message ?? e) }) }
}
