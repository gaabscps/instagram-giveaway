import { chromium } from 'playwright'
import type { BrowserContext, Page } from 'playwright'
import path from 'path'
import type { InstagramCredentials } from '../store/auth.js'

const PROFILE_DIR = path.resolve('.local/instagram-profile')
const HEADLESS = process.env.PLAYWRIGHT_HEADLESS !== 'false'
const SLOW_MO = Number(process.env.PLAYWRIGHT_SLOW_MO_MS ?? '75')
const MANUAL_LOGIN_TIMEOUT_MS = Number(process.env.INSTAGRAM_LOGIN_TIMEOUT_MS ?? '900000')
const LOGIN_RESULT_TIMEOUT_MS = 60_000

let browserContext: BrowserContext | null = null

export async function getBrowser(): Promise<BrowserContext> {
  if (browserContext) return browserContext
  browserContext = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: HEADLESS,
    slowMo: Number.isFinite(SLOW_MO) ? SLOW_MO : 75,
    // Desktop viewport required — Instagram falls back to mobile layout below ~935px,
    // which has a completely different comment structure.
    viewport: { width: 1280, height: 900 },
    args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
  })
  return browserContext
}

export async function closeBrowser(): Promise<void> {
  if (browserContext) {
    await browserContext.close()
    browserContext = null
  }
}

export async function needsLogin(page: Page): Promise<boolean> {
  if (page.url().includes('accounts/login')) return true

  const cookies = await page.context().cookies('https://www.instagram.com')
  const hasSessionCookie = cookies.some((cookie) => cookie.name === 'sessionid' && cookie.value.length > 0)
  if (!hasSessionCookie) return true

  return page.evaluate(() => {
    const bodyText = document.body.innerText.toLowerCase()
    return bodyText.includes('never miss a post')
      || (bodyText.includes('log in') && bodyText.includes('sign up') && bodyText.includes('privacy policy'))
  }).catch(() => false)
}

export async function loginWithCredentials(
  page: Page,
  credentials: InstagramCredentials,
  requestTwoFactorCode: () => Promise<string>,
  onStatus: (message: string) => void,
): Promise<void> {
  onStatus('Autenticando no Instagram...')
  await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'domcontentloaded', timeout: 30_000 })
  await page.locator('input[name="username"]').fill(credentials.username, { timeout: 30_000 })
  await page.locator('input[name="password"]').fill(credentials.password, { timeout: 30_000 })
  await page.locator('button[type="submit"]').click()

  const outcome = await waitForLoginOutcome(page)
  if (outcome === 'logged-in') return
  if (outcome === 'invalid') {
    throw new Error('Usuário ou senha do Instagram inválidos.')
  }
  if (outcome !== 'two-factor') {
    throw new Error('Não foi possível confirmar o login no Instagram.')
  }

  onStatus('Instagram solicitou código de autenticação.')
  const code = await requestTwoFactorCode()
  onStatus('Validando código de autenticação...')
  await fillTwoFactorCode(page, code)

  const twoFactorOutcome = await waitForLoginOutcome(page)
  if (twoFactorOutcome === 'logged-in') return
  if (twoFactorOutcome === 'invalid') {
    throw new Error('Código de autenticação inválido ou expirado.')
  }
  throw new Error('Não foi possível confirmar o código de autenticação.')
}

async function waitForLoginOutcome(page: Page): Promise<'logged-in' | 'two-factor' | 'invalid' | 'unknown'> {
  const deadline = Date.now() + LOGIN_RESULT_TIMEOUT_MS

  while (Date.now() < deadline) {
    const cookies = await page.context().cookies('https://www.instagram.com')
    const hasSessionCookie = cookies.some((cookie) => cookie.name === 'sessionid' && cookie.value.length > 0)
    if (hasSessionCookie) return 'logged-in'

    const state = await page.evaluate(() => {
      const bodyText = document.body.innerText.toLowerCase()
      const hasVerificationInput = Boolean(
        document.querySelector('input[name="verificationCode"]')
          ?? document.querySelector('input[autocomplete="one-time-code"]')
          ?? document.querySelector('input[inputmode="numeric"]'),
      )

      return {
        url: window.location.href.toLowerCase(),
        bodyText,
        hasVerificationInput,
      }
    }).catch(() => null)

    if (state) {
      const asksForCode = state.hasVerificationInput
        || state.url.includes('two_factor')
        || state.bodyText.includes('enter the code')
        || state.bodyText.includes('security code')
        || state.bodyText.includes('verification code')
        || state.bodyText.includes('código de segurança')
        || state.bodyText.includes('código de confirmação')

      if (asksForCode) return 'two-factor'

      const invalidLogin = state.bodyText.includes('incorrect')
        || state.bodyText.includes('wrong password')
        || state.bodyText.includes('senha incorreta')
        || state.bodyText.includes('não pertence a uma conta')
        || state.bodyText.includes("doesn't belong to an account")

      if (invalidLogin) return 'invalid'
    }

    await page.waitForTimeout(750)
  }

  return 'unknown'
}

async function fillTwoFactorCode(page: Page, code: string): Promise<void> {
  const trimmedCode = code.trim()
  const codeInput = page.locator(
    'input[name="verificationCode"], input[autocomplete="one-time-code"], input[inputmode="numeric"], input[type="tel"], input[type="text"]',
  ).first()

  await codeInput.fill(trimmedCode, { timeout: 30_000 })

  const confirmButton = page.getByRole('button', {
    name: /confirm|continue|submit|avançar|continuar|confirmar|enviar/i,
  }).first()

  if (await confirmButton.count()) {
    await confirmButton.click()
    return
  }

  await page.keyboard.press('Enter')
}

export async function waitForManualLogin(page: Page): Promise<void> {
  // Reopen visible for manual login
  if (browserContext) {
    await browserContext.close()
    browserContext = null
  }
  browserContext = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    viewport: null,
    args: ['--disable-blink-features=AutomationControlled'],
  })
  const loginPage = await browserContext.newPage()
  await loginPage.goto('https://www.instagram.com/accounts/login/')
  const timeoutMs = Number.isFinite(MANUAL_LOGIN_TIMEOUT_MS) ? MANUAL_LOGIN_TIMEOUT_MS : 900_000
  console.log(`Aguardando login manual no Instagram (timeout: ${Math.round(timeoutMs / 60_000)} min)...`)
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const cookies = await browserContext.cookies('https://www.instagram.com')
    const hasSessionCookie = cookies.some((cookie) => cookie.name === 'sessionid' && cookie.value.length > 0)
    if (hasSessionCookie) break

    if (Date.now() > deadline) {
      throw new Error('Login manual não confirmado: cookie sessionid não encontrado')
    }

    await loginPage.waitForTimeout(1000)
  }
  // Switch back to headless after login
  await loginPage.close()
  // Use the persistent context as-is (session saved in profile)
  // Pass the original page back to headless context via new instance
  await browserContext.close()
  browserContext = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: HEADLESS,
    slowMo: Number.isFinite(SLOW_MO) ? SLOW_MO : 75,
    viewport: { width: 1280, height: 900 },
    args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
  })
  // Navigate the original page reference is now stale — caller must open a new page
  await page.close().catch(() => undefined)
}
