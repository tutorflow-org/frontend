import { useId, useRef, useState, type PointerEvent } from 'react'
import { Maximize2, Undo2 } from 'lucide-react'
import { DialogPanel } from '../../ui/fenloop/Controls'
import type { Models } from '../../api/client'

type Paths = Models['Stroke'][]
type Props = { paths: Paths; change?: (paths: Paths) => void; disabled?: boolean }

function Board({ paths, change, disabled }: Props) {
  const grid = useId()
  const stroke = useRef<number | undefined>(undefined)
  const enabled = !!change && !disabled
  const count = paths.reduce((sum, p) => sum + p.length, 0)
  function draw(e: PointerEvent<SVGSVGElement>, start = false) {
    if (!enabled || !e.isPrimary || (!start && stroke.current !== e.pointerId)) return
    const transform = e.currentTarget.getScreenCTM()
    if (!transform || count >= 40000) return
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform.inverse())
    const clamp = (n: number) => Math.min(1, Math.max(0, Math.round(n * 10000) / 10000))
    const point = [clamp(x / 420), clamp(y / 300)]
    if (start) {
      if (paths.length >= 2000 || e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      stroke.current = e.pointerId
      change([...paths, [point]])
    } else {
      const last = paths.at(-1)
      if (!last || last.length >= 10000) return
      change([...paths.slice(0, -1), [...last, point]])
    }
  }
  return (
    <div className="ex-board">
      <svg
        viewBox="0 0 420 300"
        role="img"
        aria-label="Координатная плоскость"
        data-draw={enabled}
        onPointerDown={(e) => draw(e, true)}
        onPointerMove={(e) => draw(e)}
        onLostPointerCapture={() => {
          stroke.current = undefined
        }}
      >
        <defs>
          <pattern id={grid} width="30" height="30" patternUnits="userSpaceOnUse">
            <path d="M30 0H0V30" stroke="#cbc6bc" fill="none" />
          </pattern>
        </defs>
        <rect width="420" height="300" fill={'url(#' + grid + ')'} />
        <path
          fill="none"
          stroke="#362f29"
          strokeWidth="1.4"
          d="M0 240H416l-8 -4m8 4 -8 4M210 300V4l-4 8m4 -8 4 8"
        />
        <g fontSize="12" fill="#362f29">
          <text x="400" y="231">
            x
          </text>
          <text x="220" y="14">
            y
          </text>
          <text x="199" y="254">
            0
          </text>
          {Array.from({ length: 13 }, (_, i) => i - 6).map(
            (x) =>
              x !== 0 && (
                <text key={x} textAnchor="middle" x={210 + 30 * x} y="255">
                  {x}
                </text>
              ),
          )}
          {Array.from({ length: 9 }, (_, i) => i - 1).map(
            (y) =>
              y !== 0 && (
                <text key={y} textAnchor="end" x="204" y={244 - y * 30}>
                  {y}
                </text>
              ),
          )}
        </g>
        {paths.map((path, i) => (
          <polyline
            key={i}
            points={(path.length === 1 ? [...path, ...path] : path)
              .map(([x, y]) => x! * 420 + ',' + y! * 300)
              .join(' ')}
            stroke="#b53a0e"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </svg>
      {change && (
        <div className="at-row">
          <button
            className="link"
            type="button"
            disabled={!enabled || !paths.length}
            onClick={() => change(paths.slice(0, -1))}
          >
            <Undo2 size={16} /> Отменить штрих
          </button>
          <button
            className="link"
            type="button"
            disabled={!enabled || !paths.length}
            onClick={() => change([])}
          >
            Очистить график
          </button>
          {(count >= 40000 || paths.length >= 2000 || paths.at(-1)?.length === 10000) && (
            <small role="status">Достигнут предел рисунка. Можно приложить файл.</small>
          )}
        </div>
      )}
    </div>
  )
}
export function ExamGraph(props: Props) {
  const [large, expand] = useState(false)
  return (
    <div className="ex-graph">
      <div className="at-between">
        <strong>График</strong>
        <button type="button" className="link" onClick={() => expand(true)}>
          <Maximize2 size={16} />
          Развернуть
        </button>
      </div>
      <Board {...props} />
      {large && (
        <DialogPanel title="График" onClose={() => expand(false)}>
          <Board {...props} />
        </DialogPanel>
      )}
    </div>
  )
}
