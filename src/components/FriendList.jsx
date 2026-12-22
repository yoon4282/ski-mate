import { colorOf } from '../lib/colors.js'
import { courseLabel } from '../lib/courses.js'
import { formatAgo } from '../lib/format.js'

function speedText(friend) {
  if (!friend.online) return '연결 끊김'
  if (friend.lat === undefined) return '위치 찾는 중'
  return friend.riding ? `${Math.round(friend.speed)} km/h` : '대기 중'
}

function placeText(place) {
  if (!place) return null
  const { resort, course } = place
  if (!course) return resort.name
  return course.kind === 'lift' ? `🚡 ${courseLabel(course)}` : courseLabel(course)
}

/** 접속 중인 친구: 현재 속도와 마지막 업데이트. 누르면 지도가 그 친구에게 이동한다. */
export default function FriendList({ friends, places, now, shared, onSelect }) {
  if (friends.length === 0) {
    return (
      <p className="px-4 py-4 text-center font-bold break-keep text-slate-300">
        {shared ? '아직 친구가 없어요. 오른쪽 위 공유 버튼으로 초대하세요.' : '친구 위치 공유가 꺼져 있어요.'}
      </p>
    )
  }
  return (
    <ul aria-label="접속 중인 친구" className="flex shrink-0 gap-2 overflow-x-auto px-3 py-2">
      {friends.map((f) => (
        <li key={f.id} className="shrink-0">
          <button
            type="button"
            disabled={f.lat === undefined}
            onClick={() => onSelect(f)}
            className="min-h-18 min-w-36 rounded-2xl border-2 bg-panel px-3 py-2 text-left active:bg-line"
            style={{ borderColor: f.online ? colorOf(f.color) : '#475569' }}
          >
            <span className="block font-extrabold">
              {f.name}
              {f.sim && <span className="ml-1.5 rounded bg-violet-600 px-1 text-xs">가상</span>}
            </span>
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-black tabular-nums">{speedText(f)}</span>
              <span className="text-sm text-slate-300 tabular-nums">{formatAgo(now - f.ts)}</span>
            </span>
            {f.online && placeText(places[f.id]) && (
              <span className="block text-sm font-bold text-slate-200">{placeText(places[f.id])}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}
