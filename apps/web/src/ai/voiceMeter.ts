import { smoothLevel, voiceLevel } from '@nexus/core'

/**
 * Follows how loud you talk while NEXUS AI listens, for the AI-kern. A second, quiet tap on the
 * microphone (the browser's own speech recognition does not share its audio); nothing is recorded
 * or sent. Returns stop(); does nothing when the microphone or Web Audio is not available.
 */
export function meterVoice(onLevel: (level: number) => void): () => void {
  let stopped = false
  let frame = 0
  let release: () => void = () => {}
  const media = globalThis.navigator?.mediaDevices
  if (!media?.getUserMedia || typeof AudioContext === 'undefined') return () => {}
  void media
    .getUserMedia({ audio: true })
    .then((stream) => {
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const audio = new AudioContext()
      const analyser = audio.createAnalyser()
      analyser.fftSize = 1024
      audio.createMediaStreamSource(stream).connect(analyser)
      const data = new Float32Array(analyser.fftSize)
      let level = 0
      const tick = () => {
        analyser.getFloatTimeDomainData(data)
        let sum = 0
        for (const v of data) sum += v * v
        level = smoothLevel(level, voiceLevel(Math.sqrt(sum / data.length)))
        onLevel(level)
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
      release = () => {
        cancelAnimationFrame(frame)
        stream.getTracks().forEach((t) => t.stop())
        void audio.close()
      }
    })
    .catch(() => {})
  return () => {
    stopped = true
    release()
    onLevel(0)
  }
}
