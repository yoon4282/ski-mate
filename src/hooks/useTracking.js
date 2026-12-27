import { useEffect, useRef, useState } from 'react'
import { SKI_RESORTS } from '../data/skiResorts.js'
import { createGpsFilter } from '../lib/gpsFilter.js'
import { isNative, watchNativeLocation } from '../lib/native.js'
import { createSimulation } from '../lib/simulation.js'

const IDLE = { status: 'searching', fix: null, fixAt: 0, accuracy: null }

/**
 * 실제 GPS 또는 시뮬레이션 좌표를 같은 필터에 통과시켜 제공한다.
 * status: 'searching' | 'weak'(정확도 25m 이상) | 'ok' | 'denied' | 'off' | 'unsupported'
 */
export function useTracking({ simulation, simResortId, onFix }) {
  const [gps, setGps] = useState(IDLE)
  const [simFriends, setSimFriends] = useState([])
  const onFixRef = useRef(onFix)
  useEffect(() => { onFixRef.current = onFix })

  useEffect(() => {
    const filter = createGpsFilter()
    setGps(IDLE)
    setSimFriends([])

    function handle(raw) {
      const result = filter.push(raw)
      if (result.ok) {
        const fixAt = Date.now()
        setGps({ status: 'ok', fix: result.fix, fixAt, accuracy: raw.accuracy })
        onFixRef.current(result.fix, fixAt)
      } else if (result.reason === 'accuracy') {
        setGps((g) => ({ ...g, status: 'weak', accuracy: raw.accuracy }))
      }
    }

    if (simulation) {
      const step = createSimulation(SKI_RESORTS.find((r) => r.id === simResortId))
      let last = Date.now()
      const tick = () => {
        const now = Date.now()
        const { raw, friends } = step(now, (now - last) / 1000)
        last = now
        handle(raw)
        setSimFriends(friends)
      }
      tick()
      const id = setInterval(tick, 1000)
      return () => clearInterval(id)
    }

    if (isNative) {
      return watchNativeLocation(handle, (status) => setGps((g) => ({ ...g, status })))
    }

    if (!('geolocation' in navigator)) {
      setGps({ ...IDLE, status: 'unsupported' })
      return
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        handle({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          speed: coords.speed,
          time: timestamp,
        }),
      (error) => {
        const denied = error.code === error.PERMISSION_DENIED
        setGps((g) => ({ ...g, status: denied ? 'denied' : 'searching' }))
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [simulation, simResortId])

  return { gps, simFriends }
}
