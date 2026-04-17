import { describe, it, expect } from 'vitest'
import { extractShortcode, normalizeInstagramUrl } from '../../server/lib/urlParser.js'

describe('extractShortcode', () => {
  it('extracts shortcode from /p/ URL', () => {
    expect(extractShortcode('https://www.instagram.com/p/ABC123/')).toBe('ABC123')
  })

  it('extracts shortcode from /reel/ URL', () => {
    expect(extractShortcode('https://www.instagram.com/reel/XYZ_789/')).toBe('XYZ_789')
  })

  it('extracts shortcode from /tv/ URL', () => {
    expect(extractShortcode('https://www.instagram.com/tv/SOMECODE/')).toBe('SOMECODE')
  })

  it('extracts shortcode from URL with query string', () => {
    expect(extractShortcode('https://www.instagram.com/p/ABC123/?utm_source=ig_web')).toBe('ABC123')
  })

  it('returns null for non-Instagram URL', () => {
    expect(extractShortcode('https://example.com/p/ABC123/')).toBeNull()
  })

  it('returns null for Instagram URL without post path', () => {
    expect(extractShortcode('https://www.instagram.com/username/')).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(extractShortcode('')).toBeNull()
  })
})

describe('normalizeInstagramUrl', () => {
  it('normalizes /p/ URL', () => {
    expect(normalizeInstagramUrl('https://www.instagram.com/p/ABC123/?foo=bar')).toBe(
      'https://www.instagram.com/p/ABC123/',
    )
  })

  it('normalizes /reel/ URL', () => {
    expect(normalizeInstagramUrl('https://www.instagram.com/reel/XYZ/')).toBe(
      'https://www.instagram.com/reel/XYZ/',
    )
  })

  it('returns original string for invalid URL', () => {
    const raw = 'not-an-instagram-url'
    expect(normalizeInstagramUrl(raw)).toBe(raw)
  })
})
