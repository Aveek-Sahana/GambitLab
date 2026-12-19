import { compileRepertoire } from './compile'
import { formatIssue } from './types'

/**
 * Collection used by the Playwright acceptance tests (vite --mode e2e):
 * the real Scotch Gambit plus a test-only entry that also continues 2. Nf3.
 */
const files = {
  ...import.meta.glob<string>('/repertoire/white/scotch-gambit.yaml', { eager: true, query: '?raw', import: 'default' }),
  ...import.meta.glob<string>('/repertoire/black/*.yaml', { eager: true, query: '?raw', import: 'default' }),
  ...import.meta.glob<string>('/e2e/fixtures/*.yaml', { eager: true, query: '?raw', import: 'default' }),
}

/** Raw YAML by path, so the editor can open a theory as written. */
export const sources: Record<string, string> = files
export const { theories, issues } = compileRepertoire(files)
for (const i of issues) (i.level === 'error' ? console.error : console.warn)(formatIssue(i))
