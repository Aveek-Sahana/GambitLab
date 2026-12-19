import { compileRepertoire } from './compile'
import { formatIssue } from './types'

/** The real collection: every YAML file under /repertoire. */
const files = import.meta.glob<string>('/repertoire/**/*.{yaml,yml}', {
  eager: true,
  query: '?raw',
  import: 'default',
})

/** Raw YAML by path, so the editor can open a theory as written. */
export const sources: Record<string, string> = files
export const { theories, issues } = compileRepertoire(files)
for (const i of issues) (i.level === 'error' ? console.error : console.warn)(formatIssue(i))
