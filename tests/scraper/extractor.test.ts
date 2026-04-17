import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest'
import { chromium } from 'playwright'
import type { Browser, Page } from 'playwright'
import fs from 'fs'
import path from 'path'
import { extractComments } from '../../server/scraper/extractor.js'

describe('extractComments (fixture)', () => {
  let browser: Browser
  let page: Page

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true })
  })

  beforeEach(async () => {
    page = await browser.newPage()
  })

  afterEach(async () => {
    await page.close()
  })

  afterAll(async () => {
    await browser.close()
  })

  it('paginates comments through the Instagram API when media id is available', async () => {
    await page.route('https://www.instagram.com/p/API_TEST/', async (route) => {
      await route.fulfill({
        contentType: 'text/html',
        body: '<html><head><meta property="al:ios:url" content="instagram://media?id=123456"></head><body></body></html>',
      })
    })

    await page.route('https://www.instagram.com/api/v1/media/123456/comments/**', async (route, request) => {
      const url = new URL(request.url())
      const minId = url.searchParams.get('min_id')
      const body = minId
        ? {
            comments: [
              { user: { username: 'User1' } },
              { user: { username: 'user3' } },
            ],
            has_more_comments: false,
          }
        : {
            comments: [
              { user: { username: 'user1' } },
              { user: { username: 'user2' } },
            ],
            has_more_comments: true,
            next_min_id: 'cursor-2',
          }

      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(body),
      })
    })

    await page.goto('https://www.instagram.com/p/API_TEST/')

    const { participants, totalScanned, duplicatesRemoved } = await extractComments(page, () => { /* noop */ })

    expect(totalScanned).toBe(4)
    expect(duplicatesRemoved).toBe(1)
    expect(participants.size).toBe(3)
    expect(participants.has('user1')).toBe(true)
    expect(participants.has('user2')).toBe(true)
    expect(participants.has('user3')).toBe(true)
  }, 30_000)

  it('extracts unique usernames from fixture HTML', async () => {
    const fixturePath = path.resolve(__dirname, 'fixture.html')
    const html = fs.readFileSync(fixturePath, 'utf-8')
    await page.setContent(html)

    const { participants } = await extractComments(page, () => { /* noop */ })

    // user1 appears twice in DOM but maps to one unique username
    expect(participants.has('user1')).toBe(true)
    expect(participants.has('user2')).toBe(true)
    expect(participants.has('user3')).toBe(true)
    expect(participants.has('user4')).toBe(true)

    // After clicking "Load more comments", user5 and user6 should also appear
    expect(participants.has('user5')).toBe(true)
    expect(participants.has('user6')).toBe(true)

    // user1 appears twice but is counted once as a participant
    expect(participants.size).toBe(6)
  }, 30_000)

  it('filters API comments by required text and counts duplicate chances', async () => {
    await page.route('https://www.instagram.com/p/FILTER_TEST/', async (route) => {
      await route.fulfill({
        contentType: 'text/html',
        body: '<html><head><meta property="al:ios:url" content="instagram://media?id=987654"></head><body></body></html>',
      })
    })

    await page.route('https://www.instagram.com/api/v1/media/987654/comments/**', async (route) => {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          comments: [
            { user: { username: 'user1' }, text: 'Skyfit #1 confirmado' },
            { user: { username: 'user2' }, text: 'Outro comentario' },
            { user: { username: 'User1' }, text: 'quero participar skyfit #1' },
            { user: { username: 'user3' }, text: 'SKYFIT #1' },
          ],
          has_more_comments: false,
        }),
      })
    })

    await page.goto('https://www.instagram.com/p/FILTER_TEST/')

    const { participants, chanceCounts, totalScanned, eligibleComments, duplicatesRemoved } = await extractComments(
      page,
      () => { /* noop */ },
      {
        settings: {
          countDuplicateCommentsAsChances: true,
          requiredCommentText: 'skyfit #1',
        },
      },
    )

    expect(totalScanned).toBe(4)
    expect(eligibleComments).toBe(3)
    expect(duplicatesRemoved).toBe(1)
    expect(participants.size).toBe(2)
    expect(chanceCounts.get('user1')).toBe(2)
    expect(chanceCounts.get('user3')).toBe(1)
    expect(participants.has('user2')).toBe(false)
  }, 30_000)

  it('does not include empty strings or invalid entries', async () => {
    const fixturePath = path.resolve(__dirname, 'fixture.html')
    const html = fs.readFileSync(fixturePath, 'utf-8')
    await page.setContent(html)

    const { participants } = await extractComments(page, () => { /* noop */ })

    for (const username of participants) {
      expect(username).toBeTruthy()
      expect(username).not.toContain('/')
    }
  }, 30_000)
})
