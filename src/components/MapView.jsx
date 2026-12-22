import L from 'leaflet'
import { useEffect, useMemo, useRef } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import CourseLayer from './CourseLayer.jsx'
import { colorOf } from '../lib/colors.js'

const KOREA = [36.6, 127.9]
const FOLLOW_ZOOM = 15

export function DarkTiles() {
  return (
    <TileLayer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      maxZoom={19}
      crossOrigin="anonymous"
    />
  )
}

function MemberMarker({ lat, lng, name, color, me = false, offline = false }) {
  const icon = useMemo(() => {
    const size = me ? 26 : 22
    return L.divIcon({
      className: '',
      iconSize: [size, size],
      html: `<div class="member-dot ${me ? 'me' : ''} ${offline ? 'offline' : ''}" style="background:${colorOf(color)}"></div>`,
    })
  }, [color, me, offline])

  return (
    <Marker position={[lat, lng]} icon={icon} interactive={false} keyboard={false} zIndexOffset={me ? 1000 : 0}>
      <Tooltip permanent direction="top" offset={[0, -14]} className="name-label">
        {/* 닉네임은 React 텍스트로 넣어 HTML 삽입을 막는다 */}
        <span style={{ color: colorOf(color) }}>●</span> {me ? `${name} (나)` : name}
      </Tooltip>
    </Marker>
  )
}

function Camera({ me, follow, focus, onUserMove }) {
  const map = useMap()
  const zoomedIn = useRef(false)
  useMapEvents({ dragstart: onUserMove })

  // 라이딩 시작/종료로 지도 높이가 바뀌면 타일을 다시 맞춘다
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])

  const lat = me?.lat
  const lng = me?.lng
  useEffect(() => {
    if (!follow || lat === undefined) return
    if (zoomedIn.current) map.panTo([lat, lng])
    else map.setView([lat, lng], FOLLOW_ZOOM)
    zoomedIn.current = true
  }, [map, follow, lat, lng])

  useEffect(() => {
    if (focus) map.setView([focus.lat, focus.lng], Math.max(map.getZoom(), FOLLOW_ZOOM))
  }, [map, focus])

  return null
}

export default function MapView({ me, friends, resortIds, activeCourse, path, follow, focus, onUserMove }) {
  return (
    <MapContainer center={KOREA} zoom={7} zoomControl={false} className="h-full w-full">
      <DarkTiles />
      <Camera me={me} follow={follow} focus={focus} onUserMove={onUserMove} />
      {resortIds.map((id) => (
        <CourseLayer key={id} resortId={id} activeName={activeCourse} />
      ))}
      {path && <Polyline positions={path} pathOptions={{ color: '#facc15', weight: 5 }} />}
      {friends
        .filter((f) => f.lat !== undefined && f.lng !== undefined)
        .map((f) => (
          <MemberMarker key={f.id} lat={f.lat} lng={f.lng} name={f.name} color={f.color} offline={!f.online} />
        ))}
      {me && <MemberMarker me lat={me.lat} lng={me.lng} name={me.name} color={me.color} />}
    </MapContainer>
  )
}
