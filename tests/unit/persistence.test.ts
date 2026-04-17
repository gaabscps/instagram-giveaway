import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import type { GiveawaySnapshot } from '../../server/types/index.js'

// Inline the persistence functions with a configurable data dir for testing
function makePersistence(dataDir: string) {
  function snapshotPath(id: string) {
    return path.join(dataDir, `${id}.json`)
  }
  function latestPath() {
    return path.join(dataDir, 'latest.json')
  }
  function saveSnapshot(snapshot: GiveawaySnapshot) {
    const json = JSON.stringify(snapshot, null, 2)
    fs.writeFileSync(snapshotPath(snapshot.id), json, 'utf-8')
    fs.writeFileSync(latestPath(), json, 'utf-8')
  }
  function loadSnapshot(id: string): GiveawaySnapshot | null {
    const p = snapshotPath(id)
    if (!fs.existsSync(p)) return null
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as GiveawaySnapshot
  }
  function loadLatestSnapshot(): GiveawaySnapshot | null {
    const p = latestPath()
    if (!fs.existsSync(p)) return null
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as GiveawaySnapshot
  }
  function updateSnapshot(
    id: string,
    updater: (s: GiveawaySnapshot) => GiveawaySnapshot,
  ): GiveawaySnapshot {
    const snapshot = loadSnapshot(id)
    if (!snapshot) throw new Error(`Snapshot not found: ${id}`)
    const updated = updater(snapshot)
    saveSnapshot(updated)
    return updated
  }
  return { saveSnapshot, loadSnapshot, loadLatestSnapshot, updateSnapshot }
}

const makeSnapshot = (id = 'test-123'): GiveawaySnapshot => ({
  id,
  postUrl: 'https://www.instagram.com/p/TEST/',
  shortcode: 'TEST',
  extractedAt: new Date().toISOString(),
  stats: { totalCommentsScanned: 5, duplicatesRemoved: 1, uniqueParticipants: 4, avatarsSaved: 0 },
  participants: [
    { username: 'alice', avatarPath: null },
    { username: 'bob', avatarPath: null },
  ],
  draws: [],
})

describe('persistence', () => {
  let tmpDir: string
  let db: ReturnType<typeof makePersistence>

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'giveaway-test-'))
    db = makePersistence(tmpDir)
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('saves and loads a snapshot', () => {
    const snapshot = makeSnapshot()
    db.saveSnapshot(snapshot)
    const loaded = db.loadSnapshot(snapshot.id)
    expect(loaded).toEqual(snapshot)
  })

  it('updates latest.json on save', () => {
    const snapshot = makeSnapshot()
    db.saveSnapshot(snapshot)
    const latest = db.loadLatestSnapshot()
    expect(latest?.id).toBe(snapshot.id)
  })

  it('latest.json reflects the most recent save', () => {
    db.saveSnapshot(makeSnapshot('snap-1'))
    db.saveSnapshot(makeSnapshot('snap-2'))
    expect(db.loadLatestSnapshot()?.id).toBe('snap-2')
  })

  it('returns null for non-existent snapshot', () => {
    expect(db.loadSnapshot('does-not-exist')).toBeNull()
  })

  it('returns null for latest when no snapshots exist', () => {
    expect(db.loadLatestSnapshot()).toBeNull()
  })

  it('updateSnapshot appends to draws array', () => {
    const snapshot = makeSnapshot()
    db.saveSnapshot(snapshot)
    const updated = db.updateSnapshot(snapshot.id, (s) => ({
      ...s,
      draws: [...s.draws, { drawnAt: new Date().toISOString(), winner: s.participants[0] }],
    }))
    expect(updated.draws).toHaveLength(1)
    expect(updated.draws[0].winner.username).toBe('alice')
    // persisted
    expect(db.loadSnapshot(snapshot.id)?.draws).toHaveLength(1)
  })

  it('updateSnapshot throws for unknown id', () => {
    expect(() => db.updateSnapshot('unknown', (s) => s)).toThrow('Snapshot not found')
  })
})
