/**
 * 카카오톡 공유 (Kakao JavaScript SDK v2)
 * .env / .env.production 의 VITE_KAKAO_JS_KEY 가 비어 있으면 기능이 숨겨집니다.
 * 카카오디벨로퍼스 설정 방법은 README.md 를 참고하세요.
 */
const JS_KEY = import.meta.env.VITE_KAKAO_JS_KEY
// 버전을 바꿀 때는 URL 과 integrity 를 함께 바꿔야 합니다.
const SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js'
const SDK_INTEGRITY = 'sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj'

export const isKakaoConfigured = Boolean(JS_KEY)

let loading = null

/** SDK 를 미리 받아 둔다. 누르는 즉시 공유 창을 열어야 팝업 차단을 피할 수 있다. */
export function loadKakao() {
  if (!isKakaoConfigured) return Promise.resolve(false)
  loading ??= new Promise((resolve) => {
    const script = document.createElement('script')
    script.src = SDK_URL
    script.integrity = SDK_INTEGRITY
    script.crossOrigin = 'anonymous'
    script.onload = () => {
      try {
        if (!window.Kakao.isInitialized()) window.Kakao.init(JS_KEY)
        resolve(true)
      } catch (error) {
        console.error(error)
        resolve(false)
      }
    }
    script.onerror = () => {
      script.remove()
      loading = null // 신호가 돌아오면 다시 시도할 수 있게
      resolve(false)
    }
    document.head.append(script)
  })
  return loading
}

/** 방 초대 카드를 보낸다. 공유 창을 열었으면 true */
export function shareRoomToKakao({ code, name, url }) {
  if (!window.Kakao?.isInitialized?.()) return false
  const link = { mobileWebUrl: url, webUrl: url }
  try {
    window.Kakao.Share.sendDefault({
      objectType: 'feed',
      content: {
        title: `스키메이트 방 코드 ${code}`,
        description: `${name}님이 초대했어요. 스키장에서 서로의 위치를 실시간으로 확인해요.`,
        imageUrl: new URL('icons/icon-512.png', url).href,
        imageWidth: 512,
        imageHeight: 512,
        link,
      },
      buttons: [{ title: '참가하기', link }],
    })
    return true
  } catch (error) {
    console.error(error)
    return false
  }
}

/** 카카오톡 채팅방에서 링크를 눌러 열리는 인앱 브라우저인지 */
export const isKakaoInApp = /KAKAOTALK/i.test(navigator.userAgent)

/** 인앱 브라우저에서 Safari/Chrome 등 기본 브라우저로 같은 주소를 연다 */
export function openInDefaultBrowser() {
  window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(window.location.href)}`
}
