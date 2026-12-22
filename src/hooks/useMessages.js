import { useEffect, useRef, useState } from 'react'
import { findMessage } from '../data/quickMessages.js'
import { playAlert } from '../lib/alertSound.js'

const VISIBLE_MS = 15000
const MAX_VISIBLE = 3
const RANK = { urgent: 2, notice: 1 }
const rankOf = (alert) => RANK[alert.level] ?? 0

/** 받은 빠른 메시지 알림. 일반 메시지는 15초 뒤 사라지고 level 이 있는 메시지는 직접 닫을 때까지 남는다. */
export function useMessages() {
  const [alerts, setAlerts] = useState([]) // { key, from, name, color, message, level, ts }
  const timers = useRef(new Set())
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  const dismiss = (key) => setAlerts((list) => list.filter((a) => a.key !== key))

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
    playAlert(message.level === 'urgent')
    if (!message.level) {
      const id = setTimeout(() => {
        timers.current.delete(id)
        dismiss(alert.key)
      }, VISIBLE_MS)
      timers.current.add(id)
    }
    return message
  }

  return { alerts, receive, dismiss }
}
