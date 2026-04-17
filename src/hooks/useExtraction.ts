import { useEffect, useRef, useState } from 'react'
import type { Job, GiveawaySnapshot, ExtractionCredentials } from '../types/index.ts'
import { createExtraction, getJob, getLatestGiveaway, submitTwoFactorCode } from '../lib/api.ts'

type Phase = 'idle' | 'submitting' | 'polling' | 'waiting_2fa' | 'done' | 'error'

interface State {
  phase: Phase
  jobId: string | null
  job: Job | null
  snapshot: GiveawaySnapshot | null
  error: string | null
}

const initialState: State = {
  phase: 'idle',
  jobId: null,
  job: null,
  snapshot: null,
  error: null,
}

export function useExtraction() {
  const [state, setState] = useState<State>(initialState)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const clearPolling = () => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  useEffect(() => {
    if (state.phase !== 'polling' || !state.jobId) return

    intervalRef.current = setInterval(async () => {
      try {
        const job = await getJob(state.jobId!)
        setState((s) => ({ ...s, job }))

        if (job.status === 'done') {
          clearPolling()
          const snapshot = await getLatestGiveaway()
          setState((s) => ({ ...s, phase: 'done', snapshot }))
        } else if (job.status === 'waiting_2fa') {
          clearPolling()
          setState((s) => ({ ...s, phase: 'waiting_2fa', job }))
        } else if (job.status === 'error') {
          clearPolling()
          setState((s) => ({ ...s, phase: 'error', error: job.error ?? 'Erro desconhecido' }))
        }
      } catch (err) {
        clearPolling()
        setState((s) => ({
          ...s,
          phase: 'error',
          error: err instanceof Error ? err.message : 'Erro de rede',
        }))
      }
    }, 1500)

    return clearPolling
  }, [state.phase, state.jobId])

  async function startExtraction(credentials: ExtractionCredentials) {
    setState({ ...initialState, phase: 'submitting' })
    try {
      const { jobId } = await createExtraction(credentials)
      setState((s) => ({ ...s, phase: 'polling', jobId }))
    } catch (err) {
      setState((s) => ({
        ...s,
        phase: 'error',
        error: err instanceof Error ? err.message : 'Erro ao iniciar extração',
      }))
    }
  }

  async function submitTwoFactor(code: string) {
    if (!state.jobId) return

    setState((s) => ({ ...s, phase: 'polling', error: null }))
    try {
      await submitTwoFactorCode(state.jobId, code)
    } catch (err) {
      setState((s) => ({
        ...s,
        phase: 'waiting_2fa',
        error: err instanceof Error ? err.message : 'Erro ao enviar código',
      }))
    }
  }

  function reset() {
    clearPolling()
    setState(initialState)
  }

  return { ...state, startExtraction, submitTwoFactor, reset }
}
