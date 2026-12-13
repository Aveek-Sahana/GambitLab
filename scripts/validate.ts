/**
 * npm run validate [dir...]
 * Replays every variation of every theory from the starting position and
 * reports illegal, ambiguous or mis-numbered moves by theory › variation › move.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { compileRepertoire } from '../src/data/compile.ts'
import { formatIssue } from '../src/data/types.ts'

function collect(dir: string, out: Record<string, string>) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) collect(p, out)
    else if (/\.ya?ml$/.test(name)) out[relative(process.cwd(), p)] = readFileSync(p, 'utf8')
  }
}

const dirs = process.argv.slice(2)
const files: Record<string, string> = {}
for (const d of dirs.length ? dirs : ['repertoire']) collect(d, files)

const { theories, issues } = compileRepertoire(files)
for (const i of issues) console.log(formatIssue(i))
for (const t of theories) {
  console.log(`✓ ${t.name} (${t.side}, ${t.variations.length} variation${t.variations.length === 1 ? '' : 's'})`)
}
const errors = issues.filter((i) => i.level === 'error').length
console.log(`\n${theories.length} theories OK, ${errors} error(s), ${issues.length - errors} warning(s).`)
process.exit(errors ? 1 : 0)
