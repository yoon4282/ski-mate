import { MessageCircle, Share2 } from 'lucide-react'
import { Sheet } from './ui.jsx'

export default function InviteSheet({ code, onKakao, onOther, onClose }) {
  return (
    <Sheet title="친구 초대" onClose={onClose}>
      <p className="text-center font-bold text-slate-300">방 코드</p>
      <p className="mb-5 text-center text-6xl font-black tracking-widest tabular-nums">{code}</p>
      <button
        type="button"
        onClick={onKakao}
        className="flex h-20 w-full items-center justify-center gap-3 rounded-2xl bg-[#FEE500] text-2xl font-black text-black active:brightness-90"
      >
        <MessageCircle size={30} fill="currentColor" aria-hidden /> 카카오톡으로 초대
      </button>
      <button
        type="button"
        onClick={onOther}
        className="mt-3 flex h-16 w-full items-center justify-center gap-3 rounded-2xl border-2 border-white text-xl font-extrabold active:bg-line"
      >
        <Share2 size={24} aria-hidden /> 다른 방법으로 공유
      </button>
    </Sheet>
  )
}
