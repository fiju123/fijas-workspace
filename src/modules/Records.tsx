import { useState } from 'react'
import { Building2, ChevronLeft, ChevronRight, Mail, Phone, Plus, Search } from 'lucide-react'
import { dateKey, fromKey, money, readable, shift, platforms, contentStatuses, noteTypes, adStatuses, type Workspace, type Client, type Content, type Campaign, type Note } from '../data/model'
import { Avatar, Badge, ClientLabel, Empty, PageHead, RowActions, Select, Table } from '../components/ui'

type Props<T> = {data:Workspace; add(defaults?:Record<string,string>):void; edit(record:T):void; remove(record:T):void}

export function Clients({data, add, edit, remove, tasks, profile}: Props<Client> & {tasks(id:string):void; profile(id:string):void}) {
  const [search,setSearch] = useState('')
  const rows = data.clients.filter(c=>[c.name,c.contact,c.email,c.services].some(v=>v.toLowerCase().includes(search.trim().toLowerCase())))
  return <><PageHead title="Clients" description="Manage contacts, retainers, and work by client." action="Add client" onAction={()=>add()}/>
    <div className="toolbar"><label className="search-field"><Search size={17}/><input aria-label="Search clients" placeholder="Search clients…" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
    {rows.length ? <div className="cards-grid">{rows.map((c,i)=><article className="panel record-card" key={c.id}>
      <div className="record-top"><Avatar key={c.logo} name={c.name} logo={c.logo} index={i}/><RowActions label={c.name} onEdit={()=>edit(c)} onDelete={()=>remove(c)}/></div>
      <h2><button className="name-button" onClick={()=>profile(c.id)}>{c.name}</button></h2><p>{c.contact || 'No contact name'}</p>
      <div className="contact-lines">{c.email && <a href={'mailto:'+c.email}><Mail size={15}/>{c.email}</a>}{c.phone && <a href={'tel:'+c.phone}><Phone size={15}/>{c.phone}</a>}{c.services && <span><Building2 size={15}/>{c.services}</span>}</div>
      <div className="record-bottom"><div><small>Monthly package</small><strong>{money(c.package,c.currency||data.profile.currency)}</strong></div><button className="secondary" onClick={()=>tasks(c.id)}>Tasks · {data.tasks.filter(t=>t.clientId===c.id).length}</button></div>
    </article>)}</div> : <div className="panel"><Empty message={search ? 'No clients match your search.' : 'Add your first client to get started.'}/></div>}
  </>
}

export function Calendar({data, add, edit, remove}: Props<Content>) {
  const [anchor,setAnchor] = useState(dateKey())
  const [mode,setMode] = useState('Month')
  const [platform,setPlatform] = useState('All platforms')
  const [status,setStatus] = useState('All statuses')
  const date = fromKey(anchor)
  const first = mode === 'Month' ? new Date(date.getFullYear(),date.getMonth(),1) : date
  const start = shift(first,-((first.getDay()+6)%7))
  const numberOfDays = mode === 'Week' ? 7 : Math.ceil(((first.getDay()+6)%7 + new Date(date.getFullYear(),date.getMonth()+1,0).getDate()) / 7) * 7
  const days = Array.from({length:numberOfDays},(_,i)=>shift(start,i))
  const title = mode === 'Month' ? date.toLocaleDateString('en-US',{month:'long',year:'numeric'}) : readable(dateKey(start)) + ' – ' + readable(dateKey(shift(start,6))) + ', ' + shift(start,6).getFullYear()
  function move(amount:number) {
    setAnchor(dateKey(mode === 'Month' ? new Date(date.getFullYear(),date.getMonth()+amount,1) : shift(date,amount*7)))
  }
  const current = data.content.filter(c=>(platform==='All platforms'||platform===c.platform) && (status==='All statuses'||status===c.status) && c.date>=dateKey(start) && c.date<=dateKey(days[days.length-1])).sort((a,b)=>a.date.localeCompare(b.date))
  return <><PageHead title="Content calendar" description="Plan, approve, and track publishing across platforms." action="New content" onAction={()=>add({date:anchor})}/>
    <div className="toolbar"><Select label="Content platform" value={platform} options={['All platforms',...platforms]} onChange={setPlatform}/><Select label="Content status" value={status} options={['All statuses',...contentStatuses]} onChange={setStatus}/>
      <div className="toggle views">{['Month','Week'].map(v=><button key={v} aria-pressed={v===mode} onClick={()=>setMode(v)}>{v}</button>)}</div>
    </div>
    <section className="panel calendar"><div className="section-head"><div><h2>{title}</h2></div><div className="calendar-nav"><button className="secondary" onClick={()=>setAnchor(dateKey())}>Today</button><button className="icon-button" aria-label={'Previous '+mode.toLowerCase()} onClick={()=>move(-1)}><ChevronLeft size={19}/></button><button className="icon-button" aria-label={'Next '+mode.toLowerCase()} onClick={()=>move(1)}><ChevronRight size={19}/></button></div></div>
      <div className="calendar-scroll"><div className={'calendar-grid '+(mode==='Week'?'week':'')}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><div className="calendar-weekday" key={d}>{d}</div>)}
      {days.map(d=>{const key=dateKey(d);return <div className={'calendar-day'+(mode==='Month' && d.getMonth()!==date.getMonth()?' outside':'')} key={key}><div className="calendar-day-head"><span className={key===dateKey()?'current-day':''}>{d.getDate()}</span><button className="icon-button" title="Add content" aria-label={'Add content on '+key} onClick={()=>add({date:key})}><Plus size={14}/></button></div>{current.filter(c=>c.date===key).map(c=><button className={'calendar-entry entry-'+c.status.toLowerCase().replaceAll(' ','-')} key={c.id} title={c.title+' · '+c.status} onClick={()=>edit(c)}><span>{c.title}</span><small>{c.platform} · {c.type}</small></button>)}</div>})}
      </div></div>
    </section>
    <section className="panel module-section"><div className="section-head"><div><h2>Content in view</h2><p>Review approval and publishing status.</p></div></div>
      {current.length ? <Table headers={['Title','Date','Client','Platform','Type','Status','']}>{current.map(c=><tr key={c.id}><td><button className="name-button" onClick={()=>edit(c)}>{c.title}</button></td><td>{readable(c.date)}</td><td><ClientLabel client={data.clients.find(client=>client.id===c.clientId)}/></td><td>{c.platform}</td><td>{c.type}</td><td><Badge>{c.status}</Badge></td><td><RowActions label={c.title} onEdit={()=>edit(c)} onDelete={()=>remove(c)}/></td></tr>)}</Table> : <Empty message="No content is scheduled in this view."/>}
    </section>
  </>
}

export function Campaigns({data, add, edit, remove}: Props<Campaign>) {
  const [status,setStatus] = useState('All statuses')
  const [platform,setPlatform] = useState('All platforms')
  const rows = data.campaigns.filter(c=>(status==='All statuses'||status===c.status) && (platform==='All platforms'||platform===c.platform))
  const format = (value:number)=>money(value,data.profile.currency)
  const ratio = (top:number,bottom:number,display:(value:number)=>string)=>bottom ? display(top/bottom) : '—'
  return <><PageHead title="Ads management" description="Track campaign budgets, leads, and advertising performance." action="New campaign" onAction={()=>add()}/>
    <div className="toolbar"><Select label="Campaign status" value={status} options={['All statuses',...adStatuses]} onChange={setStatus}/><Select label="Advertising platform" value={platform} options={['All platforms',...platforms]} onChange={setPlatform}/></div>
    <div className="summary-grid"><Summary title="Total budget" value={format(rows.reduce((n,c)=>n+c.budget,0))}/><Summary title="Total spend" value={format(rows.reduce((n,c)=>n+c.spend,0))}/><Summary title="Total leads" value={rows.reduce((n,c)=>n+c.leads,0).toLocaleString()}/></div>
    <section className="panel">{rows.length ? <Table headers={['Campaign','Client','Platform','Budget','Spend','Leads','CTR','CPC','CPL','ROAS','Status','']}>{rows.map(c=><tr key={c.id}><td><button className="name-button" onClick={()=>edit(c)}>{c.title}</button></td><td><ClientLabel client={data.clients.find(client=>client.id===c.clientId)}/></td><td>{c.platform}</td><td>{format(c.budget)}</td><td>{format(c.spend)}</td><td>{c.leads}</td><td>{ratio(c.clicks,c.impressions,n=>(n*100).toFixed(2)+'%')}</td><td>{ratio(c.spend,c.clicks,format)}</td><td>{ratio(c.spend,c.leads,format)}</td><td>{ratio(c.revenue,c.spend,n=>n.toFixed(2)+'×')}</td><td><Badge>{c.status}</Badge></td><td><RowActions label={c.title} onEdit={()=>edit(c)} onDelete={()=>remove(c)}/></td></tr>)}</Table> : <Empty message="No campaigns match these filters."/>}</section>
  </>
}
function Summary({title,value}: {title:string;value:string}) {
  return <div className="panel summary-card"><span>{title}</span><strong>{value}</strong></div>
}
export function Notes({data, add, edit, remove}: Props<Note>) {
  const [query,setQuery] = useState('')
  const [type,setType] = useState('All types')
  const rows = data.notes.filter(n=>(type==='All types'||type===n.type) && [n.title,n.body,data.clients.find(c=>c.id===n.clientId)?.name||''].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))).sort((a,b)=>b.date.localeCompare(a.date))
  return <><PageHead title="Notes" description="Capture client conversations, content ideas, and working notes." action="New note" onAction={()=>add()}/>
    <div className="toolbar"><label className="search-field"><Search size={17}/><input aria-label="Search notes" placeholder="Search notes…" value={query} onChange={e=>setQuery(e.target.value)}/></label><Select label="Note type" value={type} options={['All types',...noteTypes]} onChange={setType}/></div>
    {rows.length ? <div className="cards-grid">{rows.map(n=><article className="panel record-card" key={n.id}><div className="record-top"><Badge>{n.type}</Badge><RowActions label={n.title} onEdit={()=>edit(n)} onDelete={()=>remove(n)}/></div><h2><button className="name-button" onClick={()=>edit(n)}>{n.title}</button></h2><p className="note-body">{n.body}</p><div className="record-bottom"><ClientLabel client={data.clients.find(c=>c.id===n.clientId)}/><small>{readable(n.date)}</small></div></article>)}</div> : <div className="panel"><Empty message="No notes match this view."/></div>}
  </>
}

