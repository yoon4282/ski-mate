import { useState } from 'react'
import { QUICK_MESSAGES } from '../data/quickMessages.js'
import { Sheet } from './ui.jsx'

const STYLE = {
  notice: 'border-amber-300 bg-amber-300 text-black active:bg-amber-200',
  urgent: 'col-span-2 border-red-600 bg-red-600 active:bg-red-500',
}

export default function MessageSheet({ friendCount, onSend, onClose }) {
  const [confirming, setConfirming] = useState(null)

  if (confirming) {
    return (
      <Sheet title={`‘${confirming.text}’ 보내기`} onClose={onClose}>
        <p className="text-lg leading-relaxed break-keep">
          친구들 화면에 경고음과 함께 표시되고, 친구가 내 위치를 볼 수 있어요. 다쳤거나 위급하면 스키장 패트롤이나 119에 먼저 연락하세요.
        </p>
        <button type="button" onClick={() => onSend(confirming)} className="mt-5 h-24 w-full rounded-3xl bg-red-600 text-3xl font-black active:bg-red-500">
          도움 요청 보내기
        </button>
        <button type="button" onClick={() => setConfirming(null)} className="mt-3 h-16 w-full rounded-2xl border-2 border-white text-xl font-extrabold active:bg-line">
          취소
        </button>
      </Sheet>
    )
  }

  return (
    <Sheet title="빠른 메시지" onClose={onClose}>
      <p className="mb-4 break-keep text-slate-200">
        {friendCount > 0
          ? `접속 중인 친구 ${friendCount}명에게 보냅니다.`
          : '접속 중인 친구가 없어요. 보낸 뒤 5분 안에 접속하면 보입니다.'}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {QUICK_MESSAGES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => (m.level === 'urgent' ? setConfirming(m) : onSend(m))}
            className={`flex min-h-24 flex-col justify-center rounded-2xl border-2 px-3 py-2 text-left ${STYLE[m.level] ?? 'border-line bg-night active:bg-line'}`}
          >
            <span className="text-sm font-bold opacity-80">
              <span aria-hidden>{m.emoji}</span> {m.category}
            </span>
            <span className="mt-1 text-xl leading-tight font-extrabold text-balance break-keep">{m.text}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
