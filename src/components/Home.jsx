import { Download, History, LoaderCircle, MountainSnow } from 'lucide-react'
import { useState } from 'react'
import { isFirebaseConfigured } from '../firebase.js'
import { isKakaoInApp, openInDefaultBrowser } from '../lib/kakao.js'
import { loadName } from '../lib/storage.js'
import HistorySheet from './HistorySheet.jsx'
import { isNative } from '../lib/native.js'
import { IconButton, SimResortSelect, SimulationToggle } from './ui.jsx'

const primary = 'bg-yellow-400 text-black active:bg-yellow-300'
const secondary = 'border-2 border-white bg-transparent text-white active:bg-line'

/** 안드로이드 브라우저로 접속한 사람에게만 앱을 권한다 */
const offerApp = !isNative && /Android/i.test(navigator.userAgent)

export default function Home({ initialCode, recovered, simulation, onSimulationChange, simResortId, onSimResortChange, onEnter }) {
  const [name, setName] = useState(loadName)
  const [code, setCode] = useState(initialCode)
  const [busy, setBusy] = useState(null) // 'create' | 'join'
  const [error, setError] = useState('')
  const [showHistory, setShowHistory] = useState(false)

  async function enter(kind) {
    if (busy) return
    const trimmed = name.trim()
    if (!trimmed) return setError('닉네임을 입력해주세요.')
    if (kind === 'join' && code.length !== 4) return setError('4자리 방 코드를 입력해주세요.')
    setError('')
    setBusy(kind)
    try {
      await onEnter(trimmed, kind === 'join' ? code : null)
    } catch (e) {
      setError(e.message)
      setBusy(null)
    }
  }

  // 초대 링크로 들어왔다면 '참가'가 주 동작
  const invited = Boolean(initialCode)

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col gap-6 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between">
        <h1 className="flex items-center gap-3 text-3xl font-black">
          <MountainSnow size={36} className="text-yellow-400" aria-hidden />
          스키메이트
        </h1>
        <IconButton label="라이딩 기록" onClick={() => setShowHistory(true)}><History size={26} /></IconButton>
      </header>

      {isKakaoInApp && (
        <section className="rounded-2xl border-2 border-[#FEE500] bg-panel p-4">
          <p className="font-bold break-keep">
            카카오톡 안에서 열렸어요. 위치 공유와 기록이 안정적으로 되도록 기본 브라우저에서 열어주세요.
          </p>
          <button
            type="button"
            onClick={openInDefaultBrowser}
            className="mt-3 h-16 w-full rounded-2xl bg-[#FEE500] text-xl font-extrabold text-black active:brightness-90"
          >
            기본 브라우저로 열기
          </button>
        </section>
      )}
      {recovered && (
        <p role="status" className="rounded-2xl border-2 border-emerald-400 bg-panel p-4 break-keep">
          종료되지 않은 라이딩({recovered.distanceKm.toFixed(2)}km)을 기록에 저장해 두었어요.
        </p>
      )}
      {!isFirebaseConfigured && (
        <p className="rounded-2xl border-2 border-amber-400 bg-panel p-4 break-keep">
          Firebase가 설정되지 않아 친구와 위치를 공유할 수 없어요. 혼자 기록하거나 시뮬레이션으로 테스트할 수 있습니다. 설정 방법은 README.md를 참고하세요.
        </p>
      )}

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => { e.preventDefault(); enter(code.length === 4 ? 'join' : 'create') }}
      >
        <label className="block">
          <span className="mb-2 block text-lg font-bold">닉네임</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={10}
            autoComplete="nickname"
            enterKeyHint="done"
            placeholder="친구들에게 보일 이름"
            className="h-16 w-full rounded-2xl border-2 border-line bg-panel px-4 text-xl font-bold placeholder:font-normal placeholder:text-slate-400"
          />
        </label>

        {isFirebaseConfigured ? (
          <>
            {!invited && (
              <BigButton kind="create" busy={busy} onClick={() => enter('create')} className={primary}>방 만들기</BigButton>
            )}
            <div>
              <label htmlFor="room-code" className="mb-2 block text-lg font-bold">
                {invited ? '초대받은 방 코드' : '친구가 만든 방에 참가'}
              </label>
              <div className="flex gap-3">
                <input
                  id="room-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0000"
                  className="h-20 w-0 flex-1 rounded-2xl border-2 border-line bg-panel text-center text-3xl font-black tracking-[0.3em] tabular-nums placeholder:text-slate-500"
                />
                <BigButton kind="join" busy={busy} onClick={() => enter('join')} className={`flex-1 ${invited ? primary : secondary}`}>참가</BigButton>
              </div>
            </div>
            {invited && (
              <BigButton kind="create" busy={busy} onClick={() => enter('create')} className={secondary}>새 방 만들기</BigButton>
            )}
          </>
        ) : (
          <BigButton kind="create" busy={busy} onClick={() => enter('create')} className={primary}>혼자 시작하기</BigButton>
        )}
        <p role="alert" className="min-h-6 font-bold break-keep text-red-300">{error}</p>
      </form>

      <div className="mt-auto">
        {offerApp && (
          <a
            href="https://github.com/yoon4282/ski-mate/releases/latest/download/ski-mate.apk"
            className="mb-3 flex items-center gap-3 rounded-2xl border-2 border-emerald-400 bg-panel p-4 active:bg-line"
          >
            <Download className="shrink-0 text-emerald-300" size={28} aria-hidden />
            <span>
              <span className="block text-lg font-bold">갤럭시 앱 설치</span>
              <span className="mt-0.5 block text-sm break-keep text-slate-300">화면을 꺼도 위치 공유와 기록이 계속돼요</span>
            </span>
          </a>
        )}
        <SimulationToggle checked={simulation} onChange={onSimulationChange} />
        {simulation && (
          <div className="mt-2"><SimResortSelect value={simResortId} onChange={onSimResortChange} /></div>
        )}
        <p className="mt-4 text-sm break-keep text-slate-300">
          방에 있는 동안 같은 코드를 아는 사람에게 내 위치가 보이고, 방을 나가면 즉시 삭제됩니다.
        </p>
      </div>

      {showHistory && <HistorySheet onClose={() => setShowHistory(false)} />}
    </main>
  )
}

function BigButton({ kind, busy, className, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={Boolean(busy)}
      className={`grid h-20 w-full place-items-center rounded-2xl text-2xl font-black disabled:opacity-60 ${className}`}
    >
      {busy === kind ? <LoaderCircle className="animate-spin" aria-label="연결 중" /> : children}
    </button>
  )
}
