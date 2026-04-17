import fs from 'fs'
import path from 'path'
import type { GiveawaySnapshot } from '../types/index.js'

const DATA_DIR = path.resolve('data/giveaways')

function snapshotPath(id: string): string {
  return path.join(DATA_DIR, `${id}.json`)
}

function latestPath(): string {
  return path.join(DATA_DIR, 'latest.json')
}

export function saveSnapshot(snapshot: GiveawaySnapshot): void {
  const json = JSON.stringify(snapshot, null, 2)
  fs.writeFileSync(snapshotPath(snapshot.id), json, 'utf-8')
  fs.writeFileSync(latestPath(), json, 'utf-8')
}

export function loadSnapshot(id: string): GiveawaySnapshot | null {
  const p = snapshotPath(id)
  if (!fs.existsSync(p)) return null
  return JSON.parse(fs.readFileSync(p, 'utf-8')) as GiveawaySnapshot
}

export function loadLatestSnapshot(): GiveawaySnapshot | null {
  const p = latestPath()
  if (!fs.existsSync(p)) return null
  return JSON.parse(fs.readFileSync(p, 'utf-8')) as GiveawaySnapshot
}

export function updateSnapshot(
  id: string,
  updater: (s: GiveawaySnapshot) => GiveawaySnapshot,
): GiveawaySnapshot {
  const snapshot = loadSnapshot(id)
  if (!snapshot) throw new Error(`Snapshot not found: ${id}`)
  const updated = updater(snapshot)
  saveSnapshot(updated)
  return updated
}
