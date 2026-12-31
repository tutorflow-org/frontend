import { createContext, type ComponentType } from 'react'

export type PortraitField = {
  name: string
  value: number | null
  onChange: (picture: number | null) => void
}

export const PortraitContext = createContext<{
  get: (id: string) => number | undefined
  save: (accountId: string, picture: number | null) => void
  Picture: ComponentType<{ name: string; portrait?: number }>
  Picker: ComponentType<PortraitField>
} | null>(null)
