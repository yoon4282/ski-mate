/** 메시지 알림음과 진동. 브라우저는 사용자가 화면을 누른 뒤에만 소리를 허용한다. */
let context = null

function unlock() {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext
  if (!AudioContext) return
  context ??= new AudioContext()
  // 다른 앱에 다녀오면 멈춰 있을 수 있어 누를 때마다 다시 켠다
  if (context.state !== 'running') context.resume().catch(() => {})
}

export function installAudioUnlock() {
  for (const type of ['touchend', 'click']) {
    window.addEventListener(type, unlock, { capture: true, passive: true })
  }
}

export function playAlert(urgent) {
  navigator.vibrate?.(urgent ? [400, 150, 400, 150, 400] : [200, 100, 200])
  if (context?.state !== 'running') return
  const notes = urgent ? [880, 660, 880, 660, 880, 660] : [660, 880]
  notes.forEach((frequency, i) => {
    const at = context.currentTime + i * 0.2
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.6, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.2)
  })
}
