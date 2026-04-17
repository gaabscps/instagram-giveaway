import fs from 'fs'
import path from 'path'
import type { BrowserContext, Page, Response } from 'playwright'

export interface ScraperDiagnostics {
  dir: string
  log: (event: string, data?: Record<string, unknown>) => void
  capture: (page: Page, label: string) => Promise<void>
  stopTrace: () => Promise<void>
}

function sanitizeLabel(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '')
}

function preview(value: string, maxLength = 500): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value
}

function isRelevantResponse(response: Response): boolean {
  const url = response.url()
  return url.includes('/comments/')
    || url.includes('/graphql/query')
    || url.includes('/api/v1/media/')
    || url.includes('/web/comments')
}

export async function createScraperDiagnostics(
  context: BrowserContext,
  jobId: string,
): Promise<ScraperDiagnostics> {
  const dir = path.resolve('logs/extractions', jobId)
  const logPath = path.join(dir, 'events.jsonl')

  fs.mkdirSync(dir, { recursive: true })

  const log = (event: string, data: Record<string, unknown> = {}) => {
    const entry = {
      ts: new Date().toISOString(),
      event,
      ...data,
    }
    const line = `${JSON.stringify(entry)}\n`
    fs.appendFileSync(logPath, line, 'utf-8')
    console.log(`[scraper:${jobId}] ${event}`, Object.keys(data).length > 0 ? JSON.stringify(data) : '')
  }

  await context.tracing.start({ screenshots: true, snapshots: true, sources: true })
    .then(() => log('trace-started'))
    .catch((error: unknown) => log('trace-start-failed', { error: String(error) }))

  return {
    dir,
    log,
    capture: async (page, label) => {
      const safeLabel = sanitizeLabel(label)
      const screenshotPath = path.join(dir, `${safeLabel}.png`)
      const htmlPath = path.join(dir, `${safeLabel}.html`)

      await page.screenshot({ path: screenshotPath, fullPage: true })
        .then(() => log('screenshot-saved', { label, path: screenshotPath }))
        .catch((error: unknown) => log('screenshot-failed', { label, error: String(error) }))

      await page.content()
        .then((html) => fs.writeFileSync(htmlPath, html, 'utf-8'))
        .then(() => log('html-saved', { label, path: htmlPath }))
        .catch((error: unknown) => log('html-save-failed', { label, error: String(error) }))
    },
    stopTrace: async () => {
      const tracePath = path.join(dir, 'trace.zip')
      await context.tracing.stop({ path: tracePath })
        .then(() => log('trace-saved', { path: tracePath }))
        .catch((error: unknown) => log('trace-stop-failed', { error: String(error) }))
    },
  }
}

export function attachPageDiagnostics(page: Page, diagnostics: ScraperDiagnostics): void {
  page.on('console', (message) => {
    diagnostics.log('browser-console', {
      type: message.type(),
      text: preview(message.text()),
    })
  })

  page.on('pageerror', (error) => {
    diagnostics.log('browser-page-error', { error: String(error) })
  })

  page.on('requestfailed', (request) => {
    diagnostics.log('request-failed', {
      method: request.method(),
      url: request.url(),
      failure: request.failure()?.errorText ?? null,
    })
  })

  page.on('response', (response) => {
    if (!isRelevantResponse(response)) return

    diagnostics.log('response', {
      status: response.status(),
      url: response.url(),
    })
  })

  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) return
    diagnostics.log('main-frame-navigated', { url: frame.url() })
  })
}
