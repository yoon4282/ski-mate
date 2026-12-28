import { isLiftClimb } from './courses.js'
import { haversineM } from './geo.js'

/** 정지 중 GPS 흔들림이 거리로 쌓이지 않도록 하는 최소 이동 거리 */
const MIN_STEP_M = 5
/** 1초에 이보다 크게 빨라진 값은 GPS 튐으로 보고 최고 속도에 넣지 않는다 (자유낙하가 약 35) */
const MAX_GAIN_KMH_PER_S = 30
/** 스쳐 지나간 코스가 기록되지 않도록 하는 최소 시간 */
const MIN_COURSE_MS = 8000

/** 이보다 느리면 멈춘 것으로 보고 평균 속도의 시간에서 뺀다 (리프트 대기, 휴식) */
const MOVING_KMH = 3
/** 좌표가 이보다 오래 끊기면 도착 속도 대신 이동 거리로 판단한다 */
const GAP_MS = 20000
/** 리프트 여부가 늦게 확정돼도 이만큼은 거슬러 바로잡는다 */
const RECLASSIFY_MS = 120000

/**
 * 라이딩 1회의 최고 속도·거리·시간·경로를 누적한다.
 * 거리와 평균 속도는 활주 구간만 계산하고, 리프트로 올라간 거리·시간은 따로 센다.
 */
export function createRideTracker({ startedAt, resort = null, simulated = false }) {
  let maxKmh = 0
  const run = { meters: 0, ms: 0 } // ms 는 움직인 시간만
  const lift = { meters: 0, ms: 0 }
  let recent = [] // 아직 활주/리프트가 바뀔 수 있는 최근 구간 { time, meters, ms, movingMs, lift, fixed }
  let onLift = false
  let anchor = null
  let previous = null
  let lastFixAt = startedAt
  const courses = [] // 탄 순서대로의 슬로프 이름
  let course = null // 지금 타는 코스 { name, kind, since, counted }
  let liftedSince = true // 마지막 기록 이후 리프트를 탔는지
  const segments = [] // [[ [lat, lng], ... ], ...] 신호가 끊겨 튄 곳에서 새 구간 시작

  function count(step, sign) {
    const total = step.lift ? lift : run
    total.meters += sign * step.meters
    total.ms += sign * (step.lift ? step.ms : step.movingMs)
  }

  /** since 이후의 구간을 활주 또는 리프트로 다시 분류한다 */
  function reclassify(since, isLift) {
    for (const step of recent) {
      if (step.time <= since || step.fixed || step.lift === isLift) continue
      count(step, -1)
      step.lift = isLift
      count(step, 1)
    }
  }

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
    /** place: 코스 판별 결과 { course, since } */
    add(fix, now, place = null) {
      const currentCourse = place?.course ?? null
      visit(currentCourse, now)
      const riding = currentCourse?.kind === 'lift'
      if (riding !== onLift) {
        onLift = riding
        reclassify(place?.since ?? fix.time, riding)
      }
      const elapsed = previous ? Math.max(0, fix.time - previous.time) : 0
      if (previous && !fix.jump) {
        const seconds = Math.max(1, (fix.time - previous.time) / 1000)
        if (fix.speedKmh - previous.speedKmh <= MAX_GAIN_KMH_PER_S * seconds) maxKmh = Math.max(maxKmh, fix.speedKmh)
      }
      const from = previous
      previous = fix
      lastFixAt = now
      const point = [Number(fix.lat.toFixed(6)), Number(fix.lng.toFixed(6))]
      if (!anchor || fix.jump) {
        anchor = fix
        segments.push([point])
        return
      }
      const distance = haversineM(anchor, fix)
      const gap = elapsed > GAP_MS
      const kmh = gap ? (distance / elapsed) * 3600 : fix.speedKmh
      // 멈춰 있을 때의 GPS 흔들림은 세지 않는다. 다시 움직이면 실제로 옮겨간 거리만 더해진다.
      const moved = kmh >= MOVING_KMH && distance >= Math.max(MIN_STEP_M, fix.accuracy / 2)
      const climbed = gap && isLiftClimb(from, fix)
      const step = {
        time: fix.time,
        meters: moved ? distance : 0,
        ms: elapsed,
        movingMs: kmh >= MOVING_KMH ? elapsed : 0,
        lift: climbed || onLift,
        fixed: climbed,
      }
      count(step, 1)
      recent = recent.filter((s) => fix.time - s.time <= RECLASSIFY_MS)
      recent.push(step)
      if (!moved) return
      anchor = fix
      segments.at(-1).push(point)
    },
    /** endedAt 을 생략하면 마지막 GPS 수신 시각까지로 계산 (비정상 종료 복구용) */
    snapshot(endedAt = lastFixAt) {
      const durationMs = Math.max(0, endedAt - startedAt)
      const distanceKm = Math.max(0, run.meters) / 1000
      return {
        id: startedAt,
        startedAt,
        durationMs,
        distanceKm,
        maxKmh,
        avgKmh: run.ms > 0 ? distanceKm / (run.ms / 3600000) : 0,
        liftKm: Math.max(0, lift.meters) / 1000,
        liftMs: Math.max(0, lift.ms),
        resort,
        simulated,
        courses: courses.slice(),
        path: segments.map((s) => s.slice()),
      }
    },
  }
}
