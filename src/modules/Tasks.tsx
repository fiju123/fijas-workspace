import { useState } from 'react'
import { Bell, Check, Columns3, List, Repeat2, Search } from 'lucide-react'
import { dateKey, overdue, readable, shift, statuses, priorities, type Task, type Workspace } from '../data/model'
import { taskPeriod } from '../data/tasks'
import { Badge, ClientLabel, Empty, PageHead, RowActions, Select, Table } from '../components/ui'

const periods = ['All tasks','Today','Tomorrow','Upcoming','Overdue','Completed']
function TaskDetails({task}: {task:Task}) {
  const total=(task.subtasks?.length || 0)+(task.checklist?.length || 0)
  const done=[...(task.subtasks || []),...(task.checklist || [])].filter(step=>step.done).length
  return <span className="task-details">
    {task.repeat && task.repeat!=='Does not repeat' && <span><Repeat2 size={14}/>{task.repeat}</span>}
    {total>0 && <span><Check size={14}/>{done}/{total} steps</span>}
    {task.reminder && !task.reminderDismissed && <span title={new Date(task.reminder).toLocaleString()}><Bell size={13}/>Reminder</span>}
  </span>
}
export function Tasks({data, initialFilter, initialClient, onAdd, onEdit, onDelete, onStatus}: {data:Workspace; initialFilter:string; initialClient:string; onAdd(clientId:string):void; onEdit(task:Task):void; onDelete(task:Task):void; onStatus(task:Task,status:Task['status']):void}) {
  const [mode,setMode] = useState<'List'|'Kanban'>('List')
  const [query,setQuery] = useState('')
  const [period,setPeriod] = useState(periods.includes(initialFilter) ? initialFilter : 'All tasks')
  const [filter,setFilter] = useState(periods.includes(initialFilter) ? 'All statuses' : initialFilter)
  const [priority,setPriority] = useState('All priorities')
  const [client,setClient] = useState(initialClient)
  const [dragged,setDragged] = useState('')
  const [target,setTarget] = useState('')
  const today = dateKey()
  const tomorrow = dateKey(shift(new Date(),1))
  const rows = data.tasks.filter(t=>{
    const name = data.clients.find(c=>c.id===t.clientId)?.name || ''
    return (!client || client === t.clientId) && (priority === 'All priorities' || t.priority === priority) && (filter === 'All statuses' || t.status === filter) && taskPeriod(t,period,today,tomorrow) && [t.title,t.description,t.notes,name,...(t.subtasks || []).map(step=>step.title),...(t.checklist || []).map(step=>step.title)].some(value=>value.toLowerCase().includes(query.trim().toLowerCase()))
  }).sort((a,b)=>a.due.localeCompare(b.due))
  return <><PageHead title="Tasks" description="Organize deadlines and keep client work moving." action="New task" onAction={()=>onAdd(client)}/>
    <div className="toggle task-periods" aria-label="Task deadline filters">{periods.map(value=><button key={value} aria-pressed={period===value} onClick={()=>{setPeriod(value);setFilter('All statuses')}}>{value}</button>)}</div>
    <div className="toolbar">
      <label className="search-field"><Search size={17}/><input placeholder="Search tasks…" aria-label="Search tasks" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <Select label="Filter by status" value={filter} options={['All statuses',...statuses]} onChange={value=>{setFilter(value);if(value==='Completed' || period==='Completed')setPeriod('All tasks')}}/>
      <Select label="Filter by priority" value={priority} options={['All priorities',...priorities]} onChange={setPriority}/>
      <Select label="Filter by client" value={client} options={[{value:'',label:'All clients'},...data.clients.map(c=>({value:c.id,label:c.name}))]} onChange={setClient}/>
      <div className="toggle views">{(['List','Kanban'] as const).map(view=><button key={view} aria-pressed={mode===view} onClick={()=>setMode(view)}>{view === 'List' ? <List size={16}/> : <Columns3 size={16}/>} {view}</button>)}</div>
    </div>
    {mode === 'List' ? <section className="panel mobile-task-table">{rows.length ? <Table headers={['Task','Client','Start date','Deadline','Priority','Status','']}>{rows.map(t=><tr key={t.id}>
      <td><button className="name-button" onClick={()=>onEdit(t)}>{t.title}</button>{t.description && <small className="table-detail">{t.description}</small>}<TaskDetails task={t}/></td>
      <td data-label="Client"><ClientLabel client={data.clients.find(c=>c.id===t.clientId)} index={data.clients.findIndex(c=>c.id===t.clientId)}/></td><td data-label="Start date">{readable(t.start)}</td><td data-label="Deadline" className={overdue(t) ? 'late' : ''}>{readable(t.due)}</td><td data-label="Priority"><Badge>{t.priority}</Badge></td>
      <td data-label="Status"><Select label={'Status for ' + t.title} value={t.status} options={statuses} onChange={s=>onStatus(t,s as Task['status'])}/></td><td><RowActions label={t.title} onEdit={()=>onEdit(t)} onDelete={()=>onDelete(t)}/></td>
    </tr>)}</Table> : <Empty message="No tasks match these filters."/>}</section> :
    <div className="kanban">{statuses.map(status=>{
      const list = rows.filter(t=>t.status===status)
      return <section key={status} className={'kanban-column' + (target===status ? ' drop-target' : '')} onDragOver={e=>{e.preventDefault();if(dragged)setTarget(status)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setTarget('')}} onDrop={e=>{e.preventDefault(); const task=rows.find(t=>t.id===dragged); if(task && task.status!==status) onStatus(task,status);setDragged('');setTarget('')}}>
        <div className="kanban-head"><Badge>{status}</Badge><span>{list.length}</span></div>
        {list.map(t=><div className="panel kanban-card" key={t.id} draggable onDragStart={e=>{setDragged(t.id);e.dataTransfer.setData('text/plain',t.id)}} onDragEnd={()=>{setDragged('');setTarget('')}}>
          <button className="name-button" onClick={()=>onEdit(t)}>{t.title}</button><ClientLabel client={data.clients.find(c=>c.id===t.clientId)}/><TaskDetails task={t}/><div className="kanban-meta"><Badge>{t.priority}</Badge><span className={overdue(t) ? 'late' : ''}>{readable(t.due)}</span></div><div className="kanban-meta"><Select label={'Move ' + t.title} value={t.status} options={statuses} onChange={s=>onStatus(t,s as Task['status'])}/>{t.status !== 'Completed' && <button className="icon-button" aria-label={'Complete ' + t.title} onClick={()=>onStatus(t,'Completed')}><Check size={16}/></button>}</div>
        </div>)}{!list.length && <p className="kanban-empty">No tasks</p>}
      </section>
    })}</div>}
  </>
}
