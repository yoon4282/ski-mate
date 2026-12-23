/** 시뮬레이션 모드: 고른 스키장의 실제 코스를 활강 → 리프트로 올라가기를 반복하는 나와 친구 2명 */
import { findRoutes } from './simRoutes.js'

const M_PER_DEG_LAT = 111195
const metersPerLng = (center) => M_PER_DEG_LAT * Math.cos((center.lat * Math.PI) / 180)

function buildCourse({ points, downCount }) {
  const cumulative = [0]
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    cumulative.push(cumulative[i - 1] + Math.hypot(bx - ax, by - ay))
  }
  return { points, cumulative, downLength: cumulative[downCount - 1], total: cumulative.at(-1) }
}

function createSkier(center, route, { startAt = 0, topKmh }) {
  const course = buildCourse(route)
  let s = course.total * startAt
  let clock = 0

  return (dtSec) => {
    clock += dtSec
    const downhill = s < course.downLength
    const kmh = downhill
      ? topKmh * (0.7 + 0.3 * Math.sin(clock / 6)) // 턴마다 속도가 변하는 활강
      : 18 // 리프트
    s = (s + (kmh / 3.6) * dtSec) % course.total

    let i = 1
    while (course.cumulative[i] < s) i++
    const from = course.cumulative[i - 1]
    const t = (s - from) / (course.cumulative[i] - from)
    const [ax, ay] = course.points[i - 1]
    const [bx, by] = course.points[i]
    const x = ax + (bx - ax) * t
    const y = ay + (by - ay) * t
    return {
      lat: center.lat + y / M_PER_DEG_LAT,
      lng: center.lng + x / metersPerLng(center),
      speedKmh: kmh,
      riding: downhill,
    }
  }
}

/** resort: SKI_RESORTS 의 한 곳. 쉬운 코스는 지연, 중간은 나, 어려운 코스는 민수가 탄다. */
export function createSimulation(resort) {
  const [easy, middle, hard] = findRoutes(resort)
  const me = createSkier(resort, middle, { topKmh: 52 })
  const friends = [
    { id: 'sim-1', name: '가상친구 민수', color: 5, step: createSkier(resort, hard, { topKmh: 64, startAt: 0.2 }) },
    { id: 'sim-2', name: '가상친구 지연', color: 4, step: createSkier(resort, easy, { topKmh: 38, startAt: 0.4 }) },
  ]
  let lastFriends = []
  let friendsAt = -Infinity

  /** now(ms) 시점의 내 원시 GPS 좌표와 친구 목록. 친구는 실제처럼 4초마다 갱신된다. */
  return (now, dtSec) => {
    const p = me(dtSec)
    const moved = friends.map(({ step, ...info }) => {
      const f = step(dtSec)
      return { ...info, ...f, speed: f.riding ? f.speedKmh : 0, online: true, sim: true, ts: now }
    })
    if (now - friendsAt >= 4000) {
      lastFriends = moved
      friendsAt = now
    }
    return {
      raw: { lat: p.lat, lng: p.lng, accuracy: 5, speed: p.speedKmh / 3.6, time: now },
      friends: lastFriends,
    }
  }
}
