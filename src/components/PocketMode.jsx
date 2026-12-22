import { LockOpen, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatAgo, formatDuration } from '../lib/format.js'

const REVEAL_MS = 5000
const HOLD_MS = 1500

/**
 * 주머니 모드: 화면을 켠 채 검게 덮고 터치를 잠근다. GPS·기록·위치 공유는 계속된다.
 * 화면을 누르면 5초간 정보가 보이고, 잠금 해제 버튼을 길게 눌러야 풀린다.
 */
export default function PocketMode({ now, ride, speedKmh, gpsLabel, alerts, awake, onUnlock }) {
  const ref = useRef(null)
  const revealTimer = useRef(null)
  const holdTimer = useRef(null)
  const [revealed, setRevealed] = useState(true)
  const [holding, setHolding] = useState(false)

  function reveal() {
    setRevealed(true)
    clearTimeout(revealTimer.current)
    revealTimer.current = setTimeout(() => setRevealed(false), REVEAL_MS)
  }

  useEffect(() => {
    const dialog = ref.current
    let mounted = true
    // 안드로이드 뒤로 가기로 닫혀도 다시 잠근다
    const relock = () => { if (mounted && !dialog.open) dialog.showModal() }
    dialog.showModal()
    dialog.addEventListener('close', relock)
    document.documentElement
      .requestFullscreen?.()
      .then(() => {
        if (!mounted) return document.exitFullscreen()
        // 나중에 전체 화면이 된 요소가 위에 그려지므로 잠금 화면을 다시 맨 위로 올린다
        dialog.close()
        dialog.showModal()
      })
      .catch(() => {})
    reveal()
    return () => {
      mounted = false
      dialog.removeEventListener('close', relock)
      dialog.close()
      clearTimeout(revealTimer.current)
      clearTimeout(holdTimer.current)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [])

  function startHold() {
    clearTimeout(holdTimer.current)
    setHolding(true)
    holdTimer.current = setTimeout(() => {
      navigator.vibrate?.(80)
      onUnlock()
    }, HOLD_MS)
  }

  function cancelHold() {
    clearTimeout(holdTimer.current)
    setHolding(false)
  }

  // OLED 번인을 막기 위해 표시 위치를 1분마다 조금씩 옮긴다
  const shift = (Math.floor(now / 60000) % 5) * 12 - 24

  return (
    <dialog
      ref={ref}
      aria-label="주머니 모드"
      onCancel={(e) => e.preventDefault()}
      onPointerDown={reveal}
      onContextMenu={(e) => e.preventDefault()}
      className="m-0 h-dvh max-h-none w-screen max-w-none touch-none overflow-hidden bg-black text-white select-none backdrop:bg-black"
    >
      <div className="flex h-full flex-col items-center px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
        {!awake && (
          <p className="flex items-center gap-2 rounded-2xl border-2 border-amber-500 p-3 text-left font-bold break-keep text-amber-300">
            <TriangleAlert className="shrink-0" aria-hidden />
            화면 꺼짐을 막지 못했어요. 저전력 모드를 끄고, 휴대폰 설정에서 자동 잠금 시간을 길게 바꿔주세요.
          </p>
        )}

        {alerts.length > 0 && (
          <ul className="mt-3 flex w-full max-w-md flex-col gap-2">
            {alerts.map((a) => (
              <li key={a.key} className={`rounded-2xl border-2 p-3 ${a.level === 'urgent' ? 'border-white bg-red-700' : 'border-slate-500'}`}>
                <p className="text-sm font-bold text-slate-200">{a.name} · {formatAgo(now - a.ts)}</p>
                <p className="text-2xl font-black break-keep">{a.message.emoji} {a.message.text}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="my-auto" style={{ transform: `translateY(${shift}px)` }}>
          {revealed ? (
            <>
              <p className="text-8xl leading-none font-black tabular-nums">
                {speedKmh === null ? (ride ? '--' : '0') : Math.round(speedKmh)}
                <span className="ml-2 text-2xl font-bold">km/h</span>
              </p>
              <p className="mt-4 text-xl font-bold tabular-nums">
                {ride
                  ? `${ride.distanceKm.toFixed(2)}km · ${formatDuration(Math.max(0, now - ride.startedAt))}`
                  : '기록 대기 중'}
              </p>
              <p className="mt-1 font-bold text-slate-300">{gpsLabel}</p>
            </>
          ) : (
            <p className="text-sm font-bold text-slate-600">
              {ride ? '● 기록 중' : '○ 기록 대기'} · 화면을 누르면 켜집니다
            </p>
          )}
        </div>

        {revealed && (
          <button
            type="button"
            onPointerDown={startHold}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onPointerCancel={cancelHold}
            onKeyDown={(e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) startHold() }}
            onKeyUp={cancelHold}
            className="relative h-24 w-full max-w-md overflow-hidden rounded-3xl border-2 border-white text-2xl font-black"
          >
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 bg-emerald-600 ease-linear"
              style={{ width: holding ? '100%' : '0%', transitionProperty: 'width', transitionDuration: holding ? `${HOLD_MS}ms` : '150ms' }}
            />
            <span className="relative flex items-center justify-center gap-3">
              <LockOpen size={28} aria-hidden /> 길게 눌러 잠금 해제
            </span>
          </button>
        )}
      </div>
    </dialog>
  )
}
