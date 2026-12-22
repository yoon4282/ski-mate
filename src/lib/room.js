import {
  get, onDisconnect, onValue, ref, remove, serverTimestamp, set,
} from 'firebase/database'
import { db, ensureSignedIn } from '../firebase.js'
import { pickColor } from './colors.js'

/** 만든 지 하루가 지난 방 코드는 재사용할 수 있다 (database.rules.json 과 같은 값) */
const ROOM_TTL_MS = 24 * 60 * 60 * 1000
/** 접속이 끊겼던 사이에 온 메시지를 보여주는 시간 */
const MESSAGE_TTL_MS = 5 * 60 * 1000

export class RoomError extends Error {}

const randomCode = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0')

function explain(error) {
  if (error instanceof RoomError) return error
  console.error(error)
  const code = String(error?.code ?? '')
  const text = `${code} ${error?.message ?? ''}`
  if (/operation-not-allowed|admin-restricted|configuration-not-found/.test(text)) {
    return new RoomError('Firebase 콘솔에서 Authentication > 익명 로그인을 켜주세요.')
  }
  if (/permission.denied/i.test(text)) {
    return new RoomError('Firebase 보안 규칙이 적용되지 않았어요. README의 규칙 설정을 확인해주세요.')
  }
  if (/api-key/.test(text)) return new RoomError('Firebase API 키가 올바르지 않아요. .env를 확인해주세요.')
  return new RoomError('서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해주세요.')
}

/** Firebase 는 오프라인이면 응답 없이 기다리므로 시간 제한을 둔다 */
function withTimeout(promise, ms = 12000) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

const toMembers = (value) =>
  Object.entries(value ?? {}).map(([id, member]) => ({ id, ...member }))

async function create() {
  const uid = await ensureSignedIn()
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = randomCode()
    const room = (await get(ref(db, `rooms/${code}`))).val()
    const members = toMembers(room?.members)
    const ranks = toMembers(room?.ranks)
    const cutoff = Date.now() - ROOM_TTL_MS
    if (room && (room.createdAt > cutoff || [...members, ...ranks].some((m) => m.ts > cutoff))) continue

    try {
      await set(ref(db, `rooms/${code}/createdAt`), serverTimestamp())
    } catch (error) {
      // 같은 순간 다른 사람이 만든 코드면 다음 코드로. 계속 실패하면 규칙 문제다.
      if (attempt < 2) continue
      throw error
    }
    // 하루 넘게 방치된 이전 참가자의 위치를 지운다
    await Promise.all(members.map((m) => remove(ref(db, `rooms/${code}/members/${m.id}`))))
    await Promise.all(
      Object.keys(room?.messages ?? {}).map((id) =>
        remove(ref(db, `rooms/${code}/messages/${id}`)).catch(() => {}),
      ),
    )
    await Promise.all(ranks.map((r) => remove(ref(db, `rooms/${code}/ranks/${r.id}`)).catch(() => {})))
    return { code, uid, color: 0 }
  }
  throw new RoomError('빈 방 코드를 찾지 못했어요. 잠시 후 다시 시도해주세요.')
}

async function join(code) {
  const uid = await ensureSignedIn()
  const room = (await get(ref(db, `rooms/${code}`))).val()
  if (!room?.createdAt) throw new RoomError(`${code} 방을 찾을 수 없어요. 코드를 확인해주세요.`)
  const members = toMembers(room.members)
  const mine = members.find((m) => m.id === uid)
  const others = members.filter((m) => m.id !== uid)
  return { code, uid, color: mine?.color ?? pickColor(others.map((m) => m.color)) }
}

export const createRoom = () => withTimeout(create()).catch((e) => { throw explain(e) })
export const joinRoom = (code) => withTimeout(join(code)).catch((e) => { throw explain(e) })

/**
 * 방에 접속해 멤버 목록을 구독한다.
 * publish 는 연결돼 있을 때만 전송한다 (오프라인 중 전송이 쌓이지 않도록).
 */
export function connectRoom({ code, uid, onMembers, onMessage, onRanks, onRankFailed, onConnection, onError }) {
  const meRef = ref(db, `rooms/${code}/members/${uid}`)
  const myMessageRef = ref(db, `rooms/${code}/messages/${uid}`)
  const myRankRef = ref(db, `rooms/${code}/ranks/${uid}`)
  const seenMessages = new Map() // uid → 마지막으로 처리한 메시지 시각
  const disconnectOp = onDisconnect(meRef)
  let connected = false
  let disconnectArmed = false
  let closed = false
  let savedRank // 서버에 있는 내 기록. 아직 모르면 undefined
  let rankBlocked = false
  let offset = 0
  const fail = (error) => { if (!closed) onError(explain(error)) }

  const unsubscribers = [
    onValue(ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() ?? 0 }),
    onValue(ref(db, '.info/connected'), (s) => {
      connected = s.val() === true
      disconnectArmed = false
      rankBlocked = false
      onConnection(connected)
    }),
    onValue(
      ref(db, `rooms/${code}/members`),
      // 서버 시각을 내 시계 기준으로 바꿔 'n초 전' 표시가 어긋나지 않게 한다
      (s) => onMembers(toMembers(s.val()).map((m) => ({ ...m, ts: m.ts - offset }))),
      fail,
    ),
    // 사람마다 마지막 메시지 하나만 저장되므로 기록이 쌓이지 않는다
    onValue(
      ref(db, `rooms/${code}/messages`),
      (s) => {
        for (const [from, message] of Object.entries(s.val() ?? {})) {
          if (from === uid || seenMessages.get(from) === message.ts) continue
          seenMessages.set(from, message.ts)
          const ts = message.ts - offset
          if (Date.now() - ts < MESSAGE_TTL_MS) onMessage({ ...message, from, ts })
        }
      },
      fail,
    ),
    onValue(
      ref(db, `rooms/${code}/ranks`),
      (s) => {
        const ranks = toMembers(s.val())
        savedRank = ranks.find((r) => r.id === uid) ?? null
        onRanks(ranks)
      },
      fail,
    ),
  ]

  return {
    /** ageMs: 이 위치를 측정한 지 지난 시간. 오래된 위치가 최신처럼 보이지 않게 한다. */
    publish(state, ageMs) {
      if (!connected || closed) return
      const ts = Math.round(Date.now() + offset - ageMs)
      set(meRef, { ...state, online: true, ts }).catch(fail)
      if (!disconnectArmed) {
        disconnectArmed = true
        // 연결이 끊기면 마지막 위치는 남기고 '연결 끊김'으로만 표시
        disconnectOp.update({ online: false }).catch(fail)
      }
    },
    /** 오늘 내 최고 기록 { name, color, top, ts }. null 이면 지운다. 바뀐 때만 전송한다. */
    publishRank(rank) {
      if (!connected || closed || rankBlocked || savedRank === undefined) return
      if (rank ? savedRank?.top === rank.top && savedRank.ts === rank.ts : !savedRank) return
      const failed = () => {
        rankBlocked = true // 규칙이 막으면 다시 연결될 때까지 재시도하지 않는다
        if (!closed) onRankFailed()
      }
      ;(rank ? set(myRankRef, rank) : remove(myRankRef)).catch(failed)
    },
    /** 서버에 저장되면 완료된다. 실패하면 RoomError */
    async sendMessage({ type, name, color }) {
      if (!connected || closed) throw new RoomError('연결이 끊겨 보내지 못했어요. 잠시 후 다시 시도해주세요.')
      try {
        await set(myMessageRef, { type, name, color, ts: serverTimestamp() })
      } catch (error) {
        throw explain(error)
      }
    },
    /** 명시적으로 나가면 내 위치를 즉시 삭제 (랭킹 기록은 남긴다) */
    async leave() {
      closed = true
      unsubscribers.forEach((off) => off())
      await disconnectOp.cancel().catch(() => {})
      await Promise.all([remove(meRef), remove(myMessageRef)].map((p) => p.catch(() => {})))
    },
  }
}
