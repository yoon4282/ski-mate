import { colorOf } from '../lib/colors.js'
import { Sheet } from './ui.jsx'

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' }

export default function RankingSheet({ ranking, simulation, shared, failed, onClose }) {
  return (
    <Sheet title="오늘의 최고 속도" onClose={onClose}>
      {simulation && (
        <p className="mb-3 rounded-xl bg-violet-900 p-3 font-bold break-keep">
          시뮬레이션 랭킹이에요. 친구들의 실제 랭킹에는 올라가지 않아요.
        </p>
      )}
      {failed && !simulation && (
        <p role="alert" className="mb-3 rounded-xl bg-amber-300 p-3 font-bold break-keep text-black">
          내 기록을 친구들에게 올리지 못했어요. Firebase 보안 규칙을 최신으로 게시했는지 확인해주세요.
        </p>
      )}
      {ranking.length === 0 ? (
        <p className="py-10 text-center text-lg break-keep text-slate-300">
          아직 오늘 기록이 없어요. ‘라이딩 하기’를 눌러 첫 기록을 남겨보세요.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {ranking.map((r) => (
            <li
              key={r.id}
              className={`flex items-center gap-3 rounded-2xl border-2 bg-night p-3 ${r.me ? 'border-yellow-300' : 'border-transparent'}`}
            >
              <span className="w-10 shrink-0 text-center text-2xl font-black tabular-nums" aria-label={`${r.place}위`}>
                {MEDALS[r.place] ?? r.place}
              </span>
              <span className="size-3 shrink-0 rounded-full" style={{ background: colorOf(r.color) }} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-xl font-extrabold">{r.name}{r.me && ' (나)'}</span>
              <span className="shrink-0 text-2xl font-black tabular-nums">
                {r.top.toFixed(1)}<span className="ml-1 text-sm font-bold text-slate-300">km/h</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {!shared && !simulation && (
        <p className="mt-3 text-center font-bold break-keep text-slate-300">방에 들어가면 친구들과 순위를 겨룰 수 있어요.</p>
      )}
      <p className="mt-4 text-center text-sm break-keep text-slate-300">
        기록보다 안전이 먼저예요. 붐비는 곳에서는 속도를 줄여주세요.
      </p>
    </Sheet>
  )
}
