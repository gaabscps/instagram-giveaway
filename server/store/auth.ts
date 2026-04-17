export interface InstagramCredentials {
  username: string
  password: string
}

interface TwoFactorChallenge {
  resolve: (code: string) => void
  reject: (error: Error) => void
  timeout: ReturnType<typeof setTimeout>
}

const credentialsStore = new Map<string, InstagramCredentials>()
const twoFactorStore = new Map<string, TwoFactorChallenge>()

export function setJobCredentials(jobId: string, credentials: InstagramCredentials): void {
  credentialsStore.set(jobId, credentials)
}

export function getJobCredentials(jobId: string): InstagramCredentials | undefined {
  return credentialsStore.get(jobId)
}

export function clearJobCredentials(jobId: string): void {
  credentialsStore.delete(jobId)
}

export function waitForTwoFactorCode(jobId: string, timeoutMs = 10 * 60_000): Promise<string> {
  clearTwoFactorChallenge(jobId)

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      twoFactorStore.delete(jobId)
      reject(new Error('Tempo esgotado aguardando código de autenticação.'))
    }, timeoutMs)

    twoFactorStore.set(jobId, { resolve, reject, timeout })
  })
}

export function submitTwoFactorCode(jobId: string, code: string): boolean {
  const challenge = twoFactorStore.get(jobId)
  if (!challenge) return false

  clearTimeout(challenge.timeout)
  twoFactorStore.delete(jobId)
  challenge.resolve(code)
  return true
}

export function clearTwoFactorChallenge(jobId: string): void {
  const challenge = twoFactorStore.get(jobId)
  if (!challenge) return

  clearTimeout(challenge.timeout)
  twoFactorStore.delete(jobId)
  challenge.reject(new Error('Desafio de autenticação cancelado.'))
}
