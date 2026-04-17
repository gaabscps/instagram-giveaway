const INSTAGRAM_POST_REGEX = /instagram\.com\/(p|reel|tv)\/([A-Za-z0-9_-]+)/

export function extractShortcode(url: string): string | null {
  const match = url.match(INSTAGRAM_POST_REGEX)
  return match ? match[2] : null
}

export function normalizeInstagramUrl(raw: string): string {
  const match = raw.match(INSTAGRAM_POST_REGEX)
  if (!match) return raw
  return `https://www.instagram.com/${match[1]}/${match[2]}/`
}
