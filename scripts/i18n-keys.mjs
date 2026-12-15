// Lists every English key the interface can ask t() for. Used by the translation test.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []))
const LIT = /'((?:[^'\\\n]|\\.)*)'/g
const un = (s) => s.replace(/\\(['"\\])/g, '$1')
export function keys(root = 'src') {
  const out = new Set()
  for (const f of files(root)) {
    if (/i18n|db[\\/]types|worker/.test(f)) continue; const s = readFileSync(f, 'utf8')
    for (const m of s.matchAll(/(?<![\w.])t\(/g)) { // balanced first argument; only literals in value position (not compared against)
      let i = m.index + 2, d = 1, j = i, q = ''; for (; j < s.length && d; j++) { const c = s[j]; if (q) { if (c === '\\') j++; else if (c === q) q = ''; continue } if (c === "'" || c === '"' || c === '`') q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (c === ',' && d === 1) break }
      const arg = s.slice(i, j); for (const l of arg.matchAll(LIT)) { const a = arg.slice(0, l.index).trimEnd(), b = arg.slice(l.index + l[0].length).trimStart(); if (/(===|!==|\[|\(|&&|\+)$/.test(a) && !/\?\s*$/.test(a) || /^(===|!==|\+|\])/.test(b)) continue; if (l[1]) out.add(un(l[1])) }
    }
    for (const m of s.matchAll(/\bkey: (?:[^'{}]*?\? )?'((?:[^'\\]|\\.)*)'(?: : (?:[^'{}]*?\? )?'((?:[^'\\]|\\.)*)')?(?: : '((?:[^'\\]|\\.)*)')?/g)) for (const x of m.slice(1)) if (x && /[ {]/.test(x)) out.add(un(x))
    for (const m of s.matchAll(/(?:label|title): '((?:[^'\\]|\\.)*)'/g)) if (m[1]) out.add(un(m[1]))
  }
  return [...out].filter((k) => !/\.$/.test(k) || / /.test(k)).filter((k) => k.trim())
}
if (process.argv[1]?.endsWith('i18n-keys.mjs')) console.log(keys().join('\n'))
