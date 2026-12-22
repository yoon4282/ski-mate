import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SKI_RESORTS } from '../src/data/skiResorts.js'
import { checkGeofence, haversineKm } from '../src/lib/geo.js'
import { createGpsFilter } from '../src/lib/gpsFilter.js'
import { createRideTracker } from '../src/lib/rideTracker.js'
import { createSimulation } from '../src/lib/simulation.js'
import { thinPath } from '../src/lib/storage.js'

const SEOUL = { lat: 37.5665, lng: 126.978 }
const BUSAN = { lat: 35.1796, lng: 129.0756 }
const north = (m) => 37.2 + m / 111195
const fix = (m, t, extra = {}) => ({ lat: north(m), lng: 128.8, accuracy: 5, speed: null, time: t * 1000, ...extra })

test('haversine: 서울-부산 약 325km', () => {
  assert.ok(Math.abs(haversineKm(SEOUL, BUSAN) - 325) < 3)
})

test('스키장 10곳, 반경 3~4km, 중심은 자기 자신 안', () => {
  assert.equal(SKI_RESORTS.length, 10)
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
  add(9000, 103, 50, true)
  const s = tr.snapshot(200000)
  assert.ok(Math.abs(s.distanceKm - 1) < 0.005, String(s.distanceKm))
  assert.equal(s.maxKmh, 50)
  assert.ok(Math.abs(s.avgKmh - 18) < 0.1)
  assert.equal(s.path.length, 2)
})

test('시뮬레이션: 필터를 통과하고 친구 2명이 움직인다', () => {
  const step = createSimulation(SKI_RESORTS[0])
  const f = createGpsFilter()
  const first = step(0, 0)
  assert.equal(first.friends.length, 2)
  let last
  for (let t = 1; t <= 900; t++) {
    last = step(t * 1000, 1)
    assert.equal(f.push(last.raw).ok, true)
    assert.ok(checkGeofence(last.raw, SKI_RESORTS).inside)
  }
  assert.notEqual(first.friends[0].lat, last.friends[0].lat)
})

test('경로 솎아내기: 양 끝점 유지', () => {
  const seg = Array.from({ length: 5001 }, (_, i) => [i, i])
  const [out] = thinPath([seg])
  assert.ok(out.length <= 1002)
  assert.deepEqual([out[0], out.at(-1)], [seg[0], seg.at(-1)])
})
