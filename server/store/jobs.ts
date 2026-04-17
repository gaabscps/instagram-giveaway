import { v4 as uuid } from 'uuid'
import type { Job, ExtractionSettings } from '../types/index.js'

const jobStore = new Map<string, Job>()

export function createJob(postUrl: string, shortcode: string, settings?: ExtractionSettings): Job {
  const now = new Date().toISOString()
  const job: Job = {
    id: uuid(),
    postUrl,
    shortcode,
    status: 'queued',
    settings,
    progress: {
      commentsScanned: 0,
      uniqueParticipants: 0,
      avatarsSaved: 0,
      statusMessage: 'Na fila...',
    },
    createdAt: now,
    updatedAt: now,
  }
  jobStore.set(job.id, job)
  return job
}

export function updateJob(id: string, patch: Partial<Job>): void {
  const job = jobStore.get(id)
  if (!job) return
  Object.assign(job, patch, { updatedAt: new Date().toISOString() })
  if (patch.progress) {
    job.progress = { ...job.progress, ...patch.progress }
    job.updatedAt = new Date().toISOString()
  }
}

export function getJob(id: string): Job | undefined {
  return jobStore.get(id)
}
