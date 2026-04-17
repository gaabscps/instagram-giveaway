import type { Job, GiveawaySnapshot, Participant, ExtractionCredentials } from '../types/index.ts'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, options)
  const data = await res.json()
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`)
  }
  return data as T
}

export function createExtraction(credentials: ExtractionCredentials): Promise<{ jobId: string }> {
  return request('/api/extractions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  })
}

export function submitTwoFactorCode(jobId: string, code: string): Promise<{ ok: boolean }> {
  return request(`/api/extractions/${jobId}/2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })
}

export function getJob(jobId: string): Promise<Job> {
  return request(`/api/extractions/${jobId}`)
}

export function getLatestGiveaway(): Promise<GiveawaySnapshot> {
  return request('/api/giveaways/latest')
}

export function drawWinner(id: string): Promise<{ winner: Participant; giveaway: GiveawaySnapshot }> {
  return request(`/api/giveaways/${id}/draw`, { method: 'POST' })
}
