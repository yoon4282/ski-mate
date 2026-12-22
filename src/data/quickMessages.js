/**
 * 빠른 메시지 목록. 문구를 바꾸거나 항목을 추가하려면 이 배열만 수정하면 됩니다.
 * id 는 Firebase 에 저장되는 값(영문 소문자 12자 이내)이라 중복되면 안 됩니다.
 * urgent: 한 번 더 확인한 뒤 전송하고, 받은 쪽에서는 직접 닫을 때까지 표시합니다.
 */
export const QUICK_MESSAGES = [
  { id: 'ok', text: '알겠어' },
  { id: 'go', text: '출발하자' },
  { id: 'lift', text: '리프트 앞에서 만나' },
  { id: 'wait', text: '기다려줘' },
  { id: 'rest', text: '잠깐 쉬자' },
  { id: 'food', text: '밥 먹자' },
  { id: 'help', text: '도와줘', urgent: true },
]

export const findMessage = (id) => QUICK_MESSAGES.find((m) => m.id === id)
