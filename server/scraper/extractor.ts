import type { Page } from 'playwright'
import type { ExtractionSettings } from '../types/index.js'

const MAX_UNIQUE_PARTICIPANTS = 5000
const MAX_STALE_CYCLES = 6
const MAX_API_PAGES = 500
const MAX_API_STALE_PAGES = 3
const INSTAGRAM_WEB_APP_ID = '936619743392459'
const SHORTCODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

type CursorParam = 'min_id' | 'max_id'

interface PaginationCursor {
  param: CursorParam
  value: string
}

interface ApiCommentPage {
  entries: CommentEntry[]
  topLevelCount: number
  nestedCount: number
  reportedChildCommentCount: number
  hasMore: boolean
  nextCursor: PaginationCursor | null
}

interface CommentEntry {
  username: string
  text: string
}

interface BrowserFetchResult {
  ok: boolean
  status: number
  text: string
}

interface FetchCommentsPageResult {
  page: ApiCommentPage | null
  status: number | null
  url: string
  textPreview?: string
  error?: string
}

export interface ExtractionDiagnostics {
  log: (event: string, data?: Record<string, unknown>) => void
  capture?: (page: Page, label: string) => Promise<void>
}

export interface ExtractionOptions {
  diagnostics?: ExtractionDiagnostics
  settings?: ExtractionSettings
}

export interface ExtractionResult {
  participants: Set<string>
  chanceCounts: Map<string, number>
  totalScanned: number
  eligibleComments: number
  duplicatesRemoved: number
}

// All page.evaluate() callbacks must contain ZERO named function assignments
// (no `function foo(){}` and no `const foo = () => {}`).
// tsx/esbuild with keepNames:true wraps them with __name() which does not exist
// in the browser context.

function normalizeUsername(username: string): string | null {
  const normalized = username.trim().replace(/^@/, '').toLowerCase()
  if (!/^[a-z0-9._]+$/.test(normalized)) return null
  return normalized
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key]
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

function readBoolean(record: Record<string, unknown>, key: string): boolean {
  return record[key] === true
}

function readNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function extractUsernameFromComment(comment: unknown): string | null {
  const record = asRecord(comment)
  if (!record) return null

  const userRecord = asRecord(record.user)
  const username = (userRecord ? readString(userRecord, 'username') : null)
    ?? readString(record, 'username')

  return username ? normalizeUsername(username) : null
}

function extractCommentText(comment: Record<string, unknown>): string {
  return readString(comment, 'text')
    ?? readString(comment, 'comment')
    ?? readString(comment, 'comment_text')
    ?? readString(comment, 'body')
    ?? ''
}

function extractEntriesFromCommentTree(comment: unknown): CommentEntry[] {
  const record = asRecord(comment)
  if (!record) return []

  const entries: CommentEntry[] = []
  const username = extractUsernameFromComment(record)
  if (username) entries.push({ username, text: extractCommentText(record) })

  const childKeys = [
    'preview_child_comments',
    'child_comments',
    'inline_child_comments',
    'threaded_comments',
    'children',
  ]

  for (const key of childKeys) {
    const value = record[key]
    if (!Array.isArray(value)) continue

    for (const child of value) {
      entries.push(...extractEntriesFromCommentTree(child))
    }
  }

  const repliesRecord = asRecord(record.replies)
  const replyComments = repliesRecord?.comments
  if (Array.isArray(replyComments)) {
    for (const child of replyComments) {
      entries.push(...extractEntriesFromCommentTree(child))
    }
  }

  return entries
}

function countReportedChildComments(comments: unknown[]): number {
  return comments.reduce<number>((total, comment) => {
    const record = asRecord(comment)
    if (!record) return total

    return total
      + readNumber(record, 'child_comment_count')
      + readNumber(record, 'num_tail_child_comments')
      + readNumber(record, 'num_head_child_comments')
  }, 0)
}

function parseShortcodeFromUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl)
    const match = url.pathname.match(/^\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)\/?/)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

function shortcodeToMediaId(shortcode: string): string | null {
  let mediaId = 0n

  for (const char of shortcode) {
    const index = SHORTCODE_ALPHABET.indexOf(char)
    if (index === -1) return null
    mediaId = mediaId * 64n + BigInt(index)
  }

  return mediaId.toString()
}

async function getPostMediaId(page: Page): Promise<string | null> {
  const mediaIdFromMeta = await page.evaluate(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[property="al:ios:url"]')
      ?? document.querySelector<HTMLMetaElement>('meta[name="al:ios:url"]')
    const content = meta?.content ?? ''
    const match = content.match(/media\?id=(\d+)/)
    return match?.[1] ?? null
  }).catch(() => null)

  if (mediaIdFromMeta) return mediaIdFromMeta

  const shortcode = parseShortcodeFromUrl(page.url())
  return shortcode ? shortcodeToMediaId(shortcode) : null
}

async function getReportedCommentCount(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const html = document.documentElement.innerHTML
    const match = html.match(/"comment_count":(\d+)/)
    return match ? Number(match[1]) : null
  }).catch(() => null)
}

async function getCsrfToken(page: Page): Promise<string | null> {
  const cookies = await page.context().cookies('https://www.instagram.com')
  return cookies.find((cookie) => cookie.name === 'csrftoken')?.value ?? null
}

function parseApiCommentPage(payload: unknown): ApiCommentPage | null {
  const record = asRecord(payload)
  if (!record) return null

  const comments = Array.isArray(record.comments)
    ? record.comments
    : Array.isArray(record.items)
      ? record.items
      : null

  if (!comments) return null

  const entries = comments.flatMap(extractEntriesFromCommentTree)
  const topLevelCount = comments.length
  const nestedCount = Math.max(0, entries.length - topLevelCount)

  const nextMinId = readString(record, 'next_min_id')
  const nextMaxId = readString(record, 'next_max_id')
  const nextCursor = nextMinId
    ? { param: 'min_id' as const, value: nextMinId }
    : nextMaxId
      ? { param: 'max_id' as const, value: nextMaxId }
      : null

  return {
    entries,
    topLevelCount,
    nestedCount,
    reportedChildCommentCount: countReportedChildComments(comments),
    hasMore: readBoolean(record, 'has_more_comments') || readBoolean(record, 'more_available') || nextCursor !== null,
    nextCursor,
  }
}

async function fetchCommentsPage(
  page: Page,
  mediaId: string,
  cursor: PaginationCursor | null,
): Promise<FetchCommentsPageResult> {
  const endpoint = new URL(`/api/v1/media/${mediaId}/comments/`, 'https://www.instagram.com')
  endpoint.searchParams.set('can_support_threading', 'true')
  endpoint.searchParams.set('permalink_enabled', 'false')

  if (cursor) {
    endpoint.searchParams.set(cursor.param, cursor.value)
  }

  const csrfToken = await getCsrfToken(page)

  const result = await page.evaluate(async ({ url, csrfToken, appId }): Promise<BrowserFetchResult> => {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'x-ig-app-id': appId,
      'x-requested-with': 'XMLHttpRequest',
    }

    if (csrfToken) {
      headers['x-csrftoken'] = csrfToken
    }

    const response = await fetch(url, {
      credentials: 'include',
      headers,
    })

    return {
      ok: response.ok,
      status: response.status,
      text: await response.text(),
    }
  }, { url: endpoint.toString(), csrfToken, appId: INSTAGRAM_WEB_APP_ID }).catch(() => null)

  if (!result) {
    return {
      page: null,
      status: null,
      url: endpoint.toString(),
      error: 'browser-fetch-failed',
    }
  }

  if (!result.ok) {
    return {
      page: null,
      status: result.status,
      url: endpoint.toString(),
      textPreview: result.text.slice(0, 500),
      error: 'non-ok-response',
    }
  }

  try {
    return {
      page: parseApiCommentPage(JSON.parse(result.text)),
      status: result.status,
      url: endpoint.toString(),
      textPreview: result.text.slice(0, 500),
    }
  } catch {
    return {
      page: null,
      status: result.status,
      url: endpoint.toString(),
      textPreview: result.text.slice(0, 500),
      error: 'json-parse-failed',
    }
  }
}

async function extractCommentsFromApi(
  page: Page,
  onProgress: (scanned: number, unique: number, msg: string) => void,
  diagnostics?: ExtractionDiagnostics,
  settings?: ExtractionSettings,
): Promise<ExtractionResult | null> {
  const mediaId = await getPostMediaId(page)
  const reportedCommentCount = await getReportedCommentCount(page)
  diagnostics?.log('api-media-id', {
    mediaId,
    reportedCommentCount,
    pageUrl: page.url(),
  })

  if (!mediaId) return null

  const participants = new Set<string>()
  const chanceCounts = new Map<string, number>()
  let totalScanned = 0
  let eligibleComments = 0
  let stalePages = 0
  let cursor: PaginationCursor | null = null
  const requiredText = settings?.requiredCommentText?.toLowerCase().trim() ?? ''

  for (let pageNumber = 1; pageNumber <= MAX_API_PAGES; pageNumber++) {
    const result = await fetchCommentsPage(page, mediaId, cursor)
    const commentPage = result.page

    diagnostics?.log('api-comments-page', {
      pageNumber,
      status: result.status,
      cursorParam: cursor?.param ?? null,
      cursorValue: cursor?.value ?? null,
      url: result.url,
      parsed: commentPage !== null,
      comments: commentPage?.entries.length ?? 0,
      topLevelComments: commentPage?.topLevelCount ?? 0,
      nestedComments: commentPage?.nestedCount ?? 0,
      reportedChildCommentCount: commentPage?.reportedChildCommentCount ?? 0,
      hasMore: commentPage?.hasMore ?? null,
      nextCursorParam: commentPage?.nextCursor?.param ?? null,
      nextCursorValue: commentPage?.nextCursor?.value ?? null,
      error: result.error ?? null,
      textPreview: result.error ? result.textPreview ?? null : null,
    })

    if (!commentPage) {
      if (totalScanned === 0) return null
      onProgress(totalScanned, participants.size, 'API de comentários interrompida; usando dados já coletados')
      break
    }

    let newParticipants = 0
    let newEligibleComments = 0
    for (const entry of commentPage.entries) {
      totalScanned++
      if (requiredText && !entry.text.toLowerCase().includes(requiredText)) continue

      eligibleComments++
      newEligibleComments++
      const username = entry.username
      const before = participants.size
      participants.add(username)
      chanceCounts.set(username, (chanceCounts.get(username) ?? 0) + 1)
      if (participants.size > before) newParticipants++
    }

    onProgress(
      totalScanned,
      participants.size,
      requiredText
        ? `API de comentários... +${newEligibleComments} válidos, +${newParticipants} participantes`
        : `API de comentários... +${commentPage.entries.length} comentários, +${newParticipants} participantes`,
    )

    if (participants.size >= MAX_UNIQUE_PARTICIPANTS) break

    if (commentPage.entries.length === 0) {
      stalePages++
      if (stalePages >= MAX_API_STALE_PAGES) break
    } else {
      stalePages = 0
    }

    if (!commentPage.hasMore || !commentPage.nextCursor) break
    cursor = commentPage.nextCursor
  }

  return {
    participants,
    chanceCounts,
    totalScanned,
    eligibleComments,
    duplicatesRemoved: Math.max(0, eligibleComments - participants.size),
  }
}

async function getDomDiagnostics(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll<HTMLElement>('button, span[role="button"]'))
      .slice(0, 30)
      .map((element) => element.innerText?.trim() ?? element.textContent?.trim() ?? '')
      .filter(Boolean)

    const scrollables = Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .filter((element) => {
        const style = getComputedStyle(element)
        const canScroll = style.overflowY === 'scroll' || style.overflowY === 'auto'
        return canScroll && element.scrollHeight > element.clientHeight + 20
      })
      .slice(0, 12)
      .map((element) => {
        const rect = element.getBoundingClientRect()
        return {
          tag: element.tagName.toLowerCase(),
          role: element.getAttribute('role'),
          className: typeof element.className === 'string' ? element.className.slice(0, 160) : '',
          text: (element.innerText ?? element.textContent ?? '').trim().slice(0, 120),
          scrollTop: element.scrollTop,
          scrollHeight: element.scrollHeight,
          clientHeight: element.clientHeight,
          rect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        }
      })

    return {
      url: location.href,
      title: document.title,
      articleCount: document.querySelectorAll('article').length,
      ulCount: document.querySelectorAll('ul').length,
      liCount: document.querySelectorAll('ul li').length,
      profileAnchorCount: document.querySelectorAll('a[href^="/"][href$="/"]').length,
      buttonTexts: buttons,
      scrollables,
      bodyTextPreview: document.body.innerText.slice(0, 500),
    }
  }).catch((error: unknown) => ({ error: String(error) }))
}

async function extractHrefs(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // Walk up from the first <ul> to find the scrollable side-panel (reels).
    // Logic inlined to avoid named function assignments that esbuild wraps with __name().
    const ul = document.querySelector('ul')
    let root: Element = document.querySelector('article') ?? document.body

    const scrollableRoots = Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .map((element) => {
        const style = getComputedStyle(element)
        const rect = element.getBoundingClientRect()
        const anchors = Array.from(element.querySelectorAll<HTMLAnchorElement>('a[href]'))
          .filter((anchor) => /^\/[^/]+\/$/.test(anchor.getAttribute('href') ?? ''))

        return {
          element,
          anchorCount: anchors.length,
          isScrollable: (style.overflowY === 'scroll' || style.overflowY === 'auto')
            && element.scrollHeight > element.clientHeight + 20,
          isVisible: rect.width > 0
            && rect.height > 0
            && rect.bottom > 0
            && rect.top < window.innerHeight,
        }
      })
      .filter((candidate) => candidate.isScrollable && candidate.isVisible && candidate.anchorCount > 0)
      .sort((a, b) => b.anchorCount - a.anchorCount)

    if (scrollableRoots[0]) {
      root = scrollableRoots[0].element
    }

    if (ul) {
      let cur: Element | null = ul.parentElement
      while (cur && cur !== document.body) {
        const s = getComputedStyle(cur)
        if (
          (s.overflowY === 'scroll' || s.overflowY === 'auto') &&
          cur.scrollHeight > cur.clientHeight + 20
        ) {
          root = cur
          break
        }
        cur = cur.parentElement
      }
    }

    return Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]'))
      .map(a => a.getAttribute('href') ?? '')
      .filter(h => /^\/[^/]+\/$/.test(h))
  })
}

async function scrollDown(page: Page): Promise<string> {
  const containerScroll = await page.evaluate(() => {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .map((element) => {
        const style = getComputedStyle(element)
        const rect = element.getBoundingClientRect()
        const anchors = Array.from(element.querySelectorAll<HTMLAnchorElement>('a[href]'))
          .filter((anchor) => /^\/[^/]+\/$/.test(anchor.getAttribute('href') ?? ''))

        return {
          element,
          anchorCount: anchors.length,
          scrollableDistance: element.scrollHeight - element.clientHeight,
          isScrollable: (style.overflowY === 'scroll' || style.overflowY === 'auto')
            && element.scrollHeight > element.clientHeight + 20,
          isVisible: rect.width > 0
            && rect.height > 0
            && rect.bottom > 0
            && rect.top < window.innerHeight,
        }
      })
      .filter((candidate) => candidate.isScrollable && candidate.isVisible && candidate.anchorCount > 0)
      .sort((a, b) => {
        if (b.anchorCount !== a.anchorCount) return b.anchorCount - a.anchorCount
        return b.scrollableDistance - a.scrollableDistance
      })

    const candidate = candidates[0]
    if (!candidate) return null

    const { element } = candidate
    const before = element.scrollTop
    const delta = Math.max(Math.round(element.clientHeight * 0.9), 450)
    element.scrollTop = Math.min(element.scrollTop + delta, element.scrollHeight)
    const after = element.scrollTop
    const rect = element.getBoundingClientRect()

    return {
      anchorCount: candidate.anchorCount,
      before,
      after,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      rect: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      },
    }
  })

  if (containerScroll) {
    const x = containerScroll.rect.x + containerScroll.rect.width / 2
    const y = containerScroll.rect.y + Math.min(containerScroll.rect.height - 8, Math.max(8, containerScroll.rect.height / 2))

    await page.mouse.move(x, y)
    await page.mouse.wheel(0, 650)

    return `comments-container:${containerScroll.before}->${containerScroll.after}/${containerScroll.scrollHeight}`
  }

  // Regular post layout fallback when comments are part of the document itself.
  await page.evaluate(() => window.scrollBy(0, Math.max(window.innerHeight, 800)))
  return 'window'
}

export async function extractComments(
  page: Page,
  onProgress: (scanned: number, unique: number, msg: string) => void,
  options: ExtractionOptions = {},
): Promise<ExtractionResult> {
  const { diagnostics } = options
  const apiResult = await extractCommentsFromApi(page, onProgress, diagnostics, options.settings)
  if (apiResult) return apiResult

  diagnostics?.log('api-fallback-to-dom', {
    url: page.url(),
    dom: await getDomDiagnostics(page),
  })
  await diagnostics?.capture?.(page, 'api-fallback-to-dom')

  const seenHrefs = new Set<string>()
  const participants = new Set<string>()
  const chanceCounts = new Map<string, number>()
  let staleCycles = 0

  // Expand collapsed comment section if present
  try {
    const viewAllBtn = page
      .locator('button, span[role="button"]')
      .filter({ hasText: /ver todos os coment|view all \d+ comment/i })
      .first()
    if (await viewAllBtn.isVisible({ timeout: 3000 })) {
      await viewAllBtn.click()
      diagnostics?.log('dom-click-view-all')
      await page.waitForTimeout(2000)
    }
  } catch { /* not present */ }

  for (;;) {
    // Click any visible "load more comments" buttons
    let clickedAny = false
    try {
      const btns = page
        .locator('button, span[role="button"]')
        .filter({ hasText: /load more comments|carregar mais coment|ver mais coment/i })
      const n = await btns.count()
      for (let i = 0; i < n; i++) {
        try {
          if (await btns.nth(i).isVisible({ timeout: 1000 })) {
            await btns.nth(i).click({ timeout: 2000 })
            diagnostics?.log('dom-click-load-more', { index: i })
            clickedAny = true
            await page.waitForTimeout(600)
          }
        } catch { /* button may have disappeared */ }
      }
    } catch { /* no buttons */ }

    if (clickedAny) await page.waitForTimeout(1500)

    const scrollMethod = await scrollDown(page)
    await page.waitForTimeout(2000)

    const hrefs = await extractHrefs(page)

    let newInCycle = 0
    for (const href of hrefs) {
      if (!seenHrefs.has(href)) {
        seenHrefs.add(href)
        newInCycle++
        const username = normalizeUsername(href.replace(/\//g, ''))
        if (username) {
          participants.add(username)
          chanceCounts.set(username, 1)
        }
      }
    }

    const msg = newInCycle > 0
      ? `Rolando... +${newInCycle} novos (${scrollMethod})`
      : `Aguardando... (estagnado ${staleCycles + 1}/${MAX_STALE_CYCLES})`

    const domDiagnostics = newInCycle === 0 || staleCycles === 0
      ? await getDomDiagnostics(page)
      : null

    diagnostics?.log('dom-cycle', {
      hrefs: hrefs.length,
      seen: seenHrefs.size,
      uniqueParticipants: participants.size,
      newInCycle,
      staleCycle: newInCycle === 0 ? staleCycles + 1 : 0,
      scrollMethod,
      dom: domDiagnostics,
    })

    onProgress(seenHrefs.size, participants.size, msg)

    if (newInCycle === 0) {
      staleCycles++
      await diagnostics?.capture?.(page, `dom-stale-${staleCycles}`)
      if (staleCycles >= MAX_STALE_CYCLES) break
    } else {
      staleCycles = 0
    }

    if (participants.size >= MAX_UNIQUE_PARTICIPANTS) break
  }

  const totalScanned = seenHrefs.size
  const eligibleComments = options.settings?.requiredCommentText ? 0 : totalScanned
  const eligibleParticipants = options.settings?.requiredCommentText ? new Set<string>() : participants
  const eligibleChanceCounts = options.settings?.requiredCommentText ? new Map<string, number>() : chanceCounts
  return {
    participants: eligibleParticipants,
    chanceCounts: eligibleChanceCounts,
    totalScanned,
    eligibleComments,
    duplicatesRemoved: Math.max(0, eligibleComments - eligibleParticipants.size),
  }
}
