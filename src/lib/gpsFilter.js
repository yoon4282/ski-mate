import { haversineM } from './geo.js'

export const MAX_ACCURACY_M = 25
export const MAX_SPEED_KMH = 150
/** 튄 것으로 보인 좌표가 이만큼 연속으로 서로 일치하면 실제 위치로 인정 */
const REANCHOR_COUNT = 3
/** 기기가 속도를 주지 않을 때, 최소 이 시간 간격의 두 좌표로 속도를 계산 */
const SPEED_WINDOW_MS = 3000

const impliedKmh = (a, b) => (haversineM(a, b) / ((b.time - a.time) / 1000)) * 3.6

/**
 * GPS 튐 방지 필터.
 * push(raw) 에 {lat, lng, accuracy, speed(m/s|null), time(ms)} 를 넣으면
 *   통과: { ok: true, fix: {lat, lng, accuracy, time, speedKmh, jump} }
 *   제외: { ok: false, reason: 'accuracy' | 'speed' | 'time' }
 * jump=true 는 직전 좌표와 이어지지 않는 재시작 지점(거리·경로를 잇지 않음)입니다.
 */
export function createGpsFilter() {
  let last = null
  let suspect = null
  let suspectCount = 0
  let recent = []

  function accept(raw, jump) {
    if (jump) recent = []
    recent.push(raw)
    // 창(window) 시작점 역할을 할 좌표 하나만 3초 이전으로 남긴다
    while (recent.length > 2 && raw.time - recent[1].time >= SPEED_WINDOW_MS) recent.shift()

    last = raw
    suspect = null
    suspectCount = 0
    const { lat, lng, accuracy, time } = raw
    return { ok: true, fix: { lat, lng, accuracy, time, speedKmh: speedOf(raw), jump } }
  }

  function speedOf(raw) {
    let kmh = 0
    if (Number.isFinite(raw.speed) && raw.speed >= 0) {
      kmh = raw.speed * 3.6 // 도플러 기반 기기 속도가 좌표 차이보다 정확
    } else {
      const from = recent[0]
      const elapsed = raw.time - from.time
      // 오차 범위 안의 흔들림은 정지로 본다
      if (elapsed >= SPEED_WINDOW_MS && haversineM(from, raw) > Math.max(5, raw.accuracy)) {
        kmh = impliedKmh(from, raw)
      }
    }
    return kmh < 1 ? 0 : kmh
  }

  return {
    push(raw) {
      if (!(raw.accuracy < MAX_ACCURACY_M)) return { ok: false, reason: 'accuracy' }
      if (Number.isFinite(raw.speed) && raw.speed * 3.6 > MAX_SPEED_KMH) {
        return { ok: false, reason: 'speed' }
      }
      if (!last) return accept(raw, true)

      const dt = raw.time - last.time
      if (dt < -5000) return accept(raw, true) // 기기 시계가 뒤로 보정된 경우
      if (dt <= 0) return { ok: false, reason: 'time' }

      if (impliedKmh(last, raw) > MAX_SPEED_KMH) {
        const consistent =
          suspect && raw.time > suspect.time && impliedKmh(suspect, raw) <= MAX_SPEED_KMH
        suspectCount = consistent ? suspectCount + 1 : 1
        suspect = raw
        // 직전 '정상' 좌표가 오히려 튄 값이었다면 여기서 회복한다
        if (suspectCount >= REANCHOR_COUNT) return accept(raw, true)
        return { ok: false, reason: 'speed' }
      }
      return accept(raw, false)
    },
  }
}
