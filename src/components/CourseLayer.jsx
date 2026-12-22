import L from 'leaflet'
import { memo, useEffect, useMemo, useState } from 'react'
import { Marker, Polyline, useMap, useMapEvents } from 'react-leaflet'
import { SKI_COURSES } from '../data/skiCourses.js'
import { levelColor } from '../lib/courses.js'

const LABEL_MIN_ZOOM = 15
const PLAIN_NAMES = new Set(['리프트', '곤돌라'])

const longest = (lines) => lines.reduce((a, b) => (b.length > a.length ? b : a))

function labelIcon(name, color) {
  const element = document.createElement('span')
  element.className = 'course-label'
  element.style.color = color
  element.textContent = name
  return L.divIcon({ className: '', iconSize: [0, 0], html: element })
}

/** 스키장의 슬로프(난이도 색)와 리프트(흰 점선)를 이름과 함께 그린다. */
export default memo(function CourseLayer({ resortId, activeName }) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  // 이벤트 등록 전에 지도가 이미 확대됐을 수 있어 한 번 더 읽는다
  useEffect(() => setZoom(map.getZoom()), [map])

  const { runs, lifts } = SKI_COURSES[resortId]
  const labels = useMemo(
    () =>
      [...runs, ...lifts]
        .filter((item) => item.name && !PLAIN_NAMES.has(item.name))
        .map((item) => {
          const line = longest(item.lines)
          const color = item.level === undefined ? '#ffffff' : levelColor(item.level)
          return { name: item.name, at: line[Math.floor(line.length / 2)], icon: labelIcon(item.name, color) }
        }),
    [runs, lifts],
  )

  // 겹치는 이름은 먼저 나온 것(슬로프 우선)만 남기고, 확대하면 나머지가 나타난다
  const visible = useMemo(() => {
    if (zoom < LABEL_MIN_ZOOM) return []
    const boxes = []
    return labels.filter(({ name, at }) => {
      const { x, y } = map.project(at, zoom)
      const half = name.length * 7 + 4
      if (boxes.some((b) => Math.abs(b.x - x) < b.half + half && Math.abs(b.y - y) < 20)) return false
      boxes.push({ x, y, half })
      return true
    })
  }, [labels, map, zoom])

  return (
    <>
      {lifts.map((lift, i) => (
        <Polyline key={`l${i}`} positions={lift.lines} interactive={false} pathOptions={{ color: '#fff', weight: 2, opacity: 0.7, dashArray: '2 6' }} />
      ))}
      {runs.map((run, i) => {
        const active = run.name !== null && run.name === activeName
        return (
          <Polyline
            key={`r${i}`}
            positions={run.lines}
            interactive={false}
            pathOptions={{ color: levelColor(run.level), weight: active ? 9 : 4, opacity: active ? 1 : 0.75 }}
          />
        )
      })}
      {visible.map((label) => (
        <Marker key={label.name} position={label.at} icon={label.icon} interactive={false} keyboard={false} zIndexOffset={-1000} />
      ))}
    </>
  )
})
