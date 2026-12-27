/**
 * 에뮬레이터에서 화면을 끈 채 위치 공유·기록·메시지 알림이 이어지는지 확인한다.
 * 배포된 웹앱과 실제 Firebase 를 쓰며, 끝나면 방을 나가 위치를 지운다.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { _android } from 'playwright-core'
import { SKI_COURSES } from '../../src/data/skiCourses.js'

const PKG = 'io.github.yoon4282.skimate'
const SCREEN_OFF_MIN = Number(process.env.SCREEN_OFF_MIN ?? 8)
const env = Object.fromEntries(readFileSync('.env.production', 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const DB = env.VITE_FIREBASE_DATABASE_URL
const AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts'

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 26 })
const sh = (command) => adb('shell', command)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0
const ok = (pass, text) => {
  if (!pass) failed++
  console.log(pass ? 'PASS' : 'FAIL', text)
}
const post = async (url, body) => (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()
const serviceRunning = () => sh(`dumpsys activity services ${PKG}`).includes('LocationService')

// 빅토리아1 을 오르내리며 약 25km/h 로 계속 움직인다
const line = SKI_COURSES.high1.runs.find((r) => r.name === '빅토리아1').lines[0]
const route = []
for (let i = 1; i < line.length; i++) {
  const [a, b] = [line[i - 1], line[i]]
  const n = Math.max(1, Math.round(Math.hypot((b[0] - a[0]) * 111195, (b[1] - a[1]) * 88500) / 7))
  for (let k = 0; k < n; k++) route.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
}
const loop = [...route, ...route.toReversed()]
let step = 0
const mover = setInterval(() => {
  const [lat, lng] = loop[step++ % loop.length]
  try { adb('emu', 'geo', 'fix', String(lng), String(lat), '900', '10', '13.5') } catch { /* 다음 초에 다시 */ }
}, 1000)

async function openPage() {
  const [device] = await _android.devices()
  const view = await device.webView({ pkg: PKG }, { timeout: 60000 })
  return { device, page: await view.page() }
}
const shot = async (name) => {
  const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 })
  const jpg = execFileSync('convert', ['png:-', '-resize', '360x', '-quality', '55', 'jpg:-'], { input: png, maxBuffer: 1 << 26 })
  console.log(`SHOT ${name} ${jpg.toString('base64')}`)
}

let me
try {
  me = await post(`${AUTH}:signUp?key=${env.VITE_FIREBASE_API_KEY}`, { returnSecureToken: true })
  sh('settings put secure location_mode 3')
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) sh(`pm grant ${PKG} android.permission.${p}`)
  sh(`dumpsys deviceidle whitelist +${PKG}`)
  sh(`am start -W -n ${PKG}/.MainActivity`)

  let { device, page } = await openPage()
  await page.getByLabel('닉네임').fill('앱테스트')
  await shot('home')
  await page.getByRole('button', { name: '방 만들기', exact: true }).click()
  await page.getByText(/^방 \d{4}$/).waitFor({ timeout: 30000 })
  const code = (await page.getByText(/^방 \d{4}$/).innerText()).slice(2)
  await page.getByText(/GPS ±/).waitFor({ timeout: 60000 })
  ok(true, `방 ${code}, 앱에서 GPS 수신`)
  ok(await page.getByRole('button', { name: '주머니 모드' }).count() === 0, '앱에서는 주머니 모드 숨김')
  ok(serviceRunning(), '위치 서비스 실행 중')
  await page.getByRole('button', { name: '라이딩 하기' }).click()
  await page.waitForTimeout(8000)
  await shot('riding')
  const before = (await page.getByLabel('현재 속도').innerText()).replace(/\n/g, ' ')
  console.log('화면 끄기 전:', before)
  await device.close() // 디버거 연결이 결과에 영향을 주지 않게 끊는다

  sh('dumpsys battery unplug')
  sh('input keyevent KEYCODE_SLEEP')
  await sleep(2000)
  ok(/mWakefulness=(Asleep|Dozing)/.test(sh('dumpsys power')), '화면 꺼짐')

  const read = async () => {
    const ranks = await (await fetch(`${DB}/rooms/${code}/members.json?auth=${me.idToken}`)).json()
    return Object.values(ranks ?? {})[0]
  }
  const start = Date.now()
  let last = await read()
  let lastChange = Date.now()
  let maxGap = 0
  let updates = 0
  let forced = false
  while (Date.now() - start < SCREEN_OFF_MIN * 60000) {
    await sleep(2000)
    if (!forced && Date.now() - start > (SCREEN_OFF_MIN - 1.5) * 60000) {
      forced = true
      console.log('강제 절전(Doze):', sh('dumpsys deviceidle force-idle').trim())
    }
    const now = await read().catch(() => null)
    if (now && (now.lat !== last?.lat || now.lng !== last?.lng)) {
      maxGap = Math.max(maxGap, Date.now() - lastChange)
      lastChange = Date.now()
      last = now
      updates++
    }
  }
  maxGap = Math.max(maxGap, Date.now() - lastChange)
  const expected = (SCREEN_OFF_MIN * 60) / 4
  ok(maxGap < 15000 && updates > expected * 0.7, `화면 끈 ${SCREEN_OFF_MIN}분: 위치 ${updates}번 갱신(최대 ${Math.round(expected)}), 가장 긴 공백 ${(maxGap / 1000).toFixed(1)}초, 속도 ${last?.speed}, 온라인 ${last?.online}`)

  await fetch(`${DB}/rooms/${code}/messages/${me.localId}.json?auth=${me.idToken}`, { method: 'PUT', body: JSON.stringify({ type: 'help', name: '친구', color: 1, ts: { '.sv': 'timestamp' } }) })
  await sleep(4000)
  ok(sh('dumpsys notification --noredact').includes('도와줘'), '화면 꺼진 상태에서 메시지 알림')

  sh('dumpsys deviceidle unforce')
  sh('dumpsys battery reset')
  sh('input keyevent KEYCODE_WAKEUP')
  await shot('lock')
  sh('wm dismiss-keyguard')
  await sleep(2000)
  ;({ device, page } = await openPage())
  ok(await page.getByRole('alert').getByText('도와줘').first().isVisible(), '화면을 켜면 메시지가 남아 있음')
  const after = (await page.getByLabel('현재 속도').innerText()).replace(/\n/g, ' ')
  console.log('화면 켠 뒤:', after)
  const km = Number(after.match(/거리 km\s+([\d.]+)|([\d.]+)\s+거리 km/)?.slice(1).find(Boolean))
  ok(km > SCREEN_OFF_MIN * 0.3, `화면이 꺼진 동안에도 거리 기록 ${km}km`)
  await shot('awake')
  await page.getByRole('button', { name: '닫기' }).first().click()
  await page.getByRole('button', { name: '라이딩 종료' }).click()
  await page.waitForTimeout(1500)
  await shot('summary')

  sh('input keyevent KEYCODE_BACK')
  await page.waitForTimeout(800)
  ok(await page.locator('dialog[open]').count() === 0, '뒤로 가기: 창 닫힘')
  await page.getByRole('button', { name: '친구 초대' }).click()
  await sleep(2500)
  ok(/Chooser|ResolverActivity/.test(sh('dumpsys activity activities | grep -i resumed')), '초대: 공유 창 열림')
  await shot('share')
  sh('input keyevent KEYCODE_BACK')
  await sleep(1500)
  sh('input keyevent KEYCODE_BACK')
  await sleep(1500)
  ok(!sh('dumpsys activity activities | grep -i resumed').includes(PKG) && serviceRunning(), '뒤로 가기: 앱은 뒤로 가고 공유는 유지')
  sh(`am start -W -n ${PKG}/.MainActivity`)
  await page.getByRole('button', { name: '방 나가기' }).click()
  await sleep(3000)
  ok(!serviceRunning(), '방을 나가면 위치 서비스 종료')
  ok(!(await read()), '방을 나가면 서버의 위치 삭제')
  await device.close()

  sh('svc wifi disable; svc data disable')
  await sleep(3000)
  sh(`am force-stop ${PKG}`)
  sh(`am start -W -n ${PKG}/.MainActivity`)
  ;({ device, page } = await openPage())
  await page.getByLabel('닉네임').waitFor({ timeout: 20000 }).then(() => ok(true, '인터넷 없이도 앱이 열림'), () => ok(false, '인터넷 없이 앱이 열리지 않음'))
  await shot('offline')
  sh('svc wifi enable; svc data enable')
  await device.close()
} catch (e) {
  ok(false, String(e.stack ?? e).slice(0, 1500))
  await shot('error').catch(() => {})
  console.log(adb('logcat', '-d', '-s', 'SkiMate:V', 'AndroidRuntime:E', 'chromium:I').split('\n').slice(-40).join('\n'))
} finally {
  clearInterval(mover)
  if (me?.idToken) await post(`${AUTH}:delete?key=${env.VITE_FIREBASE_API_KEY}`, { idToken: me.idToken })
}
process.exit(failed ? 1 : 0)
