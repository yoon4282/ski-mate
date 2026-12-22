const EARTH_RADIUS_KM = 6371

const toRad = (deg) => (deg * Math.PI) / 180

/** Haversine 공식: 두 좌표({lat, lng}) 사이의 거리(km) */
export function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const haversineM = (a, b) => haversineKm(a, b) * 1000

/** 가장 가까운 스키장과 거리, 허용 반경 안인지 여부 */
export function checkGeofence(pos, resorts) {
  let nearest = null
  for (const resort of resorts) {
    const distanceKm = haversineKm(pos, resort)
    if (!nearest || distanceKm < nearest.distanceKm) nearest = { resort, distanceKm }
  }
  return { ...nearest, inside: nearest.distanceKm <= nearest.resort.radiusKm }
}
