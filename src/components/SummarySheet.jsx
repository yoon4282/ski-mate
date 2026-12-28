import { useEffect } from 'react'
import { MapContainer, Polyline, useMap } from 'react-leaflet'
import { SKI_RESORTS } from '../data/skiResorts.js'
import CourseLayer from './CourseLayer.jsx'
import { formatDate, formatDuration } from '../lib/format.js'
import { DarkTiles } from './MapView.jsx'
import { Sheet } from './ui.jsx'

export default function SummarySheet({ title, ride, warning, rankText, onClose, children }) {
  const hasPath = ride.path.some((segment) => segment.length > 1)
  // 이전 버전에서 저장한 기록에는 courses 가 없다
  const counts = new Map()
  for (const name of ride.courses ?? []) counts.set(name, (counts.get(name) ?? 0) + 1)
  const courses = [...counts]
  const resort = SKI_RESORTS.find((r) => r.name === ride.resort)
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="mb-3 text-slate-200">
        {formatDate(ride.startedAt)} · {ride.resort}{ride.simulated && ' (시뮬레이션)'}
      </p>
      {warning && <p role="alert" className="mb-3 rounded-xl bg-amber-300 p-3 font-bold text-black">{warning}</p>}
      {rankText && <p className="mb-3 rounded-xl border-2 border-yellow-300 p-3 text-center text-lg font-extrabold">{rankText}</p>}
      <dl className="grid grid-cols-2 gap-3">
        <Item label="최고 속도" value={ride.maxKmh.toFixed(1)} unit="km/h" highlight />
        <Item label="평균 속도" value={ride.avgKmh.toFixed(1)} unit="km/h" />
        <Item label={ride.liftKm === undefined ? '총 거리' : '활주 거리'} value={ride.distanceKm.toFixed(2)} unit="km" />
        <Item label="주행 시간" value={formatDuration(ride.durationMs)} />
      </dl>
      {ride.liftKm > 0 && (
        <p className="mt-3 rounded-2xl bg-night p-3 font-bold tabular-nums">
          🚡 리프트 {ride.liftKm.toFixed(2)}km · {formatDuration(ride.liftMs)}
          <span className="block text-sm break-keep text-slate-300">거리와 평균 속도에는 넣지 않았어요</span>
        </p>
      )}
      {courses.length > 0 && (
        <section className="mt-3 rounded-2xl bg-night p-3">
          <h3 className="font-bold text-slate-300">탄 코스</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {courses.map(([name, times]) => (
              <li key={name} className="rounded-lg bg-line px-2.5 py-1 text-lg font-extrabold">
                {name}{times > 1 && <span className="ml-1 text-yellow-300">×{times}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="isolate mt-3 h-56 overflow-hidden rounded-2xl border-2 border-line">
        {hasPath ? (
          <MapContainer
            center={ride.path[0][0]}
            zoom={15}
            zoomControl={false}
            className="h-full w-full"
          >
            <DarkTiles />
            {resort && <CourseLayer resortId={resort.id} />}
            <FitPath path={ride.path} />
            <Polyline positions={ride.path} pathOptions={{ color: '#facc15', weight: 5 }} />
          </MapContainer>
        ) : (
          <p className="grid h-full place-items-center text-slate-300">기록된 이동 경로가 없어요.</p>
        )}
      </div>
      {children}
      <button type="button" onClick={onClose} className="mt-4 h-16 w-full rounded-2xl bg-white text-xl font-extrabold text-black active:bg-slate-300">
        확인
      </button>
    </Sheet>
  )
}

function Item({ label, value, unit, highlight = false }) {
  return (
    <div className="rounded-2xl bg-night p-3">
      <dt className="font-bold text-slate-300">{label}</dt>
      <dd className={`text-3xl font-black tabular-nums ${highlight ? 'text-yellow-300' : ''}`}>
        {value}
        {unit && <span className="ml-1 text-base font-bold text-white">{unit}</span>}
      </dd>
    </div>
  )
}

/** 시트가 열려 지도 크기가 정해진 뒤에 전체 경로가 보이도록 맞춘다 */
function FitPath({ path }) {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ pan: false })
      map.fitBounds(path.flat(), { padding: [24, 24], maxZoom: 17, animate: false })
    })
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map, path])
  return null
}
