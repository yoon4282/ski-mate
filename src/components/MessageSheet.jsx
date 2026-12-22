import { Siren } from 'lucide-react'
import { useState } from 'react'
import { QUICK_MESSAGES } from '../data/quickMessages.js'
import { Sheet } from './ui.jsx'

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
            onClick={() => (m.urgent ? setConfirming(m) : onSend(m))}
            className={
              m.urgent
                ? 'col-span-2 flex h-20 items-center justify-center gap-3 rounded-2xl bg-red-600 text-2xl font-black active:bg-red-500'
                : 'h-20 rounded-2xl border-2 border-line bg-night px-2 text-xl font-extrabold break-keep active:bg-line'
            }
          >
            {m.urgent && <Siren size={30} aria-hidden />} {m.text}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
