/**
 * Firebase 설정
 *
 * 이 파일은 수정할 필요가 없습니다. 키는 프로젝트 루트의 .env 파일에만 넣으세요.
 *   1. cp .env.example .env
 *   2. Firebase 콘솔 > 프로젝트 설정 > 일반 > 내 앱 > SDK 구성 값을 복사
 *   3. 개발 서버 재시작 (npm run dev)
 *
 * 콘솔에서 함께 켜야 하는 것 (자세한 순서는 README.md):
 *   - Realtime Database 만들기 + database.rules.json 내용을 "규칙" 탭에 붙여넣기
 *   - Authentication > 로그인 방법 > "익명" 사용 설정
 *
 * 참고: 웹용 Firebase 키는 브라우저에 공개되는 값이라 비밀번호가 아닙니다.
 *       데이터 보호는 database.rules.json 의 보안 규칙이 담당합니다.
 */
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

const env = import.meta.env

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

/** 필수 값이 모두 채워졌는지. false 면 앱은 위치 공유 없이(혼자/시뮬레이션) 동작합니다. */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.projectId,
)

let auth = null
export let db = null

if (isFirebaseConfigured) {
  const app = initializeApp(firebaseConfig)
  auth = getAuth(app)
  db = getDatabase(app)

  // 개발용: VITE_FIREBASE_EMULATOR=1 이면 로컬 에뮬레이터에 연결
  if (env.DEV && env.VITE_FIREBASE_EMULATOR === '1') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectDatabaseEmulator(db, '127.0.0.1', 9000)
  }
}

/** 익명 로그인 후 uid 반환. 이미 로그인돼 있으면 같은 uid 를 재사용합니다. */
export async function ensureSignedIn() {
  await auth.authStateReady()
  if (auth.currentUser) return auth.currentUser.uid
  const { user } = await signInAnonymously(auth)
  return user.uid
}
