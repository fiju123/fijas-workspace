import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, X, Pencil, Trash2, Inbox, Plus } from 'lucide-react'
import { initials, type Client } from '../data/model'

export function Badge({ children }: {children: string}) {
  return <span className={'badge badge-' + children.toLowerCase().replaceAll(' ', '-')}>{children}</span>
}

export function Avatar({ name, logo, index = 0 }: {name: string; logo?: string; index?: number}) {
  const [failed, setFailed] = useState(false)
  return <span className={'avatar avatar-' + (index % 4)}>{logo && !failed ? <img src={logo} alt="" onError={() => setFailed(true)} /> : initials(name)}</span>
}

export function Select({label, value, options, onChange}: {label: string; value: string; options: readonly (string | {value:string; label:string})[]; onChange(value:string):void}) {
  return <span className="select-wrap"><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{options.map(option => typeof option === 'string' ? <option key={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown size={14}/></span>
}

export function PageHead({title, description, action, onAction}: {title:string; description:string; action?:string; onAction?():void}) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{action && <button className="primary" onClick={onAction}><Plus size={17}/>{action}</button>}</div>
}

export function Empty({message = 'No records found.'}: {message?:string}) {
  return <div className="empty"><Inbox size={24}/><p>{message}</p></div>
}

export function RowActions({label, onEdit, onDelete}: {label:string; onEdit():void; onDelete():void}) {
  return <div className="row-actions"><button className="icon-button" type="button" aria-label={'Edit ' + label} title="Edit" onClick={onEdit}><Pencil size={16}/></button><button className="icon-button danger" type="button" aria-label={'Delete ' + label} title="Delete" onClick={onDelete}><Trash2 size={16}/></button></div>
}

export function Table({headers, children}: {headers:string[]; children:ReactNode}) {
  return <div className="table-scroll"><table><thead><tr>{headers.map((h, i) => <th key={i} scope="col">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
}

export function ClientLabel({client, index = 0}: {client?:Client; index?:number}) {
  return client ? <span className="client-label"><Avatar key={client.logo} name={client.name} logo={client.logo} index={index}/>{client.name}</span> : <span className="muted">Unassigned</span>
}

export function Modal({title, children, onClose}: {title:string; children:ReactNode; onClose():void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog ref={dialog} className="modal" aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose() } }}>
    <div className="modal-head"><h2 id={id}>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={20}/></button></div>{children}
  </dialog>
}
