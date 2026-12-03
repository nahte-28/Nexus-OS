/**
 * Welk lokaal model past op deze pc: the desktop app reads the memory of the computer and its
 * graphics cards, and this picks the largest Qwen 3.5 model from the Ollama library that fits.
 * A model fits on the GPU when it leaves room for the context; otherwise it runs on the processor,
 * which is slower and needs ordinary memory to spare next to Chrome and the rest.
 */

export interface GpuInfo {
  name: string
  /** Dedicated video memory in GB. */
  vramGb: number
  /** Ordinary memory Windows lets the GPU borrow, in GB; much slower than vramGb. */
  sharedGb: number
}

export interface HardwareInfo {
  ramGb: number
  /** Free ordinary memory right now, in GB, when known. */
  ramFreeGb: number | null
  gpus: GpuInfo[]
}

/** The Qwen 3.5 models of the Ollama library (q4_K_M), with their download size in GB. */
export const LOCAL_MODELS: Array<{ tag: string; sizeGb: number; label: string }> = [
  { tag: 'qwen3.5:27b', sizeGb: 17, label: 'Qwen 3.5 27B' },
  { tag: 'qwen3.5:9b', sizeGb: 6.6, label: 'Qwen 3.5 9B' },
  { tag: 'qwen3.5:4b', sizeGb: 3.4, label: 'Qwen 3.5 4B' },
  { tag: 'qwen3.5:2b', sizeGb: 2.7, label: 'Qwen 3.5 2B' },
  { tag: 'qwen3.5:0.8b', sizeGb: 1.0, label: 'Qwen 3.5 0.8B' },
]

/** Room the context and the runtime need next to the model on the GPU. */
export const GPU_HEADROOM_GB = 2
/** Ordinary memory to leave for Windows, Chrome and NEXUS when a model runs on the processor. */
export const CPU_HEADROOM_GB = 6

export interface ModelAdvice {
  tag: string
  label: string
  sizeGb: number
  where: 'gpu' | 'cpu'
  /** One Dutch sentence: why this one. */
  reason: string
  /** Notes worth knowing, in Dutch (low memory, slow processor). */
  warnings: string[]
}

const gb = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1).replace('.', ',')} GB`

/** The best graphics card for AI: the one with the most dedicated memory. */
export function bestGpu(info: HardwareInfo): GpuInfo | null {
  return [...info.gpus].sort((a, b) => b.vramGb - a.vramGb)[0] ?? null
}

/** The largest model that fits, or null when even the smallest does not. */
export function adviseModel(info: HardwareInfo): ModelAdvice | null {
  const warnings: string[] = []
  const usedShare = info.ramFreeGb !== null && info.ramGb > 0 ? 1 - info.ramFreeGb / info.ramGb : null
  if (usedShare !== null && usedShare > 0.8) {
    warnings.push(`Je geheugen is nu voor ${Math.round(usedShare * 100)} % in gebruik. Sluit wat tabbladen of programma's voor je een model start, anders wordt alles traag.`)
  }
  const gpu = bestGpu(info)
  if (gpu && gpu.vramGb > 0) {
    const fit = LOCAL_MODELS.find((m) => m.sizeGb + GPU_HEADROOM_GB <= gpu.vramGb)
    if (fit) {
      return {
        ...fit,
        where: 'gpu',
        reason: `Past in de ${gb(gpu.vramGb)} videogeheugen van je ${gpu.name}, met ruimte voor het gesprek: snel.`,
        warnings,
      }
    }
  }
  const fit = LOCAL_MODELS.find((m) => m.sizeGb + CPU_HEADROOM_GB <= info.ramGb)
  if (!fit) return null
  return {
    ...fit,
    where: 'cpu',
    reason: gpu
      ? `Je ${gpu.name} heeft te weinig videogeheugen, dus het model draait op je processor in je ${gb(info.ramGb)} werkgeheugen: dat werkt, maar trager.`
      : `Er is geen geschikte grafische kaart gevonden, dus het model draait op je processor in je ${gb(info.ramGb)} werkgeheugen: dat werkt, maar trager.`,
    warnings,
  }
}
