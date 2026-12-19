import { useSyncExternalStore } from 'react'
import type { Side } from './types'

/**
 * Theories saved in this browser from the editor. On the published site the
 * editor can't write to the repo, so lines live here (and can be downloaded
 * as YAML to add to repertoire/ for everyone).
 */
export interface LocalFile {
  side: Side
  id: string
  yaml: string
}

const KEY = 'gambitlab.local.theories'
const EVENT = 'gambitlab-local-change'

export const localPath = (f: Pick<LocalFile, 'side' | 'id'>) => `/local/${f.side}/${f.id}.yaml`
export const isLocalPath = (p: string | undefined) => !!p && p.startsWith('/local/')

let cacheRaw: string | null = null
let cache: LocalFile[] = []

export function loadLocal(): LocalFile[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return cache
  }
  if (raw === cacheRaw) return cache
  cacheRaw = raw
  try {
    const parsed = raw ? (JSON.parse(raw) as LocalFile[]) : []
    cache = Array.isArray(parsed) ? parsed : []
  } catch {
    cache = []
  }
  return cache
}

function write(files: LocalFile[]) {
  localStorage.setItem(KEY, JSON.stringify(files))
  window.dispatchEvent(new Event(EVENT))
}

/** Saves a file; `replaces` (a /local/ path) is removed if it differs. */
export function saveLocal(file: LocalFile, replaces?: string) {
  const path = localPath(file)
  write([...loadLocal().filter((f) => localPath(f) !== path && localPath(f) !== replaces), file])
}

export function removeLocal(path: string) {
  write(loadLocal().filter((f) => localPath(f) !== path))
}

/** Raw YAML keyed by /local/... path, the same shape as the repertoire's sources. */
export function localSources(files: LocalFile[]): Record<string, string> {
  return Object.fromEntries(files.map((f) => [localPath(f), f.yaml]))
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb()
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function useLocalFiles(): LocalFile[] {
  return useSyncExternalStore(subscribe, loadLocal, () => [])
}
