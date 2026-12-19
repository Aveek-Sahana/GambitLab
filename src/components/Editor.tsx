import { sources } from '@repertoire'
import { Chess } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { parse as parseYaml } from 'yaml'
import { compileTheorySource } from '../data/compile'
import { isLocalPath, localPath, localSources, removeLocal, saveLocal, useLocalFiles } from '../data/localTheories'
import { formatIssue, type Kind, type Side, type TheorySource } from '../data/types'
import {
  addMove,
  deleteNode,
  docFromSource,
  emptyDoc,
  pathTo,
  promoteNode,
  replayPath,
  reviveDoc,
  slugify,
  toSource,
  toYaml,
  updateNode,
  type EditorDoc,
  type EditorNode,
} from '../logic/editorTree'
import { moveNumber } from '../logic/notation'
import type { BoardArrow } from './ArrowOverlay'
import { Board, type BoardMove } from './Board'

const DRAFT_KEY = 'gambitlab.editor.draft'
/** A save message that must survive the reload Vite does when a file is written. */
const FLASH_KEY = 'gambitlab.editor.flash'
// Read once per page load (StrictMode calls state initializers twice).
const flash = sessionStorage.getItem(FLASH_KEY)
sessionStorage.removeItem(FLASH_KEY)
const ANNOTATIONS = ['!', '!!', '!?', '?!', '?', '??'] as const

interface Draft {
  doc: EditorDoc
  selected: number
}

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) {
      const d = JSON.parse(raw) as Draft
      return { doc: reviveDoc(d.doc), selected: d.selected }
    }
  } catch {
    /* a broken draft is just dropped */
  }
  const doc = emptyDoc()
  return { doc, selected: doc.root.id }
}

/**
 * Under `npm run dev` Save writes into repertoire/. On the published site (and in
 * the e2e build) it saves in this browser instead.
 */
const WRITES_FILES = import.meta.env.DEV && import.meta.env.MODE !== 'e2e'

/** Theory files the editor can open, sorted by name. */
function listOpenable(all: Record<string, string>) {
  return Object.entries(all)
    .map(([path, text]) => {
      try {
        const src = parseYaml(text) as TheorySource
        return { path, name: src.name ?? path, side: src.side, src, local: isLocalPath(path) }
      } catch {
        return null
      }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => a.name.localeCompare(b.name) || Number(a.local) - Number(b.local))
}

export function Editor({ onSide }: { onSide: (side: Side) => void }) {
  const [{ doc, selected }, setDraft] = useState<Draft>(loadDraft)
  const [showYaml, setShowYaml] = useState(false)
  const [status, setStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(flash ? { tone: 'ok', text: flash } : null)
  const localFiles = useLocalFiles()
  const openable = useMemo(() => listOpenable({ ...sources, ...localSources(localFiles) }), [localFiles])

  const setDoc = (d: EditorDoc, sel = selected) => {
    setDraft({ doc: d, selected: sel })
    setStatus(null)
  }
  const select = (id: number) => setDraft((s) => ({ ...s, selected: id }))

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ doc, selected }))
  }, [doc, selected])
  useEffect(() => onSide(doc.meta.side), [doc.meta.side, onSide])

  const path = useMemo(() => pathTo(doc.root, selected) ?? [], [doc.root, selected])
  const current = path.length ? path[path.length - 1] : doc.root
  const game = useMemo(() => replayPath(path), [path])

  const source = useMemo(() => toSource(doc), [doc])
  const yaml = useMemo(() => toYaml(doc), [doc])
  const id = slugify(doc.meta.name)
  const issues = useMemo(() => {
    if (!source) return []
    return compileTheorySource(id || 'untitled', source).issues.filter((i) => !/no "short" name/.test(i.message))
  }, [source, id])
  const errors = issues.filter((i) => i.level === 'error')

  const meta = (patch: Partial<EditorDoc['meta']>) => setDoc({ ...doc, meta: { ...doc.meta, ...patch } })

  const onMove = (m: BoardMove) => {
    const probe = new Chess(game.fen())
    try {
      const mv = probe.move(m)
      const r = addMove(doc.root, current.id, mv.san, mv.from + mv.to + (mv.promotion ?? ''))
      setDoc({ ...doc, root: r.root }, r.id)
    } catch {
      /* illegal: the board snaps back */
    }
  }

  const goBack = () => select(path.length > 1 ? path[path.length - 2].id : doc.root.id)
  const goForward = () => {
    const next = current.children.find((c) => c.label === undefined) ?? current.children[0]
    if (next) select(next.id)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return
      if (e.key === 'ArrowLeft') goBack()
      else if (e.key === 'ArrowRight') goForward()
      else if (e.key === 'Home') select(doc.root.id)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const open = (value: string) => {
    if (value === '') {
      const d = emptyDoc(doc.meta.side)
      setDoc(d, d.root.id)
      return
    }
    const entry = openable.find((o) => o.path === value)
    if (!entry) return
    try {
      const d = docFromSource(entry.src, entry.path)
      setDoc(d, d.root.id)
    } catch (e) {
      setStatus({ tone: 'err', text: `Could not open ${entry.name}: ${(e as Error).message}` })
    }
  }

  const saveInBrowser = () => {
    if (!source || errors.length || !id) return
    const target = localPath({ side: doc.meta.side, id })
    const repoTwin = `/repertoire/${doc.meta.side}/${id}.yaml`
    const taken = openable.some(
      (o) => (o.path === target || o.path === repoTwin) && doc.sourcePath !== target && doc.sourcePath !== repoTwin,
    )
    if (taken) {
      setStatus({ tone: 'err', text: `There's already a theory called "${doc.meta.name}". Open it to edit it, or pick another name.` })
      return
    }
    saveLocal({ side: doc.meta.side, id, yaml }, isLocalPath(doc.sourcePath) ? doc.sourcePath : undefined)
    setDraft((s) => ({ ...s, doc: { ...s.doc, sourcePath: target } }))
    setStatus({
      tone: 'ok',
      text: `Saved on this device. It's in study mode now. To add it to the site for everyone, download the file and put it in repertoire/${doc.meta.side}/.`,
    })
  }

  const deleteSaved = () => {
    if (!isLocalPath(doc.sourcePath)) return
    if (!window.confirm(`Delete "${doc.meta.name}" from this device?`)) return
    removeLocal(doc.sourcePath!)
    const d = emptyDoc(doc.meta.side)
    setDoc(d, d.root.id)
    setStatus({ tone: 'ok', text: 'Deleted from this device.' })
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([yaml], { type: 'text/yaml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${id || 'theory'}.yaml`
    a.click()
    URL.revokeObjectURL(url)
  }

  const save = async () => {
    if (!WRITES_FILES) return saveInBrowser()
    if (!source || errors.length || !id) return
    // Writing a file makes Vite reload the page, possibly before the reply arrives,
    // so the outcome is recorded first and taken back if the save fails.
    const target = `/repertoire/${doc.meta.side}/${id}.yaml`
    const okText = `Saved to ${target.slice(1)}. It's live in study mode now.`
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ doc: { ...doc, sourcePath: target }, selected }))
    sessionStorage.setItem(FLASH_KEY, okText)
    try {
      const res = await fetch('/__gambitlab/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ side: doc.meta.side, id, yaml, replaces: doc.sourcePath }),
      })
      const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
      if (!res.ok || !body.path) throw new Error(body.error ?? `HTTP ${res.status}`)
      // Keep the message for the reload that usually follows; drop it if none comes.
      setTimeout(() => sessionStorage.removeItem(FLASH_KEY), 4000)
      setDraft((s) => ({ ...s, doc: { ...s.doc, sourcePath: body.path } }))
      setStatus({ tone: 'ok', text: okText })
    } catch (e) {
      sessionStorage.removeItem(FLASH_KEY)
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ doc, selected }))
      setStatus({
        tone: 'err',
        text: `Couldn't save (${(e as Error).message}). Saving only works with npm run dev. You can copy the YAML instead.`,
      })
    }
  }

  const copy = async () => {
    await navigator.clipboard.writeText(yaml)
    setStatus({ tone: 'ok', text: 'YAML copied to the clipboard.' })
  }

  // Arrows show the moves already recorded from here: solid for the line, faded for branches.
  const arrows: BoardArrow[] = current.children.map((c) => ({
    uci: c.uci,
    from: c.uci.slice(0, 2),
    to: c.uci.slice(2, 4),
    color: 'var(--accent)',
    ghost: c.label !== undefined,
    description: `Recorded: ${c.san}`,
  }))
  const lastMove = path.length ? { from: current.uci.slice(0, 2), to: current.uci.slice(2, 4) } : undefined

  const hint = !doc.root.children.length
    ? 'Play the moves on the board. Every move you make is recorded.'
    : current.children.length
      ? 'Play a different move here to add a branch, or follow an arrow.'
      : 'Keep playing to extend this line. Click any earlier move to branch from it.'

  return (
    <main className="desk editor">
      <section className="desk__board" aria-label="Chessboard">
        <Board
          fen={game.fen()}
          orientation={doc.meta.side}
          interactive
          lastMove={lastMove}
          arrows={arrows}
          starredUci={null}
          onArrowTap={(uci) => {
            const c = current.children.find((x) => x.uci === uci)
            if (c) select(c.id)
          }}
          onMove={onMove}
        />
        <div className="editor__nav">
          <button type="button" className="btn" onClick={() => select(doc.root.id)} disabled={!path.length} title="Start (Home)">
            ⏮
          </button>
          <button type="button" className="btn" onClick={goBack} disabled={!path.length} title="Back (←)">
            ◀ Back
          </button>
          <button type="button" className="btn" onClick={goForward} disabled={!current.children.length} title="Forward (→)">
            Forward ▶
          </button>
        </div>
        <p className="cue cue--mine" role="status">
          {hint}
        </p>
      </section>

      <aside className="desk__side editor__side">
        <div className="editor__row">
          <label className="editor__field editor__field--grow">
            <span>Open</span>
            <select value={doc.sourcePath ?? ''} onChange={(e) => open(e.target.value)} data-testid="editor-open">
              <option value="">＋ New theory</option>
              {openable.map((o) => (
                <option key={o.path} value={o.path}>
                  {o.name} ({o.side}{o.local ? ' · saved on this device' : ''})
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="editor__field">
          <span>Name</span>
          <input
            value={doc.meta.name}
            placeholder="e.g. Fishing Pole Trap"
            onChange={(e) => meta({ name: e.target.value })}
            data-testid="editor-name"
          />
        </label>
        <div className="editor__row">
          <label className="editor__field editor__field--grow">
            <span>Arrow label</span>
            <input value={doc.meta.short} placeholder={doc.meta.name || 'Short name'} onChange={(e) => meta({ short: e.target.value })} />
          </label>
        </div>
        <div className="editor__row">
          <div className="editor__field">
            <span>I play</span>
            <div className="segmented" role="group" aria-label="Side">
              {(['white', 'black'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={doc.meta.side === s} onClick={() => meta({ side: s })}>
                  {s === 'white' ? '♔ White' : '♚ Black'}
                </button>
              ))}
            </div>
          </div>
          <div className="editor__field">
            <span>Kind</span>
            <div className="segmented" role="group" aria-label="Kind">
              {(['trap', 'gambit', 'opening'] as Kind[]).map((k) => (
                <button key={k} type="button" aria-pressed={doc.meta.kind === k} onClick={() => meta({ kind: k })}>
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="editor__field">
          <span>Description (optional)</span>
          <textarea rows={2} value={doc.meta.description} onChange={(e) => meta({ description: e.target.value })} />
        </label>

        <h3 className="editor__heading">Moves</h3>
        {doc.root.children.length ? (
          <div className="editor__tree notation" data-testid="editor-tree">
            <LineView
              root={doc.root}
              selected={selected}
              onSelect={select}
              onLabel={(nid, label) => setDoc({ ...doc, root: updateNode(doc.root, nid, { label }) })}
              onPromote={(nid) => setDoc({ ...doc, root: promoteNode(doc.root, nid) })}
              onDelete={(nid) => {
                const r = deleteNode(doc.root, nid)
                setDoc({ ...doc, root: r.root }, pathTo(r.root, selected) ? selected : r.parentId)
              }}
            />
          </div>
        ) : (
          <p className="editor__empty">No moves yet.</p>
        )}

        {path.length > 0 && (
          <div className="editor__selected">
            <span className="editor__selected-move">
              {moveNumber(path.length - 1)} {current.san}
              {current.annot}
            </span>
            <div className="editor__annots" role="group" aria-label="Annotation">
              {ANNOTATIONS.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={current.annot === a}
                  onClick={() => setDoc({ ...doc, root: updateNode(doc.root, current.id, { annot: current.annot === a ? '' : a }) })}
                >
                  {a}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn--ghost editor__delete"
              onClick={() => {
                const r = deleteNode(doc.root, current.id)
                setDoc({ ...doc, root: r.root }, r.parentId)
              }}
            >
              Delete from here
            </button>
          </div>
        )}

        {issues.length > 0 && (
          <ul className="editor__issues">
            {issues.map((i, n) => (
              <li key={n} className={i.level === 'error' ? 'is-error' : ''}>
                {formatIssue(i).replace(/^[A-Z]+: [^›]*› ?/, '')}
              </li>
            ))}
          </ul>
        )}

        <div className="editor__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={save}
            disabled={!source || !id || errors.length > 0}
            data-testid="editor-save"
            title={!id ? 'Give it a name first' : WRITES_FILES ? `Saves repertoire/${doc.meta.side}/${id}.yaml` : 'Saves in this browser'}
          >
            💾 {WRITES_FILES ? 'Save to repertoire' : 'Save'}
          </button>
          <button type="button" className="btn" onClick={download} disabled={!yaml || errors.length > 0} data-testid="editor-download">
            ⬇ Download .yaml
          </button>
          <button type="button" className="btn" onClick={copy} disabled={!yaml}>
            Copy YAML
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => setShowYaml((v) => !v)} disabled={!yaml}>
            {showYaml ? 'Hide' : 'Show'} YAML
          </button>
        </div>
        {!id && doc.root.children.length > 0 && <p className="editor__note">Give it a name to save it.</p>}
        {id && WRITES_FILES && <p className="editor__note">File: repertoire/{doc.meta.side}/{id}.yaml</p>}
        {isLocalPath(doc.sourcePath) && (
          <button type="button" className="btn btn--ghost editor__forget" onClick={deleteSaved} data-testid="editor-delete-saved">
            Delete from this device
          </button>
        )}
        {status && (
          <p className={`editor__status editor__status--${status.tone}`} role="status">
            {status.text}
          </p>
        )}
        {showYaml && yaml && <pre className="editor__yaml">{yaml}</pre>}
      </aside>
    </main>
  )
}

interface LineProps {
  selected: number
  onSelect: (id: number) => void
  onLabel: (id: number, label: string) => void
  onPromote: (id: number) => void
  onDelete: (id: number) => void
}

/** The line that continues from `root` (unlabeled children), with its branches beneath it. */
function LineView({ root, ply = 0, ...p }: LineProps & { root: EditorNode; ply?: number }) {
  const chain: { node: EditorNode; ply: number }[] = []
  const forks: { node: EditorNode; ply: number }[] = []
  let node: EditorNode | undefined = root.children.find((c) => c.label === undefined)
  // Branches straight off the starting node (e.g. the first move of a labeled branch's siblings).
  for (const c of root.children) if (c.label !== undefined) forks.push({ node: c, ply })
  let k = ply
  while (node) {
    chain.push({ node, ply: k })
    for (const c of node.children) if (c.label !== undefined) forks.push({ node: c, ply: k + 1 })
    node = node.children.find((c) => c.label === undefined)
    k++
  }
  return (
    <>
      {chain.length > 0 && <MoveRow items={chain} {...p} />}
      {forks.map((f) => (
        <BranchView key={f.node.id} node={f.node} ply={f.ply} {...p} />
      ))}
    </>
  )
}

function MoveRow({ items, selected, onSelect }: LineProps & { items: { node: EditorNode; ply: number }[] }) {
  return (
    <ol className="editor__line">
      {items.map(({ node, ply }, i) => (
        <li key={node.id}>
          <button
            type="button"
            className={`editor__move${node.id === selected ? ' is-selected' : ''}`}
            onClick={() => onSelect(node.id)}
          >
            {(ply % 2 === 0 || i === 0) && <span className="movestrip__num">{moveNumber(ply)}</span>}
            {node.san}
            {node.annot}
          </button>
        </li>
      ))}
    </ol>
  )
}

function BranchView({ node, ply, ...p }: LineProps & { node: EditorNode; ply: number }) {
  // A branch's own line: this node plus its continuation chain.
  const pseudoRoot: EditorNode = { ...node, children: [{ ...node, label: undefined }] }
  return (
    <div className="editor__branch">
      <div className="editor__branch-head">
        <input
          className="editor__label"
          value={node.label ?? ''}
          aria-label="Branch label"
          onChange={(e) => p.onLabel(node.id, e.target.value)}
        />
        <button type="button" className="editor__mini" title="Make this the main continuation" onClick={() => p.onPromote(node.id)}>
          ↑ main
        </button>
        <button type="button" className="editor__mini" title="Delete this branch" onClick={() => p.onDelete(node.id)}>
          ✕
        </button>
      </div>
      <LineView root={pseudoRoot} ply={ply} {...p} />
    </div>
  )
}
