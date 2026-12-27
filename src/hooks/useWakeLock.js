import { useEffect, useState } from 'react'

/**
 * 화면이 떠 있는 동안 자동 꺼짐을 막는다. 다른 앱에 다녀오면 잠금이 풀리므로 다시 요청한다.
 * @returns {boolean} 지금 실제로 막고 있는지 (미지원·저전력 모드면 false)
 */
export function useWakeLock(enabled) {
  const [held, setHeld] = useState(false)

  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return
    let sentinel = null
    let cancelled = false

    async function request() {
      if (document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (cancelled) {
          lock.release()
          return
        }
        sentinel = lock
        setHeld(true)
        lock.addEventListener('release', () => {
          if (!cancelled && sentinel === lock) setHeld(false)
        })
      } catch {
        setHeld(false) // 저전력 모드 등에서 거부될 수 있음
      }
    }

    request()
    document.addEventListener('visibilitychange', request)
    // 저전력 모드를 끄는 등 상황이 바뀌면 다음 터치에서 다시 시도
    document.addEventListener('click', request)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', request)
      document.removeEventListener('click', request)
      sentinel?.release()
    }
  }, [enabled])

  return held
}
