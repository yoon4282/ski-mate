import { X } from 'lucide-react'
import { colorOf } from '../lib/colors.js'
import { formatAgo } from '../lib/format.js'
import { IconButton } from './ui.jsx'

const STYLE = {
  notice: 'border-white bg-amber-300 text-black',
  urgent: 'border-white bg-red-700',
}
const FILLED = 'border-black bg-white text-black active:bg-slate-300'
const OUTLINED = 'border-current active:opacity-70'

/** 친구가 보낸 메시지를 화면 위쪽에 크게 표시한다. */
export default function MessageAlerts({ alerts, now, canLocate, onLocate, onReply, onDismiss }) {
  return (
    <div
      role="alert"
      className="pointer-events-none fixed inset-x-0 top-0 z-[2000] mx-auto flex max-w-2xl flex-col gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))]"
    >
      {alerts.map((a) => (
        <section
          key={a.key}
          className={`pointer-events-auto rounded-3xl border-4 p-3 shadow-2xl shadow-black ${STYLE[a.level] ?? 'bg-panel'}`}
          style={a.level ? undefined : { borderColor: colorOf(a.color) }}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 pl-1">
              <p className="font-bold">
                {a.name} <span className="ml-1 text-sm font-normal opacity-80">{formatAgo(now - a.ts)}</span>
              </p>
              <p className="text-2xl leading-tight font-black break-keep">
                <span aria-hidden>{a.message.emoji}</span> {a.message.text}
              </p>
            </div>
            <IconButton label="메시지 닫기" onClick={() => onDismiss(a)} className="bg-night"><X size={26} /></IconButton>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onReply(a)} className={`h-14 rounded-2xl border-2 text-lg font-extrabold ${a.message.place ? OUTLINED : FILLED}`}>
              알겠어
            </button>
            <button type="button" disabled={!canLocate(a)} onClick={() => onLocate(a)} className={`h-14 rounded-2xl border-2 text-lg font-extrabold disabled:opacity-40 ${a.message.place ? FILLED : OUTLINED}`}>
              위치 보기
            </button>
          </div>
        </section>
      ))}
    </div>
  )
}
