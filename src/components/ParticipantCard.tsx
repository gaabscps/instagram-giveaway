import type { Participant } from '../types/index.ts'
import AvatarFallback from './AvatarFallback.tsx'

interface Props {
  participant: Participant
  highlighted?: boolean
}

export default function ParticipantCard({ participant, highlighted }: Props) {
  return (
    <div
      className={`flex h-16 items-center gap-3 rounded-lg border px-3 transition-all ${
        highlighted
          ? 'scale-[1.02] border-[#2f8cff] bg-[#2f8cff]/10 shadow-[0_0_22px_rgba(47,140,255,0.22)]'
          : 'border-white/10 bg-[#050505] hover:border-white/20 hover:bg-white/[0.04]'
      }`}
    >
      <AvatarFallback avatarPath={participant.avatarPath} username={participant.username} size={36} />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">@{participant.username}</span>
      {participant.chanceCount && participant.chanceCount > 1 && (
        <span className="rounded-md border border-[#2f8cff]/30 bg-[#2f8cff]/10 px-2 py-1 text-xs font-black text-[#9dccff]">
          {participant.chanceCount}x
        </span>
      )}
    </div>
  )
}
