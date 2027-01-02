import { Tag, type Tone } from './Controls'
import type { ReactNode } from 'react'
import './studyStatus.css'

const tones: Record<string, Tone> = {
  submitted: 'peach',
  started: 'blue',
  revision: 'blue',
  passed: 'mint',
  graded: 'mint',
  failed: 'rose',
  overdue: 'rose',
}

export function StudyStatus({ state, children }: { state: string; children: ReactNode }) {
  return (
    <span className="fl-study-status" data-status={state}>
      <Tag tone={tones[state] ?? 'neutral'}>{children}</Tag>
    </span>
  )
}
