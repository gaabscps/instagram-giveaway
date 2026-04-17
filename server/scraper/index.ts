import type { Page } from 'playwright'
import type { Job, GiveawaySnapshot, Participant } from '../types/index.js'
import { updateJob } from '../store/jobs.js'
import { clearJobCredentials, clearTwoFactorChallenge, getJobCredentials, waitForTwoFactorCode } from '../store/auth.js'
import { saveSnapshot } from '../persistence/giveaways.js'
import { getBrowser, loginWithCredentials, needsLogin } from './browser.js'
import { extractComments } from './extractor.js'
import { downloadAvatars } from './avatars.js'
import { attachPageDiagnostics, createScraperDiagnostics } from './diagnostics.js'

export async function runExtraction(job: Job): Promise<void> {
  let diagnostics: Awaited<ReturnType<typeof createScraperDiagnostics>> | null = null
  let pageForCleanup: Page | null = null

  try {
    updateJob(job.id, {
      status: 'running',
      progress: { commentsScanned: 0, uniqueParticipants: 0, avatarsSaved: 0, statusMessage: 'Abrindo navegador...' },
    })

    const ctx = await getBrowser()
    diagnostics = await createScraperDiagnostics(ctx, job.id)
    diagnostics.log('job-started', {
      postUrl: job.postUrl,
      shortcode: job.shortcode,
      headless: process.env.PLAYWRIGHT_HEADLESS === 'true',
      slowMoMs: process.env.PLAYWRIGHT_SLOW_MO_MS ?? '75',
      keepOpenMs: process.env.PLAYWRIGHT_KEEP_OPEN_MS ?? '60000',
    })

    const page = await ctx.newPage()
    pageForCleanup = page
    attachPageDiagnostics(page, diagnostics)

    await page.goto(job.postUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await diagnostics.capture(page, 'after-goto')

    if (await needsLogin(page)) {
      diagnostics.log('login-required', { url: page.url() })
      await diagnostics.capture(page, 'login-required')
      updateJob(job.id, {
        progress: { commentsScanned: 0, uniqueParticipants: 0, avatarsSaved: 0, statusMessage: 'Login necessário no Instagram...' },
      })
      const credentials = getJobCredentials(job.id)
      if (!credentials) {
        updateJob(job.id, { status: 'error', error: 'Credenciais do Instagram não foram informadas.' })
        return
      }

      try {
        await loginWithCredentials(
          page,
          credentials,
          async () => {
            diagnostics?.log('two-factor-required')
            updateJob(job.id, {
              status: 'waiting_2fa',
              progress: {
                commentsScanned: 0,
                uniqueParticipants: 0,
                avatarsSaved: 0,
                statusMessage: 'Informe o código de autenticação enviado pelo Instagram.',
              },
            })
            const code = await waitForTwoFactorCode(job.id)
            updateJob(job.id, {
              status: 'running',
              progress: {
                commentsScanned: 0,
                uniqueParticipants: 0,
                avatarsSaved: 0,
                statusMessage: 'Validando código de autenticação...',
              },
            })
            return code
          },
          (statusMessage) => {
            diagnostics?.log('login-status', { statusMessage })
            updateJob(job.id, {
              progress: { commentsScanned: 0, uniqueParticipants: 0, avatarsSaved: 0, statusMessage },
            })
          },
        )
        diagnostics.log('credential-login-complete')
        await page.goto(job.postUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 })
        await diagnostics.capture(page, 'after-login-goto')
        if (await needsLogin(page)) {
          diagnostics.log('login-still-required-after-credential-login', { url: page.url() })
          updateJob(job.id, { status: 'error', error: 'Login do Instagram não foi confirmado. Verifique as credenciais e tente novamente.' })
          return
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao autenticar no Instagram.'
        diagnostics.log('credential-login-failed', { error: message })
        updateJob(job.id, { status: 'error', error: message })
        return
      }
    }

    updateJob(job.id, {
      progress: { commentsScanned: 0, uniqueParticipants: 0, avatarsSaved: 0, statusMessage: 'Extraindo comentários...' },
    })

    const {
      participants: participantSet,
      chanceCounts,
      totalScanned,
      eligibleComments,
      duplicatesRemoved,
    } = await extractComments(
      page,
      (scanned, unique, msg) => {
        diagnostics?.log('progress', { scanned, unique, message: msg })
        updateJob(job.id, {
          progress: { commentsScanned: scanned, uniqueParticipants: unique, avatarsSaved: 0, statusMessage: msg },
        })
      },
      {
        settings: job.settings,
        diagnostics: {
          log: diagnostics.log,
          capture: diagnostics.capture,
        },
      },
    )

    const usernameArray = Array.from(participantSet)
    diagnostics.log('comments-extracted', {
      totalScanned,
      eligibleComments,
      uniqueParticipants: usernameArray.length,
      duplicatesRemoved,
      weightedDraw: job.settings?.countDuplicateCommentsAsChances === true,
      requiredCommentText: job.settings?.requiredCommentText ?? null,
    })

    updateJob(job.id, {
      progress: {
        commentsScanned: totalScanned,
        uniqueParticipants: usernameArray.length,
        avatarsSaved: 0,
        statusMessage: 'Baixando avatares...',
      },
    })

    const avatarMap = await downloadAvatars(page, usernameArray)
    const avatarsSaved = Array.from(avatarMap.values()).filter(Boolean).length
    diagnostics.log('avatars-downloaded', { avatarsSaved })

    const participants: Participant[] = usernameArray.map((username) => ({
      username,
      avatarPath: avatarMap.get(username) ?? null,
      chanceCount: job.settings?.countDuplicateCommentsAsChances === true
        ? Math.max(1, chanceCounts.get(username) ?? 1)
        : 1,
    }))

    const snapshotId = `${job.shortcode}-${Date.now()}`
    const snapshot: GiveawaySnapshot = {
      id: snapshotId,
      postUrl: job.postUrl,
      shortcode: job.shortcode,
      extractedAt: new Date().toISOString(),
      settings: job.settings,
      stats: {
        totalCommentsScanned: totalScanned,
        eligibleComments,
        duplicatesRemoved,
        uniqueParticipants: usernameArray.length,
        avatarsSaved,
      },
      participants,
      draws: [],
    }

    saveSnapshot(snapshot)
    diagnostics.log('snapshot-saved', { snapshotId })

    updateJob(job.id, {
      status: 'done',
      snapshotId,
      progress: {
        commentsScanned: totalScanned,
        uniqueParticipants: usernameArray.length,
        avatarsSaved,
        statusMessage: 'Extração concluída!',
      },
    })

    await diagnostics.capture(page, 'before-page-close')
    const keepOpenMs = Number(process.env.PLAYWRIGHT_KEEP_OPEN_MS ?? '60000')
    if (process.env.PLAYWRIGHT_HEADLESS !== 'true' && Number.isFinite(keepOpenMs) && keepOpenMs > 0) {
      diagnostics.log('keeping-page-open', { keepOpenMs })
      await page.waitForTimeout(keepOpenMs)
    }
    await page.close()
    pageForCleanup = null
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    diagnostics?.log('job-error', { error: message })
    if (pageForCleanup) {
      await diagnostics?.capture(pageForCleanup, 'job-error')
      const keepOpenMs = Number(process.env.PLAYWRIGHT_KEEP_OPEN_MS ?? '60000')
      if (process.env.PLAYWRIGHT_HEADLESS !== 'true' && Number.isFinite(keepOpenMs) && keepOpenMs > 0) {
        diagnostics?.log('keeping-error-page-open', { keepOpenMs })
        await pageForCleanup.waitForTimeout(keepOpenMs)
      }
    }
    updateJob(job.id, { status: 'error', error: message })
  } finally {
    clearTwoFactorChallenge(job.id)
    clearJobCredentials(job.id)
    await diagnostics?.stopTrace()
  }
}
