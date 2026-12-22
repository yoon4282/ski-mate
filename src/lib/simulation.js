/** 시뮬레이션 모드: 가상 슬로프를 활강 → 리프트로 올라가기를 반복하는 나와 친구 2명 */

const M_PER_DEG_LAT = 111320

/** 정상에서 S자로 내려온 뒤 리프트(직선)로 되돌아오는 순환 코스. 좌표는 미터 단위 오프셋 */
function buildCourse({ x0, amplitude, turns, length }) {
  const points = []
  for (let i = 0; i <= 120; i++) {
    const t = i / 120
    points.push([x0 + amplitude * Math.sin(t * turns * 2 * Math.PI), length / 2 - t * length])
  }
  const downCount = points.length
  points.push([x0, length / 2])

  const cumulative = [0]
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    cumulative.push(cumulative[i - 1] + Math.hypot(bx - ax, by - ay))
  }
  return { points, cumulative, downLength: cumulative[downCount - 1], total: cumulative.at(-1) }
}

function createSkier(center, courseOptions, { startAt = 0, topKmh }) {
  const course = buildCourse(courseOptions)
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
      lng: center.lng + x / (M_PER_DEG_LAT * Math.cos((center.lat * Math.PI) / 180)),
      speedKmh: kmh,
      riding: downhill,
    }
  }
}

export function createSimulation(center) {
  const me = createSkier(center, { x0: 0, amplitude: 90, turns: 4, length: 1800 }, { topKmh: 52 })
  const friends = [
    {
      id: 'sim-1', name: '가상친구 민수', color: 5,
      step: createSkier(center, { x0: 260, amplitude: 70, turns: 5, length: 1500 }, { topKmh: 64, startAt: 0.2 }),
    },
    {
      id: 'sim-2', name: '가상친구 지연', color: 4,
      step: createSkier(center, { x0: -240, amplitude: 110, turns: 3, length: 1300 }, { topKmh: 38, startAt: 0.4 }),
    },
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
