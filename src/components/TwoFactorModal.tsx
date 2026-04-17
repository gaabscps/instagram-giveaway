import { useState } from 'react'

interface Props {
  open: boolean
  error: string | null
  disabled: boolean
  onSubmit: (code: string) => void
}

export default function TwoFactorModal({ open, error, disabled, onSubmit }: Props) {
  const [code, setCode] = useState('')

  if (!open) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const normalizedCode = code.trim()
    if (!normalizedCode || disabled) return
    onSubmit(normalizedCode)
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex min-h-full items-center justify-center">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-md space-y-5 rounded-lg border border-[#2f8cff]/35 bg-[#050505] p-6 shadow-2xl shadow-black/50"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Autenticação</p>
            <h2 className="mt-1 text-2xl font-black text-white">Código do Instagram</h2>
            <p className="mt-2 text-sm leading-6 text-white/60">
              O Instagram pediu uma confirmação extra. Informe o código recebido para continuar a extração.
            </p>
          </div>

          <div>
            <label htmlFor="two-factor-code" className="mb-1.5 block text-sm font-semibold text-white/80">
              Código de autenticação
            </label>
            <input
              id="two-factor-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              disabled={disabled}
              className="h-12 w-full rounded-lg border border-white/15 bg-[#050505] px-4 text-white placeholder-white/30 transition-colors focus:border-[#2f8cff] focus:outline-none focus:ring-2 focus:ring-[#2f8cff]/40 disabled:opacity-50"
            />
            {error && <p className="mt-2 text-xs font-medium text-red-200">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={disabled || code.trim().length === 0}
            className="h-12 w-full rounded-lg bg-[#b9163f] text-sm font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#d52350] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {disabled ? 'Validando...' : 'Enviar código'}
          </button>
        </form>
      </div>
    </div>
  )
}
