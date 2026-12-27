import { useEffect, useState, type ReactNode } from 'react'
import { PortraitContext, type PortraitField } from '../../shared/portraits'
import { Face } from '../../ui/fenloop/Controls'
import { key, read, save, account } from './store'
import { portraits } from './portraits'

const labels = ['В фиолетовом худи', 'В оранжевой футболке', 'В красных очках', 'В синем худи']

export function PortraitPicker({ name, value, onChange }: PortraitField) {
  return (
    <fieldset className="v-portraits" data-ui="portrait-picker">
      <legend>Аватар</legend>
      <div>
        {[null, 0, 1, 2, 3].map((p) => (
          <label key={p ?? 'initials'} title={p === null ? 'Инициалы' : labels[p]}>
            <input
              type="radio"
              name="portrait"
              checked={value === p}
              aria-label={p === null ? 'Инициалы' : labels[p]}
              onChange={() => onChange(p)}
            />
            <Face name={name} portrait={p ?? undefined} />
          </label>
        ))}
      </div>
      <small>
        {value === null
          ? 'Вместо аватара видны инициалы'
          : 'Выберите инициалы, чтобы убрать аватар'}
      </small>
    </fieldset>
  )
}

function saveChoice(id: string, picture: number | null) {
  const db = read()
  account(db, id).portrait = picture
  save(db)
}

export function PortraitProvider({ children }: { children: ReactNode }) {
  const [images, setImages] = useState(() => portraits(read()))
  useEffect(() => {
    const sync = (event: Event) => {
      if (event instanceof StorageEvent && event.key !== key) return
      setImages(portraits(read()))
    }
    window.addEventListener('storage', sync)
    window.addEventListener('demo-saved', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('demo-saved', sync)
    }
  }, [])
  return (
    <PortraitContext.Provider
      value={{
        get: (id) => images.get(id),
        save: saveChoice,
        Picture: Face,
        Picker: PortraitPicker,
      }}
    >
      {children}
    </PortraitContext.Provider>
  )
}
