import { useState } from 'react'
import { ClipboardList, Search, StickyNote, Users } from 'lucide-react'
import { Empty, Modal } from './ui'
import type { Client, Note, Task, Workspace } from '../data/model'

export type SearchResult = {type:'Task'; record:Task} | {type:'Client'; record:Client} | {type:'Note'; record:Note}
const icons = {Task:ClipboardList, Client:Users, Note:StickyNote}

export function GlobalSearch({data,onOpen,onClose}: {data:Workspace; onOpen(result:SearchResult):void; onClose():void}) {
  const [query,setQuery] = useState('')
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const clientName = (id:string)=>data.clients.find(c=>c.id===id)?.name || ''
  const rows = [
    ...data.tasks.map(record=>({type:'Task' as const,record,title:record.title,fields:[record.description,record.notes,clientName(record.clientId),...(record.subtasks || []).map(step=>step.title),...(record.checklist || []).map(step=>step.title)]})),
    ...data.clients.map(record=>({type:'Client' as const,record,title:record.name,fields:[record.contact,record.email,record.phone,record.services]})),
    ...data.notes.map(record=>({type:'Note' as const,record,title:record.title,fields:[record.body,clientName(record.clientId)]})),
  ]
  const results = terms.length ? rows.filter(row=>{const text=[row.title,...row.fields].join(' ').toLowerCase();return terms.every(term=>text.includes(term))}) : []
  return <Modal title="Search workspace" onClose={onClose}>
    <label className="search-field global-search-field"><Search size={17}/><input autoFocus aria-label="Search tasks, clients and notes" placeholder="Search tasks, clients and notes" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter' && results.length){e.preventDefault();onOpen(results[0])}}}/></label>
    {!terms.length ? <p className="muted global-search-hint">Search by name, client, task details or note text.</p> : results.length ? <div className="search-results" aria-label="Search results">{results.map(result=>{const Icon=icons[result.type];return <button key={result.type+result.record.id} className="search-result" onClick={()=>onOpen(result)}><Icon size={17}/><span>{result.title}</span><small>{result.type}</small></button>})}</div> : <Empty message="No matching tasks, clients or notes."/>}
  </Modal>
}
