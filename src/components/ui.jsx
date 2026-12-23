import { ChevronDown, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { SKI_RESORTS } from '../data/skiResorts.js'

/** 아래에서 올라오는 전체 폭 패널 */
export function Sheet({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-t-2 border-line bg-panel p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white backdrop:bg-black/75 sm:mx-auto sm:max-w-lg"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-extrabold">{title}</h2>
        <IconButton label="닫기" onClick={onClose}><X size={28} /></IconButton>
      </div>
      {children}
    </dialog>
  )
}

/** 장갑을 낀 채 닫을 수 있는 큰 버튼의 안내 모달 */
export function Notice({ title, message, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border-2 border-line bg-panel p-6 text-white backdrop:bg-black/75"
    >
      <h2 className="text-2xl font-extrabold">{title}</h2>
      <p className="mt-3 text-lg leading-relaxed break-keep whitespace-pre-line text-slate-100">{message}</p>
      <button type="button" onClick={onClose} className="mt-6 h-16 w-full rounded-2xl bg-white text-xl font-extrabold text-black active:bg-slate-300">
        확인
      </button>
    </dialog>
  )
}

export function IconButton({ label, className = '', ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-12 shrink-0 place-items-center rounded-xl bg-panel text-white active:bg-line ${className}`}
      {...props}
    />
  )
}

export function SimulationToggle({ checked, onChange, compact = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex items-center justify-between gap-3 rounded-2xl border-2 text-left ${
        compact ? 'h-12 bg-night px-3' : 'w-full bg-panel p-4'
      } ${checked ? 'border-violet-400' : 'border-line'}`}
    >
      <span>
        <span className={`block font-bold ${compact ? 'text-sm' : 'text-lg'}`}>
          {compact ? '시뮬레이션' : '시뮬레이션 모드'}
        </span>
        {!compact && (
          <span className="mt-0.5 block text-sm break-keep text-slate-300">
            GPS 없이 가상 주행과 가상 친구 2명으로 테스트
          </span>
        )}
      </span>
      <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 ${checked ? 'justify-end bg-violet-500' : 'bg-slate-600'}`}>
        <span className="size-5 rounded-full bg-white" />
      </span>
    </button>
  )
}

export function SimResortSelect({ value, onChange, compact = false }) {
  return (
    <span className="relative block">
      <select
        aria-label="시뮬레이션 스키장"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full appearance-none rounded-2xl border-2 border-violet-400 pr-10 font-bold text-white ${
          compact ? 'h-12 bg-night pl-3 text-base' : 'h-16 bg-panel pl-4 text-lg'
        }`}
      >
        {SKI_RESORTS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2" size={22} aria-hidden />
    </span>
  )
}
