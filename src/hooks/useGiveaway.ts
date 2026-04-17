import { useState } from 'react'
import type { Participant, GiveawaySnapshot } from '../types/index.ts'
import { drawWinner } from '../lib/api.ts'

interface State {
  animating: boolean
  winner: Participant | null
  pendingWinner: Participant | null
  giveaway: GiveawaySnapshot | null
  error: string | null
}

export function useGiveaway() {
  const [state, setState] = useState<State>({
    animating: false,
    winner: null,
    pendingWinner: null,
    giveaway: null,
    error: null,
  })

  async function runDraw(snapshotId: string) {
    setState((s) => ({ ...s, animating: true, winner: null, pendingWinner: null, error: null }))
    try {
      const { winner, giveaway } = await drawWinner(snapshotId)
      setState((s) => ({ ...s, pendingWinner: winner, giveaway }))
      // Keep animating=true for 10s, then reveal
      setTimeout(() => {
        setState((s) => ({ ...s, animating: false, winner, pendingWinner: null, giveaway }))
      }, 10_000)
    } catch (err) {
      setState((s) => ({
        ...s,
        animating: false,
        pendingWinner: null,
        error: err instanceof Error ? err.message : 'Erro no sorteio',
      }))
    }
  }

  function closeDrawer() {
    setState({ animating: false, winner: null, pendingWinner: null, giveaway: null, error: null })
  }

  return { ...state, runDraw, closeDrawer }
}
