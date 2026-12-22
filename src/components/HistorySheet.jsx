import { ChevronRight, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { formatDate, formatDuration } from '../lib/format.js'
import { deleteRide, loadRides } from '../lib/storage.js'
import SummarySheet from './SummarySheet.jsx'
import { Sheet } from './ui.jsx'

export default function HistorySheet({ onClose }) {
  const [rides, setRides] = useState(loadRides)
  const [selected, setSelected] = useState(null)
  const [confirming, setConfirming] = useState(false)

  function close() {
    setSelected(null)
    setConfirming(false)
  }

  function remove() {
    if (!confirming) return setConfirming(true)
    deleteRide(selected.id)
    setRides(loadRides())
    close()
  }

  if (selected) {
    return (
      <SummarySheet title="라이딩 기록" ride={selected} onClose={close}>
        <button type="button" onClick={remove} className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 text-lg font-bold text-red-300 active:bg-line">
          <Trash2 size={20} aria-hidden /> {confirming ? '한 번 더 누르면 삭제됩니다' : '기록 삭제'}
        </button>
      </SummarySheet>
    )
  }

  return (
    <Sheet title="라이딩 기록" onClose={onClose}>
      {rides.length === 0 ? (
        <p className="py-10 text-center text-lg break-keep text-slate-300">
          아직 기록이 없어요. ‘라이딩 하기’를 눌러 첫 기록을 남겨보세요.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rides.map((ride) => (
            <li key={ride.id}>
              <button type="button" onClick={() => setSelected(ride)} className="flex w-full items-center gap-3 rounded-2xl bg-night p-4 text-left active:bg-line">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-slate-300">
                    {formatDate(ride.startedAt)} · {ride.resort}{ride.simulated && ' (시뮬레이션)'}
                  </span>
                  <span className="mt-1 block text-lg font-extrabold tabular-nums">
                    최고 {ride.maxKmh.toFixed(1)}km/h · {ride.distanceKm.toFixed(2)}km · {formatDuration(ride.durationMs)}
                  </span>
                </span>
                <ChevronRight className="text-slate-300" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
