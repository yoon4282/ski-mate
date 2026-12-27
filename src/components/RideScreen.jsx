import { History, LocateFixed, Lock, LogOut, MessageSquareText, Play, Share2, Square, Trophy, WifiOff } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { SKI_RESORTS } from '../data/skiResorts.js'
import { findMessage } from '../data/quickMessages.js'
import { useMessages } from '../hooks/useMessages.js'
import { usePlaces } from '../hooks/usePlaces.js'
import { useNow } from '../hooks/useNow.js'
import { useRide } from '../hooks/useRide.js'
import { useRoom } from '../hooks/useRoom.js'
import { useTracking } from '../hooks/useTracking.js'
import { useWakeLock } from '../hooks/useWakeLock.js'
import { locateResort } from '../lib/courses.js'
import { checkGeofence } from '../lib/geo.js'
import { isNative, shareNative } from '../lib/native.js'
import { formatDuration } from '../lib/format.js'
import { bestToday, buildRanking } from '../lib/ranking.js'
import { loadRides } from '../lib/storage.js'
import { isKakaoConfigured, loadKakao, shareRoomToKakao } from '../lib/kakao.js'
import FriendList from './FriendList.jsx'
import HistorySheet from './HistorySheet.jsx'
import InviteSheet from './InviteSheet.jsx'
import MapView from './MapView.jsx'
import MessageAlerts from './MessageAlerts.jsx'
import MessageSheet from './MessageSheet.jsx'
import PlaceBadge from './PlaceBadge.jsx'
import PocketMode from './PocketMode.jsx'
import RankingSheet from './RankingSheet.jsx'
import SummarySheet from './SummarySheet.jsx'
import { IconButton, Notice, SimResortSelect, SimulationToggle } from './ui.jsx'

/** 이보다 오래된 좌표로는 라이딩을 시작하지 않는다 */
const START_FIX_MAX_AGE_MS = 120000
/** 이 시간 동안 새 좌표가 없으면 현재 속도를 표시하지 않는다 */
const SPEED_MAX_AGE_MS = 10000
/** 연결이 끊긴 친구의 마지막 위치를 보여주는 시간 */
const OFFLINE_VISIBLE_MS = 30 * 60000

const GPS_LABEL = {
  searching: 'GPS 찾는 중',
  weak: 'GPS 약함',
  denied: '위치 권한 꺼짐',
  off: '위치 꺼짐',
  unsupported: 'GPS 미지원',
}

export default function RideScreen({ session, simulation, onSimulationChange, simResortId, onSimResortChange, onLeave }) {
  const now = useNow()
  const { ride, start, addFix, stop } = useRide()
  const { places, track, forget } = usePlaces()
  const { gps, simFriends } = useTracking({
    simulation,
    simResortId,
    onFix: (fix, at) => addFix(fix, at, track('me', fix)?.course),
  })
  const riding = ride !== null
  const fixAge = now - gps.fixAt
  const speedKmh = riding && gps.fix && fixAge < SPEED_MAX_AGE_MS ? gps.fix.speedKmh : null

  const [showHistory, setShowHistory] = useState(false)
  // 저장된 기록은 라이딩이 끝나거나 기록 창을 닫을 때만 다시 읽는다 (삭제하면 랭킹도 내려간다)
  const savedRides = useMemo(() => loadRides(), [riding, showHistory])
  const bestOf = (simulated) => bestToday([ride, ...savedRides], now, simulated)

  const [pocket, setPocket] = useState(false)
  const { alerts, receive, dismiss } = useMessages(pocket)
  const room = useRoom({
    session,
    onMessage: handleMessage,
    getRank: () => {
      const best = bestOf(false)
      return best && { name: session.name, color: session.color, ...best }
    },
    getState: () => {
      const state = { name: session.name, color: session.color, riding, sim: simulation }
      if (!gps.fix) return { state, ageMs: 0 }
      const ageMs = Math.max(0, Date.now() - gps.fixAt)
      return {
        state: {
          ...state,
          lat: gps.fix.lat,
          lng: gps.fix.lng,
          speed: riding && ageMs < SPEED_MAX_AGE_MS ? Math.round(gps.fix.speedKmh * 10) / 10 : 0,
        },
        ageMs,
      }
    },
  })
  // 웹에서는 라이딩 전에도 위치 공유가 끊기지 않게 화면을 켜 둔다. 안드로이드 앱은 화면이 꺼져도 된다.
  const awake = useWakeLock(!isNative)

  const [notice, setNotice] = useState(null) // { title, message }
  const [summary, setSummary] = useState(null)
  const [showRanking, setShowRanking] = useState(false)
  const [showInvite, setShowInvite] = useState(false)
  const [showMessages, setShowMessages] = useState(false)
  const [sendStatus, setSendStatus] = useState(null) // 전송 상태 문구
  const simReplyRef = useRef(null)
  const [follow, setFollow] = useState(true)
  const [focus, setFocus] = useState(null) // 친구 위치로 이동 요청 { lat, lng }

  const friends = useMemo(
    () => [...room.members, ...simFriends].filter((m) => m.online || now - m.ts < OFFLINE_VISIBLE_MS),
    [room.members, simFriends, now],
  )

  useEffect(() => {
    for (const f of friends) {
      if (f.online && f.lat !== undefined) track(f.id, { lat: f.lat, lng: f.lng, time: f.ts })
    }
  }, [friends, track])

  // 가상 친구의 최고 속도는 이 화면에서만 모은다
  const [simTops, setSimTops] = useState({})
  useEffect(() => {
    setSimTops((tops) => {
      const next = {}
      for (const f of simFriends) {
        const top = Math.round((f.speed ?? 0) * 10) / 10
        next[f.id] = top > (tops[f.id]?.top ?? 0) ? { top, ts: f.ts } : tops[f.id]
      }
      return next
    })
  }, [simFriends])
  const myBest = bestOf(simulation)
  const ranking = buildRanking(
    [
      ...(simulation ? simFriends.map((f) => ({ id: f.id, name: f.name, color: f.color, ...simTops[f.id] })) : room.ranks),
      ...(myBest ? [{ id: 'me', me: true, name: session.name, color: session.color, ...myBest }] : []),
    ],
    now,
  )
  const myRank = ranking.find((r) => r.me)
  const rankText =
    myRank && ranking.length > 1 ? `🏆 오늘 최고 ${myRank.top.toFixed(1)}km/h · ${ranking.length}명 중 ${myRank.place}위` : null

  const myPlace = gps.fix ? places.me : null
  const activeCourse = myPlace?.course?.kind === 'run' ? myPlace.course.name : null
  // 나와 친구가 있는 스키장의 코스만 그린다. 문자열로 비교해 매초 다시 그리지 않게 한다.
  const resortKey = [...new Set([myPlace, ...friends.map((f) => places[f.id])].map((p) => p?.resort.id).filter(Boolean))].join()
  const resortIds = useMemo(() => (resortKey ? resortKey.split(',') : []), [resortKey])

  function handleMessage(message) {
    // 긴급 메시지가 열려 있는 창에 가려지지 않게 한다
    if (receive(message)?.level === 'urgent') {
      setNotice(null)
      setSummary(null)
      setShowHistory(false)
      setShowRanking(false)
      setShowInvite(false)
      setShowMessages(false)
    }
  }

  async function handleSend(message) {
    setShowMessages(false)
    setSendStatus(`${message.emoji} 보내는 중…`)
    try {
      if (session.code) {
        await room.sendMessage({ type: message.id, name: session.name, color: session.color })
      }
      setSendStatus(`${message.emoji} ${message.text} 보냈어요`)
    } catch (e) {
      setSendStatus(null)
      setNotice({ title: '메시지를 보내지 못했어요', message: e.message })
      return
    }
    // 혼자서도 받는 화면을 테스트할 수 있게 가상 친구가 답장한다
    const friend = simFriends[0]
    if (friend) {
      clearTimeout(simReplyRef.current)
      simReplyRef.current = setTimeout(() => {
        handleMessage({ from: friend.id, name: friend.name, color: friend.color, type: 'ok', ts: Date.now() })
      }, 3000)
    }
  }

  useEffect(() => () => clearTimeout(simReplyRef.current), [])
  useEffect(() => {
    if (!sendStatus?.endsWith('보냈어요')) return
    const id = setTimeout(() => setSendStatus(null), 2500)
    return () => clearTimeout(id)
  }, [sendStatus])

  function locate(friend) {
    setFollow(false)
    setFocus({ lat: friend.lat, lng: friend.lng })
  }
  const senderOf = (alert) => friends.find((f) => f.id === alert.from && f.lat !== undefined)

  function handleStart() {
    if (gps.status === 'denied') {
      setNotice({
        title: '위치 권한이 꺼져 있어요',
        message: isNative
          ? '휴대폰 설정 > 애플리케이션 > 스키메이트 > 권한 > 위치에서 ‘앱 사용 중에만 허용’과 ‘정확한 위치 사용’을 켜주세요.'
          : '브라우저 설정에서 이 사이트의 위치 접근을 허용한 뒤 다시 열어주세요.',
      })
      return
    }
    if (gps.status === 'off') {
      setNotice({ title: '위치가 꺼져 있어요', message: '휴대폰 상단바를 내려 ‘위치’를 켜주세요.' })
      return
    }
    if (!gps.fix || Date.now() - gps.fixAt > START_FIX_MAX_AGE_MS) {
      setNotice({ title: 'GPS 신호 없음', message: 'GPS 신호를 찾는 중입니다. 야외에서 다시 시도해주세요.' })
      return
    }
    const { resort, distanceKm, inside } = checkGeofence(gps.fix, SKI_RESORTS)
    if (!inside && !simulation) {
      const km = distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm)
      setNotice({
        title: '스키장 밖이에요',
        message: `현재 스키장이 아닙니다. 스키장 내에서 라이딩을 시작할 수 있어요.\n(가장 가까운 스키장: ${resort.name}, 약 ${km}km 떨어짐)`,
      })
      return
    }
    const fresh = Date.now() - gps.fixAt < SPEED_MAX_AGE_MS
    start({
      resort: (locateResort(gps.fix) ?? resort).name,
      simulated: simulation,
      fix: fresh ? gps.fix : null,
      course: myPlace?.course,
    })
    setFollow(true)
  }

  function handleStop() {
    const result = stop()
    setSummary(result)
  }

  function toggleSimulation(value) {
    if (riding) {
      setNotice({ title: '라이딩 중이에요', message: '라이딩을 종료한 뒤 시뮬레이션 모드를 바꿀 수 있어요.' })
      return
    }
    setFollow(true)
    forget('me')
    onSimulationChange(value)
  }

  function changeSimResort(id) {
    setFollow(true)
    forget('me')
    onSimResortChange(id)
  }

  function handleLeave() {
    if (riding) setNotice({ title: '라이딩 중이에요', message: '라이딩을 먼저 종료한 뒤 나가주세요.' })
    else onLeave()
  }

  useEffect(() => {
    if (session.code && !isNative) loadKakao()
  }, [session.code])

  function inviteUrl() {
    const url = new URL(window.location.href)
    url.search = `?room=${session.code}`
    url.hash = ''
    return url.href
  }

  function handleInvite() {
    if (isNative) return shareNative(`스키메이트 방 코드 ${session.code}\n${inviteUrl()}`)
    if (!isKakaoConfigured) return handleShare()
    loadKakao() // 처음에 신호가 약해 받지 못했다면 다시 시도
    setShowInvite(true)
  }

  function handleKakao() {
    setShowInvite(false)
    if (!shareRoomToKakao({ code: session.code, name: session.name, url: inviteUrl() })) {
      setNotice({
        title: '카카오톡을 열지 못했어요',
        message: '인터넷 연결을 확인하고 다시 시도하거나, ‘다른 방법으로 공유’를 이용해주세요.',
      })
    }
  }

  async function handleShare() {
    setShowInvite(false)
    const url = inviteUrl()
    const text = `스키메이트 방 코드 ${session.code}`
    try {
      if (navigator.share) {
        await navigator.share({ title: '스키메이트', text, url })
      } else {
        await navigator.clipboard.writeText(url)
        setNotice({ title: '초대 링크 복사됨', message: '친구에게 붙여넣어 보내주세요.' })
      }
    } catch (e) {
      if (e.name !== 'AbortError') setNotice({ title: '초대 링크', message: url })
    }
  }

  const gpsLabel =
    gps.status === 'ok'
      ? fixAge > SPEED_MAX_AGE_MS ? 'GPS 끊김' : `GPS ±${Math.round(gps.accuracy)}m`
      : gps.status === 'weak' ? `GPS 약함 ±${Math.round(gps.accuracy)}m` : GPS_LABEL[gps.status]
  const gpsGood = gps.status === 'ok' && fixAge <= SPEED_MAX_AGE_MS

  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col">
      <header className="flex items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1">
        <IconButton label="방 나가기" onClick={handleLeave}><LogOut size={24} /></IconButton>
        <div className="min-w-0 flex-1 text-center leading-tight">
          <p className="text-xl font-black tracking-wider tabular-nums">
            {session.code ? `방 ${session.code}` : '혼자 기록'}
          </p>
          <p className={`text-sm font-bold ${gpsGood ? 'text-emerald-300' : 'text-amber-300'}`}>
            {simulation ? '시뮬레이션 좌표' : gpsLabel}
          </p>
        </div>
        <IconButton label="속도 랭킹" onClick={() => setShowRanking(true)}><Trophy size={24} /></IconButton>
        <IconButton label="라이딩 기록" onClick={() => setShowHistory(true)}><History size={24} /></IconButton>
        {session.code && (
          <IconButton label="친구 초대" onClick={handleInvite}><Share2 size={24} /></IconButton>
        )}
      </header>

      <section aria-label="현재 속도" className="px-4 pb-2 text-center">
        <p className={`leading-none font-black tabular-nums ${riding ? 'text-[6.5rem] text-yellow-300' : 'text-[4.5rem] text-slate-400'}`}>
          {speedKmh === null ? (riding ? '--' : '0') : Math.round(speedKmh)}
          <span className="ml-2 text-2xl font-bold text-white">km/h</span>
        </p>
        <PlaceBadge place={myPlace} hasFix={Boolean(gps.fix)} />
        {riding ? (
          <dl className="mt-2 grid grid-cols-3 gap-2">
            <Stat label="최고 km/h" value={ride.maxKmh.toFixed(1)} />
            <Stat label="거리 km" value={ride.distanceKm.toFixed(2)} />
            <Stat label="주행 시간" value={formatDuration(Math.max(0, now - ride.startedAt))} />
          </dl>
        ) : (
          <p className="mt-1 font-bold text-slate-200">
            {session.code ? '위치 공유 중 · 기록 대기' : '기록 대기'}
            {isNative && <span className="block text-sm text-emerald-300">화면을 꺼도 계속돼요</span>}
          </p>
        )}
      </section>

      <section aria-label="지도" className="relative isolate min-h-0 flex-1 border-y-2 border-line">
        <MapView
          me={gps.fix && { ...gps.fix, name: session.name, color: session.color }}
          friends={friends}
          resortIds={resortIds}
          activeCourse={activeCourse}
          path={ride?.path}
          follow={follow}
          focus={focus}
          onUserMove={() => setFollow(false)}
        />
        <div className="absolute top-2 left-2 z-[1000] flex flex-col gap-2">
          <SimulationToggle compact checked={simulation} onChange={toggleSimulation} />
          {simulation && !riding && <SimResortSelect compact value={simResortId} onChange={changeSimResort} />}
        </div>
        {session.code && !room.connected && (
          <p role="status" className="absolute top-2 right-2 z-[1000] flex h-12 items-center gap-2 rounded-2xl bg-amber-300 px-3 text-sm font-bold text-black">
            <WifiOff size={18} aria-hidden /> 연결 중
          </p>
        )}
        {sendStatus && (
          <p role="status" className="absolute inset-x-0 bottom-24 z-[1000] mx-auto w-fit rounded-2xl bg-white px-4 py-3 text-lg font-extrabold text-black">
            {sendStatus}
          </p>
        )}
        {!isNative && (
          <button
            type="button"
            onClick={() => setPocket(true)}
            className="absolute bottom-2 left-2 z-[1000] flex h-14 items-center gap-2 rounded-2xl border-2 border-white bg-night px-4 text-lg font-extrabold active:bg-line"
          >
            <Lock size={22} aria-hidden /> 주머니 모드
          </button>
        )}
        {!follow && (
          <IconButton
            label="내 위치로 이동"
            onClick={() => setFollow(true)}
            className="absolute right-2 bottom-6 z-[1000] size-14 border-2 border-white"
          >
            <LocateFixed size={28} />
          </IconButton>
        )}
      </section>

      <FriendList
        friends={friends}
        places={places}
        now={now}
        shared={Boolean(session.code)}
        onSelect={locate}
      />

      <div className="flex gap-2 px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {(session.code || simulation) && (
          <button
            type="button"
            onClick={() => setShowMessages(true)}
            className="grid size-24 shrink-0 place-content-center justify-items-center gap-1 rounded-3xl border-2 border-white bg-panel font-extrabold active:bg-line"
          >
            <MessageSquareText size={34} aria-hidden />
            메시지
          </button>
        )}
        <button
          type="button"
          onClick={riding ? handleStop : handleStart}
          className={`flex h-24 min-w-0 flex-1 items-center justify-center gap-3 rounded-3xl text-3xl font-black ${
            riding ? 'bg-red-600 text-white active:bg-red-500' : 'bg-yellow-400 text-black active:bg-yellow-300'
          }`}
        >
          {riding ? <Square size={32} fill="currentColor" aria-hidden /> : <Play size={34} fill="currentColor" aria-hidden />}
          {riding ? '라이딩 종료' : '라이딩 하기'}
        </button>
      </div>

      {summary && (
        <SummarySheet
          title="라이딩 완료"
          ride={summary.ride}
          warning={summary.saved ? null : '저장 공간이 부족하거나 저장이 차단되어 기록을 저장하지 못했어요.'}
          rankText={rankText}
          onClose={() => setSummary(null)}
        />
      )}
      {showRanking && (
        <RankingSheet
          ranking={ranking}
          simulation={simulation}
          shared={Boolean(session.code)}
          failed={room.rankFailed}
          onClose={() => setShowRanking(false)}
        />
      )}
      {showHistory && <HistorySheet onClose={() => setShowHistory(false)} />}
      <MessageAlerts
        alerts={alerts}
        now={now}
        canLocate={(a) => Boolean(senderOf(a))}
        onLocate={(a) => {
          locate(senderOf(a))
          dismiss(a.key)
        }}
        onReply={(a) => {
          dismiss(a.key)
          handleSend(findMessage('ok'))
        }}
        onDismiss={(a) => dismiss(a.key)}
      />
      {showMessages && (
        <MessageSheet
          friendCount={friends.filter((f) => f.online).length}
          onSend={handleSend}
          onClose={() => setShowMessages(false)}
        />
      )}
      {showInvite && (
        <InviteSheet
          code={session.code}
          onKakao={handleKakao}
          onOther={handleShare}
          onClose={() => setShowInvite(false)}
        />
      )}
      {pocket && (
        <PocketMode
          now={now}
          ride={ride}
          speedKmh={speedKmh}
          gpsLabel={simulation ? '시뮬레이션 좌표' : gpsLabel}
          alerts={alerts}
          awake={awake}
          onUnlock={() => setPocket(false)}
        />
      )}
      {!pocket && room.error && <Notice title="위치 공유 오류" message={room.error} onClose={room.dismissError} />}
      {!pocket && notice && <Notice {...notice} onClose={() => setNotice(null)} />}
    </main>
  )
}

function Stat({ label, value }) {
  return (
    <div className="flex flex-col-reverse rounded-xl bg-panel py-1.5">
      <dt className="text-sm font-bold text-slate-300">{label}</dt>
      <dd className="text-2xl font-black tabular-nums">{value}</dd>
    </div>
  )
}
