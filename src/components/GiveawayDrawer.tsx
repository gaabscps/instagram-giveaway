import { useEffect, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import type { Participant } from '../types/index.ts'
import ParticipantCard from './ParticipantCard.tsx'
import AvatarFallback from './AvatarFallback.tsx'

interface Props {
  participants: Participant[]
  animating: boolean
  winner: Participant | null
  targetWinner: Participant | null
  onClose: () => void
}

const ANIMATION_DURATION = 10_000
const VISIBLE_COUNT = 7

export default function GiveawayDrawer({ participants, animating, winner, targetWinner, onClose }: Props) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [progressPercent, setProgressPercent] = useState(0)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startRef = useRef<number>(0)
  const targetIndexRef = useRef(-1)

  useEffect(() => {
    targetIndexRef.current = targetWinner
      ? participants.findIndex((participant) => participant.username === targetWinner.username)
      : -1
  }, [participants, targetWinner])

  useEffect(() => {
    if (!animating || participants.length === 0) return

    startRef.current = Date.now()
    setProgressPercent(0)
    setActiveIndex(0)

    function roll() {
      const elapsed = Date.now() - startRef.current
      const progress = Math.min(elapsed / ANIMATION_DURATION, 1)

      const eased = 1 - Math.pow(1 - progress, 3)
      const nextInterval = 80 + eased * 640
      setProgressPercent(Math.round(progress * 100))

      setActiveIndex((current) => {
        const targetIndex = targetIndexRef.current
        if (progress > 0.9 && targetIndex >= 0) return targetIndex
        return (current + 1) % participants.length
      })

      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current)
      if (elapsed < ANIMATION_DURATION) {
        timeoutRef.current = setTimeout(roll, nextInterval)
      }
    }

    roll()

    return () => {
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current)
    }
  }, [animating, participants])

  useEffect(() => {
    if (!winner || animating) return

    setProgressPercent(100)

    const colors = ['#2f8cff', '#b9163f', '#ffffff']
    const timers = [
      window.setTimeout(() => confetti({ particleCount: 90, spread: 70, origin: { x: 0.2, y: 0.45 }, colors }), 0),
      window.setTimeout(() => confetti({ particleCount: 120, spread: 90, origin: { x: 0.5, y: 0.35 }, colors }), 180),
      window.setTimeout(() => confetti({ particleCount: 90, spread: 70, origin: { x: 0.8, y: 0.45 }, colors }), 360),
    ]

    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [winner, animating])

  const show = animating || winner !== null
  const displayed = getRollingWindow(participants, activeIndex, VISIBLE_COUNT)
  const highlightedIndex = Math.floor(displayed.length / 2)
  const highlightedParticipant = participants[activeIndex] ?? displayed[highlightedIndex] ?? displayed[0] ?? null
  const totalChances = participants.reduce((total, participant) => total + (participant.chanceCount ?? 1), 0)
  const baseLabel = totalChances > participants.length
    ? `${totalChances} chances`
    : `${participants.length} participantes`

  if (!show) return null

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex min-h-full items-start justify-center py-4 sm:items-center">
        <div className="w-full max-w-3xl space-y-5 rounded-lg border border-[#2f8cff]/30 bg-[#050505] p-5 shadow-2xl shadow-black/50 sm:p-6">
        {animating && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Sorteio ao vivo</p>
                <h2 className="mt-1 text-2xl font-black text-white">Selecionando vencedor</h2>
              </div>
              <div className="rounded-md border border-white/10 px-3 py-2 text-right">
                <div className="text-xs font-bold text-white">{baseLabel}</div>
                <div className="text-[11px] text-white/50">Base final</div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(240px,0.8fr)]">
              <div className="draw-stage rounded-lg border border-[#2f8cff]/40 bg-[#0a0a0a] p-5">
                <div className="relative z-10 flex min-h-72 flex-col items-center justify-center text-center">
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-[#2f8cff]">Em destaque</p>
                  <div className="mt-5 rounded-full border border-[#2f8cff]/50 bg-[#111] p-2 shadow-[0_0_30px_rgba(47,140,255,0.18)]">
                    {highlightedParticipant && (
                      <AvatarFallback
                        avatarPath={highlightedParticipant.avatarPath}
                        username={highlightedParticipant.username}
                        size={96}
                      />
                    )}
                  </div>
                  <p className="mt-5 max-w-full truncate text-2xl font-black text-white">
                    {highlightedParticipant ? `@${highlightedParticipant.username}` : 'Preparando sorteio'}
                  </p>
                  <p className="mt-2 text-sm font-medium text-white/55">Aguarde o resultado final.</p>

                  <div className="mt-7 w-full">
                    <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-[0.12em] text-white/55">
                      <span>Progresso</span>
                      <span>{progressPercent}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-md bg-white/10">
                      <div
                        className="h-full rounded-md bg-[#2f8cff] transition-[width] duration-200 ease-out"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/45">Participantes</p>
                <div className="draw-track max-h-72 space-y-2 overflow-hidden sm:max-h-[27rem]">
                  {displayed.map((p, i) => (
                    <ParticipantCard
                      key={`${activeIndex}-${p.username}-${i}`}
                      participant={p}
                      highlighted={i === highlightedIndex}
                    />
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {!animating && winner && (
          <>
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Resultado</p>
              <h2 className="mt-1 text-2xl font-black text-white">Vencedor Skyfit</h2>
            </div>
            <div className="winner-reveal flex flex-col items-center gap-4 rounded-lg border border-[#2f8cff]/40 bg-[#0a0a0a] px-4 py-8 text-center">
              <div className="rounded-full border border-[#2f8cff]/60 bg-[#111] p-2 shadow-[0_0_34px_rgba(47,140,255,0.22)]">
                <AvatarFallback avatarPath={winner.avatarPath} username={winner.username} size={104} />
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#2f8cff]">Vencedor</p>
                <p className="mt-2 text-3xl font-black text-white">@{winner.username}</p>
              </div>
              <p className="text-sm font-medium text-white/50">Base final: {baseLabel}.</p>
            </div>
            <button
              onClick={onClose}
              className="h-12 w-full rounded-lg bg-[#b9163f] text-sm font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#d52350]"
            >
              Fechar
            </button>
          </>
        )}
        </div>
      </div>
    </div>
  )
}

function getRollingWindow(participants: Participant[], activeIndex: number, count: number) {
  const total = participants.length
  if (total === 0) return []

  const visibleCount = Math.min(count, total)
  const highlightedIndex = Math.floor(visibleCount / 2)

  return Array.from({ length: visibleCount }, (_, offset) => {
    const index = (activeIndex - highlightedIndex + offset + total) % total
    return participants[index]
  })
}
