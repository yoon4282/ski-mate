import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { findMessage } from '../data/quickMessages.js'
import { playAlert } from '../lib/alertSound.js'
import { isAppActive, notifyNative, onAppActive } from '../lib/native.js'

const VISIBLE_MS = 15000
const MAX_VISIBLE = 3
const RANK = { urgent: 2, notice: 1 }
const rankOf = (alert) => RANK[alert.level] ?? 0

/**
 * 받은 빠른 메시지 알림. 일반 메시지는 15초 뒤 사라지고 level 이 있는 메시지는 직접 닫을 때까지 남는다.
 * paused(주머니 모드)이거나 안드로이드 앱이 화면에 없는 동안에는 사라지지 않고, 풀린 뒤부터 15초를 센다.
 */
export function useMessages(pocket) {
  const active = useSyncExternalStore(onAppActive, isAppActive)
  const paused = pocket || !active
  const [alerts, setAlerts] = useState([]) // { key, from, name, color, message, level, ts }

  const dismiss = (key) => setAlerts((list) => list.filter((a) => a.key !== key))

  // 알림마다 처음 화면에 보인 시각을 기준으로 지운다
  const shownAt = useRef(new Map())
  useEffect(() => {
    if (paused) {
      shownAt.current.clear()
      return
    }
    const timers = alerts
      .filter((a) => !a.level)
      .map((a) => {
        if (!shownAt.current.has(a.key)) shownAt.current.set(a.key, Date.now())
        const left = shownAt.current.get(a.key) + VISIBLE_MS - Date.now()
        return setTimeout(() => {
          shownAt.current.delete(a.key)
          dismiss(a.key)
        }, Math.max(0, left))
      })
    return () => timers.forEach(clearTimeout)
  }, [alerts, paused])

  /** @returns 표시한 메시지 정의. 모르는 종류(이전 버전 앱)면 undefined */
  function receive({ from, name, color, type, ts }) {
    const message = findMessage(type)
    if (!message) return undefined
    const alert = { key: `${from}-${ts}`, from, name, color, message, level: message.level, ts }
    setAlerts((list) => {
      // 같은 사람의 이전 메시지는 새 메시지로 바꾸고, 중요한 메시지를 항상 위에 둔다
      const next = [alert, ...list.filter((a) => a.from !== from || rankOf(a) > rankOf(alert))]
      return next.sort((a, b) => rankOf(b) - rankOf(a)).slice(0, MAX_VISIBLE)
    })
    const urgent = message.level === 'urgent'
    if (isAppActive()) playAlert(urgent)
    else notifyNative({ from, title: name, body: `${message.emoji} ${message.text}`, urgent })
    return message
  }

  return { alerts, receive, dismiss }
}
