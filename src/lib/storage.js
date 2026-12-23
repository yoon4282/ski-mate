const RIDES = 'skimate:rides'
const DRAFT = 'skimate:draft'
const SIM_RESORT = 'skimate:simResort'
const NAME = 'skimate:name'
const MAX_POINTS = 1000

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false // 저장 공간 부족 또는 사생활 보호 모드
  }
}

/** 긴 경로는 균등하게 솎아 저장 공간을 아낀다 (거리·속도 값은 원본 기준). */
export function thinPath(path, max = MAX_POINTS) {
  const total = path.reduce((n, s) => n + s.length, 0)
  if (total <= max) return path
  const every = Math.ceil(total / max)
  return path.map((s) => s.filter((_, i) => i % every === 0 || i === s.length - 1))
}

export const loadRides = () => read(RIDES, [])

export function saveRide(ride) {
  const rides = loadRides().filter((r) => r.id !== ride.id)
  return write(RIDES, [{ ...ride, path: thinPath(ride.path) }, ...rides])
}

export const deleteRide = (id) => write(RIDES, loadRides().filter((r) => r.id !== id))

/** 주행 중 앱이 강제 종료돼도 기록을 잃지 않도록 임시 저장 */
export const saveDraft = (ride) => write(DRAFT, { ...ride, path: thinPath(ride.path) })
export const clearDraft = () => {
  try {
    localStorage.removeItem(DRAFT)
  } catch {
    /* 저장소를 쓸 수 없는 환경 */
  }
}

/** 남아 있는 임시 기록을 정식 기록으로 옮기고 반환. 없으면 null */
export function recoverDraft() {
  const draft = read(DRAFT, null)
  if (!draft) return null
  if (draft.distanceKm > 0 && !saveRide(draft)) return null
  clearDraft()
  return draft.distanceKm > 0 ? draft : null
}

/** 시뮬레이션에서 마지막으로 고른 스키장 */
export const loadSimResort = () => read(SIM_RESORT, null)
export const saveSimResort = (id) => write(SIM_RESORT, id)

export const loadName = () => read(NAME, '')
export const saveName = (name) => write(NAME, name)
