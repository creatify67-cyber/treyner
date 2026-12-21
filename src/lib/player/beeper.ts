import type { Beep } from './machine'

type Sound = Beep | 'finish'
const tones: Record<Sound, { hertz: number; seconds: number }> = {
  count: { hertz: 660, seconds: 0.12 },
  go: { hertz: 880, seconds: 0.35 },
  finish: { hertz: 1046, seconds: 0.6 },
}

/** Short tones made in the browser. Browsers allow sound only after a tap, so `unlock` runs on the start tap. */
export function createBeeper() {
  let context: AudioContext | null = null
  return {
    unlock() {
      if (typeof AudioContext === 'undefined') return
      context ??= new AudioContext()
      void context.resume().catch(() => {})
    },
    play(sound: Sound) {
      if (!context) return
      if (context.state !== 'running') {
        // A phone call stops the sound. This beep is lost; the next ones are not.
        void context.resume().catch(() => {})
        return
      }
      const { hertz, seconds } = tones[sound]
      const at = context.currentTime
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.frequency.value = hertz
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.3, at + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(at)
      oscillator.stop(at + seconds + 0.05)
    },
  }
}
