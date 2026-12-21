import { afterEach, expect, test, vi } from 'vitest'
import { createBeeper } from '../src/lib/player/beeper'

afterEach(() => vi.unstubAllGlobals())

/** As much of the browser's sound as the beeper uses. A phone call sets the state to "interrupted". */
function fakeSound() {
  const sound = { state: 'suspended', played: 0 }
  const node = { connect: () => node, frequency: {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, start: () => (sound.played += 1), stop() {} }
  class AudioContext {
    currentTime = 0
    destination = node
    get state() {
      return sound.state
    }
    resume = async () => void (sound.state = 'running')
    createOscillator = () => node
    createGain = () => node
  }
  vi.stubGlobal('AudioContext', AudioContext)
  return sound
}

test('beeps come back after a phone call', async () => {
  const sound = fakeSound()
  const beeper = createBeeper()
  beeper.unlock()
  beeper.play('go')
  expect(sound.played).toBe(1)
  sound.state = 'interrupted'
  // Too late for this one, but it wakes the sound for the next.
  beeper.play('count')
  await Promise.resolve()
  beeper.play('go')
  expect(sound.played).toBe(2)
})
