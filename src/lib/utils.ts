const INSTAGRAM_POST_REGEX = /instagram\.com\/(p|reel|tv)\/([A-Za-z0-9_-]+)/

export function isValidInstagramUrl(url: string): boolean {
  return INSTAGRAM_POST_REGEX.test(url)
}

export function getInitials(username: string): string {
  return username.slice(0, 2).toUpperCase()
}

export function avatarSrc(avatarPath: string | null): string | null {
  if (!avatarPath) return null
  const basename = avatarPath.split('/').pop()
  return `/avatars/${basename}`
}

const AVATAR_COLORS = [
  'bg-[#b9163f]',
  'bg-[#2f8cff]',
  'bg-[#8f1233]',
  'bg-[#064db5]',
  'bg-[#3a3a3a]',
  'bg-[#6f0f2b]',
]

export function avatarColor(username: string): string {
  return AVATAR_COLORS[username.charCodeAt(0) % AVATAR_COLORS.length]
}
