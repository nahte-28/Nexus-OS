import { describe, expect, it } from 'vitest'
import { adviseModel, bestGpu, type HardwareInfo } from './hardware'

const rtx = { name: 'NVIDIA GeForce RTX 5070 Ti Laptop GPU', vramGb: 12, sharedGb: 8.8 }
const intel = { name: 'Intel(R) Graphics', vramGb: 0.1, sharedGb: 8 }

describe('welk lokaal model past', () => {
  it('picks the 9B model for a laptop with 12 GB video memory, on the GPU', () => {
    const advice = adviseModel({ ramGb: 16, ramFreeGb: 8, gpus: [intel, rtx] })
    expect(advice).toMatchObject({ tag: 'qwen3.5:9b', where: 'gpu', warnings: [] })
    expect(advice!.reason).toBe('Past in de 12 GB videogeheugen van je NVIDIA GeForce RTX 5070 Ti Laptop GPU, met ruimte voor het gesprek: snel.')
  })

  it('warns when the memory is almost full', () => {
    const advice = adviseModel({ ramGb: 16, ramFreeGb: 1.6, gpus: [rtx] })
    expect(advice!.warnings[0]).toMatch(/voor 90 % in gebruik/)
  })

  it('falls back to the processor without a real graphics card, and to nothing when memory is too small', () => {
    const cpu = adviseModel({ ramGb: 16, ramFreeGb: null, gpus: [intel] })
    expect(cpu).toMatchObject({ tag: 'qwen3.5:9b', where: 'cpu' })
    expect(cpu!.reason).toMatch(/Intel\(R\) Graphics heeft te weinig videogeheugen/)
    expect(adviseModel({ ramGb: 8, ramFreeGb: null, gpus: [] })).toMatchObject({ tag: 'qwen3.5:0.8b', where: 'cpu' })
    expect(adviseModel({ ramGb: 4, ramFreeGb: null, gpus: [] })).toBeNull()
  })

  it('uses the big model on a large GPU, and chooses the GPU with the most memory', () => {
    const big = { name: 'RTX 4090', vramGb: 24, sharedGb: 16 }
    const info: HardwareInfo = { ramGb: 64, ramFreeGb: 40, gpus: [rtx, big] }
    expect(bestGpu(info)).toBe(big)
    expect(adviseModel(info)?.tag).toBe('qwen3.5:27b')
  })
})
