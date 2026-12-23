/** 시뮬레이션용: 리프트 정상에서 슬로프를 따라 그 리프트 승차장까지 내려오는 길을 찾는다 */
import { SKI_COURSES } from '../data/skiCourses.js'

const M_PER_DEG = 111195
/** 서로 다른 슬로프로 갈아탈 수 있는 거리 */
const LINK_M = 70
/** 리프트 끝과 슬로프 사이의 허용 거리 */
const REACH_M = 250
/** 슬로프 밖으로 지나는 길은 멀게 계산해 되도록 슬로프로만 내려오게 한다 */
const OFF_RUN_COST = 6
const MIN_LENGTH_M = 300
const LEVELS = ['초급', '초중급', '중급', '중상급', '상급', '최상급']

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lengthOf = (points) => points.reduce((sum, p, i) => (i ? sum + dist(points[i - 1], p) : 0), 0)

/** 약 40m 간격으로 점을 채워 중간에서도 갈아탈 수 있게 한다 */
function densify(line) {
  const out = [line[0]]
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const n = Math.max(1, Math.ceil(dist(a, b) / 40))
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}

/** 리프트 하나의 가장 짧은 하산 길. 없으면 null */
function descend(nodes, links, up) {
  const bottom = up[0]
  const top = up.at(-1)
  const cost = nodes.map((n) => (dist(n.p, top) <= REACH_M ? dist(n.p, top) * OFF_RUN_COST : Infinity))
  const from = nodes.map(() => -1)
  const done = new Set()
  let goal = -1
  let goalCost = Infinity
  for (;;) {
    let i = -1
    for (let k = 0; k < nodes.length; k++) if (!done.has(k) && cost[k] < (cost[i] ?? Infinity)) i = k
    if (i < 0 || cost[i] >= goalCost) break
    done.add(i)
    const rest = dist(nodes[i].p, bottom)
    if (rest <= REACH_M && cost[i] + rest * OFF_RUN_COST < goalCost) {
      goal = i
      goalCost = cost[i] + rest * OFF_RUN_COST
    }
    for (const [j, c] of links[i]) {
      if (cost[i] + c < cost[j]) {
        cost[j] = cost[i] + c
        from[j] = i
      }
    }
  }
  if (goal < 0) return null
  const path = []
  for (let i = goal; i >= 0; i = from[i]) path.unshift(nodes[i])
  return { path, cost: goalCost }
}

const cache = new Map()

/**
 * 스키장의 순환 코스를 쉬운 순서로 최대 3개 돌려준다.
 * [{ points(중심 기준 미터), downCount, lift, runs, level }]
 */
export function findRoutes(resort) {
  if (cache.has(resort.id)) return cache.get(resort.id)
  const kx = M_PER_DEG * Math.cos((resort.lat * Math.PI) / 180)
  const project = ([lat, lng]) => [(lng - resort.lng) * kx, (lat - resort.lat) * M_PER_DEG]
  const { runs, lifts } = SKI_COURSES[resort.id]

  const nodes = []
  const links = []
  for (const run of runs) {
    for (const line of run.lines) {
      densify(line.map(project)).forEach((p, i, all) => {
        nodes.push({ p, run })
        links.push(i + 1 < all.length ? [[nodes.length, dist(p, all[i + 1])]] : [])
      })
    }
  }
  nodes.forEach((a, i) => nodes.forEach((b, j) => {
    const d = dist(a.p, b.p)
    if (a.run !== b.run && d <= LINK_M) links[i].push([j, 20 + d * OFF_RUN_COST])
  }))

  const routes = []
  for (const lift of lifts) {
    const up = lift.lines[0].map(project)
    const found = descend(nodes, links, up)
    if (!found) continue
    const down = found.path.map((n) => n.p)
    const length = lengthOf(down)
    if (length < MIN_LENGTH_M) continue
    const names = [...new Set(found.path.map((n) => n.run))]
    routes.push({
      points: [...down, ...up, down[0]],
      downCount: down.length,
      lift: lift.name,
      runs: names.map((r) => r.name),
      level: Math.max(...names.map((r) => LEVELS.indexOf(r.level))),
      quality: found.cost / length + (names.some((r) => !r.name) ? 1 : 0), // 1 에 가까울수록 슬로프로만 이어진 길
    })
  }
  routes.sort((a, b) => a.quality - b.quality)
  // 같은 슬로프로만 내려오는 길은 하나만 쓴다
  const distinct = routes.filter((r, i) => routes.findIndex((o) => o.runs.join() === r.runs.join()) === i)
  const picked = distinct.slice(0, 3).sort((a, b) => a.level - b.level)
  cache.set(resort.id, picked)
  return picked
}
