import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SKI_RESORTS } from '../src/data/skiResorts.js'
import { SKI_COURSES } from '../src/data/skiCourses.js'
import { createCourseMatcher, locateResort } from '../src/lib/courses.js'
import { checkGeofence, haversineKm } from '../src/lib/geo.js'
import { createGpsFilter } from '../src/lib/gpsFilter.js'
import { createRideTracker } from '../src/lib/rideTracker.js'
import { rideWithLifts } from './liftHelper.js'
import { createSimulation } from '../src/lib/simulation.js'
import { thinPath } from '../src/lib/storage.js'

const SEOUL = { lat: 37.5665, lng: 126.978 }
const BUSAN = { lat: 35.1796, lng: 129.0756 }
const north = (m) => 37.2 + m / 111195
const fix = (m, t, extra = {}) => ({ lat: north(m), lng: 128.8, accuracy: 5, speed: null, time: t * 1000, ...extra })

test('haversine: 서울-부산 약 325km', () => {
  assert.ok(Math.abs(haversineKm(SEOUL, BUSAN) - 325) < 3)
})

test('스키장 11곳, 반경 3~4km, 중심은 자기 자신 안', () => {
  assert.equal(SKI_RESORTS.length, 11)
  for (const r of SKI_RESORTS) {
    assert.ok(r.radiusKm >= 3 && r.radiusKm <= 4)
    const g = checkGeofence(r, SKI_RESORTS)
    assert.equal(g.resort.id, r.id)
    assert.ok(g.inside)
  }
})

test('지오펜스: 서울은 밖, 가장 가까운 곳은 곤지암', () => {
  const g = checkGeofence(SEOUL, SKI_RESORTS)
  assert.equal(g.inside, false)
  assert.equal(g.resort.name, '곤지암')
})

test('지오펜스: 반경 경계 안/밖', () => {
  const r = SKI_RESORTS[0]
  const at = (km) => ({ lat: r.lat + km / 111.195, lng: r.lng })
  assert.equal(checkGeofence(at(r.radiusKm - 0.05), SKI_RESORTS).inside, true)
  assert.equal(checkGeofence(at(r.radiusKm + 0.05), SKI_RESORTS).inside, false)
})

test('필터: accuracy 25m 이상 제외', () => {
  const f = createGpsFilter()
  assert.equal(f.push(fix(0, 0, { accuracy: 25 })).reason, 'accuracy')
  assert.equal(f.push(fix(0, 1, { accuracy: 24.9 })).ok, true)
})

test('필터: 150km/h 초과 튐은 버리고 다음 정상 좌표는 통과', () => {
  const f = createGpsFilter()
  f.push(fix(0, 0))
  assert.equal(f.push(fix(500, 1)).reason, 'speed')
  assert.equal(f.push(fix(20, 2)).ok, true)
  assert.equal(f.push(fix(30, 3, { speed: 60 })).reason, 'speed')
})

test('필터: 첫 좌표가 튄 값이어도 회복하고 구간을 끊는다', () => {
  const f = createGpsFilter()
  f.push(fix(5000, 0))
  assert.equal(f.push(fix(0, 1)).ok, false)
  assert.equal(f.push(fix(10, 2)).ok, false)
  const r = f.push(fix(20, 3))
  assert.equal(r.ok, true)
  assert.equal(r.fix.jump, true)
})

test('속도: 기기 속도 우선, 없으면 좌표로 계산', () => {
  const f = createGpsFilter()
  assert.ok(Math.abs(f.push(fix(0, 0, { speed: 10 })).fix.speedKmh - 36) < 0.01)
  const g = createGpsFilter()
  let r
  for (let t = 0; t <= 6; t++) r = g.push(fix(t * 10, t))
  assert.ok(Math.abs(r.fix.speedKmh - 36) < 0.5, String(r.fix.speedKmh))
})

test('트래커: 거리/최고/평균, 정지 흔들림 무시, 점프 구간 제외', () => {
  const tr = createRideTracker({ startedAt: 0 })
  const add = (m, t, speedKmh, jump = false) => tr.add({ ...fix(m, t), speedKmh, jump }, t * 1000)
  for (let t = 0; t <= 100; t++) add(t * 10, t, 36)
  add(1002, 101, 0)
  add(999, 102, 0)
  add(9000, 103, 90, true) // 점프 직후 값은 최고 속도에서 제외
  add(9000, 104, 50)
  const s = tr.snapshot(200000)
  assert.ok(Math.abs(s.distanceKm - 1) < 0.005, String(s.distanceKm))
  assert.equal(s.maxKmh, 50)
  assert.ok(Math.abs(s.avgKmh - 35.6) < 0.2, String(s.avgKmh)) // 서 있던 시간은 빼고 계산
  assert.equal(s.path.length, 2)
})

for (const resort of SKI_RESORTS) {
  test(`시뮬레이션 ${resort.name}: 필터 통과, 스키장 안, 코스와 리프트를 모두 탄다`, () => {
    const step = createSimulation(resort)
    const f = createGpsFilter()
    const matchers = [createCourseMatcher(), createCourseMatcher(), createCourseMatcher()]
    const seen = [new Set(), new Set(), new Set()]
    let named = 0
    for (let t = 0; t <= 900; t++) {
      const { raw, friends } = step(t * 1000, t ? 1 : 0)
      assert.equal(f.push(raw).ok, true)
      assert.equal(friends.length, 2)
      ;[raw, ...friends].forEach((p, i) => {
        const place = matchers[i].update({ lat: p.lat, lng: p.lng, time: t * 1000 })
        assert.equal(place?.resort.id, resort.id)
        if (place.course) seen[i].add(place.course.kind)
        if (i === 0 && place.course) named++
      })
    }
    for (const kinds of seen) assert.deepEqual([...kinds].sort(), ['lift', 'run'])
    assert.ok(named > 700, `코스 표시 ${named}/900초`)
  })
}

test('경로 솎아내기: 양 끝점 유지', () => {
  const seg = Array.from({ length: 5001 }, (_, i) => [i, i])
  const [out] = thinPath([seg])
  assert.ok(out.length <= 1002)
  assert.deepEqual([out[0], out.at(-1)], [seg[0], seg.at(-1)])
})

/** 코스를 따라 speed(m/s)로 이동하며 좌우 offset(m)만큼 흔들리는 위치 */
function* walk(line, speed, sway = 0) {
  const M = 111195
  const kx = M * Math.cos((line[0][0] * Math.PI) / 180)
  const pts = line.map(([lat, lng]) => [lng * kx, lat * M])
  let t = 0
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]
    const [dx, dy] = [pts[i][0] - ax, pts[i][1] - ay]
    const len = Math.hypot(dx, dy)
    for (let d = 0; d < len; d += speed) {
      const s = sway * Math.sin(t / 2)
      yield { lat: (ay + (dy * d - dx * s) / len) / M, lng: (ax + (dx * d + dy * s) / len) / kx, time: ++t * 1000 }
    }
  }
}

test('코스 판별: 전 스키장의 모든 슬로프·리프트를 따라가면 대부분 맞힌다', () => {
  const wrong = []
  let total = 0
  let right = 0
  for (const [id, { runs, lifts }] of Object.entries(SKI_COURSES)) {
    for (const [items, kind, speed, sway] of [[runs, 'run', 10, 12], [lifts, 'lift', 4, 0]]) {
      for (const item of items) {
        const line = item.lines.reduce((a, b) => (b.length > a.length ? b : a))
        const m = createCourseMatcher()
        let ok = 0
        let n = 0
        for (const p of walk(line, speed, sway)) {
          const place = m.update(p)
          if (p.time < 8000) continue
          n++
          if (place?.resort.id === id && place.course?.kind === kind && place.course.name === item.name) ok++
        }
        if (n < 10) continue
        total += n
        right += ok
        if (ok / n < 0.6) wrong.push(`${id} ${kind} ${item.name} ${Math.round((100 * ok) / n)}%`)
      }
    }
  }
  console.log(`코스 판별 정확도 ${((100 * right) / total).toFixed(1)}%`, wrong.join(', '))
  assert.ok(right / total > 0.85)
})

test('코스 판별: 스키장 밖은 null, 용평 베이스는 알펜시아로 헷갈리지 않는다', () => {
  assert.equal(createCourseMatcher().update({ ...SEOUL, time: 0 }), null)
  assert.equal(locateResort({ lat: 37.6445, lng: 128.681 }).name, '용평')
  assert.equal(locateResort({ lat: 37.6535, lng: 128.6733 }).name, '알펜시아')
})

test('트래커: 8초 이상 탄 코스만, 리프트를 타고 다시 타면 또 센다', () => {
  const tr = createRideTracker({ startedAt: 0 })
  const run = (name) => ({ kind: 'run', name })
  let t = 0
  const ride = (course, seconds) => {
    for (let i = 0; i < seconds; i++) tr.add({ ...fix(0, ++t), speedKmh: 0, jump: false }, t * 1000, { course })
  }
  ride(run('A'), 20)
  ride(run('B'), 3)
  ride(run('A'), 20)
  ride({ kind: 'lift', name: 'L' }, 60)
  ride(run('A'), 20)
  ride(run('B'), 20)
  assert.deepEqual(tr.snapshot().courses, ['A', 'A', 'B'])
})

test('랭킹: 오늘 실제 기록만, 빠른 순, 동점은 같은 순위', async () => {
  const { bestToday, buildRanking } = await import('../src/lib/ranking.js')
  const now = new Date(2026, 0, 10, 15).getTime()
  const day = 86400000
  const ride = (maxKmh, startedAt, simulated = false) => ({ maxKmh, startedAt, simulated })
  const rides = [null, ride(40.04, now - 1000), ride(90, now - day), ride(120, now, true), ride(55.55, now - 5000)]
  assert.deepEqual(bestToday(rides, now, false), { top: 55.6, ts: now - 5000 })
  assert.equal(bestToday(rides, now, true).top, 120)
  assert.equal(bestToday([ride(0, now)], now, false), null)
  const list = buildRanking(
    [{ id: 'a', top: 50, ts: now }, { id: 'b', top: 60, ts: now }, { id: 'c', top: 60, ts: now - 1 }, { id: 'd', top: 99, ts: now - day }],
    now,
  )
  assert.deepEqual(list.map((r) => [r.id, r.place]), [['c', 1], ['b', 1], ['a', 3]])
})

test('최고 속도: 한 번 튄 속도는 넣지 않는다', () => {
  const tracker = createRideTracker({ startedAt: 0 })
  const speeds = [30, 35, 120, 40, 45]
  speeds.forEach((speedKmh, i) =>
    tracker.add({ lat: 37.2 + i * 1e-4, lng: 128.8, accuracy: 5, time: i * 1000, speedKmh, jump: i === 0 }, i * 1000))
  assert.equal(tracker.snapshot().maxKmh, 45)
})

test('코스 판별: 멈춘 뒤 시각이 조금 뒤로 가도 코스를 유지한다', () => {
  const step = createSimulation(SKI_RESORTS[0])
  const m = createCourseMatcher()
  let pos
  let place
  for (let t = 0; t < 20; t++) {
    pos = step(t * 1000, t ? 1 : 0).raw
    place = m.update({ lat: pos.lat, lng: pos.lng, time: t * 1000 })
  }
  assert.ok(place.course)
  const again = m.update({ lat: pos.lat, lng: pos.lng, time: 18999 })
  assert.equal(again.course?.name, place.course.name)
  assert.equal(m.update({ lat: pos.lat, lng: pos.lng, time: 18998 }).course?.name, place.course.name)
})

for (const resort of SKI_RESORTS) {
  test(`리프트 제외 ${resort.name}: 활주 거리·평균 속도에 리프트가 섞이지 않는다`, () => {
    for (const outage of [false, true]) {
      const r = rideWithLifts(resort, { noiseM: 4, outage })
      assert.ok(Math.abs(r.distanceKm / r.trueKm - 1) < 0.07, `활주 ${r.distanceKm} / ${r.trueKm}`)
      assert.ok(Math.abs(r.liftKm / r.trueLiftKm - 1) < 0.12, `리프트 ${r.liftKm} / ${r.trueLiftKm}`)
      assert.ok(Math.abs(r.avgKmh / r.trueAvg - 1) < 0.07, `평균 ${r.avgKmh} / ${r.trueAvg}`)
    }
  })
}
