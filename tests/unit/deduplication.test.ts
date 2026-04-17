import { describe, it, expect } from 'vitest'

function deduplicateUsernames(usernames: string[]): string[] {
  return Array.from(new Set(usernames.map((u) => u.toLowerCase())))
}

describe('deduplicateUsernames', () => {
  it('deduplicates same username in different cases', () => {
    const result = deduplicateUsernames(['User1', 'user1', 'USER1'])
    expect(result).toHaveLength(1)
    expect(result[0]).toBe('user1')
  })

  it('keeps distinct usernames', () => {
    const result = deduplicateUsernames(['alice', 'bob', 'charlie'])
    expect(result).toHaveLength(3)
  })

  it('handles mixed duplicates', () => {
    const result = deduplicateUsernames(['Alice', 'alice', 'Bob', 'bob', 'charlie'])
    expect(result).toHaveLength(3)
  })

  it('returns empty array for empty input', () => {
    expect(deduplicateUsernames([])).toHaveLength(0)
  })
})
