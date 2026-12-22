import { useEffect } from 'react'

/** active 동안 화면 꺼짐을 막는다. 다른 앱에 다녀오면 잠금이 풀리므로 다시 요청한다. */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let sentinel = null
    let cancelled = false

    async function request() {
      if (document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (cancelled) lock.release()
        else sentinel = lock
      } catch {
        /* 저전력 모드 등에서 거부될 수 있음. 기록에는 영향 없음 */
      }
    }

    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', request)
      sentinel?.release()
    }
  }, [active])
}
