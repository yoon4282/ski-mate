import { useState } from 'react'
import Home from './components/Home.jsx'
import RideScreen from './components/RideScreen.jsx'
import { isFirebaseConfigured } from './firebase.js'
import { createRoom, joinRoom } from './lib/room.js'
import { recoverDraft, saveName } from './lib/storage.js'

const roomFromUrl = () => {
  const code = new URLSearchParams(window.location.search).get('room') ?? ''
  return /^\d{4}$/.test(code) ? code : ''
}

function setUrlRoom(code) {
  const url = new URL(window.location.href)
  if (code) url.searchParams.set('room', code)
  else url.searchParams.delete('room')
  window.history.replaceState(null, '', url)
}

export default function App() {
  const [session, setSession] = useState(null) // { name, code, uid, color }
  const [simulation, setSimulation] = useState(false)
  const [recovered] = useState(recoverDraft)

  /** code 가 없으면 새 방을 만든다. */
  async function enter(name, code) {
    saveName(name)
    if (!isFirebaseConfigured) {
      setSession({ name, code: null, uid: null, color: 0 })
      return
    }
    const room = code ? await joinRoom(code) : await createRoom()
    setUrlRoom(room.code)
    setSession({ name, ...room })
  }

  if (session) {
    return (
      <RideScreen
        session={session}
        simulation={simulation}
        onSimulationChange={setSimulation}
        onLeave={() => {
          setUrlRoom(null)
          setSession(null)
        }}
      />
    )
  }
  return (
    <Home
      initialCode={roomFromUrl()}
      recovered={recovered}
      simulation={simulation}
      onSimulationChange={setSimulation}
      onEnter={enter}
    />
  )
}
