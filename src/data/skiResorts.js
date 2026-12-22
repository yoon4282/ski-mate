/**
 * 국내 주요 스키장 지오펜스 데이터
 *  - lat / lng : 스키장 중심(슬로프 부근) 위도·경도 (WGS84)
 *  - radiusKm  : '라이딩 하기'를 허용하는 반경(km)
 * 좌표는 OpenStreetMap 의 스키장 영역·시설 위치를 기준으로 했습니다.
 * 스키장을 추가하거나 반경을 조정하려면 이 배열만 수정하면 됩니다.
 */
export const SKI_RESORTS = [
  { id: 'high1', name: '하이원', lat: 37.1950, lng: 128.8280, radiusKm: 4 },
  { id: 'yongpyong', name: '용평', lat: 37.6282, lng: 128.6777, radiusKm: 4 },
  { id: 'alpensia', name: '알펜시아', lat: 37.6535, lng: 128.6725, radiusKm: 3 },
  { id: 'vivaldi', name: '비발디파크', lat: 37.6418, lng: 127.6875, radiusKm: 3 },
  { id: 'phoenix', name: '휘닉스', lat: 37.5786, lng: 128.3164, radiusKm: 3.5 },
  { id: 'konjiam', name: '곤지암', lat: 37.3346, lng: 127.2875, radiusKm: 3 },
  { id: 'wellihilli', name: '웰리힐리', lat: 37.4852, lng: 128.2459, radiusKm: 3.5 },
  { id: 'elysian', name: '엘리시안 강촌', lat: 37.8167, lng: 127.5871, radiusKm: 3 },
  { id: 'oakvalley', name: '오크밸리', lat: 37.4022, lng: 127.8191, radiusKm: 4 },
  { id: 'muju', name: '무주', lat: 35.8816, lng: 127.7391, radiusKm: 4 },
  { id: 'edenvalley', name: '에덴밸리', lat: 35.4290, lng: 128.9859, radiusKm: 3 },
]
