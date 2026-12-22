import { useCallback, useEffect, useRef, useState } from 'react'
import { connectRoom } from '../lib/room.js'

/** 배터리·데이터 절약: 위치는 4초에 한 번만 전송 */
const PUBLISH_INTERVAL_MS = 4000

/**
 * 방에 접속해 있는 동안 내 상태를 주기적으로 전송하고 다른 멤버를 구독한다.
 * getState() → { state, ageMs } : 전송 시점의 최신 상태
 */
export function useRoom({ session, getState, getRank, onMessage }) {
  const [members, setMembers] = useState([])
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(null)
  const [ranks, setRanks] = useState([])
  const [rankFailed, setRankFailed] = useState(false)
  const getStateRef = useRef(getState)
  const getRankRef = useRef(getRank)
  const onMessageRef = useRef(onMessage)
  const roomRef = useRef(null)
  useEffect(() => {
    getStateRef.current = getState
    getRankRef.current = getRank
    onMessageRef.current = onMessage
  })

  const { code, uid } = session
  useEffect(() => {
    if (!uid) return
    let room = null
    const publish = () => {
      const { state, ageMs } = getStateRef.current()
      room?.publish(state, ageMs)
      room?.publishRank(getRankRef.current())
    }
    room = connectRoom({
      code,
      uid,
      onMembers: (list) => setMembers(list.filter((m) => m.id !== uid)),
      onMessage: (message) => onMessageRef.current(message),
      onRanks: (list) => {
        setRanks(list.filter((r) => r.id !== uid))
        if (list.some((r) => r.id === uid)) setRankFailed(false)
      },
      onRankFailed: () => setRankFailed(true),
      onConnection: (value) => {
        setConnected(value)
        if (value) queueMicrotask(publish) // 재접속 즉시 한 번 전송
      },
      onError: (e) => setError(e.message),
    })
    roomRef.current = room
    const id = setInterval(publish, PUBLISH_INTERVAL_MS)
    return () => {
      clearInterval(id)
      roomRef.current = null
      room.publishRank(getRankRef.current()) // 종료 직후 나가도 마지막 기록을 남긴다
      room.leave()
    }
  }, [code, uid])

  const dismissError = useCallback(() => setError(null), [])
  const sendMessage = useCallback(async (message) => roomRef.current?.sendMessage(message), [])
  return { members, ranks, rankFailed, connected, error, dismissError, sendMessage }
}
