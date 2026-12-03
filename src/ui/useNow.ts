import { useEffect, useState } from 'react'

/**
 * Follow the wall clock while a surface needs live timers.
 * @param active - whether the caller currently renders elapsed time.
 * @param intervalMs - tick interval; one second matches the rendered clock.
 * @returns the latest sampled instant in epoch milliseconds.
 */
export function useNow(active: boolean, intervalMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = window.setInterval(() => { setNow(Date.now()) }, intervalMs)
    return () => { window.clearInterval(timer) }
  }, [active, intervalMs])
  return now
}
