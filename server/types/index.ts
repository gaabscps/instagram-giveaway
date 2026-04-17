export type JobStatus = 'queued' | 'running' | 'waiting_2fa' | 'done' | 'error'

export interface Participant {
  username: string
  avatarPath: string | null
  chanceCount?: number
}

export interface DrawRecord {
  drawnAt: string
  winner: Participant
}

export interface GiveawayStats {
  totalCommentsScanned: number
  eligibleComments?: number
  duplicatesRemoved: number
  uniqueParticipants: number
  avatarsSaved: number
}

export interface ExtractionSettings {
  countDuplicateCommentsAsChances: boolean
  requiredCommentText: string | null
}

export interface GiveawaySnapshot {
  id: string
  postUrl: string
  shortcode: string
  extractedAt: string
  settings?: ExtractionSettings
  stats: GiveawayStats
  participants: Participant[]
  draws: DrawRecord[]
}

export interface JobProgress {
  commentsScanned: number
  uniqueParticipants: number
  avatarsSaved: number
  statusMessage: string
}

export interface Job {
  id: string
  postUrl: string
  shortcode: string
  status: JobStatus
  settings?: ExtractionSettings
  progress: JobProgress
  error?: string
  snapshotId?: string
  createdAt: string
  updatedAt: string
}

export interface CreateExtractionBody {
  postUrl: string
  instagramUsername: string
  instagramPassword: string
  countDuplicateCommentsAsChances?: boolean
  requiredCommentText?: string
}
