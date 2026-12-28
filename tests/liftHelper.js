import { createCourseMatcher } from '../src/lib/courses.js'
import { haversineM } from '../src/lib/geo.js'
import { createGpsFilter } from '../src/lib/gpsFilter.js'
import { createRideTracker } from '../src/lib/rideTracker.js'
import { findRoutes } from '../src/lib/simRoutes.js'
import { createSimulation } from '../src/lib/simulation.js'

/** 승차장에 닿으면 타고 하차장에 닿으면 내린다. 슬로프가 리프트 밑을 가로지르는 것은 탑승이 아니다. */
function onLiftLine(resort) {
  const { points, downCount } = findRoutes(resort)[1]
  const kx = 111195 * Math.cos((resort.lat * Math.PI) / 180)
  let riding = false
  return ({ lat, lng }) => {
    const [x, y] = [(lng - resort.lng) * kx, (lat - resort.lat) * 111195]
    const [tx, ty] = riding ? points.at(-2) : points[downCount]
    if (Math.hypot(x - tx, y - ty) < 8) riding = !riding
    return riding
  }
}

/**
 * 가상 주행을 GPS 오차(noiseM)·리프트 대기(queueS)와 함께 기록하고 실제 값과 비교한다.
 * outage: 리프트에서 60초 동안 GPS 가 끊기는 경우
 */
export function rideWithLifts(resort, { noiseM = 0, queueS = 60, outage = false, seconds = 2400, seed = 1 } = {}) {
  let s = seed
  const random = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
  const step = createSimulation(resort)
  const isLifting = onLiftLine(resort)
  const filter = createGpsFilter()
  const matcher = createCourseMatcher()
  const tracker = createRideTracker({ startedAt: 0 })
  const truth = { runM: 0, runMs: 0, liftM: 0 }
  let [nx, ny] = [0, 0]
  let last = null
  let liftTime = 0
  let wait = 0
  let pos = step(0, 0).raw
  for (let t = 1; t <= seconds; t++) {
    if (wait > 0) wait--
    else {
      const next = step(t * 1000, 1).raw
      const lifting = isLifting(next)
      if (lifting && !last) wait = queueS
      const meters = haversineM(pos, next)
      if (lifting) truth.liftM += meters
      else { truth.runM += meters; truth.runMs += 1000 }
      liftTime = lifting ? liftTime + 1 : 0
      last = lifting
      pos = next
    }
    // 실제 GPS 처럼 천천히 흔들리는 오차
    nx = nx * 0.95 + random() * noiseM * 0.5
    ny = ny * 0.95 + random() * noiseM * 0.5
    if (outage && liftTime > 30 && liftTime < 90) continue
    const raw = { lat: pos.lat + ny / 111195, lng: pos.lng + nx / 88500, accuracy: 8, speed: wait > 0 ? 0 : pos.speed, time: t * 1000 }
    const { ok, fix } = filter.push(raw)
    if (ok) tracker.add(fix, t * 1000, matcher.update(fix))
  }
  const got = tracker.snapshot()
  return {
    ...got,
    trueKm: truth.runM / 1000,
    trueLiftKm: truth.liftM / 1000,
    trueAvg: (truth.runM / truth.runMs) * 3600,
  }
}
