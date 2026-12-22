/**
 * OpenStreetMap 에서 슬로프·리프트를 받아 src/data/skiCourses.js 를 다시 만든다.
 *   npm run update-courses
 * 고도 자료(AWS Terrain Tiles)로 슬로프는 내리막, 리프트는 오르막 방향으로 정렬한다.
 * 이름을 고치려면 생성된 파일이 아니라 아래 RENAME 을 수정하세요.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { SKI_RESORTS } from '../src/data/skiResorts.js'
import { haversineM } from '../src/lib/geo.js'

/** 스키장별 이름 보정: 영문 표기를 국내에서 쓰는 이름으로. null 은 이름 없이 표시 */
const RENAME = {
  yongpyong: { 뉴엘로우: '뉴옐로우' },
  alpensia: { Alpha: '알파', Bravo: '브라보', Charlie: '찰리', Delta: '델타', Eco: '에코', Foxtrot: '폭스트롯' },
  vivaldi: {
    Blues: '블루스', Rock: '락', Classic: '클래식', Reggae: '레게', Jazz: '재즈',
    Techno: '테크노', Funky: '펑키', 'Hip-hop': '힙합', Ballards: '발라드',
  },
  // OSM 이름이 실제와 달라 쓰지 않는다. 실제 이름은 아래 WAYS 에서 지정
  konjiam: { 'Daebang-eo': null, Gwamegi: null, 'Godeung-eo': null, Gaori: null, Imyeonsu: null },
  elysian: {
    Dragon: '드래곤', Rabbit: '래빗', Deer: '디어', Horse: '호스', Pegasus: '페가수스',
    Zebra: '제브라', Penda: '팬더', Puma: '퓨마', Leopard: '레퍼드', Jeguar: '재규어',
  },
}

/**
 * OSM 이름이 없거나 틀린 곳은 way 번호로 직접 지정한다.
 *  - { name, level } : 그대로 적용
 *  - { splitAt, parts } : 한 선에 두 코스가 이어진 경우 splitAt 지점에서 나눈다 (내리막 순서)
 */
const WAYS = {
  // 곤지암
  469518154: { name: '씽큐2', level: '중급' },
  826463999: { name: '씽큐1', level: '상급' },
  469518155: { name: '퓨리케어2', level: '중상급' },
  826463998: { name: '익시오', level: '초중급' },
  469518152: { name: 'CNP1', level: '초중급' },
  469518153: { name: 'CNP2', level: '상급' },
  469518151: { name: '퓨리케어3', level: '초중급' },
  826464000: { splitAt: [37.33295, 127.28881], parts: [{ name: null, level: '상급' }, { name: 'CNP2', level: '상급' }] },
  826464001: { splitAt: [37.33043, 127.28387], parts: [{ name: '퓨리케어1', level: '중상급' }, { name: '퓨리케어3', level: '초중급' }] },
  486063094: { name: '휘센 리프트' },
  945151678: { name: '와이낫 리프트' },
  945151680: { name: '씽큐 리프트' },
  945151681: { name: '그램 리프트' },
  945151682: { name: 'CNP 리프트' },
}

/** OSM 에 슬로프가 없는 곳은 나란히 놓인 리프트 선을 거꾸로 써서 대신한다 */
const ALONG_LIFT = { konjiam: [{ name: '그램', level: '초급', lift: '휘센 리프트' }] }

const LEVELS = ['최상급', '중상급', '초중급', '상급', '중급', '초급']
const TAG_LEVEL = { novice: '초급', easy: '초급', intermediate: '중급', advanced: '상급', expert: '최상급', freeride: '최상급' }
const LIFTS = new Set(['chair_lift', 'gondola', 'cable_car', 'mixed_lift', 't-bar', 'drag_lift', 'magic_carpet'])

/** 용평과 알펜시아는 붙어 있어 이 위도로 나눈다 */
const inResort = (id, line) => {
  if (id !== 'yongpyong' && id !== 'alpensia') return true
  const lat = line.reduce((sum, p) => sum + p.lat, 0) / line.length
  return (id === 'alpensia') === lat > 37.6485
}

const cache = join(tmpdir(), 'ski-mate-dem')
const tiles = new Map()
async function tile(name) {
  if (tiles.has(name)) return tiles.get(name)
  await mkdir(cache, { recursive: true })
  const file = join(cache, `${name}.hgt.gz`)
  let packed = await readFile(file).catch(() => null)
  if (!packed) {
    const res = await fetch(`https://elevation-tiles-prod.s3.amazonaws.com/skadi/${name.slice(0, 3)}/${name}.hgt.gz`)
    if (!res.ok) throw new Error(`고도 자료 ${name}: ${res.status}`)
    packed = Buffer.from(await res.arrayBuffer())
    await writeFile(file, packed)
  }
  const data = gunzipSync(packed)
  tiles.set(name, data)
  return data
}

async function elevation({ lat, lng }) {
  const data = await tile(`N${Math.floor(lat)}E${Math.floor(lng)}`)
  const row = Math.round((Math.ceil(lat) - lat) * 3600)
  const col = Math.round((lng - Math.floor(lng)) * 3600)
  return data.readInt16BE((row * 3601 + col) * 2)
}

const lengthOf = (line) => line.slice(1).reduce((sum, p, i) => sum + haversineM(line[i], p), 0)
const pack = (line) => line.map((p) => [Number(p.lat.toFixed(5)), Number(p.lng.toFixed(5))])

/** '중급(우라누스)' → 우라누스/중급, '밸리(중급)' → 밸리/중급 */
function parseName(raw, resortId) {
  if (!raw) return { name: null, level: null }
  const level = LEVELS.find((l) => raw.includes(l)) ?? null
  const inner = raw.match(/^[가-힣]+급\((.+)\)$/)
  let name = (inner ? inner[1] : raw.replace(/\s*\([^)]*(급|강습|보드파크)\)\s*$/, '')).replace(/ 슬로프$/, '').trim()
  const table = RENAME[resortId] ?? {}
  if (name in table) name = table[name]
  if (name && /^[A-Z](-\d)?$/.test(name)) name = `${name} 슬로프`
  return { name, level }
}

function liftName(tags) {
  const raw = tags.name?.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*lift$/i, '').trim()
  const gondola = tags.aerialway === 'gondola' || tags.aerialway === 'cable_car'
  if (!raw || /gondola/i.test(raw)) return gondola ? '곤돌라' : '리프트'
  if (/리프트$|곤돌라$/.test(raw)) return raw
  return `${raw} ${gondola ? '곤돌라' : '리프트'}`
}

async function build(resort) {
  const km = 3.2
  const dLat = km / 111.2
  const dLng = dLat / Math.cos((resort.lat * Math.PI) / 180)
  const bbox = [resort.lng - dLng, resort.lat - dLat, resort.lng + dLng, resort.lat + dLat].map((v) => v.toFixed(5))
  const res = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`, {
    headers: { 'User-Agent': 'ski-mate-course-data/1.0' },
  })
  if (!res.ok) throw new Error(`${resort.name}: ${res.status} ${await res.text()}`)
  const { elements } = await res.json()
  const nodes = new Map(elements.filter((e) => e.type === 'node').map((n) => [n.id, { lat: n.lat, lng: n.lon }]))
  const ways = elements
    .filter((e) => e.type === 'way' && e.tags)
    .map((w) => ({ id: w.id, tags: w.tags, closed: w.nodes[0] === w.nodes.at(-1), line: w.nodes.map((id) => nodes.get(id)).filter(Boolean) }))
    .filter((w) => w.line.length > 1 && inResort(resort.id, w.line))

  const runs = new Map()
  const lifts = []
  const skipped = []
  function addRun({ name, level }, line) {
    const key = name ?? `unnamed-${runs.size}`
    const run = runs.get(key) ?? { name, level: null, lines: [] }
    run.level ??= level
    run.lines.push(pack(line))
    runs.set(key, run)
  }
  for (const { id, tags, closed, line } of ways) {
    const fixed = WAYS[id]
    const type = tags['piste:type']
    if (LIFTS.has(tags.aerialway)) {
      if ((await elevation(line[0])) > (await elevation(line.at(-1)))) line.reverse()
      lifts.push({ name: fixed?.name ?? liftName(tags), lines: [pack(line)] })
    } else if (type === 'downhill' || type === 'yes' || type === 'snow_park') {
      const { name, level } = parseName(tags.name ?? tags['piste:name'], resort.id)
      // 면(area)으로 그려진 슬로프는 중심선이 없어 판별에 쓸 수 없다
      if (closed) { skipped.push(name); continue }
      if (!name && lengthOf(line) < 100) continue
      if ((await elevation(line[0])) < (await elevation(line.at(-1)))) line.reverse()
      if (fixed?.parts) {
        const at = { lat: fixed.splitAt[0], lng: fixed.splitAt[1] }
        const cut = line.reduce((best, p, i) => (haversineM(p, at) < haversineM(line[best], at) ? i : best), 0)
        addRun(fixed.parts[0], line.slice(0, cut + 1))
        addRun(fixed.parts[1], line.slice(cut))
      } else {
        addRun(fixed ?? { name, level: level ?? TAG_LEVEL[tags['piste:difficulty']] ?? null }, line)
      }
    }
  }
  for (const { name, level, lift } of ALONG_LIFT[resort.id] ?? []) {
    runs.set(name, { name, level, lines: [lifts.find((l) => l.name === lift).lines[0].toReversed()] })
  }
  const lost = skipped.filter((n) => n && !runs.has(n))
  console.log(
    `${resort.name}: 슬로프 ${runs.size} (${[...runs.values()].map((r) => `${r.name ?? '?'}/${r.level ?? '-'}`).join(', ')})\n   리프트 ${lifts.length} (${lifts.map((l) => l.name).join(', ')})${lost.length ? `\n   제외된 면: ${lost}` : ''}`,
  )
  return { runs: [...runs.values()], lifts }
}

const result = {}
for (const resort of SKI_RESORTS) result[resort.id] = await build(resort)

const rows = Object.entries(result).map(([id, { runs, lifts }]) => {
  const list = (items) => items.map((i) => `      ${JSON.stringify(i)},`).join('\n')
  return `  ${id}: {\n    runs: [\n${list(runs)}\n    ],\n    lifts: [\n${list(lifts)}\n    ],\n  },`
})
await writeFile(
  new URL('../src/data/skiCourses.js', import.meta.url),
  `// 자동 생성 파일입니다. 직접 고치지 말고 scripts/update-courses.mjs 를 수정한 뒤 npm run update-courses 를 실행하세요.
// 자료: © OpenStreetMap contributors (ODbL)
// runs 는 내리막, lifts 는 오르막 방향으로 정렬되어 있습니다. lines: [[[위도, 경도], ...], ...]
export const SKI_COURSES = {
${rows.join('\n')}
}
`,
)
