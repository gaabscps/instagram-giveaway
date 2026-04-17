import type { Page } from 'playwright'
import https from 'https'
import http from 'http'
import fs from 'fs'
import path from 'path'

const AVATARS_DIR = path.resolve('data/avatars')

function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http
    const file = fs.createWriteStream(dest)
    proto
      .get(url, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          file.close()
          fs.unlink(dest, () => undefined)
          downloadFile(res.headers.location, dest).then(resolve).catch(reject)
          return
        }
        res.pipe(file)
        file.on('finish', () => file.close(() => resolve()))
        file.on('error', (err) => {
          fs.unlink(dest, () => undefined)
          reject(err)
        })
      })
      .on('error', (err) => {
        fs.unlink(dest, () => undefined)
        reject(err)
      })
  })
}

export async function downloadAvatars(
  page: Page,
  usernames: string[],
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>()

  for (const username of usernames) {
    const destPath = path.join(AVATARS_DIR, `${username}.jpg`)
    const relativePath = `data/avatars/${username}.jpg`

    if (fs.existsSync(destPath)) {
      result.set(username, relativePath)
      continue
    }

    try {
      // Find the comment node for this user and locate their avatar img
      const avatarUrl: string | null = await page.evaluate((uname) => {
        const anchors = Array.from(document.querySelectorAll(`a[href="/${uname}/"]`))
        for (const anchor of anchors) {
          // Look upward for a container, then find img
          const container = anchor.closest('li, article, div[role="button"], div') as HTMLElement | null
          if (!container) continue
          const img = container.querySelector<HTMLImageElement>(
            'img[src*="cdninstagram"], img[src*="fbcdn"]',
          )
          if (img?.src) return img.src
        }
        return null
      }, username)

      if (!avatarUrl) {
        result.set(username, null)
        continue
      }

      await downloadFile(avatarUrl, destPath)
      result.set(username, relativePath)
    } catch {
      result.set(username, null)
    }
  }

  return result
}
