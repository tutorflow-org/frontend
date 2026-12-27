import { useId, type ReactNode } from 'react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown } from 'lucide-react'

type Choice<T> = { id: T; label: string; detail?: string; icon?: ReactNode }
type Props<T extends string> = {
  label: string
  options: Choice<T>[]
  name?: string
} & (
  | { multiple: true; value: T[]; onChange: (ids: T[]) => void }
  | { multiple?: false; value: T; onChange: (id: T) => void }
)

export function ChoiceMenu<T extends string>(props: Props<T>) {
  const id = useId()
  const { options, label } = props
  const current = options.filter((o) =>
    props.multiple ? props.value.includes(o.id) : o.id === props.value,
  )
  const first = current[0]
  const body = (o: Choice<T>) => (
    <>
      {o.icon}
      <span className="choice-text">
        {o.label}
        {o.detail && <small>{o.detail}</small>}
      </span>
      <Menu.ItemIndicator className="choice-check">
        <Check size={17} />
      </Menu.ItemIndicator>
    </>
  )
  return (
    <div className={'choice-field ' + (props.name ?? '')}>
      <span id={id}>{label}</span>
      <Menu.Root>
        <Menu.Trigger
          className="choice-trigger"
          type="button"
          aria-labelledby={id + ' ' + id + '-value'}
          disabled={!options.length}
        >
          {first?.icon}
          <span id={id + '-value'} className="choice-text">
            {first?.label ?? (options.length ? 'Выберите учеников' : 'Нет подключённых учеников')}
          </span>
          {current.length > 1 && <b className="choice-more">+{current.length - 1}</b>}
          <ChevronDown size={18} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="start"
            sideOffset={6}
            collisionPadding={10}
            className="choice-menu"
            aria-label={label}
          >
            {props.multiple ? (
              <>
                {options.map((o) => (
                  <Menu.CheckboxItem
                    key={o.id}
                    textValue={o.label}
                    className="choice-item"
                    checked={props.value.includes(o.id)}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(v) =>
                      props.onChange(
                        v ? [...props.value, o.id] : props.value.filter((id) => id !== o.id),
                      )
                    }
                  >
                    {body(o)}
                  </Menu.CheckboxItem>
                ))}
                <Menu.Item className="choice-done">
                  Готово{current.length ? ' (' + current.length + ')' : ''}
                </Menu.Item>
              </>
            ) : (
              <Menu.RadioGroup value={props.value} onValueChange={(v) => props.onChange(v as T)}>
                {options.map((o) => (
                  <Menu.RadioItem
                    key={o.id}
                    value={o.id}
                    textValue={o.label}
                    className="choice-item"
                  >
                    {body(o)}
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}
