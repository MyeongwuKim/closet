import type { Season } from '@closet/types'
import { Check } from 'lucide-react'
import { allSeasons, seasonOptions } from '../../../constants/seasons'
import { RegistrationIcon } from './RegistrationIcon'

interface RegistrationSeasonSelectProps {
  value: Season[]
  onChange: (seasons: Season[]) => void
}

const options = [...seasonOptions, { label: '사계절', value: 'all' } as const]

/** 옷 등록에서 계절을 복수 선택한다. 사계절은 별도 저장값 없이 네 계절을 함께 선택·해제한다. */
export function RegistrationSeasonSelect({ value, onChange }: RegistrationSeasonSelectProps) {
  const allSelected = allSeasons.every((season) => value.includes(season))

  function toggle(season: Season | 'all') {
    if (season === 'all') {
      onChange(allSelected ? [] : [...allSeasons])
      return
    }
    onChange(allSeasons.filter((item) =>
      item === season ? !value.includes(item) : value.includes(item),
    ))
  }

  return (
    <div className="registration-seasons" role="group" aria-label="입을 계절">
      {options.map(({ value: season, label }) => {
        const selected = season === 'all' ? allSelected : value.includes(season)
        return (
          <button
            key={season}
            type="button"
            aria-pressed={selected}
            onClick={() => toggle(season)}
          >
            <span className="registration-season-mark">
              <RegistrationIcon name={season} size={26} />
              {selected && (
                <span className="registration-season-check">
                  <Check size={12} strokeWidth={2.6} aria-hidden />
                </span>
              )}
            </span>
            {label}
          </button>
        )
      })}
    </div>
  )
}
