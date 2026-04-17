import { useState } from 'react'
import type { GiveawaySnapshot } from '../types/index.ts'
import ParticipantCard from './ParticipantCard.tsx'

interface Props {
  snapshot: GiveawaySnapshot
}

export default function ParticipantsList({ snapshot }: Props) {
  const [search, setSearch] = useState('')
  const weightedDraw = snapshot.settings?.countDuplicateCommentsAsChances === true
  const requiredText = snapshot.settings?.requiredCommentText

  const filtered = snapshot.participants.filter((p) =>
    p.username.includes(search.toLowerCase()),
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Base do sorteio</p>
          <h2 className="mt-1 text-2xl font-black text-white">
            {snapshot.stats.uniqueParticipants} participantes únicos
          </h2>
          <p className="mt-1 text-sm text-white/55">
            {snapshot.stats.totalCommentsScanned} comentários lidos
            {typeof snapshot.stats.eligibleComments === 'number' && snapshot.stats.eligibleComments !== snapshot.stats.totalCommentsScanned && (
              <> com {snapshot.stats.eligibleComments} válidos</>
            )}
            {snapshot.stats.duplicatesRemoved > 0 && weightedDraw && (
              <> com {snapshot.stats.duplicatesRemoved} chances extras</>
            )}
            {snapshot.stats.duplicatesRemoved > 0 && !weightedDraw && (
              <> com {snapshot.stats.duplicatesRemoved} duplicatas removidas</>
            )}
          </p>
          {(weightedDraw || requiredText) && (
            <p className="mt-2 text-xs font-semibold text-white/45">
              {weightedDraw ? 'Duplicados contam como chances extras.' : 'Sorteio por participantes únicos.'}
              {requiredText ? ` Filtro: "${requiredText}".` : ''}
            </p>
          )}
        </div>
        <input
          type="text"
          placeholder="Buscar participante..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-11 w-full rounded-lg border border-white/15 bg-[#050505] px-3 text-sm text-white placeholder-white/35 transition-colors focus:border-[#2f8cff] focus:outline-none focus:ring-2 focus:ring-[#2f8cff]/40 sm:w-64"
        />
      </div>

      <div className="grid max-h-[28rem] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((p) => (
          <ParticipantCard key={p.username} participant={p} />
        ))}
        {filtered.length === 0 && (
          <p className="py-4 text-center text-sm text-white/45 sm:col-span-2 lg:col-span-3">Nenhum resultado.</p>
        )}
      </div>
    </div>
  )
}
