# 스키메이트

스키장에서 친구들과 실시간 위치를 공유하고, **'라이딩 하기'를 눌렀을 때만** 속도와 주행을 기록하는 모바일 웹앱(PWA)입니다.

React · Vite · Tailwind CSS · Lucide · Leaflet/OpenStreetMap · Firebase Realtime Database

## 실행

Node.js 20.19 이상(또는 22.12 이상)이 필요합니다.

```bash
npm install
npm run dev
```

http://localhost:5173 을 엽니다. Firebase 설정 전에도 혼자 기록하기와 **시뮬레이션 모드**는 동작합니다.

- `npm test` : 거리 계산, 지오펜스, GPS 필터 단위 테스트
- `npm run build` : `dist/` 에 배포용 빌드 생성

> 휴대폰 브라우저는 **HTTPS**에서만 GPS를 허용합니다. `http://192.168.x.x` 로는 GPS가 동작하지 않으니 배포한 주소에서 확인하세요.

## Firebase 설정 (약 5분, 무료 요금제)

1. [Firebase 콘솔](https://console.firebase.google.com)에서 **프로젝트 추가**
2. **Realtime Database > 데이터베이스 만들기** (위치: 싱가포르 권장, **잠금 모드**로 시작)
3. Realtime Database의 **규칙** 탭에 [`database.rules.json`](./database.rules.json) 내용을 전부 붙여넣고 **게시**
4. **Authentication > 시작하기 > 로그인 방법 > 익명**을 **사용 설정**
5. **프로젝트 설정(톱니바퀴) > 일반 > 내 앱**에서 웹 앱(`</>`)을 추가하고 `firebaseConfig` 값을 확인
6. `.env` 파일을 만들어 값을 복사

   ```bash
   cp .env.example .env
   ```

   | .env | firebaseConfig |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
   | `VITE_FIREBASE_DATABASE_URL` | `databaseURL` (2번을 먼저 해야 나타남) |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

7. 개발 서버를 재시작

배포 빌드는 저장소에 있는 `.env.production`의 값을 사용합니다. 이미 설정된 프로젝트를 로컬에서 그대로 쓰려면 `cp .env.production .env`를 실행하세요. 다른 Firebase 프로젝트로 바꿀 때는 두 파일을 모두 수정합니다.

두 명 접속을 PC에서 테스트할 때는 **일반 창과 시크릿 창**을 쓰세요. 같은 브라우저의 탭끼리는 같은 사용자로 인식됩니다.

웹용 Firebase 키는 빌드 결과에 포함되어 공개되는 값이며, 데이터 보호는 3번의 보안 규칙이 담당합니다.

## 카카오톡 초대 설정 (선택)

키를 넣기 전에는 휴대폰 기본 공유 창만 열리고, 키를 넣으면 **카카오톡으로 초대** 버튼이 나타납니다.

1. [카카오디벨로퍼스](https://developers.kakao.com)에서 **앱 만들기**
2. **앱 > 플랫폼 키 > JavaScript 키**에서 키를 확인하고, **JavaScript SDK 도메인**에 배포 주소를 등록 (예: `https://yoon4282.github.io`)
3. **앱 > 제품 링크 관리 > 웹 도메인**에도 같은 주소를 등록 (빠뜨리면 메시지의 '참가하기' 버튼이 동작하지 않음)
4. `.env.production`(배포)과 `.env`(로컬)의 `VITE_KAKAO_JS_KEY`에 JavaScript 키를 입력

도메인은 `/ski-mate/` 같은 경로 없이 등록합니다. REST API 키나 어드민 키는 넣지 마세요.

## 배포

빌드가 상대 경로를 쓰므로 어느 쪽이든 경로 설정을 바꿀 필요가 없습니다.

### Netlify

저장소를 연결하면 `netlify.toml` 설정으로 빌드됩니다. Firebase 값은 `.env.production`에서 읽습니다.

### GitHub Pages

1. 이 폴더를 저장소 루트로 하여 `main` 브랜치에 push
2. **Settings > Pages > Source**를 **GitHub Actions**로 변경
3. **Actions** 탭에서 워크플로를 다시 실행 (이후에는 push할 때마다 자동 배포)

## 동작 기준

| 항목 | 기준 | 위치 |
| --- | --- | --- |
| 라이딩 허용 구역 | 스키장 중심에서 3~4km | `src/data/skiResorts.js` |
| 코스 판별 | 슬로프 60m, 리프트 25m 이내에서 4초 이상 | `src/lib/courses.js` |
| GPS 필터 | 정확도 25m 이상, 시속 150km 초과 이동은 무시 | `src/lib/gpsFilter.js` |
| 위치 전송 | 4초에 한 번 | `src/hooks/useRoom.js` |
| 평균 속도 | 총 거리 ÷ 전체 주행 시간 (정지·리프트 포함) | `src/lib/rideTracker.js` |

- 정확도 필터는 지도 표시와 위치 공유에도 적용됩니다. 실내나 PC에서는 'GPS 약함'으로 표시되고 위치가 잡히지 않을 수 있습니다.
- 라이딩 중이 아닐 때는 속도를 측정·전송하지 않으며 친구에게 '대기 중'으로 보입니다.
- 라이딩 중 앱이 종료되면 마지막 임시 저장분까지 다음 실행 때 기록으로 복구합니다.
- 현재 코스는 GPS와 OpenStreetMap 슬로프 중심선의 거리, 이동 방향으로 추정합니다. 나란히 붙은 코스에서는 틀릴 수 있고, 난이도는 스키장 공식 표기와 다를 수 있습니다.
- 코스 데이터는 `npm run update-courses`로 다시 받습니다. 이름 보정은 `scripts/update-courses.mjs`의 `RENAME`에서 합니다. 지도에 이름이 없거나 틀린 코스는 같은 파일의 `WAYS`에서 직접 지정합니다.
- 빠른 메시지 문구는 `src/data/quickMessages.js`에서 바꿉니다. 받는 친구가 앱을 화면에 켜 두어야 알림이 나오고, 5분 안에 다시 접속하면 놓친 메시지가 보입니다.
- 거리와 평균 속도는 활주만 계산합니다. 리프트로 올라간 거리·시간은 따로 표시하고, 멈춰 있던 시간은 평균 속도에서 뺍니다. 리프트는 코스 데이터의 위치와 오르막 방향으로 판별합니다(`src/lib/rideTracker.js`).
- 속도 랭킹은 같은 방에서 오늘(자정 기준) 기록한 최고 속도로 매깁니다. 시뮬레이션 기록은 올라가지 않고, 라이딩 기록을 삭제하면 랭킹에도 반영됩니다. 방을 나가도 닉네임과 최고 속도는 방에 남습니다.
- `database.rules.json`이 바뀌면 Firebase 콘솔의 **규칙** 탭에도 다시 붙여넣고 게시해야 합니다.
- 시뮬레이션 모드에서는 목록에서 스키장을 고를 수 있습니다. 가상 주행 코스는 코스 데이터에서 자동으로 만들어집니다(`src/lib/simRoutes.js`).
- 시뮬레이션 좌표도 방에 공유되며 친구 화면에 '가상'으로 표시됩니다.

## 알아둘 점

- **화면을 끄거나 다른 앱으로 전환하면 GPS와 위치 공유가 멈춥니다.** 웹앱의 제약입니다. 방에 있는 동안 화면이 자동으로 꺼지지 않게 유지합니다. 주머니에 넣을 때는 전원 버튼 대신 **주머니 모드**를 쓰세요. 화면이 검게 바뀌고 터치가 잠긴 채 기록과 공유가 계속됩니다.
- 방 코드는 4자리라 추측이 가능합니다. 코드를 아는(맞힌) 사람은 방의 위치를 볼 수 있으니 사용 후에는 방을 나가세요. 나가면 내 위치가 즉시 삭제됩니다.
- 지도는 OpenStreetMap 공용 타일을 씁니다. 친구끼리 쓰는 규모에 적합하며, 사용자가 많아지면 별도 타일 서비스가 필요합니다.

## 갤럭시(안드로이드) 앱

`android/`는 배포된 웹앱(https://yoon4282.github.io/ski-mate/)을 띄우고, 화면이 꺼져도 도는 위치 서비스와 메시지 알림을 더한 앱입니다. 웹앱을 고쳐 배포하면 앱에도 바로 반영되고, `android/`를 바꿨을 때만 APK를 새로 설치하면 됩니다.

- 내려받기: https://yoon4282.github.io/ski-mate/ski-mate.apk (`public/ski-mate.apk`)
- 빌드: JDK 17 이상과 Android SDK 35가 필요합니다. `cd android && gradle assembleDebug`
- 배포용 빌드: 서명 키 파일 경로를 `SKIMATE_KEYSTORE`, 비밀번호를 `SKIMATE_KEY_PASSWORD`로 넘기고 `versionCode`를 올린 뒤 `gradle assembleRelease`, 결과 파일을 `public/ski-mate.apk`로 복사합니다. **처음과 같은 키로 서명해야** 기존 앱 위에 업데이트됩니다. 키와 비밀번호는 저장소에 올리지 마세요.
- 검사: `android/`가 바뀌면 GitHub Actions가 에뮬레이터에서 화면을 끄고 위치 전송이 이어지는지 확인합니다(`android/test/background.mjs`).

## 데이터 출처

지도와 코스 데이터(`src/data/skiCourses.js`): © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL
