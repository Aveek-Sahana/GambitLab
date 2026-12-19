import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import type { Plugin } from 'vite'

/**
 * Dev-server only: lets the in-app editor write theory files into /repertoire.
 * POST /__gambitlab/save  { side, id, yaml, replaces? }
 * Only writes `repertoire/<white|black>/<kebab-id>.yaml`; nothing else on disk is reachable.
 */
export function saveRepertoirePlugin(): Plugin {
  return {
    name: 'gambitlab-save-repertoire',
    apply: 'serve',
    configureServer(server) {
      const repo = resolve(server.config.root, 'repertoire')
      const inside = (p: string) => p.startsWith(repo + sep)

      server.middlewares.use('/__gambitlab/save', (req, res) => {
        const reply = (status: number, body: object) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return reply(405, { error: 'POST only' })
        let raw = ''
        req.on('data', (c) => (raw += c))
        req.on('end', () => {
          try {
            const { side, id, yaml, replaces, overwrite } = JSON.parse(raw) as {
              side: string
              id: string
              yaml: string
              replaces?: string
              overwrite?: boolean
            }
            if (side !== 'white' && side !== 'black') return reply(400, { error: 'side must be white or black' })
            if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) return reply(400, { error: 'name must give a file name of letters, digits and dashes' })
            if (typeof yaml !== 'string' || !yaml.trim()) return reply(400, { error: 'nothing to save' })

            const target = join(repo, side, `${id}.yaml`)
            // "replaces" is the repertoire path the editor loaded, e.g. /repertoire/white/x.yaml.
            const old = replaces ? resolve(server.config.root, '.' + replaces) : undefined
            if (old && !inside(old)) return reply(400, { error: 'bad source path' })
            if (existsSync(target) && target !== old && !overwrite) {
              return reply(409, { error: `repertoire/${side}/${id}.yaml already exists` })
            }
            mkdirSync(dirname(target), { recursive: true })
            writeFileSync(target, yaml.endsWith('\n') ? yaml : yaml + '\n', 'utf8')
            if (old && old !== target && existsSync(old)) unlinkSync(old)
            reply(200, { path: `/repertoire/${side}/${id}.yaml` })
          } catch (e) {
            reply(500, { error: (e as Error).message })
          }
        })
      })
    },
  }
}
