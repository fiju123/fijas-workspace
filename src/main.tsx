import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bell, CalendarDays, Check, ChevronDown, CircleHelp, ClipboardList, LayoutDashboard, LogOut, Megaphone, Menu, Moon, Plus, Search, Settings2, Sparkles, StickyNote, Sun, Users, Wallet, X } from 'lucide-react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { dateKey, paymentDue, type Payment, type Service, type Task, type Workspace } from './data/model'
import { checkFinanceRecord } from './data/finance'
import { vendorData, type UpdateVendors } from './data/vendors'
import { saveService, serviceCatalog } from './data/services'
import { activeReminders, updateTask } from './data/tasks'
import { clearWorkspaceSamples } from './data/samples'
import { repository as browserRepository, type WorkspaceRepository } from './data/repository'
import { supabaseConfig, supabaseRepository, WorkspaceConflict } from './data/supabase'
import { mergeCloudImport } from './data/migration'
import { emptyWorkspace } from './data/seed'
import { Avatar, Empty, Modal } from './components/ui'
import { GlobalSearch, type SearchResult } from './components/GlobalSearch'
import { RecordForm, singular, type Collection, type RecordItem } from './components/RecordForm'
import { Dashboard } from './modules/Dashboard'
import { Tasks } from './modules/Tasks'
import { Calendar, Campaigns, Clients, Notes } from './modules/Records'
import { Finance } from './modules/Finance'
import { Settings } from './modules/Settings'
import { ClientProfile } from './modules/ClientProfile'
import { AuthGate } from './modules/Auth'
import { CloudMigration } from './modules/CloudMigration'
import './styles.css'

const pages = [
  {id:'dashboard',title:'Dashboard',icon:LayoutDashboard},
  {id:'tasks',title:'Tasks',icon:ClipboardList},
  {id:'clients',title:'Clients',icon:Users},
  {id:'calendar',title:'Content Calendar',icon:CalendarDays},
  {id:'ads',title:'Ads Management',icon:Megaphone},
  {id:'finance',title:'Finance',icon:Wallet},
  {id:'notes',title:'Notes',icon:StickyNote},
  {id:'settings',title:'Settings',icon:Settings2},
] as const
type Page = typeof pages[number]['id']
type Editor = {collection:Collection; record?:RecordItem; defaults?:Record<string,string>}
const initialNav = ()=>{
  const [section,client=''] = location.hash.slice(1).split('/')
  return {page:pages.find(p=>p.id===section)?.id ?? 'dashboard' as Page,filter:'All statuses',client:section==='clients'?client:'',key:0}
}
const quickActions: ({label:string;icon:typeof Plus} & Editor)[] = [
  {label:'New task',icon:ClipboardList,collection:'tasks'},
  {label:'Add client',icon:Users,collection:'clients'},
  {label:'New content',icon:CalendarDays,collection:'content'},
  {label:'Add expense',icon:Wallet,collection:'payments',defaults:{type:'Expense'}},
]
const preserveRecord = (workspace:Workspace,collection:Collection,id:string)=>workspace.sampleRecords?.filter(key=>key!==collection+'/'+id)
const comparable = (value:unknown):unknown => {
  if (Array.isArray(value)) return value.map(comparable)
  if (value && typeof value==='object') return Object.fromEntries(Object.entries(value).filter(([,entry])=>entry!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([key,entry])=>[key,comparable(entry)]))
  return value
}

function App({repository=browserRepository,cloud}: {repository?:WorkspaceRepository;cloud?:{email:string;logout():Promise<void>}}) {
  const [data,setData] = useState<Workspace|null>(null)
  const [loadError,setLoadError] = useState('')
  const [nav,setNav] = useState(initialNav)
  const [editor,setEditor] = useState<Editor|null>(null)
  const [deleting,setDeleting] = useState<Editor|null>(null)
  const [deleteBusy,setDeleteBusy] = useState(false)
  const [deleteError,setDeleteError] = useState('')
  const [mobile,setMobile] = useState(false)
  const [notice,setNotice] = useState<{text:string;error:boolean}|null>(null)
  const [settingsKey,setSettingsKey] = useState(0)
  const [utility,setUtility] = useState<'search'|'reminders'|'quick'|null>(null)
  const [now,setNow] = useState(()=>new Date())
  const [syncError,setSyncError] = useState('')
  const [reload,setReload] = useState(0)
  const isCloud=Boolean(cloud)
  const current = useRef<Workspace|null>(null)
  const queue = useRef(Promise.resolve())
  const timer = useRef<number|undefined>(undefined)
  const page = nav.page
  useEffect(()=>{
    let active=true
    setLoadError('')
    repository.load().then(value=>{if(active){current.current=value;setData(value)}}).catch(error=>{if(active)setLoadError(isCloud?error.message:'Your saved workspace could not be read.')})
    const change = ()=>{setNav(prev=>({...initialNav(),key:prev.key+1}));setMobile(false)}
    window.addEventListener('hashchange',change)
    return ()=>{active=false;window.removeEventListener('hashchange',change);window.clearTimeout(timer.current)}
  },[repository,isCloud,reload])
  useEffect(()=>{
    if(!isCloud)return
    let active=true
    let waiting=false
    const refresh=()=>{
      if(waiting||!current.current||document.visibilityState==='hidden')return
      waiting=true
      const operation=queue.current.then(async()=>{
        if(!active)return
        const next=await repository.load()
        if(active){current.current=next;setData(next);setSyncError('')}
      })
      queue.current=operation.catch(()=>{if(active)setSyncError('Cloud sync interrupted. The workspace will reconnect when available.')}).finally(()=>{waiting=false})
    }
    const interval=window.setInterval(refresh,15_000)
    window.addEventListener('focus',refresh)
    window.addEventListener('online',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{active=false;window.clearInterval(interval);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[repository,isCloud])
  useEffect(()=>{document.documentElement.dataset.theme=data?.profile.theme || 'light'},[data?.profile.theme])
  useEffect(()=>{
    const tick=()=>setNow(new Date())
    const keyboard=(event:KeyboardEvent)=>{
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='k' && !document.querySelector('dialog[open]')) {
        event.preventDefault()
        setUtility('search')
      }
    }
    const interval=window.setInterval(tick,15_000)
    window.addEventListener('focus',tick)
    window.addEventListener('keydown',keyboard)
    return ()=>{window.clearInterval(interval);window.removeEventListener('focus',tick);window.removeEventListener('keydown',keyboard)}
  },[])
  useEffect(()=>{
    if (!mobile) return
    const close = (event:KeyboardEvent)=>{if(event.key==='Escape')setMobile(false)}
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[mobile])
  function notify(text:string,error=false) {
    window.clearTimeout(timer.current); setNotice({text,error}); timer.current=window.setTimeout(()=>setNotice(null),3800)
  }
  function save(change:(prev:Workspace)=>Workspace,message:string) {
    const operation = queue.current.then(async()=>{
      if (!current.current) throw new Error('The workspace is still loading.')
      const fresh=isCloud ? await repository.load() : current.current
      if(isCloud){current.current=fresh;setData(fresh)}
      const next=change(fresh)
      try {await repository.save(next)} catch(error) {
        if(error instanceof WorkspaceConflict) {
          const latest=await repository.load().catch(()=>null)
          if(latest){current.current=latest;setData(latest)}
        }
        throw isCloud ? error : new Error('Could not save to this browser. Check available storage and try again.')
      }
      current.current=next;setData(next);setSyncError('');notify(message)
    })
    queue.current=operation.catch(()=>{})
    return operation
  }
  const report = (error:unknown)=>notify(error instanceof Error?error.message:'Unable to save.',true)
  function navigate(next:Page,filter='All statuses',client='') {
    const hash = '#'+next+(next==='clients'&&client?'/'+encodeURIComponent(client):'')
    if(location.hash!==hash)history.pushState(null,'',hash)
    setNav(prev=>({page:next,filter,client,key:prev.key+1}));setMobile(false);window.scrollTo({top:0})
  }
  function upsert(collection:Collection,item:RecordItem,before?:RecordItem) {
    return save(prev=>{
      if(isCloud&&before) {
        const latest=(prev[collection] as RecordItem[]).find(row=>row.id===before.id)
        if(!latest || JSON.stringify(comparable(latest))!==JSON.stringify(comparable(before))) throw new Error('This record changed on another device. Close the form and reopen it to review the latest version.')
      }
      const sampleRecords=preserveRecord(prev,collection,item.id)
      if (collection==='payments') {
        const payment=item as Payment
        checkFinanceRecord(payment,prev.payments)
        if(payment.vendorId && payment.vendorId!==(before as Payment|undefined)?.vendorId && !vendorData(prev).vendors.some(row=>row.id===payment.vendorId&&!row.archived)) throw Error('Choose an active vendor.')
        if(payment.type==='Expense'&&payment.vendorId&&payment.invoice) {
          const number=payment.invoice.trim().normalize('NFKC').replace(/\s+/g,' ').toLowerCase()
          const same=(value:string)=>value.trim().normalize('NFKC').replace(/\s+/g,' ').toLowerCase()===number
          if(vendorData(prev).invoices.some(row=>row.vendorId===payment.vendorId&&same(row.number))||prev.payments.some(row=>row.id!==payment.id&&row.type==='Expense'&&row.vendorId===payment.vendorId&&same(row.invoice||'')))throw Error('This vendor invoice has already been recorded.')
        }
        if(payment.serviceId && payment.serviceId!==(before as Payment|undefined)?.serviceId && !serviceCatalog(prev.profile).some(row=>row.id===payment.serviceId&&!row.archived)) throw Error('This service is no longer active. Choose an active service or clear the category.')
      }
      if (collection==='tasks') {
        const assignment=(item as Task).vendorWork
        if(assignment?.vendorId && assignment.vendorId!==(before as Task|undefined)?.vendorWork?.vendorId && !vendorData(prev).vendors.some(row=>row.id===assignment.vendorId&&!row.archived))throw Error('Choose an active vendor for this work.')
        if(assignment?.vendorId!==(before as Task|undefined)?.vendorWork?.vendorId&&vendorData(prev).invoices.some(row=>row.lines.some(line=>line.taskId===item.id)))throw Error('Remove the work from its vendor invoice before changing the assignment.')
        return {...prev,sampleRecords,tasks:updateTask(prev.tasks,item as Task)}
      }
      const original:RecordItem[]=prev[collection]
      const rows=original.some(row=>row.id===item.id) ? original.map(row=>row.id===item.id?item:row) : [...original,item]
      return {...prev,sampleRecords,[collection]:rows}
    },'Saved '+singular[collection]+'.')
  }
  async function upsertService(service:Service,before?:Service){
    let saved=service
    await save(prev=>{
      const catalog=serviceCatalog(prev.profile)
      if(before){
        const latest=catalog.find(row=>row.id===before.id)
        if(!latest||JSON.stringify(comparable(latest))!==JSON.stringify(comparable(before)))throw Error('This service changed on another device. Reopen it before saving.')
      }
      const services=saveService(catalog,service)
      saved=services.find(row=>row.id===service.id)!
      return {...prev,profile:{...prev.profile,services}}
    },'Service saved.')
    return saved
  }
  const updateVendors:UpdateVendors=change=>save(prev=>({...prev,profile:{...prev.profile,vendorData:change(vendorData(prev),prev)}}),'Vendor management updated.')
  function changeStatus(task:Task,status:Task['status']) {
    if(task.status!==status)void save(prev=>{
      const existing=prev.tasks.find(row=>row.id===task.id)
      if(!existing || existing.status===status)return prev
      return {...prev,sampleRecords:preserveRecord(prev,'tasks',task.id),tasks:updateTask(prev.tasks,{...existing,status,completedAt:status==='Completed'?dateKey():''})}
    },'Task status updated.').catch(report)
  }
  function markPaid(payment:Payment) {
    void save(prev=>({...prev,sampleRecords:preserveRecord(prev,'payments',payment.id),payments:prev.payments.map(row=>row.id===payment.id&&row.status==='Pending'?{...row,status:'Paid',dueDate:paymentDue(row),paidAt:dateKey()}:row)}),'Payment recorded.').catch(report)
  }
  function actions<T extends RecordItem>(collection:Collection,clientId?:string) {
    return {add:(defaults?:Record<string,string>)=>setEditor({collection,defaults:{...defaults,...(clientId?{clientId}:{})}}),edit:(record:T)=>setEditor({collection,record}),remove:(record:T)=>{setDeleteError('');setDeleting({collection,record})}}
  }
  function detachClients(workspace:Workspace,ids:Set<string>):Workspace {
    const detach = <T extends {clientId:string}>(rows:T[])=>rows.map(row=>ids.has(row.clientId)?{...row,clientId:''}:row)
    return {...workspace,tasks:detach(workspace.tasks),content:detach(workspace.content),campaigns:detach(workspace.campaigns),payments:detach(workspace.payments),notes:detach(workspace.notes)}
  }
  async function removeRecord() {
    if (!deleting?.record) return
    const {collection,record}=deleting
    setDeleteBusy(true);setDeleteError('')
    try {
      await save(prev=>{
        const next={...prev,sampleRecords:preserveRecord(prev,collection,record.id),[collection]:(prev[collection] as RecordItem[]).filter(row=>row.id!==record.id)}
        return collection==='clients'?detachClients(next,new Set([record.id])):next
      },'Deleted '+singular[collection]+'.')
      setDeleting(null)
    } catch(e) {setDeleteError(e instanceof Error?e.message:'Unable to delete record.')} finally {setDeleteBusy(false)}
  }
  async function clearSample() {
    await save(clearWorkspaceSamples,'Sample data removed.')
  }
  function openSearchResult(result:SearchResult) {
    setUtility(null)
    if(result.type==='Client')navigate('clients','All statuses',result.record.id)
    else if(result.type==='Task'){navigate('tasks');actions<Task>('tasks').edit(result.record)}
    else {navigate('notes');actions('notes').edit(result.record)}
  }
  function dismissReminder(task:Task) {
    void save(prev=>({...prev,sampleRecords:preserveRecord(prev,'tasks',task.id),tasks:prev.tasks.map(row=>row.id===task.id?{...row,reminderDismissed:true}:row)}),'Reminder dismissed.').catch(report)
  }
  const theme=data?.profile.theme
  const name=data?.profile.name || 'Fijas'
  const activePage=pages.find(p=>p.id===page) || pages[0]
  const reminders=activeReminders(data?.tasks || [],now)
  const client=page==='clients' ? data?.clients.find(row=>encodeURIComponent(row.id)===nav.client || row.id===nav.client) : undefined
  const linkedData=data && client ? {...data,tasks:data.tasks.filter(row=>row.clientId===client.id),content:data.content.filter(row=>row.clientId===client.id),campaigns:data.campaigns.filter(row=>row.clientId===client.id),payments:data.payments.filter(row=>row.clientId===client.id),notes:data.notes.filter(row=>row.clientId===client.id)} : null
  return <div className="app-shell">
    {mobile && <button className="sidebar-overlay" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
    <aside className={'sidebar'+(mobile?' sidebar-open':'')} aria-label="Sidebar">
      <a className="brand" href="#dashboard" onClick={e=>{e.preventDefault();navigate('dashboard')}}><span className="brand-icon"><span/><span/><span/><span/></span><span><strong>Fijas Workspace</strong><small>Marketing management</small></span></a>
      <div className="sidebar-divider"/>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Workspace">{pages.slice(0,7).map(({id,title,icon:Icon})=><a key={id} href={'#'+id} aria-current={page===id?'page':undefined} onClick={e=>{e.preventDefault();navigate(id)}}><Icon size={19}/><span>{title}</span></a>)}</nav>
      <div className="nav-label management-label">PREFERENCES</div>
      <nav aria-label="Preferences"><a href="#settings" aria-current={page==='settings'?'page':undefined} onClick={e=>{e.preventDefault();navigate('settings')}}><Settings2 size={19}/><span>Settings</span></a></nav>
      <div className="sidebar-bottom">
        {data?.sample && <button className="demo-card" onClick={()=>navigate('settings')}><span className="demo-icon"><Sparkles size={16}/></span><span><strong>Sample workspace</strong><small>Manage sample data</small></span></button>}
        <button className="sidebar-profile" onClick={()=>navigate('settings')}><Avatar name={name}/><span><strong>{name}</strong><small>Personal workspace</small></span><ChevronDown size={15}/></button>
      </div>
    </aside>
    <div className="app-main"><header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-menu" aria-label={mobile?'Close navigation':'Open navigation'} aria-expanded={mobile} onClick={()=>setMobile(!mobile)}>{mobile?<X size={22}/>:<Menu size={22}/>}</button><activePage.icon size={18}/><span>{activePage.title}</span></div><div className="header-actions">
      {import.meta.env.MODE === 'demo' ? <span className="sample-chip" title="Fictional sample data, saved only in this browser"><CircleHelp size={14}/>Public demo</span> : data?.sample && <button className="sample-chip" onClick={()=>navigate('settings')}><CircleHelp size={14}/>Sample data</button>}
      {data && <><button className="icon-button theme-button" aria-label="Search workspace" title="Search workspace (Ctrl/Command + K)" onClick={()=>setUtility('search')}><Search size={18}/></button>
        <button className="icon-button theme-button reminder-button" aria-label={reminders.length ? 'Task reminders, '+reminders.length+' due' : 'Task reminders'} title="Task reminders" onClick={()=>setUtility('reminders')}><Bell size={18}/>{reminders.length>0&&<span className="reminder-dot"/>}</button></>}
      <button className="icon-button theme-button" aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'} title={theme==='dark'?'Light mode':'Dark mode'} disabled={!data} onClick={()=>void save(prev=>({...prev,profile:{...prev.profile,theme:prev.profile.theme==='dark'?'light':'dark'}}),'Appearance updated.').then(()=>setSettingsKey(k=>k+1)).catch(report)}>{theme==='dark'?<Sun size={19}/>:<Moon size={19}/>}</button>
      {data && page==='dashboard' && <div className="quick-actions"><button className="primary top-create" aria-label="New task" onClick={()=>setEditor({collection:'tasks'})}><Plus size={18}/><span>New task</span></button><button className="primary quick-toggle" aria-label="Quick actions" title="Quick actions" onClick={()=>setUtility('quick')}><ChevronDown size={16}/></button></div>}
    </div></header>
    <main className="workspace" id="main">
      {!data && (loadError ? <section className="panel settings-card"><h1>Workspace unavailable</h1><p role="alert">{loadError}</p>{cloud ? <div className="button-group"><button className="secondary" onClick={()=>setReload(value=>value+1)}>Retry connection</button><button className="secondary" onClick={()=>void cloud.logout().catch(report)}>Sign out</button></div> : <button className="secondary" onClick={()=>{const next=emptyWorkspace();current.current=next;setData(next);navigate('settings');notify('Opened an empty workspace. Saving will replace the unreadable backup.')}}>Open empty workspace</button>}</section> : <p className="muted" role="status">Loading workspace…</p>)}
      {data && syncError && <p className="form-error cloud-status" role="status">{syncError}</p>}
      {data && <>
        {page==='dashboard' && <Dashboard data={data} onTasks={f=>navigate('tasks',f)} onClients={()=>navigate('clients')} onFinance={filter=>navigate('finance',filter)} onEdit={actions<Task>('tasks').edit} onComplete={t=>changeStatus(t,'Completed')}/>}
        {page==='tasks' && <Tasks key={nav.key} data={data} initialFilter={nav.filter} initialClient={nav.client} onAdd={clientId=>actions('tasks').add({clientId})} onEdit={actions<Task>('tasks').edit} onDelete={actions<Task>('tasks').remove} onStatus={changeStatus}/>}
        {page==='clients' && (client && linkedData ? <ClientProfile key={client.id} client={client} currency={data.profile.currency} onBack={()=>navigate('clients')} onEdit={()=>actions('clients').edit(client)} sections={{
          Tasks:<Tasks data={linkedData} initialFilter="All statuses" initialClient={client.id} onAdd={()=>actions('tasks',client.id).add()} onEdit={actions<Task>('tasks').edit} onDelete={actions<Task>('tasks').remove} onStatus={changeStatus}/>,
          'Content Calendar':<Calendar data={linkedData} {...actions('content',client.id)}/>,
          Campaigns:<Campaigns data={linkedData} {...actions('campaigns',client.id)}/>,
          Payments:<Finance data={linkedData} clientScope={client.id} initialFilter="All dates" {...actions('payments',client.id)} onPaid={markPaid}/>,
          Notes:<Notes data={linkedData} {...actions('notes',client.id)}/>,
        }}/> : <Clients data={data} {...actions('clients')} tasks={id=>navigate('tasks','All statuses',id)} profile={id=>navigate('clients','All statuses',id)}/>)}
        {page==='calendar' && <Calendar data={data} {...actions('content')}/>}
        {page==='ads' && <Campaigns data={data} {...actions('campaigns')}/>}
        {page==='finance' && <Finance key={nav.key} data={data} initialFilter={nav.filter} {...actions('payments')} onPaid={markPaid} onSaveService={upsertService} onUpdateVendors={updateVendors}/>}
        {page==='notes' && <Notes data={data} {...actions('notes')}/>}
        {page==='settings' && <>
          {cloud && <div className="cloud-status"><span className="muted">Signed in as {cloud.email}</span><button className="secondary" onClick={()=>void cloud.logout().catch(report)}><LogOut size={16}/>Sign out</button></div>}
          <Settings key={settingsKey} data={data} saveProfile={profile=>save(prev=>({...prev,
            ...(profile.currency&&profile.currency!==prev.profile.currency?{
              payments:prev.payments.map(row=>({...row,currency:row.currency||prev.profile.currency})),
              clients:prev.clients.map(row=>({...row,currency:row.currency||prev.profile.currency})),
            }:{}),
            profile:{...prev.profile,...profile}}),'Profile saved.')} replace={async next=>{
            if(isCloud&&next.sample)throw new Error('Review this sample-containing backup under Cloud data migration to merge its real records.')
            await save(()=>next,'Backup restored.');setSettingsKey(k=>k+1)
          }} clearSample={clearSample}/>
          {cloud && <CloudMigration workspace={data} email={cloud.email} onImport={async (imported,preferences)=>{
            await save(prev=>{
              const result=mergeCloudImport(prev,imported)
              return {...result.workspace,profile:preferences?imported.profile:prev.profile}
            },'Cloud import completed.')
            if(preferences)setSettingsKey(k=>k+1)
          }}/>}
        </>}
      </>}
    </main></div>
    {data && utility==='search' && <GlobalSearch data={data} onOpen={openSearchResult} onClose={()=>setUtility(null)}/>}
    {data && utility==='quick' && <Modal title="Quick actions" onClose={()=>setUtility(null)}><div className="search-results">{quickActions.map(({collection,label,icon:Icon,defaults})=><button className="search-result" key={collection} onClick={()=>{setUtility(null);setEditor({collection,defaults})}}><Icon size={18}/><span>{label}</span></button>)}</div></Modal>}
    {data && utility==='reminders' && <Modal title="Task reminders" onClose={()=>setUtility(null)}>
      {reminders.length ? <div className="reminder-list">{reminders.map(task=><div key={task.id} className="reminder-row"><div><button className="name-button" onClick={()=>{setUtility(null);actions<Task>('tasks').edit(task)}}>{task.title}</button><small>{new Date(task.reminder!).toLocaleString()}</small></div><button className="secondary small" onClick={()=>dismissReminder(task)}>Dismiss</button></div>)}</div> : <Empty message="No due reminders. Set a reminder when you create or edit a task."/>}
    </Modal>}
    {data && editor && <RecordForm collection={editor.collection} defaults={editor.defaults} record={editor.record} workspace={data} onSaveService={upsertService} onUpdateVendors={updateVendors} onClose={()=>setEditor(null)} onSave={async item=>{await upsert(editor.collection,item,editor.record);setEditor(null)}}/>}
    {deleting && <Modal title={'Delete '+singular[deleting.collection]+'?'} onClose={()=>{if(!deleteBusy)setDeleting(null)}}><p className="modal-copy">{deleting.collection==='clients'?'This removes the client and unassigns their linked records.':'This permanently removes the record from your workspace.'}</p>{deleteError&&<p className="form-error" role="alert">{deleteError}</p>}<div className="modal-footer"><button className="secondary" disabled={deleteBusy} onClick={()=>setDeleting(null)}>Cancel</button><button className="primary delete-button" disabled={deleteBusy} onClick={()=>void removeRecord()}>Delete</button></div></Modal>}
    {notice && <div role={notice.error?'alert':'status'} className={'toast'+(notice.error?' toast-error':'')}>{!notice.error&&<Check size={18}/>}<span>{notice.text}</span><button className="icon-button" aria-label="Dismiss message" onClick={()=>setNotice(null)}><X size={16}/></button></div>}
  </div>
}

function CloudWorkspace({client,session,logout}: {client:SupabaseClient;session:Session;logout():Promise<void>}) {
  const repository=useMemo(()=>supabaseRepository(client,session.user.id),[client,session.user.id])
  return <App repository={repository} cloud={{email:session.user.email || '',logout}}/>
}

function Root() {
  const {client,error}=supabaseConfig
  if(error)return <main className="auth-shell"><section className="panel auth-card"><h1>Cloud setup required</h1><p role="alert">{error}</p></section></main>
  return client ? <AuthGate client={client}>{(session,logout)=><CloudWorkspace key={session.user.id} client={client} session={session} logout={logout}/>}</AuthGate> : <App/>
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root/></StrictMode>)

if (import.meta.env.PROD && import.meta.env.MODE !== 'demo' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').catch(error => {
    console.warn('Could not register the Fijas Workspace service worker.', error)
  })
}

