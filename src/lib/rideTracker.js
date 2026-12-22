import { haversineM } from './geo.js'

/** 정지 중 GPS 흔들림이 거리로 쌓이지 않도록 하는 최소 이동 거리 */
const MIN_STEP_M = 5
/** 1초에 이보다 크게 빨라진 값은 GPS 튐으로 보고 최고 속도에 넣지 않는다 (자유낙하가 약 35) */
const MAX_GAIN_KMH_PER_S = 30
/** 스쳐 지나간 코스가 기록되지 않도록 하는 최소 시간 */
const MIN_COURSE_MS = 8000

/** 라이딩 1회의 최고 속도·거리·시간·경로를 누적한다. */
export function createRideTracker({ startedAt, resort = null, simulated = false }) {
  let maxKmh = 0
  let distanceM = 0
  let anchor = null
  let previous = null
  let lastFixAt = startedAt
  const courses = [] // 탄 순서대로의 슬로프 이름
  let course = null // 지금 타는 코스 { name, kind, since, counted }
  let liftedSince = true // 마지막 기록 이후 리프트를 탔는지
  const segments = [] // [[ [lat, lng], ... ], ...] 신호가 끊겨 튄 곳에서 새 구간 시작

  function visit(next, now) {
    if (next?.name !== course?.name || next?.kind !== course?.kind) {
      course = next && { name: next.name, kind: next.kind, since: now, counted: false }
    }
    if (!course || course.counted || now - course.since < MIN_COURSE_MS) return
    course.counted = true
    if (course.kind === 'lift') {
      liftedSince = true
    } else if (course.name && (liftedSince || courses.at(-1) !== course.name)) {
      courses.push(course.name)
      liftedSince = false
    }
  }

  return {
    add(fix, now, currentCourse = null) {
      visit(currentCourse, now)
      if (previous && !fix.jump) {
        const seconds = Math.max(1, (fix.time - previous.time) / 1000)
        if (fix.speedKmh - previous.speedKmh <= MAX_GAIN_KMH_PER_S * seconds) maxKmh = Math.max(maxKmh, fix.speedKmh)
      }
      previous = fix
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
        courses: courses.slice(),
        path: segments.map((s) => s.slice()),
      }
    },
  }
}
