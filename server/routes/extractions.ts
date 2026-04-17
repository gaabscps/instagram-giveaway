import { Router } from 'express'
import type { Request, Response } from 'express'
import { extractShortcode, normalizeInstagramUrl } from '../lib/urlParser.js'
import { createJob, getJob } from '../store/jobs.js'
import { setJobCredentials, submitTwoFactorCode } from '../store/auth.js'
import { runExtraction } from '../scraper/index.js'
import type { CreateExtractionBody } from '../types/index.js'

const router = Router()

router.post('/', (req: Request, res: Response) => {
  const {
    postUrl,
    instagramUsername,
    instagramPassword,
    countDuplicateCommentsAsChances,
    requiredCommentText,
  } = req.body as Partial<CreateExtractionBody>
  if (!postUrl) {
    res.status(400).json({ error: 'postUrl é obrigatório' })
    return
  }
  if (!instagramUsername?.trim() || !instagramPassword) {
    res.status(400).json({ error: 'Usuário e senha do Instagram são obrigatórios' })
    return
  }
  const shortcode = extractShortcode(postUrl)
  if (!shortcode) {
    res.status(400).json({ error: 'URL do Instagram inválida' })
    return
  }
  const normalized = normalizeInstagramUrl(postUrl)
  const normalizedRequiredText = typeof requiredCommentText === 'string' && requiredCommentText.trim().length > 0
    ? requiredCommentText.trim()
    : null
  const job = createJob(normalized, shortcode, {
    countDuplicateCommentsAsChances: countDuplicateCommentsAsChances === true,
    requiredCommentText: normalizedRequiredText,
  })
  setJobCredentials(job.id, {
    username: instagramUsername.trim(),
    password: instagramPassword,
  })
  runExtraction(job).catch(() => {
    // errors are recorded inside runExtraction
  })
  res.status(202).json({ jobId: job.id })
})

router.get('/:jobId', (req: Request, res: Response) => {
  const job = getJob(req.params.jobId)
  if (!job) {
    res.status(404).json({ error: 'Job não encontrado' })
    return
  }
  res.json(job)
})

router.post('/:jobId/2fa', (req: Request, res: Response) => {
  const { code } = req.body as { code?: string }
  const normalizedCode = code?.trim()
  if (!normalizedCode) {
    res.status(400).json({ error: 'Código de autenticação é obrigatório' })
    return
  }

  const accepted = submitTwoFactorCode(req.params.jobId, normalizedCode)
  if (!accepted) {
    res.status(409).json({ error: 'Nenhum código de autenticação pendente para este job' })
    return
  }

  res.status(202).json({ ok: true })
})

export default router
