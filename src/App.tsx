import { useExtraction } from './hooks/useExtraction.ts'
import { useGiveaway } from './hooks/useGiveaway.ts'
import ExtractionForm from './components/ExtractionForm.tsx'
import ProgressPanel from './components/ProgressPanel.tsx'
import ParticipantsList from './components/ParticipantsList.tsx'
import GiveawayDrawer from './components/GiveawayDrawer.tsx'
import TwoFactorModal from './components/TwoFactorModal.tsx'

const SKYFIT_LOGO_URL = 'https://skyfitacademia.com/wp-content/uploads/2025/06/Ativo-1.svg'
const SKYFIT_BANNER_URL = 'https://skyfitacademia.com/wp-content/uploads/2025/08/Prancheta-1.png'

export default function App() {
  const extraction = useExtraction()
  const giveaway = useGiveaway()

  const isExtracting = extraction.phase === 'submitting' || extraction.phase === 'polling' || extraction.phase === 'waiting_2fa'
  const hasParticipants =
    extraction.phase === 'done' &&
    extraction.snapshot !== null &&
    extraction.snapshot.participants.length > 0

  function handleDraw() {
    if (extraction.snapshot) {
      giveaway.runDraw(extraction.snapshot.id)
    }
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <div className="border-b border-white/10 bg-[#0a0a0a]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-28 items-center rounded-md bg-[#111] px-3">
              <img src={SKYFIT_LOGO_URL} alt="Skyfit Academias" className="h-8 w-full object-contain" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Skyfit Academias</p>
              <h1 className="text-lg font-black leading-tight text-white">Sorteio de Comentários</h1>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-md border border-[#b9163f]/50 bg-[#b9163f]/15 px-3 py-2 text-xs font-bold text-white sm:flex">
            A maior academia do Brasil
          </div>
        </div>
      </div>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
        <section className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Operação promocional</p>
            <h2 className="max-w-2xl text-3xl font-black leading-tight text-white sm:text-4xl">
              Extraia participantes do Instagram com segurança para a campanha Skyfit.
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-white/65">
              Use o link do post ou reel, acompanhe a leitura dos comentários e rode o sorteio com a base deduplicada.
            </p>
          </div>

          <section className="rounded-lg border border-white/10 bg-[#111] p-5 shadow-2xl shadow-black/25">
            <ExtractionForm onSubmit={extraction.startExtraction} disabled={isExtracting} />
          </section>

          {(extraction.phase === 'polling' || extraction.phase === 'waiting_2fa') && extraction.job && (
            <ProgressPanel job={extraction.job} />
          )}

          {extraction.phase === 'error' && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/60 p-4 text-sm text-red-100">
              {extraction.error}
            </div>
          )}
        </section>

        <aside className="space-y-5">
          <div className="overflow-hidden rounded-lg border border-white/10 bg-[#111]">
            <img
              src={SKYFIT_BANNER_URL}
              alt="Skyfit Academias"
              className="h-56 w-full bg-black object-cover"
            />
            <div className="space-y-4 p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Rede de academias</p>
                <h3 className="mt-1 text-2xl font-black text-white">Skyfit Academias</h3>
                <p className="mt-2 text-sm leading-6 text-white/60">
                  Interface dedicada para extrair comentários, revisar participantes e conduzir o sorteio.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#2f8cff]/50 bg-[#064db5] p-5 text-white">
            <p className="text-xs font-black uppercase tracking-[0.18em]">Critério atual</p>
            <p className="mt-2 text-lg font-black leading-tight">
              Participa quem comentou no post principal.
            </p>
            <p className="mt-2 text-sm font-semibold text-white/80">
              Respostas em threads podem aparecer nos logs, mas a base final prioriza participantes únicos.
            </p>
          </div>
        </aside>

        {extraction.phase === 'done' && extraction.snapshot && (
          <section className="lg:col-span-2 rounded-lg border border-white/10 bg-[#111] p-5 space-y-5">
            <ParticipantsList snapshot={extraction.snapshot} />

            {giveaway.error && (
              <p className="text-sm text-red-200">{giveaway.error}</p>
            )}

            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <button
                onClick={handleDraw}
                disabled={!hasParticipants || giveaway.animating}
                className="h-12 rounded-lg bg-[#b9163f] px-5 text-sm font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#d52350] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sortear vencedor
              </button>

              <button
                onClick={extraction.reset}
                className="h-12 rounded-lg border border-white/15 px-5 text-sm font-bold text-white/70 transition-colors hover:border-white/30 hover:text-white"
              >
                Nova extração
              </button>
            </div>
          </section>
        )}
      </main>

      <GiveawayDrawer
        participants={extraction.snapshot?.participants ?? []}
        animating={giveaway.animating}
        winner={giveaway.winner}
        targetWinner={giveaway.pendingWinner}
        onClose={giveaway.closeDrawer}
      />

      <TwoFactorModal
        open={extraction.phase === 'waiting_2fa'}
        error={extraction.error}
        disabled={extraction.phase === 'polling'}
        onSubmit={extraction.submitTwoFactor}
      />
    </div>
  )
}
