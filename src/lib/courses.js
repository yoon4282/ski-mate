import { SKI_COURSES } from '../data/skiCourses.js'
import { SKI_RESORTS } from '../data/skiResorts.js'
import { haversineKm } from './geo.js'

/** 슬로프 중심선에서 이 거리 안이면 그 코스로 본다 (슬로프 폭 + GPS 오차) */
const RUN_MAX_M = 60
const LIFT_MAX_M = 25
/** 다른 코스가 이만큼 더 가까워야 바꾼다. 나란한 코스 사이에서 깜빡이는 것을 막는다. */
const SWITCH_MARGIN_M = 10
/** 새 코스가 이 시간 동안 계속 가장 가까워야 확정한다 */
const CONFIRM_MS = 4000
const LEAVE_MS = 12000
/** 진행 방향은 최근 이만큼의 이동으로 구한다 (턴의 좌우 움직임을 상쇄) */
const HEADING_WINDOW_MS = 20000
const HEADING_MIN_M = 15
const GAP_MS = 60000
/** 리프트를 탄 시점을 거슬러 찾는 범위 */
const BOARDING_LOOKBACK_MS = 90000
/** 신호가 끊긴 구간의 양 끝이 리프트에서 이 거리 안이면 리프트로 이동한 것으로 본다 */
const LIFT_GAP_M = 100
const CLOCK_JITTER_MS = 5000

const M_PER_DEG = 111195

/** 스키장마다 중심 기준 미터 좌표로 바꿔 둔다 */
const FEATURES = Object.fromEntries(
  SKI_RESORTS.map((resort) => {
    const kx = M_PER_DEG * Math.cos((resort.lat * Math.PI) / 180)
    const project = ({ lat, lng }) => [(lng - resort.lng) * kx, (lat - resort.lat) * M_PER_DEG]
    const prepare = (kind) => (item) => ({
      kind,
      name: item.name,
      level: item.level ?? null,
      lines: item.lines.map((line) => line.map(([lat, lng]) => project({ lat, lng }))),
    })
    const { runs, lifts } = SKI_COURSES[resort.id]
    return [resort.id, { project, items: [...runs.map(prepare('run')), ...lifts.map(prepare('lift'))] }]
  }),
)

/** 점에서 선까지의 최단 거리와 그 지점의 선 방향(단위 벡터) */
function nearestOn(lines, [px, py]) {
  let best = { distance: Infinity, dir: [0, 0] }
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1]
      const dx = line[i][0] - ax
      const dy = line[i][1] - ay
      const length = Math.hypot(dx, dy)
      if (length === 0) continue
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (length * length)))
      const distance = Math.hypot(px - ax - t * dx, py - ay - t * dy)
      if (distance < best.distance) best = { distance, dir: [dx / length, dy / length] }
    }
  }
  return best
}

/**
 * 현재 위치의 스키장. 반경이 겹치면(용평·알펜시아) 슬로프가 더 가까운 쪽을 고른다.
 * 스키장 밖이면 null
 */
export function locateResort(pos) {
  const inside = SKI_RESORTS.filter((r) => haversineKm(pos, r) <= r.radiusKm)
  if (inside.length <= 1) return inside[0] ?? null
  const distance = (r) => {
    const { project, items } = FEATURES[r.id]
    const point = project(pos)
    return Math.min(...items.map((item) => nearestOn(item.lines, point).distance))
  }
  return inside.map((r) => [distance(r), r]).sort((a, b) => a[0] - b[0])[0][1]
}

/** 신호가 끊긴 사이 a 에서 b 로 리프트를 타고 올라갔는지 */
export function isLiftClimb(a, b) {
  const resort = locateResort(b)
  if (!resort) return false
  const { project, items } = FEATURES[resort.id]
  const [p, q] = [project(a), project(b)]
  const length = Math.hypot(q[0] - p[0], q[1] - p[1])
  if (length < HEADING_MIN_M) return false
  return items.some((item) => {
    if (item.kind !== 'lift') return false
    const from = nearestOn(item.lines, p)
    if (from.distance > LIFT_GAP_M || nearestOn(item.lines, q).distance > LIFT_GAP_M) return false
    return ((q[0] - p[0]) * from.dir[0] + (q[1] - p[1]) * from.dir[1]) / length > 0.9
  })
}

/**
 * 한 사람의 위치를 차례로 받아 지금 타는 슬로프/리프트를 추정한다.
 * update({lat, lng, time}) → { resort, course, since } | null
 *   course: { kind: 'run' | 'lift', name, level } | null
 *   since: 지금 코스를 실제로 타기 시작한(또는 벗어난) 시각
 */
export function createCourseMatcher() {
  let resort = null
  let history = []
  let trail = [] // 리프트 승차 시점을 찾기 위한 최근 이동
  let currentSince = 0
  let current = null
  let challenger = null
  let challengerSince = 0
  let place = null

  function reset(nextResort) {
    resort = nextResort
    history = []
    trail = []
    current = null
    challenger = null
  }

  function heading(point, time) {
    history = history.filter((h) => time - h.time <= HEADING_WINDOW_MS)
    history.push({ point, time })
    const [ox, oy] = history[0].point
    const dx = point[0] - ox
    const dy = point[1] - oy
    const moved = Math.hypot(dx, dy)
    return moved >= HEADING_MIN_M ? [dx / moved, dy / moved] : null
  }

  /** 리프트로 확정됐을 때, 최근 이동 중 리프트 방향으로 가장 아래에 있던 때가 승차 시점이다 */
  function boardedAt(item, point) {
    const { dir } = nearestOn(item.lines, point)
    const progress = (t) => t.point[0] * dir[0] + t.point[1] * dir[1]
    return trail.reduce((low, t) => (progress(t) <= progress(low) ? t : low)).time
  }

  /** 리프트에서 내린 시각: 최근 이동 중 처음으로 리프트의 가장 높은 곳에 닿은 때 */
  function alightedAt(item) {
    const line = item.lines[0]
    const end = line.at(-1)
    const length = Math.hypot(end[0] - line[0][0], end[1] - line[0][1])
    const dir = [(end[0] - line[0][0]) / length, (end[1] - line[0][1]) / length]
    const along = ([x, y]) => x * dir[0] + y * dir[1]
    const progress = (t) => Math.min(along(t.point), along(end))
    const highest = Math.max(...trail.map(progress))
    return trail.find((t) => progress(t) >= highest - 5).time
  }

  function costOf(item, point, move) {
    const { distance, dir } = nearestOn(item.lines, point)
    const along = move ? move[0] * dir[0] + move[1] * dir[1] : null
    if (item.kind === 'lift') {
      // 리프트는 오르막 방향으로 곧게 움직일 때만. 멈춘 리프트에 앉아 있으면 유지한다.
      const riding = along === null ? current === item : along > 0.9
      return riding && distance <= LIFT_MAX_M ? distance - SWITCH_MARGIN_M : Infinity
    }
    if (distance > RUN_MAX_M || (along !== null && along < -0.3)) return Infinity
    return distance + (along === null ? 0 : (1 - along) * 8)
  }

  return {
    update({ lat, lng, time }) {
      const found = locateResort({ lat, lng })
      const last = history.at(-1)
      // 멈춘 친구의 같은 좌표가 몇 ms 이른 시각으로 다시 올 수 있다. 처음부터 다시 판별하지 않고 무시한다.
      if (last && time <= last.time && last.time - time < CLOCK_JITTER_MS) return place
      if (found !== resort || (last && (time < last.time || time - last.time > GAP_MS))) reset(found)
      if (!resort) return (place = null)

      const { project, items } = FEATURES[resort.id]
      const point = project({ lat, lng })
      const move = heading(point, time)
      trail = trail.filter((t) => time - t.time <= BOARDING_LOOKBACK_MS)
      trail.push({ point, time })
      let best = null
      let bestCost = Infinity
      let currentCost = Infinity
      for (const item of items) {
        const cost = costOf(item, point, move)
        if (item === current) currentCost = cost
        if (cost < bestCost) [best, bestCost] = [item, cost]
      }
      if (best !== current && currentCost - bestCost < SWITCH_MARGIN_M) best = current

      if (best === current) {
        challenger = null
      } else {
        if (!challenger || challenger.item !== best) {
          challenger = { item: best }
          challengerSince = time
        }
        if (time - challengerSince >= (best ? CONFIRM_MS : LEAVE_MS)) {
          if (best?.kind === 'lift') currentSince = boardedAt(best, point)
          else currentSince = current?.kind === 'lift' ? alightedAt(current) : challengerSince
          current = best
          challenger = null
        }
      }

      // 바뀐 것이 없으면 같은 객체를 돌려줘 불필요한 화면 갱신을 막는다
      if (place?.resort !== resort || place.item !== current) {
        const course = current && { kind: current.kind, name: current.name, level: current.level }
        place = { resort, course, since: currentSince, item: current }
      }
      return place
    },
  }
}

export const courseLabel = (course) => course.name ?? (course.kind === 'lift' ? '리프트' : '슬로프')

/** 난이도 색 (어두운 지도에서 보이도록 최상급은 검정 대신 보라) */
export const LEVEL_COLORS = { 초급: '#4ade80', 초중급: '#a3e635', 중급: '#60a5fa', 중상급: '#22d3ee', 상급: '#f87171', 최상급: '#e879f9' }
export const levelColor = (level) => LEVEL_COLORS[level] ?? '#cbd5e1'
