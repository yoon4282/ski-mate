/** 어두운 지도 위에서 서로 구분되는 참가자 색상 (Firebase 에는 인덱스만 저장) */
export const MEMBER_COLORS = [
  '#facc15', '#22d3ee', '#fb7185', '#4ade80', '#c084fc', '#fb923c', '#60a5fa', '#f5f5f4',
]

export const colorOf = (index) => MEMBER_COLORS[index] ?? MEMBER_COLORS[0]

/** 이미 쓰이지 않는 첫 번째 색을 고른다. 모두 쓰이면 인원 수로 순환. */
export function pickColor(usedIndexes) {
  const free = MEMBER_COLORS.findIndex((_, i) => !usedIndexes.includes(i))
  return free >= 0 ? free : usedIndexes.length % MEMBER_COLORS.length
}
