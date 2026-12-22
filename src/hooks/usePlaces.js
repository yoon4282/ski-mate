import { useCallback, useRef, useState } from 'react'
import { createCourseMatcher } from '../lib/courses.js'

/** 사람(id)별로 현재 스키장과 코스를 추적한다. places[id] → { resort, course } | null */
export function usePlaces() {
  const [places, setPlaces] = useState({})
  const trackers = useRef(new Map())

  const track = useCallback((id, { lat, lng, time }) => {
    let tracker = trackers.current.get(id)
    if (!tracker) {
      tracker = { matcher: createCourseMatcher(), time: null, place: null }
      trackers.current.set(id, tracker)
    }
    if (tracker.time === time) return tracker.place
    tracker.time = time
    const place = tracker.matcher.update({ lat, lng, time })
    if (place !== tracker.place) {
      tracker.place = place
      setPlaces((all) => ({ ...all, [id]: place }))
    }
    return place
  }, [])

  const forget = useCallback((id) => {
    trackers.current.delete(id)
    setPlaces((all) => ({ ...all, [id]: null }))
  }, [])

  return { places, track, forget }
}
