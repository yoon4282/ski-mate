import { CableCar, MapPin } from 'lucide-react'
import { courseLabel, levelColor } from '../lib/courses.js'

/** 현재 스키장과 타고 있는 코스 */
export default function PlaceBadge({ place, hasFix }) {
  if (!hasFix) return null
  if (!place) return <p className="mt-1 font-bold text-slate-300">스키장 밖</p>
  const { resort, course } = place
  return (
    <p aria-label="현재 코스" className="mt-1 flex flex-wrap items-center justify-center gap-x-2 text-lg font-extrabold">
      <span className="flex items-center gap-1"><MapPin size={18} aria-hidden /> {resort.name}</span>
      {course?.kind === 'run' && (
        <span className="flex items-center gap-1.5 rounded-lg px-2 text-black" style={{ background: levelColor(course.level) }}>
          {courseLabel(course)}
          {course.level && <span className="text-sm font-bold">{course.level}</span>}
        </span>
      )}
      {course?.kind === 'lift' && (
        <span className="flex items-center gap-1.5 rounded-lg bg-white px-2 text-black">
          <CableCar size={18} aria-hidden /> {courseLabel(course)}
        </span>
      )}
    </p>
  )
}
