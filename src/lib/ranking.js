const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const round1 = (n) => Math.round(n * 10) / 10

/** 오늘 탄 라이딩 중 최고 속도 { top, ts } | null. simulated 가 같은 기록만 본다. */
export function bestToday(rides, now, simulated) {
  let best = null
  for (const ride of rides) {
    if (!ride || Boolean(ride.simulated) !== simulated || !sameDay(ride.startedAt, now)) continue
    const top = round1(ride.maxKmh)
    if (top > 0 && top > (best?.top ?? 0)) best = { top, ts: ride.startedAt }
  }
  return best
}

/** 오늘 기록만 빠른 순으로 정렬하고 순위(place)를 붙인다. 같은 속도는 같은 순위. */
export function buildRanking(entries, now) {
  const sorted = entries
    .filter((e) => e.top > 0 && sameDay(e.ts, now))
    .sort((a, b) => b.top - a.top || a.ts - b.ts)
  return sorted.map((e) => ({ ...e, place: sorted.findIndex((o) => o.top === e.top) + 1 }))
}
