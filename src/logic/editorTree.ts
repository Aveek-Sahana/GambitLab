import { Chess } from 'chess.js'
import { stringify } from 'yaml'
import { resolveSan, tokenize } from '../data/compile'
import type { BranchSource, Kind, Side, TheorySource } from '../data/types'

/**
 * The editor's model of a theory: a move tree recorded by playing on the board.
 *
 * A node's `label` decides how it is written back to YAML:
 *  - `undefined` means "the line just keeps going" (at most one such child per node);
 *  - a string means "this starts a named branch here".
 * A node with no unlabeled child ends its line, and all of its children become branches,
 * which is the "main line, then If Black plays X / If Black plays Y" style used in the files.
 */
export interface EditorNode {
  id: number
  san: string
  uci: string
  /** Display-only annotation: "", "!", "!!", "?", "??", "!?", "?!". */
  annot: string
  label?: string
  children: EditorNode[]
}

export interface EditorMeta {
  name: string
  short: string
  side: Side
  kind: Kind
  description: string
}

export interface EditorDoc {
  meta: EditorMeta
  /** Virtual root: the start position. Its children are first moves. */
  root: EditorNode
  /** Repertoire path the doc was loaded from, e.g. "/repertoire/white/scotch-gambit.yaml". */
  sourcePath?: string
}

let nextId = 1
const newNode = (san: string, uci: string, annot = '', label?: string): EditorNode => ({
  id: nextId++,
  san,
  uci,
  annot,
  label,
  children: [],
})

export const emptyDoc = (side: Side = 'white'): EditorDoc => ({
  meta: { name: '', short: '', side, kind: 'trap', description: '' },
  root: newNode('', ''),
})

/** Restores a saved draft and makes sure new nodes get ids it does not already use. */
export function reviveDoc(doc: EditorDoc): EditorDoc {
  const maxId = (n: EditorNode): number => Math.max(n.id, ...n.children.map(maxId))
  nextId = Math.max(nextId, maxId(doc.root) + 1)
  return doc
}

/** Nodes from the root (exclusive) down to the node with `id`, or null if absent. */
export function pathTo(root: EditorNode, id: number): EditorNode[] | null {
  if (root.id === id) return []
  for (const c of root.children) {
    const p = pathTo(c, id)
    if (p) return [c, ...p]
  }
  return null
}

export function replayPath(path: readonly EditorNode[]): Chess {
  const g = new Chess()
  for (const n of path) g.move({ from: n.uci.slice(0, 2), to: n.uci.slice(2, 4), promotion: n.uci[4] })
  return g
}

const colorWord = (ply: number) => (ply % 2 === 0 ? 'White' : 'Black')

/** "If Black plays Nf6": the label a new branch gets until the user renames it. */
export function defaultLabel(ply: number, san: string): string {
  return `If ${colorWord(ply)} plays ${san}`
}

/** Immutable update of one node. */
function mapNode(root: EditorNode, id: number, fn: (n: EditorNode) => EditorNode): EditorNode {
  if (root.id === id) return fn(root)
  let changed = false
  const children = root.children.map((c) => {
    const u = mapNode(c, id, fn)
    if (u !== c) changed = true
    return u
  })
  return changed ? { ...root, children } : root
}

/**
 * Plays a move after `parentId`. Returns the new root and the id of the node
 * now holding that move (an existing child if the move was already there).
 */
export function addMove(root: EditorNode, parentId: number, san: string, uci: string): { root: EditorNode; id: number } {
  const path = pathTo(root, parentId)
  if (!path) return { root, id: parentId }
  const parent = path.length ? path[path.length - 1] : root
  const existing = parent.children.find((c) => c.uci === uci)
  if (existing) return { root, id: existing.id }
  const ply = path.length
  // The first move after a position simply extends the line; a second one is a branch.
  const child = newNode(san, uci, '', parent.children.length === 0 ? undefined : defaultLabel(ply, san))
  return { root: mapNode(root, parentId, (n) => ({ ...n, children: [...n.children, child] })), id: child.id }
}

export function updateNode(root: EditorNode, id: number, patch: Partial<Pick<EditorNode, 'annot' | 'label'>>): EditorNode {
  return mapNode(root, id, (n) => ({ ...n, ...patch }))
}

/** Removes a node and everything after it. Returns the new root and the parent's id. */
export function deleteNode(root: EditorNode, id: number): { root: EditorNode; parentId: number } {
  const path = pathTo(root, id)
  if (!path || !path.length) return { root, parentId: root.id }
  const parentId = path.length > 1 ? path[path.length - 2].id : root.id
  return {
    root: mapNode(root, parentId, (n) => ({ ...n, children: n.children.filter((c) => c.id !== id) })),
    parentId,
  }
}

/** Makes a branch the line's own continuation; the old continuation becomes a named branch. */
export function promoteNode(root: EditorNode, id: number): EditorNode {
  const path = pathTo(root, id)
  if (!path || !path.length) return root
  const parentId = path.length > 1 ? path[path.length - 2].id : root.id
  const ply = path.length - 1
  return mapNode(root, parentId, (p) => ({
    ...p,
    children: [
      ...p.children.filter((c) => c.id === id).map((c) => ({ ...c, label: undefined })),
      ...p.children
        .filter((c) => c.id !== id)
        .map((c) => (c.label === undefined ? { ...c, label: defaultLabel(ply, c.san) } : c)),
    ],
  }))
}

// ---------- YAML → tree ----------

/** Loads a theory file into the editor. Throws with a readable message on bad moves. */
export function docFromSource(src: TheorySource, sourcePath?: string): EditorDoc {
  const root = newNode('', '')
  // Mutable build; the result is only shared once finished.
  const walk = (node: BranchSource, line: EditorNode[], label: string | undefined) => {
    const tokens = tokenize(node.moves ?? '')
    const start = tokens[0]?.numberedPly ?? line.length
    const path = line.slice(0, start)
    const game = replayPath(path)
    let first = true
    for (const tok of tokens) {
      const r = resolveSan(game, tok.text)
      if (!r.ok) throw new Error(`${tok.text}: ${r.message}`)
      game.move(r.move)
      const uci = r.move.from + r.move.to + (r.move.promotion ?? '')
      const parent = path.length ? path[path.length - 1] : root
      let child = parent.children.find((c) => c.uci === uci)
      if (!child) {
        child = newNode(r.move.san, uci, r.annotation, first ? label : undefined)
        // A branch that starts where an unlabeled continuation already exists must be named.
        if (first && child.label === undefined && parent.children.some((c) => c.label === undefined)) {
          child.label = defaultLabel(path.length, r.move.san)
        }
        parent.children.push(child)
      }
      first = false
      path.push(child)
    }
    for (const b of node.branches ?? []) {
      const firstTok = tokenize(b.moves ?? '')[0]
      const label = b.label?.trim() || (firstTok ? defaultLabel(firstTok.numberedPly ?? path.length, firstTok.text) : undefined)
      walk(b, path, label)
    }
  }
  walk(src, [], undefined)
  return {
    meta: {
      name: src.name ?? '',
      short: src.short ?? '',
      side: src.side ?? 'white',
      kind: src.kind ?? 'trap',
      description: src.description?.trim() ?? '',
    },
    root,
    sourcePath,
  }
}

// ---------- tree → YAML ----------

function numbered(ply: number, text: string, first: boolean): string {
  const n = Math.floor(ply / 2) + 1
  if (ply % 2 === 0) return `${n}. ${text}`
  return first ? `${n}... ${text}` : text
}

/** Builds the BranchSource for the line that starts with `startNode` at `startPly`. */
function lineFrom(startNode: EditorNode, startPly: number): BranchSource {
  const words: string[] = []
  const branches: BranchSource[] = []
  let node: EditorNode | undefined = startNode
  let ply = startPly
  while (node) {
    words.push(numbered(ply, node.san + node.annot, words.length === 0))
    const cont: EditorNode | undefined = node.children.find((c) => c.label === undefined)
    for (const c of node.children) {
      if (c === cont) continue
      branches.push(withLabel(c, ply + 1))
    }
    node = cont
    ply++
  }
  const out: BranchSource = { moves: wrap(words) }
  if (branches.length) out.branches = branches
  return out
}

function withLabel(n: EditorNode, ply: number): BranchSource {
  const line = lineFrom(n, ply)
  return { label: n.label?.trim() || defaultLabel(ply, n.san), ...line }
}

/** Breaks long lines before a White move number, about 60 characters per line. */
function wrap(words: string[]): string {
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    if (cur && cur.length + w.length > 60 && /^\d+\. /.test(w)) {
      lines.push(cur)
      cur = w
    } else cur = cur ? `${cur} ${w}` : w
  }
  if (cur) lines.push(cur)
  return lines.join('\n')
}

export function toSource(doc: EditorDoc): TheorySource | null {
  const { root, meta } = doc
  if (!root.children.length) return null
  // The very first move may itself fork (e.g. 1.e4 vs 1.d4): give the root a continuation.
  const main = root.children.find((c) => c.label === undefined) ?? root.children[0]
  const line = lineFrom({ ...main, label: undefined }, 0)
  const others = root.children.filter((c) => c !== main).map((c) => withLabel(c, 0))
  const src: TheorySource = {
    name: meta.name.trim(),
    short: meta.short.trim() || meta.name.trim(),
    side: meta.side,
    kind: meta.kind,
    ...(meta.description.trim() ? { description: meta.description.trim() } : {}),
    moves: line.moves,
    ...(line.branches || others.length ? { branches: [...others, ...(line.branches ?? [])] } : {}),
  }
  return src
}

export function toYaml(doc: EditorDoc): string {
  const src = toSource(doc)
  if (!src) return ''
  return stringify(src, { lineWidth: 80, blockQuote: 'literal' })
}

/** "Scotch Gambit" → "scotch-gambit". */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
