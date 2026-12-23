import { useState } from 'react'
import Home from './components/Home.jsx'
import RideScreen from './components/RideScreen.jsx'
import { isFirebaseConfigured } from './firebase.js'
import { createRoom, joinRoom } from './lib/room.js'
import { SKI_RESORTS } from './data/skiResorts.js'
import { loadSimResort, recoverDraft, saveName, saveSimResort } from './lib/storage.js'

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
  const [simResortId, setSimResortId] = useState(() => {
    const saved = loadSimResort()
    return SKI_RESORTS.some((r) => r.id === saved) ? saved : SKI_RESORTS[0].id
  })
  const [recovered] = useState(recoverDraft)

  function changeSimResort(id) {
    setSimResortId(id)
    saveSimResort(id)
  }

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
        simResortId={simResortId}
        onSimResortChange={changeSimResort}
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
      simResortId={simResortId}
      onSimResortChange={changeSimResort}
      onEnter={enter}
    />
  )
}
