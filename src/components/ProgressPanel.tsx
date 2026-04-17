import type { Job } from '../types/index.ts'

interface Props {
  job: Job
}

export default function ProgressPanel({ job }: Props) {
  const isError = job.status === 'error'

  return (
    <div className={`rounded-lg p-4 space-y-4 ${isError ? 'border border-red-500/40 bg-red-950/60' : 'border border-[#2f8cff]/25 bg-[#111]'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Processamento</p>
          <p className={`mt-1 text-sm font-semibold ${isError ? 'text-red-100' : 'text-white'}`}>
            {isError ? job.error ?? 'Erro desconhecido' : job.progress.statusMessage}
          </p>
        </div>
        {!isError && (
          <div className="h-3 w-3 rounded-full bg-[#2f8cff] shadow-[0_0_18px_rgba(47,140,255,0.8)]" />
        )}
      </div>

      {!isError && (
        <div className="grid gap-2 text-sm sm:grid-cols-3">
          <Stat label="Comentários lidos" value={job.progress.commentsScanned} />
          <Stat label="Usuários únicos" value={job.progress.uniqueParticipants} />
          <Stat label="Avatares salvos" value={job.progress.avatarsSaved} />
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-white/10 bg-[#050505] px-3 py-3">
      <div className="text-xl font-black text-white">{value}</div>
      <div className="mt-1 text-xs font-medium text-white/50">{label}</div>
    </div>
  )
}
