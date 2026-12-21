/** Keeps the screen on until the returned function is called. Taken again when the tab comes back. */
export function keepScreenOn(): () => void {
  let lock: WakeLockSentinel | null = null
  let stopped = false

  const take = async () => {
    if (stopped || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
    try {
      const taken = await navigator.wakeLock.request('screen')
      if (stopped) void taken.release()
      else lock = taken
    } catch {
      // Refused, for example in battery saver. The workout still runs.
    }
  }
  const onVisible = () => void take()

  void take()
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    stopped = true
    document.removeEventListener('visibilitychange', onVisible)
    void lock?.release().catch(() => {})
    lock = null
  }
}
