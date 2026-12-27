/**
 * 안드로이드 앱(android/)과 주고받는 통로.
 * 앱 안에서 열렸을 때만 window.SkiMateApp 이 있고, 브라우저에서는 isNative 가 false 다.
 */
const bridge = window.SkiMateApp
export const isNative = Boolean(bridge)

const listeners = new Set()
let active = true // 앱이 화면에 보이는지

const post = (message) => bridge?.postMessage(JSON.stringify(message))

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

if (bridge) {
  bridge.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.type === 'active') active = message.active
    for (const listener of [...listeners]) listener(message)
  }
  post({ type: 'hello' })
}

/** 화면이 꺼져도 이어지는 위치 수신. onStatus: 'searching' | 'off' | 'denied' */
export function watchNativeLocation(onLocation, onStatus) {
  const unsubscribe = subscribe((message) => {
    if (message.type === 'location') onLocation(message)
    else if (message.type === 'gps') onStatus(message.status)
  })
  post({ type: 'startLocation' })
  return () => {
    unsubscribe()
    post({ type: 'stopLocation' })
  }
}

export const shareNative = (text) => post({ type: 'share', text })

/** 앱이 화면에 없을 때만 알림이 뜬다 */
export const notifyNative = ({ from, title, body, urgent }) => post({ type: 'notify', from, title, body, urgent })

export const isAppActive = () => active
export const onAppActive = (listener) => subscribe((m) => { if (m.type === 'active') listener() })
