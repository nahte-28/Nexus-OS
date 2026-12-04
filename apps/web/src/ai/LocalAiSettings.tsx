import { useState, useSyncExternalStore } from 'react'
import { localOllamaUrl } from '@nexus/core'
import { listOllamaModels, localAiStore } from './local'
import { ModelAdvice } from './ModelAdvice'

const small = 'rounded-md border border-nx-border px-2 py-1 text-xs hover:bg-nx-surface-2 disabled:opacity-50'
const input = 'rounded-md border border-nx-border bg-nx-surface px-2 py-1.5 outline-none'

/** Where NEXUS AI thinks: the NEXUS server (Claude) or Ollama on this computer ("alleen lokaal"). */
export function LocalAiSettings() {
  const local = useSyncExternalStore(localAiStore.subscribe, localAiStore.getSnapshot)
  const [url, setUrl] = useState(local.url)
  const [models, setModels] = useState<string[] | null>(null)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [testing, setTesting] = useState(false)
  const urlOk = localOllamaUrl(url) !== null

  const test = async () => {
    setTesting(true)
    setStatus(null)
    const result = await listOllamaModels(url)
    setTesting(false)
    if (typeof result === 'string') {
      setModels(null)
      setStatus({ ok: false, text: result })
      return
    }
    localAiStore.set({ url })
    setModels(result)
    setStatus(
      result.length === 0
        ? { ok: false, text: 'Ollama werkt, maar heeft nog geen model. Haal er een op, bijvoorbeeld: ollama pull qwen3' }
        : { ok: true, text: `Verbonden. ${result.length === 1 ? '1 model' : `${result.length} modellen`} gevonden.` },
    )
  }

  return (
    <section className="space-y-2" aria-labelledby="ai-local-title">
      <h3 id="ai-local-title" className="font-medium">
        Waar NEXUS AI denkt
      </h3>
      <p className="text-xs text-nx-muted">
        Standaard gaat je vraag, met wat NEXUS AI mag zien, naar de NEXUS-server en Claude. Met Ollama op deze computer blijft alles hier: geen account of
        sleutel nodig, maar een lokaal model is trager en minder slim. Acties vragen in beide gevallen eerst je toestemming.
      </p>
      <label className="flex items-start gap-2">
        <input type="checkbox" role="switch" checked={local.on} onChange={(e) => localAiStore.set({ on: e.target.checked })} className="nx-switch mt-0.5" />
        <span>
          <span className="font-medium">Alleen lokaal (Ollama)</span>
          <span className="block text-xs text-nx-muted">
            Geldt voor dit apparaat. {local.fallback ? 'Alleen als Ollama het niet kan, gaat een vraag naar de server.' : 'Niets van NEXUS AI gaat dan nog naar de server.'}
          </span>
        </span>
      </label>
      {local.on && (
        <label className="ml-6 flex items-start gap-2">
          <input type="checkbox" role="switch" checked={local.fallback} onChange={(e) => localAiStore.set({ fallback: e.target.checked })} className="nx-switch mt-0.5" />
          <span>
            <span className="font-medium">Lokaal eerst, anders de cloud</span>
            <span className="block text-xs text-nx-muted">
              Staat Ollama uit of kent het model niet, dan stelt NEXUS AI dezelfde vraag aan de server, en zegt dat in het gesprek. Die vraag verlaat dan wel je computer.
            </span>
          </span>
        </label>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-nx-muted">
          Adres van Ollama
          <input className={input} value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} />
        </label>
        <button type="button" className={small} disabled={!urlOk || testing} onClick={() => void test()}>
          {testing ? 'Bezig…' : 'Verbinding testen'}
        </button>
      </div>
      {!urlOk && <p className="text-xs text-nx-danger">Alleen een Ollama op deze computer kan: http://127.0.0.1:11434 of http://localhost:11434.</p>}
      <label className="flex flex-col gap-1 text-xs text-nx-muted">
        Model
        {models && models.length > 0 ? (
          <select className={input} value={models.includes(local.model) ? local.model : ''} onChange={(e) => localAiStore.set({ model: e.target.value })}>
            {!models.includes(local.model) && <option value="">Kies een model</option>}
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        ) : (
          <input className={input} value={local.model} onChange={(e) => localAiStore.set({ model: e.target.value })} spellCheck={false} />
        )}
      </label>
      {status && (
        <p role="status" className={`text-xs ${status.ok ? 'text-nx-success' : 'text-nx-danger'}`}>
          {status.text}
        </p>
      )}
      <p className="text-xs text-nx-muted">Kies een model dat acties kan gebruiken (tools), zoals qwen3.5 of llama3.1.</p>
      <ModelAdvice />
    </section>
  )
}
