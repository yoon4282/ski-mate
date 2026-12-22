/**
 * 빠른 메시지 목록. 문구를 바꾸거나 항목을 추가하려면 이 배열만 수정하면 됩니다.
 *  - id       : Firebase 에 저장되는 값(영문 소문자 12자 이내). 중복되면 안 되고,
 *               뜻이 달라지면 새 id 를 쓰세요. (이전 버전 앱에서 다른 문구로 보일 수 있음)
 *  - category : 버튼 위에 작게 표시되는 분류
 *  - level    : 'notice' 받은 쪽에서 직접 닫을 때까지 표시
 *               'urgent' 추가로 전송 전 한 번 더 확인하고, 경고음을 울림
 *  - place    : 받은 쪽에서 '위치 보기' 버튼을 강조
 */
export const QUICK_MESSAGES = [
  { id: 'tolift', category: '합류 / 리프트', emoji: '🛗', text: '리프트 타러 가는 중' },
  { id: 'attop', category: '합류 / 리프트', emoji: '🏔️', text: '정상에서 대기 중' },
  { id: 'go', category: '주행 중', emoji: '⛷️', text: '지금 출발!' },
  { id: 'rest', category: '휴식', emoji: '☕', text: '잠깐 휴식 / 화장실' },
  { id: 'food', category: '휴식', emoji: '🍚', text: '밥 먹자' },
  { id: 'here', category: '위치 안내', emoji: '📍', text: '여기로 모여!', place: true },
  { id: 'fell', category: '긴급 / 지원', emoji: '⚠️', text: '넘어짐 / 잠깐 멈춤', level: 'notice', place: true },
  { id: 'ok', category: '답장', emoji: '👌', text: '알겠어' },
  { id: 'help', category: '구조 요청', emoji: '🚨', text: '도와줘', level: 'urgent', place: true },
]

export const findMessage = (id) => QUICK_MESSAGES.find((m) => m.id === id)
