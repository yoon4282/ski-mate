import { haversineM } from './geo.js'

/** 정지 중 GPS 흔들림이 거리로 쌓이지 않도록 하는 최소 이동 거리 */
const MIN_STEP_M = 5

/** 라이딩 1회의 최고 속도·거리·시간·경로를 누적한다. */
export function createRideTracker({ startedAt, resort = null, simulated = false }) {
  let maxKmh = 0
  let distanceM = 0
  let anchor = null
  let lastFixAt = startedAt
  const segments = [] // [[ [lat, lng], ... ], ...] 신호가 끊겨 튄 곳에서 새 구간 시작

  return {
    add(fix, now) {
      maxKmh = Math.max(maxKmh, fix.speedKmh)
      lastFixAt = now
      const point = [Number(fix.lat.toFixed(6)), Number(fix.lng.toFixed(6))]
      if (!anchor || fix.jump) {
        anchor = fix
        segments.push([point])
        return
      }
      const step = haversineM(anchor, fix)
      if (step < Math.max(MIN_STEP_M, fix.accuracy / 2)) return
      distanceM += step
      anchor = fix
      segments.at(-1).push(point)
    },
    /** endedAt 을 생략하면 마지막 GPS 수신 시각까지로 계산 (비정상 종료 복구용) */
    snapshot(endedAt = lastFixAt) {
      const durationMs = Math.max(0, endedAt - startedAt)
      const distanceKm = distanceM / 1000
      return {
        id: startedAt,
        startedAt,
        durationMs,
        distanceKm,
        maxKmh,
        avgKmh: durationMs > 0 ? distanceKm / (durationMs / 3600000) : 0,
        resort,
        simulated,
        path: segments.map((s) => s.slice()),
      }
    },
  }
}
