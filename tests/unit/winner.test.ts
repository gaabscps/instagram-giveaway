import { describe, it, expect } from 'vitest'
import type { Participant } from '../../server/types/index.js'

function selectWinner(
  participants: Participant[],
  random: (max: number) => number,
): Participant {
  if (participants.length === 0) throw new Error('No participants')
  return participants[random(participants.length)]
}

const makeParticipant = (username: string): Participant => ({ username, avatarPath: null })

describe('selectWinner', () => {
  const participants = [
    makeParticipant('alice'),
    makeParticipant('bob'),
    makeParticipant('charlie'),
  ]

  it('returns first participant when random returns 0', () => {
    expect(selectWinner(participants, () => 0)).toEqual(makeParticipant('alice'))
  })

  it('returns last participant when random returns last index', () => {
    expect(selectWinner(participants, (max) => max - 1)).toEqual(makeParticipant('charlie'))
  })

  it('returns the only participant when there is one', () => {
    const single = [makeParticipant('only')]
    expect(selectWinner(single, () => 0)).toEqual(makeParticipant('only'))
  })

  it('throws when participants array is empty', () => {
    expect(() => selectWinner([], () => 0)).toThrow('No participants')
  })
})
