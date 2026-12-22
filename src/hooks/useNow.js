import { useEffect, useState } from 'react'

/** 1초마다 갱신되는 현재 시각(ms) */
export function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}
