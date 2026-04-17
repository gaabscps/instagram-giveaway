import { useState } from 'react'
import type { ExtractionCredentials } from '../types/index.ts'
import { isValidInstagramUrl } from '../lib/utils.ts'

interface Props {
  onSubmit: (credentials: ExtractionCredentials) => void
  disabled: boolean
}

export default function ExtractionForm({ onSubmit, disabled }: Props) {
  const [url, setUrl] = useState('')
  const [instagramUsername, setInstagramUsername] = useState('')
  const [instagramPassword, setInstagramPassword] = useState('')
  const [countDuplicateCommentsAsChances, setCountDuplicateCommentsAsChances] = useState(false)
  const [requiredCommentText, setRequiredCommentText] = useState('')

  const isDirty = url.length > 0
  const isValid = isValidInstagramUrl(url)
  const canSubmit = isValid && instagramUsername.trim().length > 0 && instagramPassword.length > 0 && !disabled

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (canSubmit) {
      onSubmit({
        postUrl: url,
        instagramUsername: instagramUsername.trim(),
        instagramPassword,
        countDuplicateCommentsAsChances,
        requiredCommentText: requiredCommentText.trim() || null,
      })
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2f8cff]">Instagram</p>
          <h2 className="mt-1 text-xl font-black text-white">Importar participantes</h2>
        </div>
        <div className="group relative rounded-md border border-white/10 px-3 py-2 text-right">
          <div className="flex items-center justify-end gap-1 text-xs font-bold text-white">
            <span>Sessão</span>
            <span className="flex h-4 w-4 items-center justify-center rounded-full border border-[#2f8cff]/50 text-[10px] text-[#2f8cff]">?</span>
          </div>
          <div className="text-[11px] text-white/50">Login em background</div>
          <div className="pointer-events-none absolute right-0 top-full z-20 mt-2 hidden w-72 rounded-md border border-[#2f8cff]/40 bg-[#050505] p-3 text-left text-xs leading-5 text-white/75 shadow-2xl shadow-black/40 group-hover:block group-focus-within:block">
            Qualquer conta válida do Instagram serve. A autenticação é usada apenas para acessar o post autenticado e ler os comentários.
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="ig-username" className="mb-1.5 block text-sm font-semibold text-white/80">
            Usuário do Instagram
          </label>
          <input
            id="ig-username"
            type="text"
            value={instagramUsername}
            onChange={(e) => setInstagramUsername(e.target.value)}
            placeholder="usuario.aleatorio"
            autoComplete="username"
            disabled={disabled}
            className="h-12 w-full rounded-lg border border-white/15 bg-[#050505] px-4 text-white placeholder-white/30 transition-colors focus:border-[#2f8cff] focus:outline-none focus:ring-2 focus:ring-[#2f8cff]/40 disabled:opacity-50"
          />
        </div>

        <div>
          <label htmlFor="ig-password" className="mb-1.5 block text-sm font-semibold text-white/80">
            Senha
          </label>
          <input
            id="ig-password"
            type="password"
            value={instagramPassword}
            onChange={(e) => setInstagramPassword(e.target.value)}
            placeholder="Senha da conta"
            autoComplete="current-password"
            disabled={disabled}
            className="h-12 w-full rounded-lg border border-white/15 bg-[#050505] px-4 text-white placeholder-white/30 transition-colors focus:border-[#2f8cff] focus:outline-none focus:ring-2 focus:ring-[#2f8cff]/40 disabled:opacity-50"
          />
        </div>
      </div>

      <div>
        <label htmlFor="ig-url" className="mb-1.5 block text-sm font-semibold text-white/80">
          Link do post ou reel
        </label>
        <input
          id="ig-url"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.instagram.com/reel/..."
          disabled={disabled}
          className={`h-12 w-full rounded-lg border bg-[#050505] px-4 text-white placeholder-white/30 transition-colors focus:outline-none focus:ring-2 focus:ring-[#2f8cff]/40 disabled:opacity-50 ${
            isDirty && !isValid ? 'border-red-500' : 'border-white/15 focus:border-[#2f8cff]'
          }`}
        />
        {isDirty && !isValid && (
          <p className="mt-2 text-xs font-medium text-red-200">Use um link de post, reel ou TV do Instagram.</p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor="required-comment-text" className="mb-1.5 block text-sm font-semibold text-white/80">
            Texto obrigatório no comentário
          </label>
          <input
            id="required-comment-text"
            type="text"
            value={requiredCommentText}
            onChange={(e) => setRequiredCommentText(e.target.value)}
            placeholder='Opcional, ex: skyfit #1'
            disabled={disabled}
            className="h-12 w-full rounded-lg border border-white/15 bg-[#050505] px-4 text-white placeholder-white/30 transition-colors focus:border-[#2f8cff] focus:outline-none focus:ring-2 focus:ring-[#2f8cff]/40 disabled:opacity-50"
          />
          <p className="mt-1.5 text-xs text-white/45">
            Quando preenchido, apenas comentários que contenham esse texto entram na base.
          </p>
        </div>

        <label className="flex min-h-12 items-center gap-3 rounded-lg border border-white/15 bg-white/[0.04] px-4 sm:mt-[1.625rem]">
          <input
            type="checkbox"
            checked={countDuplicateCommentsAsChances}
            onChange={(e) => setCountDuplicateCommentsAsChances(e.target.checked)}
            disabled={disabled}
            className="h-4 w-4 accent-[#2f8cff] disabled:opacity-50"
          />
          <span className="text-sm font-semibold text-white/80">Duplicados aumentam chance</span>
        </label>
      </div>

      <button
        type="submit"
        disabled={!canSubmit}
        className="h-12 w-full rounded-lg bg-[#b9163f] text-sm font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#d52350] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {disabled ? 'Extraindo...' : 'Extrair comentários'}
      </button>

      <div className="grid gap-2 text-xs text-white/55 sm:grid-cols-3">
        <p className="rounded-md bg-white/[0.04] px-3 py-2">Login automático em background.</p>
        <p className="rounded-md bg-white/[0.04] px-3 py-2">Peso por comentário opcional.</p>
        <p className="rounded-md bg-white/[0.04] px-3 py-2">Resultado exibido na tela.</p>
      </div>
    </form>
  )
}
