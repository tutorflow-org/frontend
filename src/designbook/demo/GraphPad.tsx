import { useState, type PointerEvent } from 'react'
import { Undo2 } from 'lucide-react'
import type { Question } from '../study'

// Keep strokes in graph coordinates so a tutor can read them on any screen.
export function GraphPad({
  paths,
  change,
}: {
  paths: string[]
  change?: (lines: string[]) => void
}) {
  const [ink, draw] = useState('')
  function point(e: PointerEvent<SVGSVGElement>) {
    const matrix = e.currentTarget.getScreenCTM()!
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    return Math.round(p.x) + ' ' + Math.round(p.y)
  }
  return (
    <div className="qa-pad">
      <svg
        viewBox="0 0 360 240"
        aria-label="Координатная плоскость, одна клетка на единицу"
        role="img"
        onPointerDown={(e) => {
          if (!change || !e.isPrimary || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          draw('M' + point(e))
        }}
        onPointerMove={(e) => {
          if (ink && e.isPrimary) draw(ink + ' L' + point(e))
        }}
        onPointerUp={(e) => {
          if (ink && change && e.isPrimary) {
            change([...paths, ink + ' L' + point(e)])
            draw('')
          }
        }}
        onPointerCancel={() => draw('')}
        style={change ? { touchAction: 'none', cursor: 'crosshair' } : {}}
      >
        <g stroke="var(--line)">
          {Array.from({ length: 19 }, (_, i) => (
            <path key={i} d={'M' + 20 * i + ' 0v240' + (i <= 12 ? ' M0 ' + 20 * i + 'h360' : '')} />
          ))}
        </g>
        <path
          d="M0 180H356l-7 -4m7 4 -7 4M180 240V4l-4 7m4 -7 4 7"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="1.25"
        />
        <g fill="var(--ink)" fontSize="13">
          <text x="166" y="195">
            0
          </text>
          <text x="197" y="195">
            1
          </text>
          <text x="166" y="164">
            1
          </text>
          <text x="345" y="167">
            x
          </text>
          <text x="191" y="14">
            y
          </text>
        </g>
        <g
          fill="none"
          stroke="var(--hot)"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {[...paths, ink].map((path, i) => path && <path key={i} d={path} />)}
        </g>
      </svg>
      {change && (
        <div className="qa-caption">
          Нарисуйте график
          <button
            type="button"
            className="link"
            disabled={!paths.length}
            onClick={() => change(paths.slice(0, -1))}
          >
            <Undo2 size={16} /> Отменить штрих
          </button>
        </div>
      )}
    </div>
  )
}
export function SubmittedAnswer({ question: q, answer }: { question: Question; answer: string[] }) {
  if (q.sketch)
    return (
      <>
        {answer[0]}
        {answer.length > 1 && <GraphPad paths={answer.slice(1)} />}
      </>
    )
  return q.themes ? answer[1] + ' ' + answer[0] : answer.join(', ')
}
