import { lazy, Suspense, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, CalendarDays, Check, CheckCheck, ChevronRight, CircleAlert, ClipboardList, Clock3, Users, Wallet } from 'lucide-react'
import { dateKey, money, overdue, readable, shift, type Task, type Workspace } from '../data/model'
import { amount, cashSummary, dateRange, ledgerFor, transactionCurrency } from '../data/finance'
import { Badge, ClientLabel, Empty, Select, Table } from '../components/ui'

const ProductivityChart = lazy(() => import('../components/ProductivityChart'))
export function Dashboard({data, onTasks, onClients, onFinance, onEdit, onComplete}: {data:Workspace; onTasks(filter?:string):void; onClients():void; onFinance(filter?:string):void; onEdit(task:Task):void; onComplete(task:Task):void}) {
  const [range,setRange] = useState('Last 7 days')
  const now = new Date()
  const today = dateKey(now)
  const {tasks, clients, payments, profile} = data
  const completed = tasks.filter(t=>t.status === 'Completed')
  const open = tasks.filter(t=>t.status !== 'Completed')
  const pending = tasks.filter(t=>t.status === 'Pending').length
  const late = open.filter(t=>overdue(t,today)).length
  const dueToday = open.filter(t=>t.due === today).length
  const monthly = cashSummary(data,dateRange('This month',now,{start:'',end:''}))
  const income = [...monthly].filter(([,row])=>row.income||row.refunds).map(([currency,row])=>[currency,row.income-row.refunds] as const)
  const receivableGroups = new Map<string,typeof payments>()
  for(const row of payments.filter(row=>row.type==='Income')){
    const key=JSON.stringify([row.clientId,transactionCurrency(row,data)])
    const group=receivableGroups.get(key)||[]
    group.push(row)
    receivableGroups.set(key,group)
  }
  const outstanding = new Map<string,number>()
  for(const group of receivableGroups.values()){
    const currency=transactionCurrency(group[0],data)
    const ledger=ledgerFor(group,currency,{start:'',end:today},today)
    if(ledger.outstanding)outstanding.set(currency,(outstanding.get(currency)||0)+ledger.outstanding)
  }
  const totals = (values:Iterable<readonly [string,number]>) => {
    const list=[...values]
    return list.length?list.map(([currency,value])=>money(amount(value),currency,true)).join(' · '):money(0,profile.currency,true)
  }
  const days = range === 'Last 7 days' ? 7 : 14
  const chart = Array.from({length:days},(_,i)=>{
    const date = shift(now,i-days+1)
    return {label:days === 7 ? date.toLocaleDateString('en-US',{weekday:'short'}) : readable(dateKey(date)), count:completed.filter(t=>t.completedAt === dateKey(date)).length}
  })
  const recent = [...open].sort((a,b)=>a.due.localeCompare(b.due)).slice(0,5)
  const cards = [
    {icon:Users,label:'Total clients',value:clients.length,detail:'Clients in your workspace',color:'purple',click:onClients},
    {icon:CalendarDays,label:"Today's tasks",value:dueToday,detail:'Open tasks due today',color:'blue',click:()=>onTasks('Today')},
    {icon:Clock3,label:'Pending tasks',value:pending,detail:'Waiting to get started',color:'amber',click:()=>onTasks('Pending')},
    {icon:CheckCheck,label:'Completed tasks',value:completed.length,detail:'Across all clients',color:'green',click:()=>onTasks('Completed')},
  ]
  return <>
    <div className="dashboard-welcome">
      <div><div className="eyebrow"><span/> YOUR WORKSPACE</div><h1>Welcome back, {profile.name.split(' ')[0]}.</h1><p>Here’s what’s happening across your workspace today.</p></div>
      <div className="date-chip"><CalendarDays size={16}/>{now.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</div>
    </div>
    <div className="stats-grid">{cards.map(({icon:Icon,label,value,detail,color,click})=>
      <button className="panel stat-card" key={label} onClick={click}><div className="stat-top"><span className={'stat-icon '+color}><Icon size={19}/></span><ArrowUpRight size={16} className="stat-arrow"/></div><div className="stat-label">{label}</div><strong>{value}</strong><small>{detail}</small></button>
    )}</div>
    <div className="dashboard-grid">
      <section className="panel productivity">
        <div className="section-head"><div><h2>Productivity overview</h2><p>Track your task completion over time.</p></div><Select label="Productivity period" value={range} options={['Last 7 days','Last 14 days']} onChange={setRange}/></div>
        <div className="chart-summary"><strong>{chart.reduce((n,d)=>n+d.count,0)}</strong><span>tasks completed</span></div>
        <div className="chart" role="img" aria-label={'Completed tasks by day. ' + chart.map(d=>d.label + ' ' + d.count).join(', ')}>
          <Suspense fallback={<p className="muted">Loading chart...</p>}><ProductivityChart data={chart}/></Suspense>
        </div>
      </section>
      <section className="panel snapshot">
        <div className="section-head"><div><h2>Workspace snapshot</h2><p>Finances and deadlines at a glance.</p></div></div>
        <button className="snapshot-row" onClick={()=>onFinance()}><span className="stat-icon green"><Wallet size={18}/></span><span><b>Monthly revenue</b><small>{now.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</small></span><strong>{totals(income)}</strong><ChevronRight size={15}/></button>
        <button className="snapshot-row" onClick={()=>onFinance('Pending income')}><span className="stat-icon amber"><ArrowDownRight size={19}/></span><span><b>Outstanding payments</b><small>All clients</small></span><strong>{totals(outstanding)}</strong><ChevronRight size={15}/></button>
        <button className="snapshot-row" onClick={()=>onTasks('Overdue')}><span className="stat-icon red"><CircleAlert size={18}/></span><span><b>Overdue tasks</b><small>Past their deadline</small></span><strong>{late}</strong><ChevronRight size={15}/></button>
        <div className="snapshot-footer"><button className="text-button" onClick={()=>onFinance()}>View finances <ChevronRight size={15}/></button></div>
      </section>
    </div>
    <section className="panel recent"><div className="section-head"><div><h2>Task queue</h2><p>Open tasks ordered by deadline.</p></div><button className="secondary" onClick={()=>onTasks()}>View all tasks <ChevronRight size={15}/></button></div>
      {recent.length ? <Table headers={['Task','Client','Deadline','Priority','Status','']}>{recent.map(t=><tr key={t.id}><td><button className="name-button" onClick={()=>onEdit(t)}><ClipboardList size={15}/>{t.title}</button></td><td><ClientLabel client={clients.find(c=>c.id===t.clientId)} index={clients.findIndex(c=>c.id===t.clientId)}/></td><td className={overdue(t,today) ? 'late' : ''}>{readable(t.due)}</td><td><Badge>{t.priority}</Badge></td><td><Badge>{t.status}</Badge></td><td><button title="Mark complete" aria-label={'Complete ' + t.title} className="icon-button" onClick={()=>onComplete(t)}><Check size={17}/></button></td></tr>)}</Table> : <Empty message="You’re all caught up."/>}
    </section>
  </>
}

