import { useSyncExternalStore } from 'react'

const key = 'treyner-sound'
const listeners = new Set<() => void>()

const read = () => (localStorage.getItem(key) === 'off' ? 'off' : 'on')

/** Sound on or off, remembered on this phone. */
export function useSound(): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      window.addEventListener('storage', listener)
      return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', listener)
      }
    },
    read,
    () => 'on',
  )
  return [
    value === 'on',
    (on) => {
      localStorage.setItem(key, on ? 'on' : 'off')
      listeners.forEach((listener) => listener())
    },
  ]
}
