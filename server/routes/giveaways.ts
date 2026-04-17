import { Router } from 'express'
import type { Request, Response } from 'express'
import crypto from 'crypto'
import { loadLatestSnapshot, loadSnapshot, updateSnapshot } from '../persistence/giveaways.js'

const router = Router()

router.get('/latest', (_req: Request, res: Response) => {
  const snapshot = loadLatestSnapshot()
  if (!snapshot) {
    res.status(404).json({ error: 'Nenhum giveaway encontrado' })
    return
  }
  res.json(snapshot)
})

router.post('/:id/draw', (req: Request, res: Response) => {
  const snapshot = loadSnapshot(req.params.id)
  if (!snapshot) {
    res.status(404).json({ error: 'Giveaway não encontrado' })
    return
  }
  if (snapshot.participants.length === 0) {
    res.status(400).json({ error: 'Nenhum participante' })
    return
  }
  const winner = drawParticipant(snapshot.participants)
  const updated = updateSnapshot(req.params.id, (s) => ({
    ...s,
    draws: [...s.draws, { drawnAt: new Date().toISOString(), winner }],
  }))
  res.json({ winner, giveaway: updated })
})

function drawParticipant<T extends { chanceCount?: number }>(participants: T[]): T {
  const totalChances = participants.reduce((total, participant) => {
    const chances = participant.chanceCount ?? 1
    return total + (Number.isFinite(chances) && chances > 0 ? Math.floor(chances) : 1)
  }, 0)

  let ticket = crypto.randomInt(0, Math.max(1, totalChances))
  for (const participant of participants) {
    const chances = participant.chanceCount ?? 1
    ticket -= Number.isFinite(chances) && chances > 0 ? Math.floor(chances) : 1
    if (ticket < 0) return participant
  }

  return participants[participants.length - 1]
}

export default router
