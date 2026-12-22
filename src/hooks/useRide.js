import { useEffect, useRef, useState } from 'react'
import { createRideTracker } from '../lib/rideTracker.js'
import { clearDraft, saveDraft, saveRide } from '../lib/storage.js'

const DRAFT_INTERVAL_MS = 10000

/** '라이딩 하기' ~ '라이딩 종료' 사이의 기록. ride 가 null 이면 대기 상태. */
export function useRide() {
  const [ride, setRide] = useState(null)
  const trackerRef = useRef(null)
  const draftAtRef = useRef(0)

  function start({ resort, simulated, fix, course }) {
    const now = Date.now()
    const tracker = createRideTracker({ startedAt: now, resort, simulated })
    if (fix) tracker.add(fix, now, course)
    trackerRef.current = tracker
    draftAtRef.current = now
    setRide(tracker.snapshot())
  }

  function addFix(fix, now, course) {
    const tracker = trackerRef.current
    if (!tracker) return
    tracker.add(fix, now, course)
    const snapshot = tracker.snapshot()
    setRide(snapshot)
    if (now - draftAtRef.current >= DRAFT_INTERVAL_MS) {
      draftAtRef.current = now
      saveDraft(snapshot)
    }
  }

  /** @returns {{ride: object, saved: boolean}} */
  function stop() {
    const result = trackerRef.current.snapshot(Date.now())
    trackerRef.current = null
    setRide(null)
    const saved = saveRide(result)
    if (saved) clearDraft()
    return { ride: result, saved }
  }

  // 화면이 가려지거나 앱이 종료될 때 즉시 임시 저장
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden' && trackerRef.current) {
        saveDraft(trackerRef.current.snapshot())
      }
    }
    document.addEventListener('visibilitychange', flush)
    return () => document.removeEventListener('visibilitychange', flush)
  }, [])

  return { ride, start, addFix, stop }
}
