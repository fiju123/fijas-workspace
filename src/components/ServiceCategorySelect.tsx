import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { serviceNameKey } from '../data/services'
import type { Service } from '../data/model'

export function ServiceCategorySelect({ catalog, value, savedName, onChange }: {
  catalog: Service[]
  value: string
  savedName: string
  onChange(service?: Service): void
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const activeOption = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const selected = catalog.find(service => service.id === value)
  const label = value ? (savedName || selected?.name || 'Previous service') + (selected?.archived ? ' (Archived)' : '') : ''
  const filter = open ? serviceNameKey(query) : ''
  const options = [
    ...(!filter ? [{ id: '', name: 'No service category' }] : []),
    ...catalog.filter(service => !service.archived && serviceNameKey(service.name + ' ' + service.description).includes(filter)),
  ]
  const highlighted = options[active]

  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  useEffect(() => {
    if (open) activeOption.current?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  function show() {
    if (open) return
    setQuery('')
    setActive(-1)
    setOpen(true)
  }

  function select(optionId: string) {
    if (optionId !== value) onChange(catalog.find(service => service.id === optionId))
    setOpen(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        show()
        if (options.length) {
          setActive(!open || active < 0
            ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
            : Math.max(0, Math.min(options.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))))
        }
        break
      case 'Enter':
        if (!open) return
        event.preventDefault()
        if (highlighted) select(highlighted.id)
        break
      case 'Escape':
        if (!open) return
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        break
    }
  }

  return <div className="service-category-select" ref={root}>
    <label htmlFor={id}>Service Category</label>
    <div className="service-category-input">
      <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? id + '-options' : undefined}
        aria-activedescendant={open && highlighted ? id + '-option-' + active : undefined}
        autoComplete="off" value={open ? query : label}
        placeholder={open ? 'Search categories' : 'Select a category (optional)'}
        onFocus={show} onClick={show} onBlur={() => setOpen(false)} onKeyDown={onKeyDown}
        onChange={event => { show(); setQuery(event.target.value); setActive(0) }}/>
      <ChevronDown aria-hidden="true" size={16}/>
      {open && <div className="service-category-options" id={id + '-options'} role="listbox" aria-label="Service categories">
        {options.map((option, index) => <div id={id + '-option-' + index} key={option.id}
          ref={index === active ? activeOption : undefined} role="option" aria-selected={option.id === value}
          data-highlighted={index === active} className="service-category-option"
          onMouseDown={event => event.preventDefault()} onClick={() => select(option.id)}>
          <span>{option.name}</span>{option.id === value && <Check aria-hidden="true" size={16}/>}
        </div>)}
        {!options.length && <div className="service-category-empty" role="status">No matching categories</div>}
      </div>}
    </div>
  </div>
}
